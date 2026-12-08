package com.famipay.app;

import android.content.ComponentName;
import android.content.Context;
import android.content.pm.PackageManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.LinkedHashMap;
import java.util.Map;

@CapacitorPlugin(name = "FamipayIconManager")
public class FamipayIconManagerPlugin extends Plugin {
    private static final String ORIGINAL = "original";
    private static final Map<String, String> ALIASES = new LinkedHashMap<>();
    static {
        ALIASES.put("original", "IconOriginalAlias");
        ALIASES.put("christmas", "IconChristmasAlias");
        ALIASES.put("new_year", "IconNewYearAlias");
        ALIASES.put("ramadan", "IconRamadanAlias");
        ALIASES.put("eid", "IconEidAlias");
        ALIASES.put("chad_independence", "IconChadIndependenceAlias");
    }

    @PluginMethod
    public void setIcon(PluginCall call) {
        String requested = call.getString("iconKey", ORIGINAL);
        if (!ALIASES.containsKey(requested)) requested = ORIGINAL;
        final String iconKey = requested;
        getActivity().runOnUiThread(() -> {
            try {
                PackageManager manager = getContext().getPackageManager();
                manager.setComponentEnabledSetting(component(ALIASES.get(iconKey)), PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP);
                for (Map.Entry<String, String> entry : ALIASES.entrySet()) {
                    if (entry.getKey().equals(iconKey)) continue;
                    int state = entry.getKey().equals(iconKey)
                        ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED
                        : PackageManager.COMPONENT_ENABLED_STATE_DISABLED;
                    manager.setComponentEnabledSetting(
                        component(entry.getValue()), state, PackageManager.DONT_KILL_APP);
                }
                call.resolve(new JSObject().put("iconKey", iconKey));
            } catch (RuntimeException error) {
                call.reject("The launcher icon could not be updated.", error);
            }
        });
    }

    @PluginMethod
    public void getIcon(PluginCall call) {
        PackageManager manager = getContext().getPackageManager();
        String enabled = ORIGINAL;
        for (Map.Entry<String, String> entry : ALIASES.entrySet()) {
            int state = manager.getComponentEnabledSetting(component(entry.getValue()));
            if (state == PackageManager.COMPONENT_ENABLED_STATE_ENABLED) {
                enabled = entry.getKey();
                break;
            }
        }
        call.resolve(new JSObject().put("iconKey", enabled));
    }

    private ComponentName component(String alias) {
        Context context = getContext();
        return new ComponentName(context, FamipayIconManagerPlugin.class.getPackage().getName() + "." + alias);
    }
}
