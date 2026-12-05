package com.famipay.app;

import com.getcapacitor.BridgeActivity;
import android.content.Intent;
import android.os.Bundle;

public class MainActivity extends BridgeActivity {
    DeviceLockController deviceLock;

    @Override public void onCreate(Bundle savedInstanceState) {
        registerPlugin(FamipayDeviceLockPlugin.class);
        registerPlugin(FamipayRuntimePlugin.class);
        registerPlugin(FamipayContactsPlugin.class);
        super.onCreate(savedInstanceState);
        getBridge().getWebView().setWebChromeClient(new TrustedWebChromeClient(getBridge()));
        deviceLock = new DeviceLockController(this);
        deviceLock.start();
    }

    @Override public void onPause() {
        if (deviceLock != null) deviceLock.pause();
        super.onPause();
    }

    @Override public void onResume() {
        super.onResume();
        if (deviceLock != null) deviceLock.resume();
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
