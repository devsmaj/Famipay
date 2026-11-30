package com.famipay.app;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "FamipayDeviceLock")
public class FamipayDeviceLockPlugin extends Plugin {
    @PluginMethod public void setLanguage(PluginCall call) {
        String language = call.getString("language");
        if (!"en".equals(language) && !"fr-TD".equals(language) && !"ar-TD".equals(language)) {
            call.reject("Unsupported language"); return;
        }
        getActivity().runOnUiThread(() -> {
            ((MainActivity)getActivity()).deviceLock.setLanguage(language);
            call.resolve();
        });
    }
    @PluginMethod public void status(PluginCall call) {
        getActivity().runOnUiThread(() -> call.resolve(((MainActivity)getActivity()).deviceLock.status()));
    }
    @PluginMethod public void completePinUnlock(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            try { ((MainActivity)getActivity()).deviceLock.completePinUnlock(); call.resolve(); }
            catch (Exception error) { call.reject(error.getMessage()); }
        });
    }
    @PluginMethod public void pinFallbackReady(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            ((MainActivity)getActivity()).deviceLock.pinFallbackReady();
            call.resolve();
        });
    }
    @PluginMethod public void disableOnSignOut(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            ((MainActivity)getActivity()).deviceLock.disableOnSignOut();
            call.resolve();
        });
    }
    @PluginMethod public void enableDefault(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            ((MainActivity)getActivity()).deviceLock.enableDefault();
            call.resolve();
        });
    }
    @PluginMethod public void configure(PluginCall call) {
        Boolean enabled = call.getBoolean("enabled");
        Integer minutes = call.getInt("minutes");
        if (enabled == null || minutes == null || !AppLockPolicy.validDelay(minutes)) {
            call.reject("Choose Immediately, After 5 minutes or After 30 minutes.");
            return;
        }
        getActivity().runOnUiThread(() -> ((MainActivity)getActivity()).deviceLock.configure(enabled, minutes, call));
    }
}
