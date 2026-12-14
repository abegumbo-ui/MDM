package com.familymdm.agent;

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

/**
 * One-time Google sign-in for app updates, done by the parent on Google's own sign-in page (the same page and steps Aurora
 * Store, the open-source Play Store app, uses). Afterwards LockGuard checks and installs updates for the phone's allowed apps
 * by itself, in the background. LockGuard never sees the password: Google's page hands back a sign-in token, which is turned
 * into a long-lived Play token and kept only on this phone (PlayUpdates). Only Google's sign-in pages can open here, so it can't
 * be used as a browser.
 */
public final class PlaySignInActivity extends Activity {
    private static final String START = "https://accounts.google.com/EmbeddedSetup";
    private WebView web;
    private TextView status;
    private ProgressBar spinner;
    private String typedEmail;
    private boolean exchanging;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Ui.color(this, R.color.m3_surface));
        LinearLayout top = new LinearLayout(this);
        top.setOrientation(LinearLayout.VERTICAL);
        int pad = Ui.dp(this, 20);
        top.setPadding(pad, Ui.dp(this, 18), pad, Ui.dp(this, 10));
        top.addView(Ui.titleText(this, "Sign in to Google for app updates"));
        status = Ui.body(this, "Use the phone's Google account or a spare one. This is Google's own page; LockGuard never sees the password. "
                + "Afterwards updates for allowed apps install by themselves.", true);
        Ui.add(top, status, 6);
        spinner = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        spinner.setIndeterminate(true);
        spinner.setVisibility(View.GONE);
        Ui.add(top, spinner, 8);
        root.addView(top);

        CookieManager cm = CookieManager.getInstance();
        cm.removeAllCookies(null);
        cm.setAcceptCookie(true);
        web = new WebView(this);
        cm.setAcceptThirdPartyCookies(web, true);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return !allowed(r.getUrl().getHost());
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                // Remember the address typed on Google's page (the token exchange needs it).
                v.evaluateJavascript("(function(){var e=document.querySelector('input[type=email]');"
                        + "var p=document.getElementById('profileIdentifier');return (e&&e.value)||(p&&p.textContent)||'';})()", value -> {
                    String s = value == null ? "" : value.replace("\"", "").trim();
                    if (s.contains("@")) typedEmail = s;
                });
                String cookies = CookieManager.getInstance().getCookie(url);
                String token = cookieValue(cookies, "oauth_token");
                if (token != null && !exchanging) {
                    exchanging = true;
                    finishSignIn(token);
                }
            }
        });
        root.addView(web, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));
        setContentView(root);
        web.loadUrl(START);
    }

    /** Google's sign-in pages and what they load; nothing else opens. */
    private static boolean allowed(String host) {
        if (host == null) return false;
        return host.equals("accounts.google.com") || host.endsWith(".gstatic.com") || host.equals("ssl.gstatic.com")
                || host.equals("accounts.youtube.com") || host.equals("myaccount.google.com") || host.equals("www.google.com")
                || host.equals("play.google.com") || host.endsWith(".googleusercontent.com");
    }

    private static String cookieValue(String cookies, String name) {
        if (cookies == null) return null;
        for (String part : cookies.split(";")) {
            String p = part.trim();
            if (p.startsWith(name + "=")) return p.substring(name.length() + 1);
        }
        return null;
    }

    private void finishSignIn(String oauthToken) {
        web.setVisibility(View.GONE);
        spinner.setVisibility(View.VISIBLE);
        status.setText("Signed in. Finishing setup…");
        new Thread(() -> {
            String error = null;
            String email = null;
            try {
                Map<String, String> r = exchange(typedEmail, oauthToken);
                String aas = r.get("Token");
                email = r.get("Email") != null ? r.get("Email") : typedEmail;
                if (aas == null || aas.isEmpty()) throw new Exception(r.containsKey("Error") ? r.get("Error") : "Google did not finish the sign-in");
                if (email == null || !email.contains("@")) throw new Exception("couldn't read which account was signed in");
                PlayUpdates.saveAccount(this, email, aas);
                PlayUpdates.testAccount(this);
            } catch (Exception e) {
                error = e.getMessage() == null ? e.toString() : e.getMessage();
            }
            final String err = error, who = email;
            runOnUiThread(() -> {
                spinner.setVisibility(View.GONE);
                if (err != null) {
                    PlayUpdates.signOut(this);
                    status.setText("That didn't work: " + err + ". Close this and try again.");
                    Agent.addEvent(this, "error", "Google sign-in for app updates failed: " + err);
                    return;
                }
                Agent.addEvent(this, "local", "App updates turned on (Google account " + who + ")");
                status.setText("Done. App updates are on (" + who + ").");
                setResult(RESULT_OK);
                web.postDelayed(this::finish, 1200);
            });
        }).start();
    }

    /** Google's own token exchange (the same request the Play Store and Aurora Store make after this page). */
    private static Map<String, String> exchange(String email, String oauthToken) throws Exception {
        Map<String, String> p = new LinkedHashMap<>();
        p.put("lang", Locale.getDefault().toString().replace("_", "-"));
        p.put("google_play_services_version", "240913000");
        p.put("sdk_version", String.valueOf(android.os.Build.VERSION.SDK_INT));
        p.put("device_country", Locale.getDefault().getCountry().toLowerCase(Locale.ROOT));
        if (email != null) p.put("Email", email);
        p.put("service", "ac2dm");
        p.put("get_accountid", "1");
        p.put("ACCESS_TOKEN", "1");
        p.put("callerPkg", "com.google.android.gms");
        p.put("add_account", "1");
        p.put("Token", oauthToken);
        p.put("callerSig", "38918a453d07199354f8b19af05ec6562ced5788");
        StringBuilder body = new StringBuilder();
        for (Map.Entry<String, String> e : p.entrySet()) {
            if (body.length() > 0) body.append('&');
            body.append(URLEncoder.encode(e.getKey(), "UTF-8")).append('=').append(URLEncoder.encode(e.getValue(), "UTF-8"));
        }
        HttpURLConnection c = (HttpURLConnection) new URL("https://android.clients.google.com/auth").openConnection(java.net.Proxy.NO_PROXY);
        c.setRequestMethod("POST");
        c.setDoOutput(true);
        c.setConnectTimeout(20000);
        c.setReadTimeout(30000);
        c.setRequestProperty("app", "com.google.android.gms");
        c.setRequestProperty("Content-Type", "application/x-www-form-urlencoded");
        try (OutputStream o = c.getOutputStream()) {
            o.write(body.toString().getBytes("UTF-8"));
        }
        int code = c.getResponseCode();
        java.io.InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
        String text = in == null ? "" : new String(readAll(in), "UTF-8");
        Map<String, String> out = new LinkedHashMap<>();
        for (String line : text.split("\n")) {
            int i = line.indexOf('=');
            if (i > 0) out.put(line.substring(0, i).trim(), line.substring(i + 1).trim());
        }
        if (code >= 400 && !out.containsKey("Error")) out.put("Error", "HTTP " + code);
        return out;
    }

    private static byte[] readAll(java.io.InputStream in) throws java.io.IOException {
        java.io.ByteArrayOutputStream b = new java.io.ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
        return b.toByteArray();
    }

    @Override
    protected void onDestroy() {
        if (web != null) web.destroy();
        CookieManager.getInstance().removeAllCookies(null);
        super.onDestroy();
    }
}
