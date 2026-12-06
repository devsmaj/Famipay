package com.famipay.app;

import android.content.Context;
import android.view.View;
import android.view.WindowManager;
import androidx.test.core.app.ActivityScenario;
import androidx.test.platform.app.InstrumentationRegistry;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import org.junit.Test;
import org.junit.runner.RunWith;
import static org.junit.Assert.*;

@RunWith(AndroidJUnit4.class)
public class AppLockSurfaceTest {
    @Test public void enabledLockHidesWebViewOnColdLaunchAndRecreation() {
        Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();
        context.getSharedPreferences("famipay_device_lock", Context.MODE_PRIVATE).edit()
            .putBoolean("enabled",true).putInt("minutes",5).commit();
        try (ActivityScenario<MainActivity> scenario = ActivityScenario.launch(MainActivity.class)) {
            scenario.onActivity(activity -> {
                assertEquals("Screenshots must remain allowed with App Lock enabled", 0, activity.getWindow().getAttributes().flags & WindowManager.LayoutParams.FLAG_SECURE);
                activity.deviceLock.enableDefault();
                assertEquals(5, activity.deviceLock.status().getInteger("minutes").intValue());
                assertEquals(View.INVISIBLE, activity.getBridge().getWebView().getVisibility());
                activity.deviceLock.pinFallbackReady();
                assertEquals(View.VISIBLE, activity.getBridge().getWebView().getVisibility());
                activity.deviceLock.pause();
                assertEquals(View.INVISIBLE, activity.getBridge().getWebView().getVisibility());
                activity.deviceLock.resume();
                assertEquals("A cold-started lock remains covered until authentication", View.INVISIBLE, activity.getBridge().getWebView().getVisibility());
                activity.deviceLock.setLanguage("fr-TD");
                assertEquals("Déverrouiller FAMIPAY", activity.deviceLock.text(com.famipay.app.R.string.fp_lock_title));
                activity.deviceLock.setLanguage("ar-TD");
                assertEquals("فتح FAMIPAY", activity.deviceLock.text(com.famipay.app.R.string.fp_lock_title));
                activity.deviceLock.setLanguage("en");
                assertEquals("Unlock FAMIPAY", activity.deviceLock.text(com.famipay.app.R.string.fp_lock_title));
            });
            scenario.recreate();
            scenario.onActivity(activity -> {
                assertEquals("Screenshots must remain allowed with App Lock enabled", 0, activity.getWindow().getAttributes().flags & WindowManager.LayoutParams.FLAG_SECURE);
                assertEquals("A recreated process must require a fresh unlock", View.INVISIBLE, activity.getBridge().getWebView().getVisibility());
                activity.deviceLock.completePinUnlock();
                assertEquals("A completed payment-PIN authorization reveals the existing WebView", View.VISIBLE, activity.getBridge().getWebView().getVisibility());
            });
        } finally {
            context.getSharedPreferences("famipay_device_lock", Context.MODE_PRIVATE).edit().clear().commit();
        }
    }
}
