package io.nidohome.control;

import android.content.Context;
import android.content.SharedPreferences;
import androidx.security.crypto.EncryptedSharedPreferences;
import androidx.security.crypto.MasterKey;

/** Einstellungen der Foto-Sicherung. Der Zugangsschlüssel liegt verschlüsselt, der Schlüssel dafür im Android Keystore. */
final class SyncStore {
    private SyncStore() {}

    static SharedPreferences open(Context context) {
        try {
            MasterKey key = new MasterKey.Builder(context).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build();
            return EncryptedSharedPreferences.create(
                context, "nido-sync", key,
                EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
            );
        } catch (Exception e) {
            throw new IllegalStateException("Sicherer Speicher nicht verfügbar", e);
        }
    }
}
