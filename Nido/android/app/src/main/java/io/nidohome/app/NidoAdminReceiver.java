package io.nidohome.app;

import android.app.admin.DeviceAdminReceiver;
import android.content.ComponentName;
import android.content.Context;

/** Nötig, damit Android die App am Wand-Tablet fest sperren darf. Verwaltet sonst nichts. */
public class NidoAdminReceiver extends DeviceAdminReceiver {
    static ComponentName component(Context context) {
        return new ComponentName(context, NidoAdminReceiver.class);
    }
}
