package com.expatbuildr.buildrscoutgo;

import android.app.Activity;
import android.content.*;
import android.content.pm.ApplicationInfo;
import android.net.Uri;
import android.os.Bundle;
import android.provider.MediaStore;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.nio.charset.StandardCharsets;

/** Shows the web app in docs/ from files inside the APK. Every other address opens in the phone's browser. */
public class MainActivity extends Activity {
    // Reserved by Android for in-app content; never reaches the network.
    private static final String HOST = "appassets.androidplatform.net", HOME = "https://" + HOST + "/";
    private static final int PICK_FILE = 1;
    private WebView web;
    private ValueCallback<Uri[]> picker;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.bg));
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);
        web.addJavascriptInterface(new Bridge(), "AndroidApp");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (HOST.equals(u.getHost())) return false;
                String scheme = u.getScheme();
                if ("https".equals(scheme) || "http".equals(scheme)) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE)); }
                    catch (ActivityNotFoundException e) { Toast.makeText(MainActivity.this, "No browser found", Toast.LENGTH_LONG).show(); }
                }
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (!HOST.equals(u.getHost())) return null;
                String p = u.getPath() == null || u.getPath().equals("/") ? "index.html" : u.getPath().substring(1);
                try { return new WebResourceResponse(mime(p), "utf-8", getAssets().open(p)); }
                catch (IOException e) { return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0])); }
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (picker != null) picker.onReceiveValue(null);
                picker = cb;
                try { startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), PICK_FILE); }
                catch (ActivityNotFoundException e) { picker = null; return false; }
                return true;
            }
        });
        if (state == null || web.restoreState(state) == null) web.loadUrl(startUrl(getIntent()));
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        if (Intent.ACTION_SEND.equals(i.getAction())) web.loadUrl(startUrl(i));
    }

    private static String startUrl(Intent i) {
        boolean replay = (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0;
        String text = i.getStringExtra(Intent.EXTRA_TEXT);
        if (replay || !Intent.ACTION_SEND.equals(i.getAction()) || text == null) return HOME;
        Uri.Builder b = Uri.parse(HOME).buildUpon().appendQueryParameter("text", text);
        String title = i.getStringExtra(Intent.EXTRA_SUBJECT);
        if (title == null) title = i.getStringExtra(Intent.EXTRA_TITLE);
        if (title != null) b.appendQueryParameter("title", title);
        return b.build().toString();
    }

    @Override protected void onActivityResult(int code, int result, Intent d) {
        if (code != PICK_FILE || picker == null) return;
        picker.onReceiveValue(result == RESULT_OK && d != null && d.getData() != null ? new Uri[] { d.getData() } : null);
        picker = null;
    }
    @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }
    @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); }
    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }

    private static String mime(String p) {
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "text/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".png")) return "image/png";
        return "application/json";
    }

    /** Things a web page inside an app cannot do by itself. */
    private class Bridge {
        private ClipboardManager clip() { return (ClipboardManager) getSystemService(CLIPBOARD_SERVICE); }
        @JavascriptInterface public void copy(String text) { clip().setPrimaryClip(ClipData.newPlainText("BuildrScout Go", text)); }
        @JavascriptInterface public String paste() {
            ClipData c = clip().getPrimaryClip();
            CharSequence t = c == null || c.getItemCount() == 0 ? null : c.getItemAt(0).coerceToText(MainActivity.this);
            return t == null ? "" : t.toString();
        }
        /** Writes to the public Downloads folder. */
        @JavascriptInterface public boolean save(String name, String type, String text) {
            ContentValues v = new ContentValues();
            v.put(MediaStore.Downloads.DISPLAY_NAME, name);
            v.put(MediaStore.Downloads.MIME_TYPE, type);
            Uri u = null;
            try {
                u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                try (OutputStream o = getContentResolver().openOutputStream(u)) { o.write(text.getBytes(StandardCharsets.UTF_8)); }
                return true;
            } catch (Exception e) {
                if (u != null) getContentResolver().delete(u, null, null);
                return false;
            }
        }
    }
}
