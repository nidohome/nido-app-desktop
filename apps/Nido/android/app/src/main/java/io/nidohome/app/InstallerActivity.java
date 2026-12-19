package io.nidohome.app;

import android.app.Activity;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Settings;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

public class InstallerActivity extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(Color.parseColor("#04060E"));
        root.setPadding(64, 64, 64, 64);

        TextView title = new TextView(this);
        title.setText("Nido Installer");
        title.setTextColor(Color.WHITE);
        title.setTextSize(24f);
        title.setGravity(Gravity.CENTER);
        root.addView(title);

        TextView subtitle = new TextView(this);
        subtitle.setText("Tablet-OS aktivieren, Standard-Launcher setzen oder entfernen");
        subtitle.setTextColor(Color.parseColor("#94A3B8"));
        subtitle.setTextSize(14f);
        subtitle.setGravity(Gravity.CENTER);
        subtitle.setPadding(0, 16, 0, 48);
        root.addView(subtitle);

        Button activateBtn = buildButton("Nido aktivieren & starten", "#0284C7");
        activateBtn.setOnClickListener(v -> {
            setMainOsEnabled(true);
            Intent launch = new Intent(this, MainActivity.class);
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(launch);
        });
        root.addView(activateBtn);

        Button homeBtn = buildButton("Als Standard-OS (Home) festlegen", "#1E293B");
        homeBtn.setOnClickListener(v -> {
            setMainOsEnabled(true);
            startActivity(new Intent(Settings.ACTION_HOME_SETTINGS));
        });
        root.addView(homeBtn);

        Button disableBtn = buildButton("Nido deaktivieren (Installer behalten)", "#92400E");
        disableBtn.setOnClickListener(v -> {
            setMainOsEnabled(false);
            Intent home = new Intent(Intent.ACTION_MAIN);
            home.addCategory(Intent.CATEGORY_HOME);
            home.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(home);
        });
        root.addView(disableBtn);

        // Feste Sperre (Geräte-Eigentümer) lässt sich nur aus der App selbst wieder abgeben
        android.app.admin.DevicePolicyManager dpm = (android.app.admin.DevicePolicyManager) getSystemService(DEVICE_POLICY_SERVICE);
        if (dpm != null && dpm.isDeviceOwnerApp(getPackageName())) {
            Button releaseBtn = buildButton("Feste Sperre des Tablets aufheben", "#1E293B");
            releaseBtn.setOnClickListener(v -> {
                dpm.clearDeviceOwnerApp(getPackageName());
                releaseBtn.setEnabled(false);
                releaseBtn.setText("Feste Sperre ist aufgehoben");
            });
            root.addView(releaseBtn);
        }

        Button uninstallBtn = buildButton("Komplett deinstallieren", "#991B1B");
        uninstallBtn.setOnClickListener(v -> {
            Intent del = new Intent(Intent.ACTION_DELETE);
            del.setData(Uri.parse("package:" + getPackageName()));
            startActivity(del);
        });
        root.addView(uninstallBtn);

        setContentView(root);
    }

    private Button buildButton(String label, String colorHex) {
        Button btn = new Button(this);
        btn.setText(label);
        btn.setTextColor(Color.WHITE);
        btn.setBackgroundColor(Color.parseColor(colorHex));
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        params.setMargins(0, 14, 0, 14);
        btn.setLayoutParams(params);
        btn.setPadding(32, 28, 32, 28);
        return btn;
    }

    private void setMainOsEnabled(boolean enabled) {
        PackageManager pm = getPackageManager();
        ComponentName cn = new ComponentName(this, MainActivity.class);
        pm.setComponentEnabledSetting(
            cn,
            enabled ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
            PackageManager.DONT_KILL_APP
        );
    }
}
