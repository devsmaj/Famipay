package com.famipay.app;

import android.app.KeyguardManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.text.TextUtils;
import java.util.Locale;
import android.graphics.Color;
import android.os.Build;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;

/** Native privacy lock for an already authenticated session. No PIN or biometrics enter JavaScript. */
final class DeviceLockController {
    private static final int DEVICE_CREDENTIAL_REQUEST = 204;
    private final MainActivity activity;
    private final SharedPreferences preferences;
    private final LinearLayout cover;
    private final TextView message;
    private final Button unlock;
    private final Button pinUnlock;
    private boolean locked, authenticating;
    private PluginCall credentialCall;
    private boolean credentialEnable;
    private int credentialDelay;
    private long backgroundAt = -1;
    private BiometricPrompt prompt;

    DeviceLockController(MainActivity activity) {
        this.activity = activity;
        preferences = activity.getSharedPreferences("famipay_device_lock", Context.MODE_PRIVATE);
        cover = new LinearLayout(activity);
        cover.setOrientation(LinearLayout.VERTICAL);
        cover.setGravity(Gravity.BOTTOM);
        cover.setPadding(dp(22), dp(30), dp(22), dp(24));
        cover.setBackgroundColor(Color.WHITE);
        cover.setClickable(true);
        cover.setFocusableInTouchMode(true);
        View brand = new View(activity) {
            @Override protected void onDraw(android.graphics.Canvas canvas) {
                super.onDraw(canvas);
                canvas.save(); canvas.scale(getWidth()/60f,getHeight()/64f);
                android.graphics.Paint paint = new android.graphics.Paint(3);
                paint.setShader(new android.graphics.LinearGradient(0,0,60,64,new int[]{0xff26c456,0xff007139,0xff004c36},new float[]{0f,.6f,1f},android.graphics.Shader.TileMode.CLAMP));
                canvas.drawPath(androidx.core.graphics.PathParser.createPathFromPathData("M10 40C12 26 16 19 28 17L51 13C49 22 46 25 39 26L27 28C18 29 13 33 10 40ZM10 52C11 39 16 31 28 30L45 28C44 35 41 38 35 38H26C18 38 13 43 10 52Z"),paint);
                paint.setShader(new android.graphics.LinearGradient(0,0,60,64,0xff9bff9d,0xff1acb56,android.graphics.Shader.TileMode.CLAMP));
                canvas.drawPath(androidx.core.graphics.PathParser.createPathFromPathData("M11 52C14 44 19 40 27 40H35C32 48 27 52 20 52Z"),paint);
                canvas.restore();
            }
        };
        brand.setContentDescription("FAMIPAY");
        LinearLayout brandRow = new LinearLayout(activity);
        brandRow.setGravity(Gravity.CENTER_VERTICAL);
        brandRow.addView(brand,new LinearLayout.LayoutParams(dp(46),dp(46)));
        TextView wordmark = new TextView(activity);
        wordmark.setText("amipay.");
        wordmark.setTextSize(26);
        wordmark.setTextColor(0xff007c49);
        wordmark.setTypeface(null,android.graphics.Typeface.BOLD);
        brandRow.addView(wordmark,new LinearLayout.LayoutParams(-2,-2));
        cover.addView(brandRow,new LinearLayout.LayoutParams(-1,-2));
        View spacer = new View(activity);
        cover.addView(spacer,new LinearLayout.LayoutParams(-1,0,1));
        message = new TextView(activity);
        message.setTextSize(28); message.setTextColor(Color.rgb(23,27,25));
        message.setTypeface(null,android.graphics.Typeface.BOLD);
        message.setPadding(0,0,0,dp(20));
        cover.addView(message,new LinearLayout.LayoutParams(-1,-2));
        LinearLayout fingerprintCard = new LinearLayout(activity);
        fingerprintCard.setOrientation(LinearLayout.VERTICAL);
        fingerprintCard.setGravity(Gravity.CENTER);
        fingerprintCard.setPadding(dp(16),dp(22),dp(16),dp(22));
        fingerprintCard.setBackground(round(0xfff7f7f7,22));
        unlock = new Button(activity);
        unlock.setAllCaps(false); unlock.setTextSize(21);
        unlock.setTextColor(Color.rgb(23,27,25)); unlock.setBackgroundColor(Color.TRANSPARENT);
        fingerprintCard.addView(unlock,new LinearLayout.LayoutParams(-1,-2));
        View fingerprint = new View(activity) {
            @Override protected void onDraw(android.graphics.Canvas canvas) {
                super.onDraw(canvas);
                canvas.save(); canvas.translate(getWidth()*.34f,getHeight()*.34f); canvas.scale(getWidth()*.32f/24f,getHeight()*.32f/24f);
                android.graphics.Paint p = new android.graphics.Paint(3);
                p.setColor(Color.rgb(0,134,95)); p.setStyle(android.graphics.Paint.Style.STROKE);
                p.setStrokeWidth(2); p.setStrokeCap(android.graphics.Paint.Cap.ROUND);
                p.setStrokeJoin(android.graphics.Paint.Join.ROUND);
                canvas.drawPath(androidx.core.graphics.PathParser.createPathFromPathData("M2 12a10 10 0 0 1 18-6 M22 10c.5 2 .5 4 0 6 M2 16h.01 M6 20c1-3 1-6 1-10 M10 7a6 6 0 0 1 9 7 M11 16v-4a2 2 0 0 1 2-2 M15 13c0 4-.3 7-1 9 M10 20l-.5 2 M19 18l-.5 3"),p);
                canvas.restore();
            }
        };
        fingerprint.setBackground(round(Color.rgb(223,240,232),18));
        fingerprintCard.addView(fingerprint,new LinearLayout.LayoutParams(dp(100),dp(100)));
        View.OnClickListener scan = view -> {
            if (biometricAvailable()) authenticate(null,false,0);
            else requestPinFallback();
        };
        unlock.setOnClickListener(scan); fingerprint.setOnClickListener(scan); fingerprintCard.setOnClickListener(scan);
        cover.addView(fingerprintCard,new LinearLayout.LayoutParams(-1,-2));
        pinUnlock = new Button(activity);
        pinUnlock.setAllCaps(false); pinUnlock.setTextSize(16);
        pinUnlock.setTextColor(Color.rgb(0,123,85));
        pinUnlock.setBackground(round(Color.rgb(224,241,232),12));
        pinUnlock.setOnClickListener(view -> { if (!authenticating && locked) requestPinFallback(); });
        LinearLayout.LayoutParams pinParams = new LinearLayout.LayoutParams(-1,dp(56));
        pinParams.topMargin=dp(18); cover.addView(pinUnlock,pinParams);
        TextView footer = new TextView(activity);
        footer.setText("FAMIPAY"); footer.setGravity(Gravity.CENTER); footer.setTextColor(Color.GRAY);
        footer.setPadding(0,dp(24),0,0); cover.addView(footer,new LinearLayout.LayoutParams(-1,-2));
    }
    private int dp(int value) { return Math.round(value*activity.getResources().getDisplayMetrics().density); }
    private android.graphics.drawable.GradientDrawable round(int color,int radius) {
        android.graphics.drawable.GradientDrawable shape = new android.graphics.drawable.GradientDrawable();
        shape.setColor(color); shape.setCornerRadius(dp(radius)); return shape;
    }
    private String localized(String en,String fr,String ar) {
        String lang=preferences.getString("language",systemLanguage());
        return lang.startsWith("fr")?fr:lang.startsWith("ar")?ar:en;
    }
    private String welcome() { return localized("Welcome Back,","Bon retour,","مرحباً بعودتك،"); }
    private String paymentPinLabel() { return localized("Use Payment PIN Instead","Utiliser le code PIN de paiement","استخدام رمز PIN للدفع"); }

    private boolean enabled() { return preferences.getBoolean("enabled", false); }
    private String systemLanguage() {
        Locale locale = Build.VERSION.SDK_INT >= 24
            ? activity.getResources().getConfiguration().getLocales().get(0)
            : Locale.getDefault();
        String language = locale.getLanguage();
        return "fr".equals(language) ? "fr-TD" : "ar".equals(language) ? "ar-TD" : "en";
    }
    String text(int id) {
        Configuration configuration = new Configuration(activity.getResources().getConfiguration());
        configuration.setLocale(Locale.forLanguageTag(preferences.getString("language", systemLanguage())));
        return activity.createConfigurationContext(configuration).getString(id);
    }
    void setLanguage(String language) {
        preferences.edit().putString("language", language).apply();
        message.setText(welcome());
        unlock.setText(localized("Fingerprint Unlock","Déverrouillage par empreinte","فتح ببصمة الإصبع"));
        pinUnlock.setText(paymentPinLabel());
        cover.setLayoutDirection(TextUtils.getLayoutDirectionFromLocale(Locale.forLanguageTag(language)));
    }
    private int minutes() { return preferences.getInt("minutes", 0); }
    private boolean biometricAvailable() {
        int authenticators = Build.VERSION.SDK_INT >= 30 ? BiometricManager.Authenticators.BIOMETRIC_STRONG : BiometricManager.Authenticators.BIOMETRIC_WEAK;
        return BiometricManager.from(activity).canAuthenticate(authenticators) == BiometricManager.BIOMETRIC_SUCCESS;
    }
    private void requestPinFallback() {
        authenticating = false;
        cover.setVisibility(View.VISIBLE);
        cover.bringToFront();
        activity.getBridge().getWebView().setVisibility(View.INVISIBLE);
        activity.getBridge().getWebView().setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        message.setText(localized("Opening payment PIN…","Ouverture du code PIN…","جارٍ فتح رمز الدفع…"));
        activity.getBridge().getWebView().evaluateJavascript("(function(){var n=0;function show(){if(window.FaminaAppLock&&window.FaminaAppLock.show&&window.FaminaAppLock.show()!==false)return;if(++n<80)setTimeout(show,250);}if(!window.FaminaAppLock){var s=document.createElement('script');s.src='assets/js/famipay-app-lock.js';document.head.append(s);}show();})()", null);
        cover.postDelayed(() -> { if (locked && cover.getVisibility()==View.VISIBLE) message.setText(localized("PIN screen unavailable. Tap to retry.","Code PIN indisponible. Réessayez.","رمز الدفع غير متاح. حاول مجدداً.")); },21000);
    }
    void pinFallbackReady() {
        if (locked) hideCover();
    }
    void disableOnSignOut() {
        preferences.edit().putBoolean("enabled", false).commit();
        locked = false;
        authenticating = false;
        backgroundAt = -1;
        updateWindow();
        hideCover();
    }
    void enableDefault() {
        if (!preferences.contains("enabled")) preferences.edit().putBoolean("enabled", true).putInt("minutes", 0).commit();
        updateWindow();
    }
    void completePinUnlock() {
        if (!locked) throw new IllegalStateException("FAMIPAY is not locked.");
        locked = false;
        authenticating = false;
        backgroundAt = -1;
        hideCover();
        notifyUnlocked();
    }
    private boolean available() {
        KeyguardManager manager = (KeyguardManager)activity.getSystemService(Context.KEYGUARD_SERVICE);
        return manager != null && manager.isDeviceSecure();
    }
    JSObject status() {
        return new JSObject().put("enabled", enabled()).put("minutes", minutes()).put("available", available());
    }
    void start() {
        activity.addContentView(cover, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        cover.setVisibility(View.GONE);
        setLanguage(preferences.getString("language", systemLanguage()));
        updateWindow();
        if (enabled()) { locked = true; showCover(); }
    }
    private void updateWindow() {
        // Screenshots are permitted independently of the app-lock preference.
        activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }
    private void showCover() {
        cover.setVisibility(View.VISIBLE); cover.bringToFront(); cover.requestFocus();
        message.setText(welcome());
        String nameScript = "(function(){var u=window.Famina?.user;return String(u?.first_name||u?.full_name||u?.user_metadata?.full_name||'').trim().split(/\\s+/)[0];})()";
        activity.getBridge().getWebView().evaluateJavascript(nameScript, value -> {
            try {
                Object name = new org.json.JSONTokener(value).nextValue();
                if (name instanceof String && !((String) name).isEmpty()
                        && cover.getVisibility() == View.VISIBLE) {
                    message.setText(welcome() + "\n" + name);
                }
            } catch (Exception ignored) {
                // The optional greeting must never prevent the lock screen from appearing.
            }
        });
        activity.getBridge().getWebView().setVisibility(View.INVISIBLE);
        activity.getBridge().getWebView().setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
    }
    private void notifyUnlocked() {
        activity.getBridge().getWebView().evaluateJavascript("window.dispatchEvent(new Event('famipay:native-unlocked'))", null);
    }
    private void hideCover() {
        cover.setVisibility(View.GONE);
        activity.getBridge().getWebView().setVisibility(View.VISIBLE);
        activity.getBridge().getWebView().setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_AUTO);
    }
    void pause() {
        if (enabled()) {
            backgroundAt = SystemClock.elapsedRealtime();
            showCover();
        }
    }
    void resume() {
        if (!enabled() || authenticating) return;
        locked = AppLockPolicy.requiresUnlock(locked, backgroundAt, SystemClock.elapsedRealtime(), minutes());
        backgroundAt = -1;
        if (locked) { showCover(); }
        else hideCover();
    }
    void configure(boolean enable, int delay, PluginCall call) {
        if (locked || authenticating) { call.reject(text(R.string.fp_lock_first)); return; }
        if (!available()) { call.reject(text(R.string.fp_lock_setup)); return; }
        authenticate(call, enable, delay);
    }
    private void authenticate(PluginCall call, boolean enable, int delay) {
        if (authenticating) return;
        if (call == null && !biometricAvailable()) { requestPinFallback(); return; }
        if (!available()) {
            message.setText(text(R.string.fp_lock_setup));
            return;
        }
        authenticating = true;
        int biometric = Build.VERSION.SDK_INT >= 30 ? BiometricManager.Authenticators.BIOMETRIC_STRONG : BiometricManager.Authenticators.BIOMETRIC_WEAK;
        if (Build.VERSION.SDK_INT < 30 &&
            BiometricManager.from(activity).canAuthenticate(biometric) != BiometricManager.BIOMETRIC_SUCCESS) {
            startDeviceCredential(call, enable, delay);
            return;
        }
        prompt = new BiometricPrompt(activity, ContextCompat.getMainExecutor(activity), new BiometricPrompt.AuthenticationCallback() {
            @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                completeAuthentication(call, enable, delay);
            }
            @Override public void onAuthenticationError(int code, CharSequence error) {
                if (call == null && code == BiometricPrompt.ERROR_NEGATIVE_BUTTON) { requestPinFallback(); return; }
                if (Build.VERSION.SDK_INT < 30 && code == BiometricPrompt.ERROR_NEGATIVE_BUTTON) {
                    startDeviceCredential(call, enable, delay);
                    return;
                }
                authenticating = false;
                if (enabled()) locked = AppLockPolicy.requiresUnlock(locked, backgroundAt, SystemClock.elapsedRealtime(), minutes());
                if (locked) { showCover(); message.setText(error); }
                else if (activity.hasWindowFocus()) hideCover();
                if (call != null) call.reject(error.toString());
            }
        });
        try {
            BiometricPrompt.PromptInfo.Builder builder = new BiometricPrompt.PromptInfo.Builder()
                .setTitle(text(call == null ? R.string.fp_lock_title : R.string.fp_lock_confirm))
                .setSubtitle(text(R.string.fp_lock_subtitle))
                .setAllowedAuthenticators(call != null && Build.VERSION.SDK_INT >= 30
                    ? biometric | BiometricManager.Authenticators.DEVICE_CREDENTIAL
                    : biometric);
            if (call == null) builder.setNegativeButtonText(paymentPinLabel());
            else if (Build.VERSION.SDK_INT < 30) builder.setNegativeButtonText(text(R.string.fp_lock_use_device_pin));
            prompt.authenticate(builder.build());
        } catch (RuntimeException error) {
            authenticating = false;
            if (locked) { showCover(); message.setText(text(R.string.fp_lock_unavailable)); }
            if (call != null) call.reject(text(R.string.fp_lock_unavailable));
        }
    }

    private void startDeviceCredential(PluginCall call, boolean enable, int delay) {
        KeyguardManager manager = (KeyguardManager) activity.getSystemService(Context.KEYGUARD_SERVICE);
        android.content.Intent intent = manager == null ? null :
            manager.createConfirmDeviceCredentialIntent(text(R.string.fp_lock_confirm), text(R.string.fp_lock_subtitle));
        if (intent == null) {
            authenticating = false;
            if (call != null) call.reject(text(R.string.fp_lock_unavailable));
            if (locked) { showCover(); message.setText(text(R.string.fp_lock_unavailable)); }
            return;
        }
        credentialCall = call;
        credentialEnable = enable;
        credentialDelay = delay;
        try {
            activity.startActivityForResult(intent, DEVICE_CREDENTIAL_REQUEST);
        } catch (RuntimeException error) {
            authenticating = false;
            credentialCall = null;
            if (call != null) call.reject(text(R.string.fp_lock_unavailable));
        }
    }

    void onActivityResult(int requestCode, int resultCode) {
        if (requestCode != DEVICE_CREDENTIAL_REQUEST) return;
        PluginCall call = credentialCall;
        boolean enable = credentialEnable;
        int delay = credentialDelay;
        credentialCall = null;
        if (resultCode == android.app.Activity.RESULT_OK) {
            completeAuthentication(call, enable, delay);
        } else {
            authenticating = false;
            if (enabled()) locked = true;
            if (locked) showCover();
            if (call != null) call.reject(text(R.string.fp_lock_cancelled));
        }
    }

    private void completeAuthentication(PluginCall call, boolean enable, int delay) {
        authenticating = false;
        if (call != null) {
            if (!preferences.edit().putBoolean("enabled", enable).putInt("minutes", delay).commit()) {
                call.reject(text(R.string.fp_lock_save_failed));
                return;
            }
            updateWindow();
        }
        locked = false;
        backgroundAt = -1;
        hideCover();
        if (call != null) call.resolve(status());
        else notifyUnlocked();
    }
}
