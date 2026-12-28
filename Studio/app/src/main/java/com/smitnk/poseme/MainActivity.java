package com.smitnk.poseme;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.widget.FrameLayout;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.webkit.WebViewAssetLoader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;

public class MainActivity extends Activity {
    private WebView web;
    private ValueCallback<Uri[]> fileCallback;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        FrameLayout stage = new FrameLayout(this);
        stage.setBackgroundColor(0xff151821);
        stage.addView(web);
        setContentView(stage);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            stage.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets safe = insets.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return WindowInsets.CONSUMED;
            });
            stage.requestApplyInsets();
        }
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        // Serve assets over https so ES modules + import maps work (file:// blocks them).
        final WebViewAssetLoader assets = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this)).build();
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                // Block every navigation off the app origin; nothing is opened externally.
                return !"appassets.androidplatform.net".equals(r.getUrl().getHost());
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return assets.shouldInterceptRequest(r.getUrl());
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = cb;
                try {
                    boolean genericPicker = p.getAcceptTypes().length == 0;
                    for (String t : p.getAcceptTypes()) {
                        if (t == null || t.isEmpty() || t.contains(".fbx") || t.contains(".glb") || t.contains("model/gltf-binary") || t.contains(".gltf") || t.contains(".obj")
                                || t.contains(".json") || t.contains("application/json")) genericPicker = true;
                    }
                    Intent i;
                    if (genericPicker) {
                        // Some file providers label GLB and JSON backups as generic binary data.
                        i = new Intent(Intent.ACTION_GET_CONTENT);
                        i.addCategory(Intent.CATEGORY_OPENABLE);
                        i.setType("*/*");
                    } else {
                        i = p.createIntent();
                    }
                    startActivityForResult(i, 1);
                } catch (Exception e) { fileCallback = null; return false; }
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "Android");
        web.loadUrl("https://appassets.androidplatform.net/assets/web/index.html");
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == 1 && fileCallback != null) {
            fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data));
            fileCallback = null;
        }
    }

    @Override
    protected void onPause() {
        if (web != null) { web.onPause(); web.pauseTimers(); }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) { web.onResume(); web.resumeTimers(); }
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            if (web.getParent() instanceof ViewGroup) ((ViewGroup) web.getParent()).removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        if (web == null) { super.onBackPressed(); return; }
        web.evaluateJavascript("Boolean(window.posemeBack && window.posemeBack())", handled -> {
            if (web != null && !"true".equals(handled)) finish();
        });
    }

    class Bridge {
        @JavascriptInterface
        public void setCanvasMode(boolean hide) {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 30) {
                    android.view.WindowInsetsController bars = getWindow().getInsetsController();
                    if (bars == null) return;
                    bars.setSystemBarsBehavior(android.view.WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                    if (hide) bars.hide(WindowInsets.Type.systemBars());
                    else bars.show(WindowInsets.Type.navigationBars());
                } else {
                    getWindow().getDecorView().setSystemUiVisibility(hide ?
                        android.view.View.SYSTEM_UI_FLAG_FULLSCREEN | android.view.View.SYSTEM_UI_FLAG_HIDE_NAVIGATION |
                        android.view.View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY : android.view.View.SYSTEM_UI_FLAG_VISIBLE);
                }
            });
        }

        /** Saves base64 data to Pictures/Poseme (images) or Downloads (other files). Returns a message for the UI. */
        @JavascriptInterface
        public String saveFile(String b64, String mime, String name) {
            try {
                if (b64 == null) return "Save failed: no data";
                if (mime == null) mime = "application/octet-stream";
                name = new File(name == null ? "" : name).getName().replaceAll("[^A-Za-z0-9._-]", "_");
                if (name.isEmpty()) name = "poseme_file";
                byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
                if (bytes.length == 0) return "Save failed: no data";
                boolean image = mime.startsWith("image/");
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
                    v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                    v.put(MediaStore.MediaColumns.RELATIVE_PATH, image ? Environment.DIRECTORY_PICTURES + "/Poseme" : Environment.DIRECTORY_DOWNLOADS);
                    // Keep the entry hidden from other apps while its bytes are still being written.
                    v.put(MediaStore.MediaColumns.IS_PENDING, 1);
                    Uri col = image ? MediaStore.Images.Media.EXTERNAL_CONTENT_URI : MediaStore.Downloads.EXTERNAL_CONTENT_URI;
                    Uri uri = getContentResolver().insert(col, v);
                    if (uri == null) return "Save failed: could not create file";
                    boolean published = false;
                    try {
                        try (OutputStream o = getContentResolver().openOutputStream(uri)) {
                            if (o == null) throw new IOException("Could not open output");
                            o.write(bytes);
                        }
                        ContentValues complete = new ContentValues();
                        complete.put(MediaStore.MediaColumns.IS_PENDING, 0);
                        if (getContentResolver().update(uri, complete, null, null) != 1)
                            throw new IOException("Could not publish completed export");
                        published = true;
                    } finally {
                        if (!published) {
                            try { getContentResolver().delete(uri, null, null); }
                            catch (RuntimeException ignored) { /* Keep the original write/publish error. */ }
                        }
                    }
                } else {
                    File dir = getExternalFilesDir(image ? Environment.DIRECTORY_PICTURES : Environment.DIRECTORY_DOWNLOADS);
                    if (dir == null) return "Save failed: storage unavailable";
                    writeLegacyCopy(dir, name, bytes);
                    return "Saved in " + dir.getAbsolutePath();
                }
                return image ? "Saved to Pictures/Poseme" : "Saved to Downloads";
            } catch (Exception e) {
                return "Save failed: " + e;
            }
        }

        /** API 24–28: publish a fully written sibling without replacing an earlier export. */
        private synchronized void writeLegacyCopy(File dir, String name, byte[] bytes) throws IOException {
            File temporary = File.createTempFile(".poseme-", ".pending", dir);
            try {
                try (OutputStream o = new FileOutputStream(temporary)) { o.write(bytes); }
                int dot = name.lastIndexOf('.');
                String stem = dot > 0 ? name.substring(0, dot) : name;
                String ext = dot > 0 ? name.substring(dot) : "";
                File destination = new File(dir, name);
                for (int i = 1; destination.exists(); i++)
                    destination = new File(dir, stem + " (" + i + ")" + ext);
                if (!temporary.renameTo(destination)) throw new IOException("Could not publish completed export");
            } finally {
                temporary.delete();
            }
        }
    }
}
