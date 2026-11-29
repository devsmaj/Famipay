package com.famipay.app;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import androidx.activity.ComponentActivity;
import androidx.camera.core.Camera;
import androidx.camera.core.CameraSelector;
import androidx.camera.core.ImageAnalysis;
import androidx.camera.core.ImageProxy;
import androidx.camera.core.Preview;
import androidx.camera.lifecycle.ProcessCameraProvider;
import androidx.camera.view.PreviewView;
import androidx.core.content.ContextCompat;
import com.google.common.util.concurrent.ListenableFuture;
import com.google.mlkit.vision.barcode.BarcodeScanner;
import com.google.mlkit.vision.barcode.BarcodeScannerOptions;
import com.google.mlkit.vision.barcode.BarcodeScanning;
import com.google.mlkit.vision.barcode.common.Barcode;
import com.google.mlkit.vision.common.InputImage;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class QrScannerActivity extends ComponentActivity {
    private static final int PICK_PHOTO = 302;
    private final ExecutorService cameraExecutor = Executors.newSingleThreadExecutor();
    private final BarcodeScanner barcodeScanner = BarcodeScanning.getClient(
        new BarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_QR_CODE).build()
    );
    private PreviewView previewView;
    private Camera camera;
    private boolean completed = false;
    private boolean torchEnabled = false;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if ("photo".equals(getIntent().getStringExtra("source"))) {
            pickPhoto();
            return;
        }
        showCamera();
    }

    private void showCamera() {
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        previewView = new PreviewView(this);
        previewView.setScaleType(PreviewView.ScaleType.FILL_CENTER);
        root.addView(previewView, new FrameLayout.LayoutParams(-1, -1));

        LinearLayout controls = new LinearLayout(this);
        controls.setGravity(Gravity.CENTER);
        controls.setOrientation(LinearLayout.HORIZONTAL);
        controls.setPadding(dp(16), dp(12), dp(16), dp(20));
        controls.setBackgroundColor(0xCC0B1C28);
        Button torch = button("Flashlight");
        Button photo = button("Choose photo");
        Button cancel = button("Cancel");
        controls.addView(torch);
        controls.addView(photo);
        controls.addView(cancel);
        FrameLayout.LayoutParams controlParams = new FrameLayout.LayoutParams(
            -1, -2, Gravity.BOTTOM
        );
        root.addView(controls, controlParams);
        TextView guidance = new TextView(this);
        guidance.setText("Align the QR code in the camera");
        guidance.setTextColor(Color.WHITE);
        guidance.setTextSize(17);
        guidance.setGravity(Gravity.CENTER);
        guidance.setPadding(dp(16), dp(18), dp(16), dp(18));
        guidance.setBackgroundColor(0xAA0B1C28);
        FrameLayout.LayoutParams guidanceParams = new FrameLayout.LayoutParams(
            -1, -2, Gravity.TOP
        );
        root.addView(guidance, guidanceParams);
        setContentView(root);

        torch.setOnClickListener(v -> {
            if (camera == null || !camera.getCameraInfo().hasFlashUnit()) {
                toast("This device has no flashlight.");
                return;
            }
            torchEnabled = !torchEnabled;
            camera.getCameraControl().enableTorch(torchEnabled);
            torch.setText(torchEnabled ? "Turn off flash" : "Flashlight");
        });
        photo.setOnClickListener(v -> pickPhoto());
        cancel.setOnClickListener(v -> finish());
        startCamera();
    }

    private Button button(String text) {
        Button button = new Button(this);
        button.setText(text);
        button.setTextColor(Color.WHITE);
        button.setAllCaps(false);
        button.setBackgroundTintList(android.content.res.ColorStateList.valueOf(0xFF006B52));
        return button;
    }

    private void startCamera() {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
            != PackageManager.PERMISSION_GRANTED) {
            setResult(Activity.RESULT_CANCELED);
            finish();
            return;
        }
        ListenableFuture<ProcessCameraProvider> future = ProcessCameraProvider.getInstance(this);
        future.addListener(() -> {
            if (isFinishing()) return;
            try {
                ProcessCameraProvider provider = future.get();
                Preview preview = new Preview.Builder().build();
                preview.setSurfaceProvider(previewView.getSurfaceProvider());
                ImageAnalysis analysis = new ImageAnalysis.Builder()
                    .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                    .build();
                analysis.setAnalyzer(cameraExecutor, this::analyze);
                provider.unbindAll();
                camera = provider.bindToLifecycle(this, CameraSelector.DEFAULT_BACK_CAMERA, preview, analysis);
            } catch (Exception error) {
                toast("Camera could not be started.");
                finish();
            }
        }, ContextCompat.getMainExecutor(this));
    }

    private void analyze(ImageProxy proxy) {
        android.media.Image mediaImage = proxy.getImage();
        if (mediaImage == null || completed) {
            proxy.close();
            return;
        }
        InputImage input = InputImage.fromMediaImage(mediaImage, proxy.getImageInfo().getRotationDegrees());
        barcodeScanner.process(input)
            .addOnSuccessListener(this, codes -> {
                if (completed) return;
                for (Barcode code : codes) {
                    if (code.getRawValue() != null && !code.getRawValue().isBlank()) {
                        complete(code.getRawValue());
                        break;
                    }
                }
            })
            .addOnCompleteListener(this, ignored -> proxy.close());
    }

    private void pickPhoto() {
        Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
        pick.setType("image/*");
        startActivityForResult(Intent.createChooser(pick, "Choose QR image"), PICK_PHOTO);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != PICK_PHOTO) return;
        if (resultCode != RESULT_OK || data == null || data.getData() == null) {
            finish();
            return;
        }
        try {
            InputImage input = InputImage.fromFilePath(this, data.getData());
            barcodeScanner.process(input)
                .addOnSuccessListener(codes -> {
                    for (Barcode code : codes) {
                        if (code.getRawValue() != null && !code.getRawValue().isBlank()) {
                            complete(code.getRawValue());
                            return;
                        }
                    }
                    toast("No QR code was found in that image.");
                    finish();
                })
                .addOnFailureListener(error -> {
                    toast("The selected image could not be scanned.");
                    finish();
                });
        } catch (Exception error) {
            toast("The selected image could not be opened.");
            finish();
        }
    }

    private void complete(String value) {
        if (completed) return;
        completed = true;
        Intent result = new Intent();
        result.putExtra("qrValue", value);
        setResult(Activity.RESULT_OK, result);
        finish();
    }

    private void toast(String message) {
        runOnUiThread(() -> Toast.makeText(this, message, Toast.LENGTH_SHORT).show());
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    @Override
    protected void onDestroy() {
        cameraExecutor.shutdown();
        barcodeScanner.close();
        super.onDestroy();
    }
}
