package com.famipay.app;

import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.ContactsContract;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import androidx.activity.result.ActivityResult;

@CapacitorPlugin(name = "FamipayContacts")
public class FamipayContactsPlugin extends Plugin {
    @com.getcapacitor.PluginMethod
    public void pickPhoneNumber(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_PICK, ContactsContract.CommonDataKinds.Phone.CONTENT_URI);
        intent.setType(ContactsContract.CommonDataKinds.Phone.CONTENT_TYPE);
        startActivityForResult(call, intent, "contactPhonePicked");
    }

    @ActivityCallback
    private void contactPhonePicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != android.app.Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            call.reject("Contact selection cancelled.");
            return;
        }
        Uri uri = result.getData().getData();
        String[] projection = {
            ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
            ContactsContract.CommonDataKinds.Phone.NUMBER
        };
        try (Cursor cursor = getContext().getContentResolver().query(uri, projection, null, null, null)) {
            if (cursor == null || !cursor.moveToFirst()) {
                call.reject("The selected contact has no phone number.");
                return;
            }
            String name = cursor.getString(0);
            String phone = cursor.getString(1);
            if (phone == null || phone.trim().isEmpty()) {
                call.reject("The selected contact has no phone number.");
                return;
            }
            call.resolve(new JSObject().put("name", name == null ? "" : name).put("phoneNumber", phone));
        } catch (Exception error) {
            call.reject("Could not read the selected contact phone number.", error);
        }
    }
}
