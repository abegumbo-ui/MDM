package com.familymdm.agent;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.Html;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.view.Gravity;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import com.familymdm.agent.sitepolicy.SitePolicy;
import com.familymdm.agent.sitepolicy.YoutubeRestricted;
import com.familymdm.agent.sitepolicy.YoutubeScripts;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * The YouTube add-on: its own "YouTube" icon (the YoutubeAddon alias, turned on from the dashboard's
 * YouTube section), built into the LockGuard app so it works even when browsers are blocked. Only YouTube
 * opens here, with the same rules as the family Browser: the YouTube choice (Open / Restricted /
 * Only what I allow / Off), the allowed channels and videos (listed on YouTube's home page, and shown
 * unfiltered), "Ask for a channel or video", ad blocking, picture and video covering. When YouTube is
 * Off it shows the parent's own message.
 */
public class YoutubeAddonActivity extends Activity {
    private static final String HOME_YT = "https://m.youtube.com/";

    /** Where this screen starts and where "home" goes (YouTube Music overrides it). */
    protected String home() {
        return HOME_YT;
    }

    /** True for the YouTube Music icon: only music.youtube.com, only the music the parent allowed. */
    protected boolean music() {
        return false;
    }

    private String name() {
        return music() ? "YouTube Music" : "YouTube";
    }
    private static final String SCHEME = "mdmguard";

    private FrameLayout root;
    private WebView web;
    private View fullscreen;
    private WebChromeClient.CustomViewCallback fullscreenDone;
    private volatile boolean trusted;

    // ---------- the dashboard's settings for this phone ----------

    private JSONObject policy() {
        try {
            return new JSONObject(Agent.prefs(this).getString("policy", "{}"));
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    private String mode() {
        // Our YouTube Music has its own choice (musicMode, which the dashboard sets to the YouTube choice when left on "same as YouTube"); an older dashboard only sends youtubeMode.
        String m = policy().optString(music() ? "musicMode" : "youtubeMode", policy().optString("youtubeMode", "channels"));
        return "open".equals(m) || "restricted".equals(m) || "blocked".equals(m) ? m : "channels";
    }

    private List<SitePolicy.Site> sites() {
        return SitePolicy.parse(policy().optJSONArray("sites"));
    }

    private Set<String> allowedVideoIds() {
        Set<String> out = new HashSet<>();
        JSONArray a = policy().optJSONArray("sites");
        for (int i = 0; a != null && i < a.length(); i++) {
            JSONObject s = a.optJSONObject(i);
            if (s == null || SitePolicy.isExpired(s) || "youtube".equals(s.optString("type"))) continue;
            String u = s.optString("url", "");
            String h = SitePolicy.hostOf(u);
            if (h != null && (SitePolicy.isYoutubeHost(h) || "youtu.be".equals(h))) {
                if ("music.youtube.com".equals(h) != music()) continue; // songs for Music, videos for YouTube
                String id = SitePolicy.youtubeVideoId(u);
                if (id != null) out.add(id);
            }
        }
        return out;
    }

    /**
     * No ads when the parent blocks ads, and always with "Only what I allow": an ad is a video nobody allowed. The dashboard's own
     * "YouTube shows its ads" still wins.
     */
    private boolean adsOff(JSONObject p) {
        return Protection.youtubeAdsOff(p) || ("channels".equals(mode()) && !p.optBoolean("adsYoutubeOff", false));
    }

    // ---------- screen ----------

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        YtUi.bars(this);
        root = new FrameLayout(this);
        root.setBackgroundColor(0xFF0F0F0F);
        RealYoutube.webViews(this); // before the first page is asked for
        web = makeWebView();
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        loading = loadingView();
        root.addView(loading, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        lastAllowed = home();
        open(home());
    }

    private View loading;
    private final Handler slow = new Handler(Looper.getMainLooper());

    /** Shown until the page paints (the screen was plain black while YouTube loaded), with a way out if it never does. */
    private View loadingView() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(0xFF0F0F0F);
        box.setClickable(true);
        box.addView(new ProgressBar(this));
        TextView t = new TextView(this);
        t.setText("Opening " + name() + "…");
        t.setTextColor(0xFFCCCCCC);
        t.setTextSize(16);
        t.setGravity(Gravity.CENTER);
        t.setPadding(0, 24, 0, 0);
        box.addView(t);
        return box;
    }

    private void loadingOn() {
        if (loading == null) return;
        loading.setVisibility(View.VISIBLE);
        slow.removeCallbacksAndMessages(null);
        slow.postDelayed(() -> {
            if (loading != null && loading.getVisibility() == View.VISIBLE && !isFinishing()) {
                loadingOff();
                show(page("Taking a long time", "The page is slow to open. Check the Wi-Fi or mobile data and try again.", "<a class=b href='" + SCHEME + "://home'>Try again</a>"));
            }
        }, 25000);
    }

    private void loadingOff() {
        slow.removeCallbacksAndMessages(null);
        if (loading != null) loading.setVisibility(View.GONE);
    }

    /** The web view's process was stopped (low memory): a new one, back on the last page. Without this the screen stays black. */
    private void rebuildWeb() {
        if (isFinishing()) return;
        try {
            root.removeView(web);
            web.destroy();
        } catch (Exception ignored) {
            // replacing it anyway
        }
        fullscreen = null;
        fullscreenDone = null;
        web = makeWebView();
        root.addView(web, 0, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        showingBlock = false;
        open(lastAllowed == null ? home() : lastAllowed);
    }

    /** Music goes on when the screen is off or another app is open, like any music player: the page is not told that it is out of sight. */
    private static final class PlayingWebView extends WebView {
        private final boolean keep;

        PlayingWebView(android.content.Context c, boolean keep) {
            super(c);
            this.keep = keep;
        }

        @Override
        protected void onWindowVisibilityChanged(int visibility) {
            super.onWindowVisibilityChanged(keep ? View.VISIBLE : visibility);
        }
    }

    private WebView makeWebView() {
        WebView w = new PlayingWebView(this, music());
        w.getSettings().setJavaScriptEnabled(true);
        w.getSettings().setDomStorageEnabled(true);
        w.getSettings().setMediaPlaybackRequiresUserGesture(false); // the next approved song starts by itself
        // Without "wv" YouTube treats this as a normal phone browser instead of asking for its app.
        String ua = w.getSettings().getUserAgentString();
        // "MDMAddon/" tells the HTTPS filter that this screen adds its own scripts (it adds none of its own to these pages).
        w.getSettings().setUserAgentString(ua.replace("; wv", "").replace(" Version/4.0 ", " ") + " MDMAddon/1");
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(w, true);
        w.setBackgroundColor(0xFF0F0F0F);
        w.addJavascriptInterface(new SkinBridge(w), "MdmSkin");
        w.setWebViewClient(new Client());
        w.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                fullscreen = view;
                fullscreenDone = callback;
                root.addView(view, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
                web.setVisibility(View.GONE);
                // Full screen turns a wide video sideways, as in the YouTube app; one filmed upright stays upright.
                web.evaluateJavascript("(function(){var v=document.querySelector('video');return !!v&&v.videoWidth>=v.videoHeight})()", wide -> {
                    if (fullscreen != null && "true".equals(wide)) setRequestedOrientation(android.content.pm.ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
                });
                getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
            }

            @Override
            public void onHideCustomView() {
                if (fullscreen != null) root.removeView(fullscreen);
                fullscreen = null;
                web.setVisibility(View.VISIBLE);
                setRequestedOrientation(android.content.pm.ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
                getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
                YtUi.bars(YoutubeAddonActivity.this);
                if (fullscreenDone != null) fullscreenDone.onCustomViewHidden();
                fullscreenDone = null;
            }
        });
        return w;
    }

    private static final java.util.concurrent.ExecutorService LOOKS = java.util.concurrent.Executors.newSingleThreadExecutor();

    /** video_skin.js asks here where the skin is in a frame of the video. It gets an answer and nothing else, so any page may ask. */
    private static final class SkinBridge {
        private final WebView w;

        SkinBridge(WebView w) {
            this.w = w;
        }

        @android.webkit.JavascriptInterface
        public void look(String id, String frame) {
            if (id == null || !id.matches("\\d{1,9}")) return;
            LOOKS.execute(() -> {
                String said = VideoSkin.look(w.getContext(), frame);
                w.post(() -> {
                    try {
                        w.evaluateJavascript("window.__mdmSkinSaid&&__mdmSkinSaid(" + id + "," + said + ")", null);
                    } catch (Exception gone) {
                        // the page was closed meanwhile
                    }
                });
            });
        }
    }

    // Where "back" goes from a page that did not open: the last page that did (not the web view's history,
    // which fills with copies of the blocked page).
    private String lastAllowed = HOME_YT;
    private boolean showingBlock;
    private boolean clearHistoryNext;

    @Override
    public void onBackPressed() {
        if (fullscreen != null) {
            web.getWebChromeClient().onHideCustomView();
            return;
        }
        if (showingBlock) {
            if (!backToAllowed()) super.onBackPressed();
            return;
        }
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    /** Back from a page that did not open: the last page that did. False when there is none that still opens. */
    private boolean backToAllowed() {
        // First choice: step back through the web view's own history to the nearest earlier page that opens. Everything before it
        // (the search, the home page) stays in the list, so the next Back keeps working instead of leaving the app.
        try {
            android.webkit.WebBackForwardList list = web.copyBackForwardList();
            int now = list.getCurrentIndex();
            for (int i = now - 1; i >= 0; i--) {
                android.webkit.WebHistoryItem item = list.getItemAtIndex(i);
                String u = item == null ? null : item.getUrl();
                if (u != null && u.startsWith("http") && decide(u) == null) {
                    web.goBackOrForward(i - now);
                    return true;
                }
            }
        } catch (RuntimeException ignored) { }
        String target = lastAllowed == null ? home() : lastAllowed;
        if (decide(target) != null) target = home();
        if (decide(target) != null) return false; // even the home page does not open (YouTube is off): leave
        open(target);
        return true;
    }

    @Override
    protected void onResume() {
        super.onResume();
        // Turned Off on the dashboard while it was in the background: show the message at once.
        if ("blocked".equals(mode())) show(offPage());
        away = false;
        MusicNote.gone(this);
        if (QuietMode.closeOurs(this, ours())) hush();
        tickHandler.removeCallbacks(siteTick);
        tickHandler.postDelayed(siteTick, 1000);
        told = "";
        tickHandler.removeCallbacks(downloadTick);
        tickHandler.post(downloadTick);
    }

    @Override
    protected void onPause() {
        super.onPause();
        away = true;
        tickHandler.removeCallbacks(downloadTick);
        if (!music()) tickHandler.removeCallbacks(siteTick); // music may go on playing: its time still counts, and bedtime still stops it
        else {
            tickHandler.removeCallbacks(siteTick);
            tickHandler.postDelayed(siteTick, 700);
        }
    }

    @Override
    protected void onDestroy() {
        tickHandler.removeCallbacksAndMessages(null);
        if (music()) MusicNote.gone(this);
        try {
            web.destroy(); // or it would go on playing with nothing to stop it
        } catch (Exception ignored) {
        }
        super.onDestroy();
    }

    // ---------- the page's Download button and "You": told how the downloads are getting on ----------

    private String told = "";
    private final Runnable downloadTick = new Runnable() {
        @Override
        public void run() {
            tellDownloads();
            tickHandler.postDelayed(this, 700);
        }
    };

    private void tellDownloads() {
        String url = web == null ? null : web.getUrl();
        if (url == null || !url.startsWith("http") || showingBlock || !(Downloads.allowed(this) || Downloads.list(this).length() > 0)) return;
        try {
            JSONObject all = new JSONObject();
            for (JSONObject o : Downloads.all(this, music())) all.put(o.optString("id"), new JSONObject().put("s", "done"));
            for (DownloadService.Job j : DownloadService.jobs(music()))
                if (!"error".equals(j.state)) all.put(j.id, new JSONObject().put("s", "busy").put("p", Math.max(0, j.percent)));
            String js = "window.__lgDl&&__lgDl(" + all + ");" + (music() ? "" : "window.__lgLook&&__lgLook(" + lookData() + ");window.lgHome&&lgHome.downloads&&lgHome.downloads(" + lookData().optJSONArray("downloads") + ");");
            if (js.equals(told)) return;
            told = js;
            web.evaluateJavascript(js, null);
        } catch (Exception ignored) {
            // the button only does not show how far it is
        }
    }

    /** What youtube_look.js needs to know: what is on this phone. */
    private JSONObject lookData() throws org.json.JSONException {
        JSONArray list = new JSONArray();
        for (JSONObject o : Downloads.all(this, false)) {
            if (list.length() == 12) break;
            String id = o.optString("id");
            list.put(new JSONObject().put("v", id).put("t", o.optString("t")).put("c", o.optString("c")).put("d", o.optLong("d", 0)).put("i", OWN_PICTURE.replace("ID", id)));
        }
        return new JSONObject().put("signIn", policy().optBoolean("youtubeSignIn", false)).put("dl", Downloads.allowed(this)).put("downloads", list)
                .put("ask", !"open".equals(mode()) && AskRules.any(this));
    }

    /** Answered from the phone's own copy (shouldInterceptRequest), so it also shows without internet. */
    private static final String OWN_PICTURE = "https://i.ytimg.com/vi/ID/lockguard.jpg";

    /** Out of sight (another app, or the screen off). Only Music does anything then. */
    private boolean away;

    /** The Pause / Play button of the notification. */
    void playPause() {
        web.evaluateJavascript("(function(){var v=document.querySelector('video');if(!v)return;if(v.paused)v.play();else v.pause()})()", null);
        tickHandler.removeCallbacks(siteTick);
        tickHandler.postDelayed(siteTick, 300);
    }

    private String ours() {
        return music() ? "music" : "youtube";
    }

    /** Stops whatever plays (never starts it). */
    private void hush() {
        web.evaluateJavascript("(function(){var v=document.querySelectorAll('video,audio');for(var i=0;i<v.length;i++)v[i].pause()})()", null);
    }

    /** Playing in the background: stopped by bedtime, a lock, a mode or a focus time, as if the screen were on. */
    private void awayTick() {
        web.evaluateJavascript("(function(){var v=document.querySelector('video');return v?(v.paused?'0':'1')+(document.title||''):''})()", raw -> {
            if (!away || isFinishing()) return;
            String s = "";
            try {
                s = new JSONArray("[" + raw + "]").optString(0, "");
            } catch (Exception ignored) {
            }
            boolean playing = s.startsWith("1");
            if (playing && (Actions.timedLockActive(this) || QuietMode.oursClosed(this, ours()) || "blocked".equals(mode()))) {
                hush();
                MusicNote.gone(this);
                return;
            }
            String h = SitePolicy.hostOf(web.getUrl());
            if (playing && h != null) {
                SiteTime.add(this, h, 5000);
                String closed = SiteSchedules.closedNow(this, h);
                if (closed != null) show(closedPage(closed));
                else if (SiteTime.exhausted(this, h)) show(timeUpPage(h));
                if (showingBlock) {
                    MusicNote.gone(this);
                    return;
                }
            }
            if (playing || MusicNote.shown) MusicNote.show(this, s.length() > 1 ? s.substring(1).replaceFirst("\\s*[-|]\\s*YouTube Music$", "") : "", playing);
        });
    }

    // ---------- a daily time allowance for the site (screenTime.siteLimits): counted while the page is on screen ----------

    private final android.os.Handler tickHandler = new android.os.Handler(android.os.Looper.getMainLooper());
    private final Runnable siteTick = new Runnable() {
        @Override
        public void run() {
            if (away) {
                if (music() && web != null) awayTick();
                tickHandler.postDelayed(this, 5000);
                return;
            }
            if (QuietMode.closeOurs(YoutubeAddonActivity.this, ours())) {
                hush();
                tickHandler.postDelayed(this, 5000);
                return;
            }
            try {
                String u = web == null ? null : web.getUrl();
                String h = u != null && u.startsWith("http") ? SitePolicy.hostOf(u) : null;
                if (h != null && !showingBlock) {
                    SiteTime.add(YoutubeAddonActivity.this, h, 5000);
                    String closed = SiteSchedules.closedNow(YoutubeAddonActivity.this, h);
                    if (closed != null) show(closedPage(closed));
                    else if (SiteTime.exhausted(YoutubeAddonActivity.this, h)) show(timeUpPage(h));
                }
            } catch (RuntimeException ignored) {
                // a counting problem must never break the page
            }
            tickHandler.postDelayed(this, 5000);
        }
    };

    /** Website hours: the site is closed at this hour. */
    private String closedPage(String why) {
        return page("Closed right now", esc(why), homeButton());
    }

    private String timeUpPage(String host) {
        return page("Time is up for today", esc(SiteTime.message(this, host)), "<a class=b href='" + SCHEME + "://moretime'>Ask for more time</a>");
    }

    private void open(String url) {
        String page = decide(url);
        if (page != null) {
            show(page);
            return;
        }
        // Leaving a page that did not open: forget its copies in the history, so back never lands on one.
        if (showingBlock) clearHistoryNext = true;
        showingBlock = false;
        lastAllowed = url;
        web.stopLoading();
        if (ownHome() && isHome(url)) {
            openOwnHome();
            return;
        }
        loadingOn();
        web.loadUrl(url);
    }

    // ---------- our own home page ("Only what I allow"): the allowed channels and their newest videos, without YouTube's own page ----------

    private boolean ownHome() {
        return !music() && ("channels".equals(mode()) || "restricted".equals(mode()));
    }

    private static boolean isHome(String url) {
        return url != null && SitePolicy.youtubeKind(url) == SitePolicy.YT_HOME;
    }

    private void openOwnHome() {
        final java.util.ArrayList<String> handles = new java.util.ArrayList<>();
        String html = null;
        try {
            JSONArray channels = new JSONArray(), videos = new JSONArray();
            JSONArray a = policy().optJSONArray("sites");
            for (int i = 0; a != null && i < a.length(); i++) {
                JSONObject s = a.optJSONObject(i);
                if (s == null || SitePolicy.isExpired(s)) continue;
                String thumb = s.optString("thumb", "");
                if (!thumb.startsWith("https://")) thumb = "";
                if ("youtube".equals(s.optString("type"))) {
                    String handle = s.optString("id", "");
                    if (!handle.matches("@[a-z0-9._-]{3,30}")) continue;
                    handles.add(handle);
                    channels.put(new JSONObject().put("h", handle).put("t", s.optString("label", handle).replaceFirst("^YouTube channel ", "")).put("i", thumb));
                } else {
                    String u = s.optString("url", ""), h = SitePolicy.hostOf(u);
                    if (h == null || "music.youtube.com".equals(h) || !(SitePolicy.isYoutubeHost(h) || "youtu.be".equals(h))) continue;
                    String id = SitePolicy.youtubeVideoId(u);
                    String t = s.optString("label", "");
                    if (id != null) videos.put(new JSONObject().put("v", id).put("t", "YouTube video".equals(t) ? "" : t));
                }
            }
            String page = YoutubeScripts.load("youtube_home.html");
            if (page != null) html = page.replace("__LG_DATA__", new JSONObject().put("channels", channels).put("videos", videos).put("downloads", lookData().optJSONArray("downloads")).put("ask", AskRules.any(this)).put("open", "restricted".equals(mode()))
                    .put("search", "restricted".equals(mode()) || policy().optBoolean("youtubeSearch", true)).put("dl", Downloads.allowed(this)).toString().replace("</", "<\\/"));
        } catch (Exception ignored) {
        }
        if (html == null) { // never leave the screen empty: YouTube's own page with the list on it, as before
            loadingOn();
            web.loadUrl(home());
            return;
        }
        homeNews.clear();
        web.loadDataWithBaseURL(HOME_YT, html, "text/html", "utf-8", HOME_YT);
        YtChannels.load(this, handles, c -> runOnUiThread(() -> {
            if (web == null || isFinishing()) return;
            homeNews.put(c.optString("h"), c);
            tellHome(web, c);
        }));
    }

    /** What the channels sent so far: told to the page again when it (re)appears, also after Back. */
    private final Map<String, JSONObject> homeNews = new java.util.LinkedHashMap<>();

    private static void tellHome(WebView view, JSONObject c) {
        view.evaluateJavascript("window.lgHome&&lgHome.channel(" + c.toString().replace("</", "<\\/") + ")", null);
    }

    private void show(String html) {
        trusted = false;
        showingBlock = true;
        loadingOff();
        web.loadDataWithBaseURL("about:blank", html, "text/html", "utf-8", null);
    }

    // ---------- the rules ----------

    /** Null when `url` may open, otherwise the page to show instead. Also sets `trusted`. */
    private String decide(String url) {
        trusted = false;
        String host = SitePolicy.hostOf(url);
        if (host == null || url.startsWith("about:") || url.startsWith("data:") || url.startsWith("blob:")) return null;
        String h = host.toLowerCase(java.util.Locale.ROOT);
        boolean yt = SitePolicy.isYoutubeHost(h) || "youtu.be".equals(h);
        // Signing in to YouTube and its consent page are fine; nothing else opens here.
        // Signing in opens only when the parent allowed it; YouTube's consent page and Google's page parts are fine.
        if (SitePolicy.isYoutubeSignIn(url) && !policy().optBoolean("youtubeSignIn", false))
            return notAllowed(url, "Signing in to " + name() + " is turned off on this phone.", homeButton());
        if (!yt) {
            if (SitePolicy.isYoutubeSignIn(url) || h.equals("consent.youtube.com") || h.endsWith(".gstatic.com")) return null;
            return notAllowed(url, "Only " + name() + " opens in this app.", homeButton());
        }
        // The two icons never open each other's pages: no YouTube videos in Music, no Music in YouTube.
        boolean musicHost = "music.youtube.com".equals(h);
        if (music() && !musicHost) return notAllowed(url, "Only YouTube Music opens in this app. YouTube has its own icon.", homeButton());
        if (!music() && musicHost) return notAllowed(url, "YouTube Music has its own icon.", homeButton());
        String closedNow = SiteSchedules.closedNow(this, h);
        if (closedNow != null) return closedPage(closedNow); // website hours: closed at this hour
        if (SiteTime.exhausted(this, h)) return timeUpPage(h); // the day's allowance for this site is used up
        String m = mode();
        if ("blocked".equals(m)) return offPage();
        String video = SitePolicy.youtubeVideoId(url);
        if (video != null && allowedVideoIds().contains(video)) { trusted = true; return null; }
        List<SitePolicy.Site> list = sites();
        String handle = music() ? null : SitePolicy.youtubeChannelHandle(url);
        if (handle != null && SitePolicy.youtubeChannelAllowed(handle, list)) { trusted = true; return null; }
        if (video != null && !music()) {
            String known = YoutubeLookup.cached(this, video);
            if (known != null && !known.isEmpty() && SitePolicy.youtubeChannelAllowed(known, list)) { trusted = true; return null; }
            if (known == null && "channels".equals(m) && SitePolicy.hasYoutubeChannels(list)) {
                YoutubeLookup.start(this, video, () -> runOnUiThread(() -> { if (!isFinishing()) open(url); }));
                return page("Checking this video…", "Making sure it is from an allowed channel.", "");
            }
        }
        if ("open".equals(m)) return null;
        int kind = SitePolicy.youtubeKind(url);
        if (kind == SitePolicy.YT_HOME) return null; // its feed is emptied and the allowed ones are shown (scripts)
        if ("restricted".equals(m)) {
            if (SitePolicy.youtubeRestrictedAllows(url)) return null;
            return notAllowed(url, "This part of " + name() + " is not available.", homeButton());
        }
        // Searching, to find videos to ask for: the ones not allowed show covered, with "Ask for access".
        if (kind == SitePolicy.YT_SEARCH && policy().optBoolean("youtubeSearch", true)) return null;
        // Music: artist, album, playlist and Library pages open so the child can look through them and ask (pictures of what is not approved stay hidden,
        // and playing is still limited to the approved songs).
        if (music() && "channels".equals(m) && policy().optBoolean("youtubeSearch", true)) {
            String pth = Uri.parse(url).getPath();
            if (pth == null) pth = "";
            if (pth.startsWith("/channel/") || pth.startsWith("/browse/") || pth.startsWith("/playlist") || pth.equals("/library") || pth.startsWith("/library/")) return null;
        }
        return notAllowed(url, music() ? "Only the music that was allowed opens here." : "Only the YouTube channels and videos that were allowed open here.",
                askButton(url, music() ? "Ask for this song" : "Ask for access") + homeButton());
    }

    private String offPage() {
        String msg = policy().optString("youtubeOffMessage", "");
        if (msg.isEmpty()) msg = "Sorry, " + name() + " is not available right now. Ask your administrator to open it.";
        return page(name() + " is off", esc(msg), askButton(home(), "Ask to open " + name()));
    }

    private class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            String url = request.getUrl().toString();
            if (url.startsWith(SCHEME + "://")) { action(Uri.parse(url)); return true; }
            if (!request.isForMainFrame()) return false;
            if (!url.startsWith("http")) return true; // no other apps from here (intent:, market:...)
            String page = decide(url);
            if (page != null) { show(page); return true; }
            showingBlock = false;
            lastAllowed = url;
            return false;
        }

        @Override
        public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
            super.doUpdateVisitedHistory(view, url, isReload);
            if (url == null || !url.startsWith("http")) return;
            // YouTube moves between pages without loading them: check each one.
            String page = decide(url);
            if (page != null) { view.stopLoading(); show(page); }
            else {
                showingBlock = false;
                lastAllowed = url;
                view.evaluateJavascript("window.__mdmTrusted=" + trusted + ";", null);
                // YouTube's own "Home" button: our home page instead (looked at a moment later, so our page coming back is not opened twice).
                if (ownHome() && isHome(url)) slow.postDelayed(() -> {
                    if (web == view && !isFinishing() && ownHome()) view.evaluateJavascript("location.pathname==='/'&&!window.lgHome", v -> { if ("true".equals(v)) openOwnHome(); });
                }, 700);
            }
        }

        @Override
        public void onPageCommitVisible(WebView view, String url) {
            loadingOff();
            scripts(view, url);
        }

        /** No internet: the phone's own page instead of Chrome's, with the way to what is on the phone. */
        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, android.webkit.WebResourceError error) {
            if (!request.isForMainFrame()) return;
            int e = error.getErrorCode();
            if (e != ERROR_HOST_LOOKUP && e != ERROR_CONNECT && e != ERROR_TIMEOUT && e != ERROR_IO) return;
            boolean some = !Downloads.all(YoutubeAddonActivity.this, music()).isEmpty();
            show(offlinePage(some));
        }

        @Override
        public boolean onRenderProcessGone(WebView view, android.webkit.RenderProcessGoneDetail detail) {
            runOnUiThread(YoutubeAddonActivity.this::rebuildWeb);
            return true;
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            if (clearHistoryNext && url != null && url.startsWith("http")) {
                clearHistoryNext = false;
                view.clearHistory(); // only the page now showing stays in the back list
            }
            // Back from a stale copy of a blocked page (restored from the history) goes to the last allowed page too.
            if ("about:blank".equals(url)) showingBlock = true;
            if (url != null && url.startsWith("http")) loadingOff();
            if (ownHome() && isHome(url)) for (JSONObject c : homeNews.values()) tellHome(view, c);
            scripts(view, url);
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            try {
                String url = request.getUrl().toString();
                if (url.endsWith("/lockguard.jpg")) {
                    java.util.List<String> parts = request.getUrl().getPathSegments();
                    java.io.File f = parts.size() == 3 && parts.get(1).matches("[A-Za-z0-9_-]{11}") ? Downloads.picture(YoutubeAddonActivity.this, parts.get(1)) : null;
                    if (f == null || !f.exists()) return empty(404);
                    return new WebResourceResponse("image/jpeg", null, 200, "OK", new HashMap<>(), new java.io.FileInputStream(f));
                }
                JSONObject p = policy();
                if (adsOff(p) && YoutubeScripts.isAdRequest(url)) return empty(204);
                String guard = p.optString("pictureGuard", "off");
                // Search results shown with skin covered: YouTube's video pictures get the skin covering.
                if ("off".equals(guard) && "skin".equals(p.optString("youtubeSearchPictures", "hide")) && "channels".equals(mode())
                        && url.matches("^https://i[0-9]?\\.ytimg\\.com/vi(_webp)?/.*")) guard = "skin";
                if (!trusted && !allowedOnly(url) && ("nudity".equals(guard) || "skin".equals(guard)) && isPicture(request) && !allowedThumb(url))
                    return filteredPicture(request, guard, p.optString("skinWho", "all"), p.optString("pictureRemove", "nudity"));
            } catch (Exception ignored) {
                // never break the page because of a problem here
            }
            return null;
        }
    }

    private void scripts(WebView view, String url) {
        if (url == null || !url.startsWith("http")) return;
        JSONObject p = policy();
        StringBuilder js = new StringBuilder("window.__mdmTrusted=" + trusted + ";");
        if (adsOff(p)) { String a = YoutubeScripts.adBlock(); if (a != null) js.append(a); }
        String m = mode();
        if (!music()) { // videos of the kinds the parent closed do not play
            SitePages.look(this);
            String kinds = com.familymdm.agent.sitepolicy.YoutubeKinds.script(p.optJSONArray("youtubeKinds"), m, p.optJSONArray("sites"), p.optBoolean("youtubeSearch", true) ? "app" : "");
            if (kinds != null) js.append(kinds);
        }
        if ("restricted".equals(m) || "channels".equals(m)) {
            if (!music()) js.append(YoutubeRestricted.HIDE_SCRIPT);
            String shelf = shelf("channels".equals(m));
            if (shelf != null) js.append(shelf);
            if (!music()) {
                String cover = coverScript(m);
                if (cover != null) js.append(cover);
            }
        }
        if (music()) {
            if (!p.optBoolean("youtubeSignIn", false)) js.append("window.__mdmNoSignIn=true;");
            if (!"off".equals(p.optString("youtubeDns", "off"))) js.append("window.__mdmRestrict=true;"); // Restricted mode is forced from the dashboard
            String mp = p.optString("musicPictures", "allowed"); // "allowed": art only for approved songs; "hide": none; "show": everything
            if (!"show".equals(mp)) js.append("window.__mdmPics='" + ("hide".equals(mp) ? "hide" : "allowed") + "';");
            String clean = YoutubeScripts.load("music_clean.js");
            if (clean != null) js.append(clean);
            // Search results and artist / album pages: an "Ask" button under each item (sent without leaving the page).
            if ("channels".equals(m) && p.optBoolean("youtubeSearch", true)) {
                String ask = YoutubeScripts.load("music_ask.js");
                if (ask != null) js.append(ask);
            }
        }
        if ("skin".equals(p.optString("pictureGuard", "off"))) { String v = YoutubeScripts.load("video_skin.js"); if (v != null) js.append(v); }
        if (Downloads.allowed(this)) { String d = YoutubeScripts.load("youtube_download.js"); if (d != null) js.append(d); }
        if (!music()) {
            String look = YoutubeScripts.load("youtube_look.js");
            try {
                if (look != null) js.append(look.replace("__MDM_DATA__", lookData().toString().replace("</", "<\\/")));
            } catch (Exception ignored) {
                // YouTube's page as it is
            }
        }
        told = "";
        // Our own home page needs none of these: everything on it is allowed.
        view.evaluateJavascript(ownHome() && isHome(url) ? "if(!window.lgHome){" + js + "}" : js.toString(), null);
    }

    /** Covers the videos that may not be watched (every page in "Only what I allow"; suggestions in Restricted). */
    private String coverScript(String mode) {
        try {
            JSONArray ch = new JSONArray(), vids = new JSONArray();
            for (SitePolicy.Site s : sites()) if ("youtube".equals(s.type) && s.live()) ch.put(new JSONObject().put("h", s.id));
            for (String id : allowedVideoIds()) vids.put(new JSONObject().put("v", id));
            return YoutubeScripts.cover(new JSONObject().put("cover", mode).put("channels", ch).put("videos", vids)
                    .put("askSearch", "channels".equals(mode) && policy().optBoolean("youtubeSearch", true))
                    .put("askPictures", policy().optString("youtubeSearchPictures", "hide")).toString());
        } catch (Exception e) {
            return null;
        }
    }

    /** "Your channels", "Your videos" and "Ask for a channel or video" on YouTube's home page. */
    private String shelf(boolean ask) {
        try {
            JSONArray channels = new JSONArray(), videos = new JSONArray();
            JSONArray a = policy().optJSONArray("sites");
            for (int i = 0; a != null && i < a.length(); i++) {
                JSONObject s = a.optJSONObject(i);
                if (s == null || SitePolicy.isExpired(s)) continue;
                String thumb = s.optString("thumb", "");
                if (!thumb.startsWith("https://") || (music() && "hide".equals(policy().optString("musicPictures", "allowed")))) thumb = "";
                if ("youtube".equals(s.optString("type"))) {
                    if (music()) continue; // channels are YouTube's, not Music's
                    String handle = s.optString("id", "");
                    if (handle.matches("@[a-z0-9._-]{3,30}"))
                        channels.put(new JSONObject().put("h", handle).put("t", s.optString("label", handle).replaceFirst("^YouTube channel ", "")).put("i", thumb));
                } else {
                    String u = s.optString("url", ""), h = SitePolicy.hostOf(u);
                    if ("music.youtube.com".equals(h) != music()) continue; // Music lists songs, YouTube lists videos
                    String id = h != null && (SitePolicy.isYoutubeHost(h) || "youtu.be".equals(h)) ? SitePolicy.youtubeVideoId(u) : null;
                    if (id != null) {
                        String t = s.optString("label", "");
                        videos.put(new JSONObject().put("v", id).put("t", "YouTube video".equals(t) ? "" : t).put("i", thumb));
                    }
                }
            }
            JSONArray downloads = Downloads.forPages(this, music());
            if (channels.length() == 0 && videos.length() == 0 && !ask && downloads.length() == 0 && !Downloads.allowed(this)) return null;
            return YoutubeScripts.shelf(new JSONObject().put("channels", channels).put("videos", videos).put("ask", ask).put("downloads", downloads)
                    .put("music", music()).put("dl", Downloads.allowed(this)).put("nopics", music() && "hide".equals(policy().optString("musicPictures", "allowed"))).toString());
        } catch (Exception e) {
            return null;
        }
    }

    // ---------- "Ask for a channel or video" ----------

    private void action(Uri u) {
        String what = u.getHost() == null ? "" : u.getHost();
        if ("ask".equals(what)) {
            show(askPage(u.getQueryParameter("u")));
        } else if ("moretime".equals(what)) {
            Agent.addAppRequest(this, "time", null, null); // shows on the dashboard as "More screen time" with 15 / 30 / 60 minute buttons
            AgentService.requestSync();
            Say.it(this, "Your parent was asked for more time.", true);
        } else if ("request".equals(what)) {
            String target = u.getQueryParameter("u");
            if (target != null && !target.isEmpty()) {
                Agent.addSiteRequest(this, target, u.getQueryParameter("note"));
                AgentService.requestSync();
            }
            if ("1".equals(u.getQueryParameter("stay"))) Say.it(this, "Asked. Your parent gets it on the dashboard.", true); // from a search result: stay on the page
            else show(page("Sent", "Your parent sees it on the dashboard. Once it is allowed, it opens here.", homeButton()));
        } else if ("download".equals(what)) {
            DownloadSheetActivity.open(this, u.getQueryParameter("u"), music() || "music".equals(u.getQueryParameter("k")));
        } else if ("delete".equals(what)) {
            final String delId = u.getQueryParameter("id");
            if (delId != null && delId.matches("[A-Za-z0-9_-]{11}")) {
                new android.app.AlertDialog.Builder(this)
                        .setMessage("Delete this download from the phone?")
                        .setPositiveButton("Delete", (d, w) -> {
                            Downloads.remove(this, delId);
                            Say.it(this, "Deleted from the phone.", false);
                            open(home()); // the home page shows what is left
                        })
                        .setNegativeButton("Keep", null)
                        .show();
            }
        } else if ("downloads".equals(what)) {
            startActivity(new Intent(this, DownloadsActivity.class).putExtra("music", music()));
        } else if ("play".equals(what)) {
            startActivity(new Intent(this, DownloadPlayerActivity.class).putExtra("id", u.getQueryParameter("id")));
        } else if ("home".equals(what)) {
            open(home());
        } else if ("back".equals(what)) {
            if (!backToAllowed()) finish();
        }
    }

    private String offlinePage(boolean downloads) {
        String css = "body{margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#0f0f0f;color:#f1f1f1;font-family:Roboto,Arial,sans-serif;text-align:center;padding:0 40px;box-sizing:border-box}"
                + "svg{width:96px;height:96px;fill:#717171}h1{font-size:20px;font-weight:500;margin:22px 0 8px}p{margin:0;color:#aaa;font-size:15px;line-height:21px}"
                + "a{display:block;margin-top:14px;height:40px;line-height:40px;border-radius:20px;padding:0 18px;font-size:14px;font-weight:500;text-decoration:none;background:#3ea6ff;color:#0f0f0f}a.o{background:none;color:#3ea6ff;margin-top:6px}";
        return "<!doctype html><meta name=viewport content='width=device-width,initial-scale=1'><style>" + css + "</style>"
                + "<svg viewBox='0 0 24 24'><path d='M4.4 3.2L3.200 4.400l3 3A15 15 0 001 10l1.700 1.900a12.500 12.500 0 015.400-2.700l2.200 2.200a9.500 9.500 0 00-5.200 2.800l1.700 1.900a7 7 0 015.800-2.200L20 21.200 21.200 20zM12 17.200a2.200 2.200 0 100 4.400 2.200 2.200 0 000-4.400zM23 10a16 16 0 00-12.700-3.700l2.300 2.300A13.400 13.400 0 0121.300 11.900zM18.900 14.200a9.500 9.500 0 00-3.200-2.100l2.300 2.900z'/></svg>"
                + "<h1>You're offline</h1><p>" + (downloads ? (music() ? "Your downloaded songs still play." : "Your downloads still play.") : "Check the Wi-Fi or mobile data.") + "</p>"
                + (downloads ? "<a href='" + SCHEME + "://downloads'>Go to downloads</a><a class=o href='" + SCHEME + "://home'>Try again</a>" : "<a href='" + SCHEME + "://home'>Try again</a>");
    }

    private String askPage(String url) {
        boolean known = url != null && !url.isEmpty();
        boolean mu = music();
        String field = known
                ? "<p>" + esc(url) + "</p><input type=hidden name=w value='x'>"
                : "<input name=w autocomplete=off placeholder='" + (mu ? "The name of a song, album or artist, or a link" : "A link, or the name of a channel or video") + "'>";
        String searchBase = mu ? "https://music.youtube.com/search?q=" : "https://www.youtube.com/results?search_query=";
        return page(known ? "Ask your parent" : (mu ? "Ask for a song, album or artist" : "Ask for a channel or video"), known ? "Your parent gets this on the dashboard." : "Paste a link, or write what you are looking for.",
                "<form onsubmit=\"var v=this.w.value.trim();if(!v)return false;var u=this.u.value||(/youtu\\.?be|youtube\\.com|^https?:/i.test(v)?(v.indexOf('://')<0?'https://'+v:v):'" + searchBase + "'+encodeURIComponent(v));"
                        + "location.href='" + SCHEME + "://request?u='+encodeURIComponent(u)+'&note='+encodeURIComponent(this.n.value.trim());return false\">"
                        + "<input type=hidden name=u value='" + (known ? esc(url) : "") + "'>" + field
                        + "<textarea name=n rows=3 placeholder='Message to your parent (optional)'></textarea>"
                        + "<button class=b>Send</button></form>" + homeButton());
    }

    private String askButton(String url, String label) {
        if (!AskRules.any(this) || "blocked".equals(mode()) && !AskRules.sites(this)) return "";
        return "<a class=b href='" + SCHEME + "://ask?u=" + Uri.encode(url) + "'>" + esc(label) + "</a>";
    }

    private String homeButton() {
        return "<a class='b o' href='" + SCHEME + "://home'>Go to " + name() + "'s home page</a>";
    }

    private String notAllowed(String url, String reason, String buttons) {
        buttons = "<a class=b href='" + SCHEME + "://back'>Go back</a>" + buttons.replace("class=b href='" + SCHEME + "://ask", "class='b o' href='" + SCHEME + "://ask");
        SitePages.look(this);
        return com.familymdm.agent.sitepolicy.BlockedPage.raw(com.familymdm.agent.sitepolicy.BlockedPage.titleFor(url), reason == null ? "" : "<p>" + esc(reason) + "</p>", buttons);
    }

    private String page(String title, String body, String buttons) {
        SitePages.look(this);
        return com.familymdm.agent.sitepolicy.BlockedPage.raw(title, body == null || body.isEmpty() ? "" : "<p>" + body + "</p>", buttons);
    }

    private static String esc(String s) {
        return s == null ? "" : Html.escapeHtml(s);
    }

    // ---------- pictures: the same checks as the family Browser ----------

    private static boolean isPicture(WebResourceRequest r) {
        if (!"GET".equalsIgnoreCase(r.getMethod()) || r.isForMainFrame()) return false;
        for (Map.Entry<String, String> e : r.getRequestHeaders().entrySet())
            if ("accept".equalsIgnoreCase(e.getKey()) && e.getValue() != null && e.getValue().startsWith("image/")) return true;
        String path = r.getUrl().getPath() == null ? "" : r.getUrl().getPath().toLowerCase(java.util.Locale.ROOT);
        return path.endsWith(".jpg") || path.endsWith(".jpeg") || path.endsWith(".png") || path.endsWith(".webp");
    }

    /** A picture of a video from an allowed channel (their newest videos on our home page). */
    private boolean allowedOnly(String url) {
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("^https://i[0-9]?\\.ytimg\\.com/vi(?:_webp)?/([A-Za-z0-9_-]{11})/").matcher(url);
        if (!m.find()) return false;
        String h = YoutubeLookup.cached(this, m.group(1));
        return h != null && !h.isEmpty() && SitePolicy.youtubeChannelAllowed(h, sites());
    }

    /** Thumbnails of allowed videos show as they are. */
    private boolean allowedThumb(String url) {
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("^https://i[0-9]?\\.ytimg\\.com/vi(?:_webp)?/([A-Za-z0-9_-]{11})/").matcher(url);
        return m.find() && allowedVideoIds().contains(m.group(1));
    }

    private WebResourceResponse filteredPicture(WebResourceRequest r, String guard, String who, String remove) {
        try {
            String url = r.getUrl().toString();
            HttpURLConnection con = (HttpURLConnection) new URL(url).openConnection();
            con.setConnectTimeout(10000);
            con.setReadTimeout(15000);
            for (Map.Entry<String, String> e : r.getRequestHeaders().entrySet()) con.setRequestProperty(e.getKey(), e.getValue());
            String cookie = CookieManager.getInstance().getCookie(url);
            if (cookie != null) con.setRequestProperty("Cookie", cookie);
            if (con.getResponseCode() != 200) return null;
            String type = con.getContentType() == null ? "image/jpeg" : con.getContentType().split(";")[0].trim();
            byte[] raw;
            try (InputStream in = con.getInputStream()) {
                ByteArrayOutputStream all = new ByteArrayOutputStream();
                byte[] b = new byte[32768];
                for (int n; (n = in.read(b)) > 0; ) {
                    all.write(b, 0, n);
                    if (all.size() > 8 * 1024 * 1024) return empty(204);
                }
                raw = all.toByteArray();
            }
            if (type.contains("svg")) return new WebResourceResponse(type, null, 200, "OK", new HashMap<>(), new ByteArrayInputStream(raw));
            byte[] out = new ProxyPictureFilter(getApplicationContext(), guard, who, remove).filter(raw);
            if (out == null) return new WebResourceResponse(type, null, 200, "OK", new HashMap<>(), new ByteArrayInputStream(raw));
            return new WebResourceResponse("image/png", null, 200, "OK", new HashMap<>(), new ByteArrayInputStream(out));
        } catch (Exception e) {
            return null;
        }
    }

    private static WebResourceResponse empty(int code) {
        return new WebResourceResponse("text/plain", "utf-8", code, code == 204 ? "No Content" : "Blocked", new HashMap<>(), new ByteArrayInputStream(new byte[0]));
    }
}
