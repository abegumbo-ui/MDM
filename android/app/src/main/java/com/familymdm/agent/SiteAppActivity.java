package com.familymdm.agent;

import android.app.Activity;
import android.app.ActivityManager;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import com.familymdm.agent.sitepolicy.SitePolicy;

import java.io.OutputStream;
import java.util.Locale;

/**
 * One website as an app (SiteApps): the whole screen, no address bar, and only that website. A link to somewhere else opens in the phone's browser, where
 * the filter and the hours of the browsers count.
 */
public class SiteAppActivity extends Activity {
    private static final int PICK_FILE = 41;
    private static final int MAX_FILE = 40_000_000;
    /** Files a page makes by itself (a list, a PDF) exist only inside the page: kept until they are saved, with the name the page gives them. */
    private static final String KEEP_FILES = "(function(){if(window.__lgFiles)return;var m=window.__lgFiles={},n={};window.__lgNames=n;"
            + "var c=URL.createObjectURL;URL.createObjectURL=function(b){var u=c.call(URL,b);if(b instanceof Blob){m[u]=b;setTimeout(function(){delete m[u];delete n[u]},120000)}return u};"
            + "var k=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.download)n[this.href]=this.download;return k.call(this)};"
            + "document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[download]');if(a)n[a.href]=a.download},true)})()";

    private SiteApps.Site site;
    private String home;
    private WebView web;
    private FrameLayout box;
    private View cover;
    private ValueCallback<Uri[]> picking;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        site = SiteApps.byId(this, getIntent().getData() == null ? "" : getIntent().getData().getSchemeSpecificPart());
        if (site == null || SitePolicy.isBlockedAdult(site.url)) {
            finishAndRemoveTask();
            return;
        }
        home = SitePolicy.hostOf(site.url);
        setTaskDescription(new ActivityManager.TaskDescription(site.name, SiteApps.icon(this, site)));
        box = new FrameLayout(this);
        box.setFitsSystemWindows(true);
        web = new WebView(this);
        WebSettings w = web.getSettings();
        w.setJavaScriptEnabled(true);
        w.setDomStorageEnabled(true);
        w.setAllowFileAccess(false);
        w.setAllowContentAccess(false);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true); // the site's own login service may stand elsewhere
        web.addJavascriptInterface(new Files(), "LockGuardFiles");
        web.setWebViewClient(client);
        web.setWebChromeClient(chrome);
        web.setDownloadListener((url, agent, disposition, type, length) -> save(url, disposition, type));
        box.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(box);
        if (saved == null || web.restoreState(saved) == null) web.loadUrl(site.url);
    }

    private boolean own(String url) {
        return SitePolicy.sameSiteAs(home, SitePolicy.hostOf(url));
    }

    private final WebViewClient client = new WebViewClient() {
        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            if (!r.isForMainFrame() || own(r.getUrl().toString())) return false;
            String scheme = String.valueOf(r.getUrl().getScheme()).toLowerCase(Locale.ROOT);
            if (!r.hasGesture() && !scheme.startsWith("http")) return true;
            if (scheme.equals("http") || scheme.equals("https") || scheme.equals("tel") || scheme.equals("mailto") || scheme.equals("sms") || scheme.equals("geo")) {
                try {
                    startActivity(new Intent("tel".equals(scheme) ? Intent.ACTION_DIAL : Intent.ACTION_VIEW, r.getUrl()).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                } catch (Exception e) {
                    Say.it(SiteAppActivity.this, "Nothing on this phone opens that.", true);
                }
            }
            return true;
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            try {
                String host = SitePolicy.hostOf(r.getUrl().toString());
                if (host == null || SitePolicy.sameSiteAs(home, host) || !WebFilter.active(SiteAppActivity.this) || !WebFilter.blocks(SiteAppActivity.this, host)) return null;
                return new WebResourceResponse("text/plain", "utf-8", 403, "Blocked", new java.util.HashMap<>(), new java.io.ByteArrayInputStream(new byte[0]));
            } catch (Exception e) {
                return null; // never break a page because the filter hit a problem
            }
        }

        @Override
        public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon) {
            v.evaluateJavascript(KEEP_FILES, null);
        }

        @Override
        public void onPageFinished(WebView v, String url) {
            v.evaluateJavascript(KEEP_FILES, null);
        }

        @Override
        public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
            if (r.isForMainFrame()) noAnswer();
        }

        @Override
        public boolean onRenderProcessGone(WebView v, android.webkit.RenderProcessGoneDetail d) {
            recreate(); // Android took the page away to free memory: open it again instead of closing LockGuard
            return true;
        }
    };

    private void noAnswer() {
        Stage s = Stage.plain(this).icon(R.drawable.ic_hourglass);
        s.title(site.name + " did not open");
        s.text("Check the internet and try again.");
        s.main("Try again", v -> {
            box.removeView(cover);
            cover = null;
            web.setVisibility(View.VISIBLE);
            String at = web.getUrl();
            web.loadUrl(at != null && own(at) ? at : site.url);
        });
        if (cover != null) box.removeView(cover);
        cover = s.view(false);
        web.setVisibility(View.GONE);
        box.addView(cover, new FrameLayout.LayoutParams(-1, -1));
    }

    private final WebChromeClient chrome = new WebChromeClient() {
        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> done, FileChooserParams p) {
            if (picking != null) picking.onReceiveValue(null);
            picking = done;
            try {
                startActivityForResult(p.createIntent(), PICK_FILE);
                return true;
            } catch (Exception e) {
                picking = null;
                return false;
            }
        }
    };

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != PICK_FILE || picking == null) return;
        picking.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
        picking = null;
    }

    // ---------- files the site gives ----------

    private void save(String url, String disposition, String type) {
        if (url.startsWith("blob:") || url.startsWith("data:")) {
            String u = org.json.JSONObject.quote(url);
            web.evaluateJavascript("(async function(){try{var b=(window.__lgFiles||{})[" + u + "]||await (await fetch(" + u + ")).blob();var r=new FileReader();"
                    + "r.onload=function(){LockGuardFiles.save((window.__lgNames||{})[" + u + "]||'',b.type||'',String(r.result).split(',')[1]||'')};r.readAsDataURL(b)}catch(e){LockGuardFiles.save('','','')}})()", null);
            return;
        }
        if (!url.startsWith("https://")) return;
        String name = android.webkit.URLUtil.guessFileName(url, disposition, type);
        if (closed(name)) return;
        try {
            android.app.DownloadManager.Request r = new android.app.DownloadManager.Request(Uri.parse(url)).setMimeType(type)
                    .setNotificationVisibility(android.app.DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name);
            String cookie = own(url) ? CookieManager.getInstance().getCookie(url) : null;
            if (cookie != null) r.addRequestHeader("Cookie", cookie);
            getSystemService(android.app.DownloadManager.class).enqueue(r);
            Say.it(this, "Saving " + name + " in Downloads.", true);
        } catch (Exception e) {
            Say.it(this, "The file could not be saved.", true);
        }
    }

    /** App files do not come in this way. */
    private boolean closed(String name) {
        if (!name.toLowerCase(Locale.ROOT).matches(".*\\.(apk|apks|xapk|apkm)$")) return false;
        Say.it(this, "Apps cannot be downloaded here.", true);
        return true;
    }

    private final class Files {
        @JavascriptInterface
        public void save(String name, String type, String base64) {
            String n = name == null ? "" : name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
            if (n.isEmpty()) {
                String ext = android.webkit.MimeTypeMap.getSingleton().getExtensionFromMimeType(String.valueOf(type).split(";")[0]);
                n = site.name + (ext == null ? "" : "." + ext);
            }
            final String file = n.length() > 120 ? n.substring(n.length() - 120) : n;
            boolean ok = false;
            if (base64 != null && !base64.isEmpty() && base64.length() < MAX_FILE && !file.toLowerCase(Locale.ROOT).matches(".*\\.(apk|apks|xapk|apkm)$")) {
                try {
                    byte[] raw = Base64.decode(base64, Base64.DEFAULT);
                    if (Build.VERSION.SDK_INT >= 29) {
                        ContentValues v = new ContentValues();
                        v.put(MediaStore.MediaColumns.DISPLAY_NAME, file);
                        if (type != null && !type.isEmpty()) v.put(MediaStore.MediaColumns.MIME_TYPE, type.split(";")[0]);
                        Uri to = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                        try (OutputStream o = getContentResolver().openOutputStream(to)) {
                            o.write(raw);
                        }
                    } else {
                        try (OutputStream o = new java.io.FileOutputStream(new java.io.File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), file))) {
                            o.write(raw);
                        }
                    }
                    ok = true;
                } catch (Exception ignored) {
                }
            }
            final boolean saved = ok;
            runOnUiThread(() -> Say.it(SiteAppActivity.this, saved ? file + " is in Downloads." : "The file could not be saved.", true));
        }
    }

    // ---------- the screen ----------

    @Override
    protected void onResume() {
        super.onResume();
        if (web == null) return;
        if (SiteApps.byId(this, site.id) == null) { // taken off on the dashboard
            finishAndRemoveTask();
            return;
        }
        QuietMode.closeOurs(this, "browser");
        web.onResume();
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (web == null) return;
        web.onPause();
        CookieManager.getInstance().flush(); // stays signed in
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (web != null) web.saveState(out);
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        if (web != null) web.destroy();
    }

    @Override
    public void onBackPressed() {
        if (cover == null && web != null && web.canGoBack()) web.goBack();
        else moveTaskToBack(true);
    }
}
