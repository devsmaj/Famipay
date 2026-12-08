package com.famipay.app;

import com.getcapacitor.BridgeActivity;
import android.content.Intent;
import android.os.Bundle;

public class MainActivity extends BridgeActivity {
    DeviceLockController deviceLock;
    private TrustedWebChromeClient trustedChrome;
    private boolean pickerPause;

    @Override public void onCreate(Bundle savedInstanceState) {
        registerPlugin(FamipayDeviceLockPlugin.class);
        registerPlugin(FamipayRuntimePlugin.class);
        registerPlugin(FamipayContactsPlugin.class);
        registerPlugin(FamipayIconManagerPlugin.class);
        super.onCreate(savedInstanceState);
        trustedChrome = new TrustedWebChromeClient(getBridge());
        getBridge().getWebView().setWebChromeClient(trustedChrome);
        deviceLock = new DeviceLockController(this);
        deviceLock.start();
        applyStatusBarAppearance();
    }

    @Override public void onPause() {
        pickerPause = trustedChrome != null && trustedChrome.isChoosingFile();
        if (deviceLock != null && !pickerPause) deviceLock.pause();
        super.onPause();
    }

    @Override public void onResume() {
        super.onResume();
        android.app.KeyguardManager keyguard = (android.app.KeyguardManager) getSystemService(KEYGUARD_SERVICE);
        if (deviceLock != null) {
            if (pickerPause && keyguard != null && keyguard.isDeviceLocked()) deviceLock.pause();
            deviceLock.resume();
        }
        pickerPause = false;
        applyStatusBarAppearance();
    }

    @Override public void onUserLeaveHint() {
        super.onUserLeaveHint();
        if (deviceLock != null && (trustedChrome == null || !trustedChrome.isChoosingFile())) deviceLock.pause();
    }

    private void applyStatusBarAppearance() {
        android.view.Window window = getWindow();
        window.clearFlags(android.view.WindowManager.LayoutParams.FLAG_FULLSCREEN
                | android.view.WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS);
        window.addFlags(android.view.WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        window.setStatusBarColor(android.graphics.Color.rgb(246,246,246));
        androidx.core.view.WindowInsetsControllerCompat controller =
                androidx.core.view.WindowCompat.getInsetsController(window, window.getDecorView());
        controller.show(androidx.core.view.WindowInsetsCompat.Type.statusBars());
        controller.setAppearanceLightStatusBars(true);
    }

    @Override public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) applyStatusBarAppearance();
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
    }

    @Override public void onActivityResult(int requestCode, int resultCode, android.content.Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (deviceLock != null) deviceLock.onActivityResult(requestCode, resultCode);
    }
}
