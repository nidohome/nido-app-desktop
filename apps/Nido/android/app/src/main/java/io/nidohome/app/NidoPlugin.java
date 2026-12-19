package io.nidohome.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.ActivityManager;
import android.app.admin.DevicePolicyManager;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothGatt;
import android.bluetooth.BluetoothGattCallback;
import android.bluetooth.BluetoothGattCharacteristic;
import android.bluetooth.BluetoothGattService;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothProfile;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.net.Uri;
import android.net.wifi.ScanResult;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.net.wifi.WifiNetworkSpecifier;
import android.os.Build;
import android.provider.Settings;
import android.view.WindowManager;
import androidx.core.app.ActivityCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@CapacitorPlugin(name = "Nido")
public class NidoPlugin extends Plugin {
    /**
     * Wand-Modus. Ist Nido „Geräte-Eigentümer“ (einmal per Installer gesetzt), sperrt Android die App ohne Rückfrage fest.
     * Sonst heftet Android die App an und fragt einmal nach; dann lässt sie sich mit Zurück + Übersicht lösen.
     */
    @PluginMethod
    public void setKiosk(PluginCall call) {
        final boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        final Activity activity = getActivity();
        activity.runOnUiThread(() -> {
            try {
                ActivityManager am = (ActivityManager) activity.getSystemService(Context.ACTIVITY_SERVICE);
                boolean locked = am.getLockTaskModeState() != ActivityManager.LOCK_TASK_MODE_NONE;
                if (enabled && !locked) {
                    DevicePolicyManager dpm = (DevicePolicyManager) activity.getSystemService(Context.DEVICE_POLICY_SERVICE);
                    if (dpm.isDeviceOwnerApp(activity.getPackageName())) {
                        dpm.setLockTaskPackages(NidoAdminReceiver.component(activity), new String[] { activity.getPackageName() });
                    }
                    activity.startLockTask();
                } else if (!enabled && locked) {
                    activity.stopLockTask();
                }
                JSObject ret = new JSObject();
                ret.put("ok", true);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    @PluginMethod
    public void setBrightness(PluginCall call) {
        int value = call.getInt("value", 80);
        final float normalized = Math.max(0.05f, Math.min(1.0f, value / 100f));
        getActivity().runOnUiThread(() -> {
            WindowManager.LayoutParams lp = getActivity().getWindow().getAttributes();
            lp.screenBrightness = normalized;
            getActivity().getWindow().setAttributes(lp);
        });
        try {
            if (Settings.System.canWrite(getContext())) {
                Settings.System.putInt(
                    getContext().getContentResolver(),
                    Settings.System.SCREEN_BRIGHTNESS,
                    Math.max(10, Math.min(255, Math.round(value * 2.55f)))
                );
            }
        } catch (Exception ignored) {}
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void getWifiStatus(PluginCall call) {
        WifiManager wm = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
        JSObject ret = new JSObject();
        if (wm != null && wm.isWifiEnabled()) {
            WifiInfo info = wm.getConnectionInfo();
            String ssid = info != null && info.getSSID() != null ? info.getSSID().replace("\"", "") : "";
            boolean connected = info != null && info.getNetworkId() != -1 && !"<unknown ssid>".equals(ssid);
            int level = info != null ? WifiManager.calculateSignalLevel(info.getRssi(), 100) : 0;
            ret.put("connected", connected);
            ret.put("ssid", connected ? ssid : "");
            ret.put("signal", level);
            ret.put("state", connected ? "connected" : "disconnected");
        } else {
            ret.put("connected", false);
            ret.put("ssid", "");
            ret.put("signal", 0);
            ret.put("state", "disabled");
        }
        call.resolve(ret);
    }

    @SuppressLint("MissingPermission")
    @PluginMethod
    public void scanWifi(PluginCall call) {
        WifiManager wm = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
        JSArray arr = new JSArray();
        if (wm != null) {
            if (ActivityCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                wm.startScan();
                List<ScanResult> results = wm.getScanResults();
                if (results != null) {
                    for (ScanResult sr : results) {
                        if (sr.SSID == null || sr.SSID.isEmpty()) continue;
                        JSObject obj = new JSObject();
                        obj.put("ssid", sr.SSID);
                        obj.put("signal", WifiManager.calculateSignalLevel(sr.level, 100));
                        obj.put("security", sr.capabilities != null ? sr.capabilities : "WPA2");
                        obj.put("channel", String.valueOf(sr.frequency));
                        arr.put(obj);
                    }
                }
            }
        }
        JSObject ret = new JSObject();
        ret.put("networks", arr);
        call.resolve(ret);
    }

    @PluginMethod
    public void connectWifi(PluginCall call) {
        String ssid = call.getString("ssid", "");
        String password = call.getString("password", "");
        JSObject ret = new JSObject();
        if (ssid == null || ssid.isEmpty()) {
            ret.put("ok", false);
            ret.put("message", "SSID fehlt");
            call.resolve(ret);
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            WifiNetworkSpecifier.Builder builder = new WifiNetworkSpecifier.Builder().setSsid(ssid);
            if (password != null && !password.isEmpty()) {
                builder.setWpa2Passphrase(password);
            }
            NetworkRequest req = new NetworkRequest.Builder()
                .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
                .setNetworkSpecifier(builder.build())
                .build();
            ConnectivityManager cm = (ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm != null) {
                cm.requestNetwork(req, new ConnectivityManager.NetworkCallback());
            }
            ret.put("ok", true);
            ret.put("message", "WLAN Anfrage gesendet");
        } else {
            startWifiSettings();
            ret.put("ok", true);
            ret.put("message", "WLAN Einstellungen geöffnet");
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void disconnectWifi(PluginCall call) {
        startWifiSettings();
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    private void startWifiSettings() {
        Intent intent = new Intent(Settings.ACTION_WIFI_SETTINGS);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
    }

    @SuppressLint("MissingPermission")
    @PluginMethod
    public void scanBluetooth(PluginCall call) {
        JSArray arr = new JSArray();
        BluetoothManager bm = (BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
        BluetoothAdapter adapter = bm != null ? bm.getAdapter() : BluetoothAdapter.getDefaultAdapter();
        if (adapter != null && adapter.isEnabled()) {
            boolean hasPerm = Build.VERSION.SDK_INT < Build.VERSION_CODES.S ||
                ActivityCompat.checkSelfPermission(getContext(), Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED;
            if (hasPerm) {
                Set<BluetoothDevice> bonded = adapter.getBondedDevices();
                if (bonded != null) {
                    for (BluetoothDevice d : bonded) {
                        JSObject obj = new JSObject();
                        obj.put("id", d.getAddress());
                        obj.put("name", d.getName() != null ? d.getName() : d.getAddress());
                        obj.put("connected", true);
                        obj.put("status", "Gekoppelt");
                        obj.put("source", "system");
                        arr.put(obj);
                    }
                }
            }
        }
        JSObject ret = new JSObject();
        ret.put("devices", arr);
        call.resolve(ret);
    }


    /**
     * Sucht ~6 s nach Bluetooth-LE-Geräten in der Nähe (auch nicht gekoppelte, z. B. LotusLamp/ELK-BLEDOM).
     */
    @SuppressLint("MissingPermission")
    @PluginMethod
    public void scanBleDevices(PluginCall call) {
        BluetoothManager bm = (BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
        BluetoothAdapter adapter = bm != null ? bm.getAdapter() : BluetoothAdapter.getDefaultAdapter();
        if (adapter == null || !adapter.isEnabled()) {
            call.reject("Bluetooth ist aus");
            return;
        }
        String[] needed = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
            ? new String[] { Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT }
            : new String[] { Manifest.permission.ACCESS_FINE_LOCATION };
        for (String perm : needed) {
            if (ActivityCompat.checkSelfPermission(getContext(), perm) != PackageManager.PERMISSION_GRANTED) {
                if (getActivity() != null) ActivityCompat.requestPermissions(getActivity(), needed, 4711);
                call.reject("Bitte „Geräte in der Nähe“ erlauben und dann nochmal suchen");
                return;
            }
        }
        final android.bluetooth.le.BluetoothLeScanner scanner = adapter.getBluetoothLeScanner();
        if (scanner == null) {
            call.reject("Bluetooth-LE-Suche nicht verfügbar");
            return;
        }
        final java.util.LinkedHashMap<String, JSObject> found = new java.util.LinkedHashMap<>();
        final android.bluetooth.le.ScanCallback cb = new android.bluetooth.le.ScanCallback() {
            @Override
            public void onScanResult(int callbackType, android.bluetooth.le.ScanResult result) {
                BluetoothDevice d = result.getDevice();
                String name = d.getName();
                if (name == null && result.getScanRecord() != null) name = result.getScanRecord().getDeviceName();
                JSObject obj = new JSObject();
                obj.put("id", d.getAddress());
                obj.put("name", name != null ? name : "");
                obj.put("rssi", result.getRssi());
                synchronized (found) {
                    found.put(d.getAddress(), obj);
                }
            }
        };
        android.bluetooth.le.ScanSettings settings = new android.bluetooth.le.ScanSettings.Builder()
            .setScanMode(android.bluetooth.le.ScanSettings.SCAN_MODE_LOW_LATENCY)
            .build();
        try {
            scanner.startScan(null, settings, cb);
        } catch (Exception e) {
            call.reject(e.getMessage() != null ? e.getMessage() : "Suche fehlgeschlagen");
            return;
        }
        int ms = call.getInt("durationMs", 6000);
        new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> {
            try {
                scanner.stopScan(cb);
            } catch (Exception ignored) {}
            JSArray arr = new JSArray();
            synchronized (found) {
                for (JSObject o : found.values()) arr.put(o);
            }
            JSObject ret = new JSObject();
            ret.put("devices", arr);
            call.resolve(ret);
        }, ms);
    }

    @PluginMethod
    public void openBluetoothSettings(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_BLUETOOTH_SETTINGS);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    /**
     * Schreibt Bytes (payloadHex, z. B. "01") in eine Characteristic.
     * Früher wurde sofort "ok" gemeldet, noch bevor überhaupt verbunden war, Text statt Bytes geschickt
     * und direkt wieder getrennt. Jetzt: verbinden → Services suchen → schreiben → auf Bestätigung warten → erst dann antworten.
     */
    @SuppressLint("MissingPermission")
    @PluginMethod
    public void writeBleCharacteristic(PluginCall call) {
        final String deviceId = call.getString("deviceId", "");
        final String serviceUuid = call.getString("serviceUuid", "");
        final String charUuid = call.getString("characteristicUuid", "");
        final String payloadHex = call.getString("payloadHex", "");

        BluetoothManager bm = (BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
        BluetoothAdapter adapter = bm != null ? bm.getAdapter() : BluetoothAdapter.getDefaultAdapter();
        if (adapter == null || !adapter.isEnabled()) {
            resolveBle(call, false, "Bluetooth ist aus oder nicht vorhanden");
            return;
        }
        if (deviceId == null || deviceId.isEmpty() || serviceUuid == null || serviceUuid.isEmpty() || charUuid == null || charUuid.isEmpty()) {
            resolveBle(call, false, "Gerät, Service oder Characteristic fehlt");
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
            && ActivityCompat.checkSelfPermission(getContext(), Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED) {
            resolveBle(call, false, "Berechtigung „Geräte in der Nähe“ fehlt (Android-Einstellungen → Apps → Nido)");
            return;
        }

        final byte[] payload;
        final UUID serviceId;
        final UUID charId;
        try {
            payload = hexToBytes(payloadHex);
        } catch (IllegalArgumentException e) {
            resolveBle(call, false, "Ungültige Bytes: " + payloadHex);
            return;
        }
        try {
            serviceId = UUID.fromString(serviceUuid);
            charId = UUID.fromString(charUuid);
        } catch (IllegalArgumentException e) {
            resolveBle(call, false, "Ungültige Service- oder Characteristic-UUID");
            return;
        }

        final java.util.concurrent.atomic.AtomicBoolean done = new java.util.concurrent.atomic.AtomicBoolean(false);
        final android.os.Handler handler = new android.os.Handler(android.os.Looper.getMainLooper());
        final BluetoothGatt[] gattRef = new BluetoothGatt[1];

        // Einmalig antworten und die Verbindung sauber schließen
        final BleFinish finish = (ok, message) -> {
            if (!done.compareAndSet(false, true)) return;
            handler.removeCallbacksAndMessages(null);
            BluetoothGatt g = gattRef[0];
            if (g != null) {
                try {
                    g.disconnect();
                    g.close();
                } catch (Exception ignored) {}
            }
            resolveBle(call, ok, message);
        };

        handler.postDelayed(() -> finish.accept(false, "Gerät antwortet nicht (Zeitüberschreitung)"), 15000);

        try {
            BluetoothDevice device = adapter.getRemoteDevice(deviceId.toUpperCase());
            gattRef[0] = device.connectGatt(getContext(), false, new BluetoothGattCallback() {
                @Override
                public void onConnectionStateChange(BluetoothGatt gatt, int status, int newState) {
                    if (newState == BluetoothProfile.STATE_CONNECTED) {
                        gatt.discoverServices();
                    } else if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                        finish.accept(false, "Verbindung getrennt (Status " + status + ")");
                    }
                }

                @Override
                public void onServicesDiscovered(BluetoothGatt gatt, int status) {
                    BluetoothGattService svc = gatt.getService(serviceId);
                    if (svc == null) {
                        finish.accept(false, "Service " + serviceUuid + " nicht gefunden");
                        return;
                    }
                    BluetoothGattCharacteristic ch = svc.getCharacteristic(charId);
                    if (ch == null) {
                        finish.accept(false, "Characteristic " + charUuid + " nicht gefunden");
                        return;
                    }
                    int props = ch.getProperties();
                    boolean noResponseOnly = (props & BluetoothGattCharacteristic.PROPERTY_WRITE) == 0
                        && (props & BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE) != 0;
                    // No-Name-Lampen (LotusLamp/ELK) können oft nur „ohne Bestätigung“
                    ch.setWriteType(noResponseOnly ? BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE : BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT);
                    ch.setValue(payload);
                    if (!gatt.writeCharacteristic(ch)) {
                        finish.accept(false, "Schreiben wurde vom System abgelehnt");
                    }
                }

                @Override
                public void onCharacteristicWrite(BluetoothGatt gatt, BluetoothGattCharacteristic characteristic, int status) {
                    if (status == BluetoothGatt.GATT_SUCCESS) {
                        finish.accept(true, null);
                    } else {
                        finish.accept(false, "Gerät hat den Befehl abgelehnt (GATT-Status " + status + ")");
                    }
                }
            }, BluetoothDevice.TRANSPORT_LE);
            if (gattRef[0] == null) finish.accept(false, "Verbindung konnte nicht gestartet werden");
        } catch (Exception e) {
            finish.accept(false, e.getMessage() != null ? e.getMessage() : "Bluetooth-Fehler");
        }
    }

    // Eigenes Interface statt java.util.function.BiConsumer (das gibt es erst ab Android 7, minSdk ist 23)
    private interface BleFinish {
        void accept(boolean ok, String message);
    }

    private void resolveBle(PluginCall call, boolean ok, String message) {
        JSObject ret = new JSObject();
        ret.put("ok", ok);
        if (message != null) ret.put("message", message);
        call.resolve(ret);
    }

    private static byte[] hexToBytes(String hex) {
        String clean = hex == null ? "" : hex.replaceAll("[\\s:]", "");
        if (clean.isEmpty() || clean.length() % 2 != 0) throw new IllegalArgumentException("hex");
        byte[] out = new byte[clean.length() / 2];
        for (int i = 0; i < out.length; i++) {
            out[i] = (byte) Integer.parseInt(clean.substring(i * 2, i * 2 + 2), 16);
        }
        return out;
    }

    @PluginMethod
    public void setOsEnabled(PluginCall call) {
        boolean enabled = call.getBoolean("enabled", true);
        PackageManager pm = getContext().getPackageManager();
        ComponentName cn = new ComponentName(getContext(), MainActivity.class);
        pm.setComponentEnabledSetting(
            cn,
            enabled ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
            PackageManager.DONT_KILL_APP
        );
        if (!enabled) {
            Intent home = new Intent(Intent.ACTION_MAIN);
            home.addCategory(Intent.CATEGORY_HOME);
            home.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(home);
        }
        JSObject ret = new JSObject();
        ret.put("ok", true);
        ret.put("enabled", enabled);
        call.resolve(ret);
    }

    @PluginMethod
    public void openHomeSettings(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_HOME_SETTINGS);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void uninstallApp(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_DELETE);
        intent.setData(Uri.parse("package:" + getContext().getPackageName()));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void getOsStatus(PluginCall call) {
        PackageManager pm = getContext().getPackageManager();
        ComponentName cn = new ComponentName(getContext(), MainActivity.class);
        int state = pm.getComponentEnabledSetting(cn);
        boolean osEnabled = state != PackageManager.COMPONENT_ENABLED_STATE_DISABLED;

        Intent homeIntent = new Intent(Intent.ACTION_MAIN);
        homeIntent.addCategory(Intent.CATEGORY_HOME);
        ResolveInfo resolveInfo = pm.resolveActivity(homeIntent, PackageManager.MATCH_DEFAULT_ONLY);
        boolean isDefaultHome = resolveInfo != null
            && resolveInfo.activityInfo != null
            && getContext().getPackageName().equals(resolveInfo.activityInfo.packageName);

        JSObject ret = new JSObject();
        ret.put("osEnabled", osEnabled);
        ret.put("isDefaultHome", isDefaultHome);
        ret.put("manufacturer", Build.MANUFACTURER);
        ret.put("model", Build.MODEL);
        call.resolve(ret);
    }
}
