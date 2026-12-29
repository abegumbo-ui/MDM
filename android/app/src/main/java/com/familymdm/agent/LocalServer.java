package com.familymdm.agent;

import android.annotation.SuppressLint;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * The built-in server for the phone's background check-in: the dashboard's own server code (web/headless.html ->
 * server.js -> src/index.js) in a WebView that is never shown. A phone with no dashboard checks in with it as with a real
 * server (AgentService LOCAL), and so does a phone that has one, to apply changes made offline (LIGHT). Started when
 * needed and closed after two minutes without use, so it costs nothing in between.
 */
final class LocalServer {
    private LocalServer() {}

    private static final Handler main = new Handler(Looper.getMainLooper());
    private static WebView web;
    private static volatile CountDownLatch readyLatch;
    private static volatile String failure;
    private static final Map<String, String[]> replies = new ConcurrentHashMap<>();
    private static final Map<String, CountDownLatch> waiting = new ConcurrentHashMap<>();
    private static volatile long lastUse;
    private static final Runnable closeIfIdle = () -> {
        if (System.currentTimeMillis() - lastUse >= 110_000 && web != null) {
            web.destroy();
            web = null;
            readyLatch = null;
        }
    };

    /** One check-in with the built-in server (from a background thread). Its reply is what a real server would answer. */
    static JSONObject sync(Context c, JSONObject body) throws Exception {
        String r = ask(c, "lgSync", body.toString());
        return new JSONObject(r);
    }

    private static String ask(Context c, String fn, String arg) throws Exception {
        ensure(c);
        final String id = UUID.randomUUID().toString();
        CountDownLatch done = new CountDownLatch(1);
        waiting.put(id, done);
        final String js = fn + "(" + JSONObject.quote(id) + (arg == null ? "" : "," + JSONObject.quote(arg)) + ")";
        main.post(() -> {
            if (web != null) web.evaluateJavascript(js, null);
        });
        try {
            if (!done.await(60, TimeUnit.SECONDS)) throw new Exception("the built-in server took too long");
            String[] r = replies.remove(id);
            if (r == null || r[0] == null) throw new Exception("no answer from the built-in server");
            return r[0];
        } finally {
            waiting.remove(id);
            lastUse = System.currentTimeMillis();
            main.removeCallbacks(closeIfIdle);
            main.postDelayed(closeIfIdle, 120_000);
        }
    }

    private static void ensure(Context c) throws Exception {
        if (!Dash.ready(c)) throw new Exception("the dashboard is not on this phone yet");
        CountDownLatch latch;
        synchronized (LocalServer.class) {
            if (readyLatch == null) {
                failure = null;
                readyLatch = new CountDownLatch(1);
                final Context app = c.getApplicationContext();
                main.post(() -> create(app));
            }
            latch = readyLatch;
        }
        if (!latch.await(45, TimeUnit.SECONDS)) throw new Exception("the built-in server did not start");
        if (failure != null) {
            String why = failure;
            synchronized (LocalServer.class) {
                readyLatch = null; // try afresh next time
            }
            main.post(() -> {
                if (web != null) {
                    web.destroy();
                    web = null;
                }
            });
            throw new Exception(why);
        }
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    private static void create(Context app) {
        try {
            web = new WebView(app);
            web.getSettings().setJavaScriptEnabled(true);
            web.getSettings().setDomStorageEnabled(true);
            web.getSettings().setAllowFileAccess(false);
            web.addJavascriptInterface(new LocalBridge(app, new LocalBridge.Events() {
                @Override
                public void ready() {
                    CountDownLatch l = readyLatch;
                    if (l != null) l.countDown();
                }

                @Override
                public void failed(String why) {
                    failure = why;
                    CountDownLatch l = readyLatch;
                    if (l != null) l.countDown();
                }

                @Override
                public void reply(String id, String json) {
                    replies.put(id, new String[]{json});
                    CountDownLatch l = waiting.get(id);
                    if (l != null) l.countDown();
                }
            }), "LockGuardLocal");
            web.setWebViewClient(new WebViewClient() {
                @Override
                public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                    return WebAssets.answer(app, req);
                }
            });
            web.loadUrl(WebAssets.ORIGIN + "/web/headless.html");
        } catch (Throwable t) {
            failure = "no WebView on this phone: " + t;
            CountDownLatch l = readyLatch;
            if (l != null) l.countDown();
        }
    }
}
