package com.famipay.app;

import android.net.Uri;
import android.webkit.GeolocationPermissions;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebView;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebChromeClient;

final class TrustedWebChromeClient extends BridgeWebChromeClient {
    private boolean choosingFile;
    boolean isChoosingFile() { return choosingFile; }
    TrustedWebChromeClient(Bridge bridge) {
        super(bridge);
    }

    private static boolean isTrusted(String value) {
        Uri uri = Uri.parse(value);
        return "https".equals(uri.getScheme())
            && "localhost".equals(uri.getHost())
            && (uri.getPort() == -1 || uri.getPort() == 443);
    }

    @Override
    public void onPermissionRequest(PermissionRequest request) {
        if (!isTrusted(request.getOrigin().toString())) {
            request.deny();
            return;
        }
        String[] resources = request.getResources();
        if (resources.length != 1 || !PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resources[0])) {
            request.deny();
            return;
        }
        super.onPermissionRequest(request);
    }

    @Override
    public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
        if (isTrusted(origin)) super.onGeolocationPermissionsShowPrompt(origin, callback);
        else callback.invoke(origin, false, false);
    }

    @Override
    public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
        if (view.getUrl() == null || !isTrusted(view.getUrl())) {
            callback.onReceiveValue(null);
            return true;
        }
        choosingFile = true;
        try {
            boolean handled = super.onShowFileChooser(view, result -> {
                choosingFile = false;
                callback.onReceiveValue(result);
            }, params);
            if (!handled) choosingFile = false;
            return handled;
        } catch (RuntimeException error) {
            choosingFile = false;
            throw error;
        }
    }
}
