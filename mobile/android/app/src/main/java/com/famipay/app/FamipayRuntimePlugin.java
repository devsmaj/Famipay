package com.famipay.app;

import android.Manifest;
import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import androidx.activity.result.ActivityResult;
import java.nio.ByteBuffer;
import java.security.KeyStore;
import java.util.Locale;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import android.content.Intent;

@CapacitorPlugin(
    name = "FamipayRuntime",
    permissions = {
        @Permission(alias = "camera", strings = { Manifest.permission.CAMERA }),
        @Permission(alias = "location", strings = { Manifest.permission.ACCESS_COARSE_LOCATION }),
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
    }
)
public class FamipayRuntimePlugin extends Plugin {
    private static final String STORE = "famipay_keystore_auth";
    private static final String KEY_ALIAS = "famipay.supabase.session.v1";
    private static final int CREDENTIAL_REQUEST = 201;

    @PluginMethod
    public void getSystemLanguage(PluginCall call) {
        Locale locale = android.os.Build.VERSION.SDK_INT >= 24
            ? getContext().getResources().getConfiguration().getLocales().get(0)
            : Locale.getDefault();
        String language = locale.getLanguage();
        String supported = "fr".equals(language) ? "fr-TD" : "ar".equals(language) ? "ar-TD" : "en";
        call.resolve(new JSObject().put("language", supported));
    }

    @PluginMethod
    public void requestLocation(PluginCall call) {
        requestPermissionForAlias("location", call, "locationPermissionResult");
    }

    @PermissionCallback
    private void locationPermissionResult(PluginCall call) {
        resolvePermissionState(call, "location");
    }

    @PluginMethod
    public void requestNotifications(PluginCall call) {
        if (android.os.Build.VERSION.SDK_INT < 33) {
            call.resolve(new JSObject().put("granted", true));
            return;
        }
        requestPermissionForAlias("notifications", call, "notificationPermissionResult");
    }

    @PermissionCallback
    private void notificationPermissionResult(PluginCall call) {
        resolvePermissionState(call, "notifications");
    }

    @PluginMethod
    public void scanQr(PluginCall call) {
        String source = call.getString("source", "camera");
        if (!"camera".equals(source) && !"photo".equals(source)) {
            call.reject("Choose camera or photo.");
            return;
        }
        if ("photo".equals(source)) {
            launchScanner(call, source);
            return;
        }
        requestPermissionForAlias("camera", call, "cameraPermissionResult");
    }

    @PermissionCallback
    private void cameraPermissionResult(PluginCall call) {
        if (getPermissionState("camera") == com.getcapacitor.PermissionState.GRANTED) launchScanner(call, "camera");
        else call.reject("Camera permission is required to scan QR codes.");
    }

    private void resolvePermissionState(PluginCall call, String alias) {
        boolean granted = getPermissionState(alias).equals(com.getcapacitor.PermissionState.GRANTED);
        call.resolve(new JSObject().put("granted", granted));
    }

    private void launchScanner(PluginCall call, String source) {
        Intent intent = new Intent(getContext(), QrScannerActivity.class);
        intent.putExtra("source", source);
        startActivityForResult(call, intent, "qrScanResult");
    }

    @ActivityCallback
    private void qrScanResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != android.app.Activity.RESULT_OK || result.getData() == null) {
            call.reject("QR scan cancelled.");
            return;
        }
        String value = result.getData().getStringExtra("qrValue");
        if (value == null || value.isEmpty()) call.reject("No QR code was found.");
        else call.resolve(new JSObject().put("value", value));
    }

    @PluginMethod
    public void getItem(PluginCall call) {
        String key = validStorageKey(call);
        if (key == null) return;
        String stored = getContext().getSharedPreferences(STORE, Context.MODE_PRIVATE).getString(key, null);
        if (stored == null) {
            call.resolve(new JSObject());
            return;
        }
        try {
            byte[] packed = Base64.decode(stored, Base64.NO_WRAP);
            ByteBuffer data = ByteBuffer.wrap(packed);
            byte[] iv = new byte[data.getInt()];
            data.get(iv);
            byte[] ciphertext = new byte[data.remaining()];
            data.get(ciphertext);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, secretKey(), new GCMParameterSpec(128, iv));
            call.resolve(new JSObject().put("value", new String(cipher.doFinal(ciphertext), java.nio.charset.StandardCharsets.UTF_8)));
        } catch (Exception error) {
            call.reject("Secure session storage could not be decrypted.", error);
        }
    }

    @PluginMethod
    public void setItem(PluginCall call) {
        String key = validStorageKey(call);
        String value = call.getString("value");
        if (key == null) return;
        if (value == null || value.length() > 65536) {
            call.reject("Invalid session value.");
            return;
        }
        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, secretKey());
            byte[] iv = cipher.getIV();
            byte[] encrypted = cipher.doFinal(value.getBytes(java.nio.charset.StandardCharsets.UTF_8));
            ByteBuffer packed = ByteBuffer.allocate(4 + iv.length + encrypted.length);
            packed.putInt(iv.length).put(iv).put(encrypted);
            boolean saved = getContext().getSharedPreferences(STORE, Context.MODE_PRIVATE)
                .edit().putString(key, Base64.encodeToString(packed.array(), Base64.NO_WRAP)).commit();
            if (!saved) throw new IllegalStateException("Could not save encrypted session.");
            call.resolve();
        } catch (Exception error) {
            call.reject("Secure session storage could not encrypt the session.", error);
        }
    }

    @PluginMethod
    public void removeItem(PluginCall call) {
        String key = validStorageKey(call);
        if (key == null) return;
        boolean removed = getContext().getSharedPreferences(STORE, Context.MODE_PRIVATE)
            .edit().remove(key).commit();
        if (!removed) call.reject("Secure session storage could not clear the session.");
        else call.resolve();
    }

    private String validStorageKey(PluginCall call) {
        String key = call.getString("key");
        if (key == null || !key.matches("sb-[a-z0-9-]+-auth-token")) {
            call.reject("Unsupported secure storage key.");
            return null;
        }
        return key;
    }

    private SecretKey secretKey() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        java.security.Key existing = store.getKey(KEY_ALIAS, null);
        if (existing instanceof SecretKey) return (SecretKey) existing;
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
        ).setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setRandomizedEncryptionRequired(true)
            .build());
        return generator.generateKey();
    }
}
