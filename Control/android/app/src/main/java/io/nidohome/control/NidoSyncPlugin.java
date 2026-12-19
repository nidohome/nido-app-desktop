package io.nidohome.control;

import android.Manifest;
import android.content.SharedPreferences;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/** Schaltet die automatische Foto-Sicherung ein und aus. Die Arbeit macht der PhotoSyncWorker. */
@CapacitorPlugin(
    name = "NidoSync",
    permissions = {
        @Permission(alias = "media", strings = { Manifest.permission.READ_MEDIA_IMAGES, Manifest.permission.READ_MEDIA_VIDEO }),
        @Permission(alias = "storage", strings = { Manifest.permission.READ_EXTERNAL_STORAGE }),
        @Permission(alias = "place", strings = { Manifest.permission.ACCESS_MEDIA_LOCATION })
    }
)
public class NidoSyncPlugin extends Plugin {
    private static String alias() {
        return Build.VERSION.SDK_INT >= 33 ? "media" : "storage";
    }

    @PluginMethod
    public void status(PluginCall call) {
        SharedPreferences p = SyncStore.open(getContext());
        JSObject r = new JSObject();
        r.put("enabled", p.getBoolean("enabled", false));
        r.put("wifiOnly", p.getBoolean("wifiOnly", true));
        r.put("lastRun", p.getLong("lastRun", 0));
        r.put("uploaded", p.getInt("uploaded", 0));
        r.put("error", p.getString("error", ""));
        call.resolve(r);
    }

    @PluginMethod
    public void enable(PluginCall call) {
        if (getPermissionState(alias()) == PermissionState.GRANTED) askPlace(call);
        else requestPermissionForAlias(alias(), call, "afterPermission");
    }

    @PermissionCallback
    private void afterPermission(PluginCall call) {
        if (getPermissionState(alias()) == PermissionState.GRANTED) askPlace(call);
        else call.reject("Ohne Zugriff auf deine Fotos geht das nicht");
    }

    /** Ohne diese Erlaubnis entfernt Android den Aufnahmeort aus den Bildern. Ein Nein ist in Ordnung. */
    private void askPlace(PluginCall call) {
        if (Build.VERSION.SDK_INT < 29 || getPermissionState("place") == PermissionState.GRANTED) start(call);
        else requestPermissionForAlias("place", call, "afterPlace");
    }

    @PermissionCallback
    private void afterPlace(PluginCall call) {
        start(call);
    }

    private void start(PluginCall call) {
        String base = call.getString("base", "");
        String token = call.getString("token", "");
        if (base == null || base.isEmpty() || token == null || token.isEmpty()) {
            call.reject("Keine Verbindung zum Nido Server");
            return;
        }
        boolean wifiOnly = Boolean.TRUE.equals(call.getBoolean("wifiOnly", true));
        SyncStore.open(getContext()).edit()
            .putBoolean("enabled", true).putBoolean("wifiOnly", wifiOnly)
            .putString("base", base).putString("token", token).putString("error", "")
            .apply();
        PhotoSyncWorker.schedule(getContext(), wifiOnly);
        call.resolve();
    }

    /** Beim Abmelden: Zugangsschlüssel vom Handy löschen und nichts mehr hochladen */
    @PluginMethod
    public void disable(PluginCall call) {
        PhotoSyncWorker.cancel(getContext());
        SyncStore.open(getContext()).edit().remove("token").putBoolean("enabled", false).apply();
        call.resolve();
    }
}
