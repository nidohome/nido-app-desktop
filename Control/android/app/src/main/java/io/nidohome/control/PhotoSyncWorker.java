package io.nidohome.control;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import androidx.annotation.NonNull;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Sichert neue Fotos und Videos auf den eigenen Nido Server, auch wenn die App zu ist.
 * Merkt sich die zuletzt gesicherte Nummer aus der Android-Mediathek und macht beim nächsten Mal dort weiter.
 * Vor jedem Hochladen wird per Prüfsumme gefragt, ob der Server das Bild schon hat. Es wird nie etwas vom Handy gelöscht.
 */
public class PhotoSyncWorker extends Worker {
    private static final String NAME = "nido-photo-sync";

    public PhotoSyncWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    static void schedule(Context context, boolean wifiOnly) {
        Constraints c = new Constraints.Builder()
            .setRequiredNetworkType(wifiOnly ? NetworkType.UNMETERED : NetworkType.CONNECTED)
            .setRequiresBatteryNotLow(true)
            .build();
        PeriodicWorkRequest r = new PeriodicWorkRequest.Builder(PhotoSyncWorker.class, 1, TimeUnit.HOURS).setConstraints(c).build();
        WorkManager.getInstance(context).enqueueUniquePeriodicWork(NAME, ExistingPeriodicWorkPolicy.UPDATE, r);
    }

    static void cancel(Context context) {
        WorkManager.getInstance(context).cancelUniqueWork(NAME);
    }

    @NonNull
    @Override
    public Result doWork() {
        SharedPreferences p = SyncStore.open(getApplicationContext());
        String base = p.getString("base", "");
        String token = p.getString("token", "");
        if (!p.getBoolean("enabled", false) || base.isEmpty() || token.isEmpty()) return Result.success();
        try {
            sync(p, base, token, MediaStore.Images.Media.EXTERNAL_CONTENT_URI, "lastImage");
            sync(p, base, token, MediaStore.Video.Media.EXTERNAL_CONTENT_URI, "lastVideo");
            p.edit().putLong("lastRun", System.currentTimeMillis()).putString("error", "").apply();
            return Result.success();
        } catch (SignedOut e) {
            p.edit().putBoolean("enabled", false).remove("token").putString("error", "Bitte melde dich neu an").apply();
            cancel(getApplicationContext());
            return Result.failure();
        } catch (Exception e) {
            p.edit().putString("error", "Server nicht erreichbar").apply();
            return Result.retry();
        }
    }

    private void sync(SharedPreferences p, String base, String token, Uri library, String mark) throws Exception {
        ContentResolver cr = getApplicationContext().getContentResolver();
        String[] cols = { MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME, MediaStore.MediaColumns.DATE_MODIFIED };
        String[] from = { String.valueOf(p.getLong(mark, 0)) };
        try (Cursor c = cr.query(library, cols, MediaStore.MediaColumns._ID + " > ?", from, MediaStore.MediaColumns._ID + " ASC")) {
            while (c != null && c.moveToNext() && !isStopped()) {
                long id = c.getLong(0);
                Uri item = ContentUris.withAppendedId(library, id);
                if (Build.VERSION.SDK_INT >= 29 && getApplicationContext().checkSelfPermission(Manifest.permission.ACCESS_MEDIA_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                    item = MediaStore.setRequireOriginal(item);
                }
                String hash = hash(cr, item);
                if (hash != null && !known(base, token, hash)) {
                    upload(cr, item, base, token, c.getString(1), c.getLong(2) * 1000);
                    p.edit().putInt("uploaded", p.getInt("uploaded", 0) + 1).apply();
                }
                p.edit().putLong(mark, id).apply();
            }
        }
    }

    /** null = Datei gibt es nicht mehr */
    private static String hash(ContentResolver cr, Uri uri) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        try (InputStream in = cr.openInputStream(uri)) {
            if (in == null) return null;
            byte[] buf = new byte[65536];
            for (int n; (n = in.read(buf)) > 0; ) md.update(buf, 0, n);
        } catch (java.io.FileNotFoundException e) {
            return null;
        }
        StringBuilder s = new StringBuilder();
        for (byte b : md.digest()) s.append(String.format("%02x", b));
        return s.toString();
    }

    private static HttpURLConnection open(String url, String method, String token) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setRequestMethod(method);
        c.setRequestProperty("Authorization", "Bearer " + token);
        c.setRequestProperty("X-Nido", "1");
        c.setConnectTimeout(10000);
        c.setReadTimeout(120000);
        c.setInstanceFollowRedirects(false);
        c.setDoOutput(true);
        return c;
    }

    private static void check(HttpURLConnection c) throws IOException {
        int code = c.getResponseCode();
        if (code == 401) throw new SignedOut();
        // 400 = dieses Format kennt der Server nicht. Überspringen, sonst bliebe die Sicherung daran hängen.
        if (code != 200 && code != 400) throw new IOException("HTTP " + code);
    }

    private static boolean known(String base, String token, String hash) throws Exception {
        HttpURLConnection c = open(base + "/api/photos/have", "POST", token);
        try {
            c.setRequestProperty("Content-Type", "application/json");
            byte[] body = new JSONObject().put("hashes", new JSONArray().put(hash)).toString().getBytes(StandardCharsets.UTF_8);
            try (OutputStream out = c.getOutputStream()) {
                out.write(body);
            }
            check(c);
            if (c.getResponseCode() != 200) return false;
            try (InputStream in = c.getInputStream(); java.util.Scanner s = new java.util.Scanner(in, "UTF-8").useDelimiter("\\A")) {
                return new JSONObject(s.hasNext() ? s.next() : "{}").optJSONArray("have").length() > 0;
            }
        } finally {
            c.disconnect();
        }
    }

    private static void upload(ContentResolver cr, Uri uri, String base, String token, String name, long takenAt) throws Exception {
        String url = base + "/api/photos?takenAt=" + takenAt + "&name=" + URLEncoder.encode(name == null ? "Foto.jpg" : name, "UTF-8");
        HttpURLConnection c = open(url, "PUT", token);
        try {
            c.setChunkedStreamingMode(65536);
            c.setRequestProperty("Content-Type", "application/octet-stream");
            try (InputStream in = cr.openInputStream(uri); OutputStream out = c.getOutputStream()) {
                byte[] buf = new byte[65536];
                for (int n; in != null && (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
            }
            check(c);
        } finally {
            c.disconnect();
        }
    }

    private static final class SignedOut extends IOException {}
}
