package com.familymdm.agent;

import android.app.Activity;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.webkit.WebView;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import com.familymdm.agent.sitepolicy.SitePolicy;
import com.familymdm.agent.sitepolicy.YoutubeRestricted;

import org.json.JSONObject;

import java.util.List;

/**
 * The Browser add-on's own icon and screen: a single-tab WebView that only opens pages on this
 * phone's own allowlist -- the exact same policy.sites the dashboard already sends down, enforced
 * the same way the separate standalone Browser app enforces it when it's running under this same
 * agent. Reached only once an administrator turns it on from Add-ons (see
 * AdminActivity.buildAddonsSection() and BrowserAddon.setEnabled()); this is deliberately a smaller
 * single-tab browser, not the full tabbed one the standalone app is -- no tabs, no desktop mode, no
 * shortcut menu yet, just the core "only allowed pages open, everything else can be requested or
 * unlocked with the master code" behavior.
 */
public class BrowserAddonActivity extends Activity {
    private static final String HOME_URL = "about:home";
    private static final Uri BRIDGE = Uri.parse("content://com.familymdm.agent.provider");

    private WebView webView;
    private FrameLayout contentHost;
    private LinearLayout overlay;
    private EditText addressBar;
    private final java.util.Set<String> reportedHostsThisSession = new java.util.HashSet<>();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.addView(buildToolbar());

        contentHost = new FrameLayout(this);
        root.addView(contentHost, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));

        webView = new WebView(this);
        webView.getSettings().setJavaScriptEnabled(true);
        webView.getSettings().setDomStorageEnabled(true);
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return navigateTo(url);
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                try {
                    if (!WebFilter.active(BrowserAddonActivity.this)) return null;
                    String url = request.getUrl().toString();
                    String host = SitePolicy.hostOf(url);
                    if (host == null || !WebFilter.blocks(BrowserAddonActivity.this, host)) return null;
                    // In a blocked category: still fine if it is on the approved list or during a free-browsing window.
                    if (SitePolicy.allowed(url, currentSites()) || browseWindowActive()) return null;
                    if (SitePolicy.sameSiteAs(approvedPageHost, host)) return null; // a page approved by itself still gets its own site's files
                    if (request.isForMainFrame()) runOnUiThread(() -> navigateTo(url));
                    return new WebResourceResponse("text/plain", "utf-8", 403, "Blocked", new java.util.HashMap<String, String>(),
                            new java.io.ByteArrayInputStream(new byte[0]));
                } catch (Exception e) {
                    return null; // never break a page because the filter hit a problem
                }
            }

            @Override
            public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
                super.doUpdateVisitedHistory(view, url, isReload);
                if (url == null || !SitePolicy.isYoutubeHost(SitePolicy.hostOf(url))) return;
                // YouTube switches video or page in place (no page load), so this is the only signal.
                if (navigateTo(url)) {
                    view.stopLoading();
                    view.loadUrl("about:blank"); // otherwise the video keeps playing sound under the blocked screen
                }
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
                // The main page only (not a frame inside it): which pictures apply here, and whose files an approved page may load.
                applyPictures(url);
                if (url != null && !SitePolicy.sameSiteAs(approvedPageHost, SitePolicy.hostOf(url))) approvedPageHost = null;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (url != null && WebFilter.youtubeRestricted(BrowserAddonActivity.this) && isYoutubeAddress(url)) {
                    view.evaluateJavascript(YoutubeRestricted.HIDE_SCRIPT, null);
                }
                if (!HOME_URL.equals(url) && !"about:blank".equals(url)) addressBar.setText(url);
            }
        });
        contentHost.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setUpPullToRefresh();

        setContentView(root);
        load(HOME_URL);
    }

    @Override
    protected void onResume() {
        super.onResume();
        QuietMode.closeOurs(this, "browser");
        try {
            JSONObject policy = new JSONObject(Agent.prefs(this).getString("policy", "{}"));
            WebFilter.setExtras(this, policy.optJSONArray("filterExtras"));
            WebFilter.setPolicy(this, policy.optString("browserFilter", "off"), policy.optString("browserFilterBase", ""));
            WebFilter.setYoutubeMode(this, policy.optString("youtubeMode", "channels"));
            applyPictures(webView.getUrl());
        } catch (Exception e) {
            WebFilter.setPolicy(this, "off", "");
            WebFilter.setYoutubeMode(this, "channels");
        }
        tickHandler.removeCallbacks(siteTick);
        tickHandler.postDelayed(siteTick, 1000);
    }

    @Override
    protected void onPause() {
        super.onPause();
        tickHandler.removeCallbacks(siteTick);
    }

    // ---------- a daily time allowance for a site (screenTime.siteLimits): counted while its page is on screen ----------

    private final android.os.Handler tickHandler = new android.os.Handler(android.os.Looper.getMainLooper());
    private final Runnable siteTick = new Runnable() {
        @Override
        public void run() {
            if (QuietMode.closeOurs(BrowserAddonActivity.this, "browser")) return; // onResume starts the clock again
            try {
                String u = webView == null ? null : webView.getUrl();
                String h = u != null && u.startsWith("http") ? SitePolicy.hostOf(u) : null;
                boolean covered = overlay != null && overlay.getVisibility() == View.VISIBLE;
                if (h != null && !covered) {
                    SiteTime.add(BrowserAddonActivity.this, h, 5000);
                    String closed = SiteSchedules.closedNow(BrowserAddonActivity.this, h);
                    if (closed != null) {
                        showClosed(closed);
                        webView.loadUrl("about:blank");
                    } else if (SiteTime.exhausted(BrowserAddonActivity.this, h)) {
                        showTimeUp(h);
                        webView.loadUrl("about:blank"); // otherwise a video keeps playing under the message
                    }
                }
            } catch (RuntimeException ignored) {
                // a counting problem must never break the page
            }
            tickHandler.postDelayed(this, 5000);
        }
    };

    /** Website hours: this site is closed at this hour. */
    private void showClosed(String why) {
        webView.setVisibility(View.GONE);
        ensureOverlay();
        overlay.removeAllViews();
        overlay.addView(Ui.titleText(this, "Closed right now"));
        overlay.addView(Ui.body(this, why, true));
    }

    private void showTimeUp(String host) {
        webView.setVisibility(View.GONE);
        ensureOverlay();
        overlay.removeAllViews();
        overlay.addView(Ui.titleText(this, "Time is up for today"));
        overlay.addView(Ui.body(this, SiteTime.message(this, host), true));
        overlay.addView(Ui.button(this, "Ask for more time", Ui.TONAL, v -> {
            Agent.addAppRequest(this, "time", null, null);
            AgentService.requestSync();
            toast("Your parent was asked for more time.");
        }));
        overlay.addView(Ui.button(this, "Go to the start page", Ui.OUTLINED, v -> load(HOME_URL)));
    }

    @Override
    public void onBackPressed() {
        if (webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }

    // ---------- toolbar ----------

    private LinearLayout buildToolbar() {
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        int pad = Ui.dp(this, 8);
        bar.setPadding(pad, pad, pad, pad);

        LinearLayout nav = new LinearLayout(this);
        nav.addView(Ui.button(this, "<", Ui.OUTLINED, v -> { if (webView.canGoBack()) webView.goBack(); }));
        nav.addView(Ui.button(this, "Reload", Ui.OUTLINED, v -> webView.reload()));
        bar.addView(nav);

        addressBar = Ui.field(this, "Address");
        addressBar.setSingleLine(true);
        addressBar.setImeOptions(EditorInfo.IME_ACTION_GO);
        addressBar.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_GO || (event != null && event.getKeyCode() == KeyEvent.KEYCODE_ENTER)) {
                load(addressBar.getText().toString().trim());
                return true;
            }
            return false;
        });
        bar.addView(addressBar, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        return bar;
    }

    // ---------- navigation + allowlist enforcement ----------

    private void load(String url) {
        hideOverlay();
        if (HOME_URL.equals(url) || url.isEmpty()) {
            webView.loadDataWithBaseURL(null, homeHtml(), "text/html", "utf-8", null);
            addressBar.setText("");
            return;
        }
        String full = url.contains("://") ? url : "https://" + url;
        if (WebFilter.youtubeRestricted(this) && isYoutubeAddress(full)) {
            java.util.Map<String, String> headers = new java.util.HashMap<>();
            headers.put(YoutubeRestricted.RESTRICT_HEADER, YoutubeRestricted.RESTRICT_VALUE);
            webView.loadUrl(full, headers);
        } else {
            webView.loadUrl(full);
        }
    }

    // ---------- pull down to refresh, like every other browser ----------

    private float pullFromY = -1;
    private TextView pullHint;

    /** Pulling the page down while it is at its top reloads it. A small label says what will happen; the page itself still gets every touch. */
    private void setUpPullToRefresh() {
        float density = getResources().getDisplayMetrics().density;
        final float show = 40 * density, go = 120 * density;
        pullHint = new TextView(this);
        pullHint.setTextColor(0xFFFFFFFF);
        pullHint.setTextSize(14);
        pullHint.setGravity(Gravity.CENTER);
        pullHint.setBackgroundColor(0xCC37474F);
        pullHint.setPadding((int) (16 * density), (int) (8 * density), (int) (16 * density), (int) (8 * density));
        pullHint.setVisibility(View.GONE);
        contentHost.addView(pullHint, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.TOP | Gravity.CENTER_HORIZONTAL));
        webView.setOnTouchListener((v, ev) -> {
            switch (ev.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    pullFromY = webView.getScrollY() == 0 ? ev.getY() : -1;
                    break;
                case MotionEvent.ACTION_MOVE:
                    if (pullFromY >= 0 && webView.getScrollY() == 0) {
                        float pulled = ev.getY() - pullFromY;
                        if (pulled > show) {
                            pullHint.setText(pulled > go ? "Let go to refresh" : "Pull down to refresh");
                            pullHint.setVisibility(View.VISIBLE);
                        } else {
                            pullHint.setVisibility(View.GONE);
                        }
                    } else {
                        pullFromY = -1;
                        pullHint.setVisibility(View.GONE);
                    }
                    break;
                case MotionEvent.ACTION_UP:
                    if (pullFromY >= 0 && webView.getScrollY() == 0 && ev.getY() - pullFromY > go && webView.getUrl() != null && webView.getUrl().startsWith("http")) webView.reload();
                    pullFromY = -1;
                    pullHint.setVisibility(View.GONE);
                    break;
                default:
                    pullFromY = -1;
                    pullHint.setVisibility(View.GONE);
            }
            return false; // the page still gets the touch
        });
    }

    /** The site of the approved page now on screen (set when a page is allowed, read on the network thread). */
    private volatile String approvedPageHost;

    /** Pictures: the global "No pictures on web pages" does not apply on YouTube and YouTube Music (they have their own choices); other pages keep it. */
    private void applyPictures(String url) {
        boolean noPictures = false;
        try {
            noPictures = new JSONObject(Agent.prefs(this).getString("policy", "{}")).optBoolean("blockImages", false);
        } catch (Exception ignored) {
        }
        if (noPictures && url != null && !SitePolicy.globalNoPicturesApplies(url)) noPictures = false;
        webView.getSettings().setBlockNetworkImage(noPictures);
        webView.getSettings().setLoadsImagesAutomatically(!noPictures);
    }

    /** Returns true (meaning "I handled it, don't load it") when the page is blocked. */
    private boolean navigateTo(String url) {
        if (HOME_URL.equals(url)) {
            load(HOME_URL);
            return true;
        }
        if (SitePolicy.isBlockedAdult(url)) {
            showAdultBlocked();
            return true;
        }
        String hostNow = SitePolicy.hostOf(url);
        String closedNow = hostNow == null ? null : SiteSchedules.closedNow(this, hostNow);
        if (closedNow != null) { // website hours: closed at this hour
            showClosed(closedNow);
            return true;
        }
        if (hostNow != null && SiteTime.exhausted(this, hostNow)) { // the day's allowance for this site is used up
            showTimeUp(hostNow);
            return true;
        }
        boolean imageSearch = Protection.blocksImageSearch(this, url);
        if (imageSearch || com.familymdm.agent.sitepolicy.WordFilter.match(url, BlockedWords.list(this)) != null) {
            webView.setVisibility(View.GONE);
            ensureOverlay();
            overlay.removeAllViews();
            overlay.addView(Ui.titleText(this, "Not available"));
            overlay.addView(Ui.body(this, imageSearch ? "Image search is turned off on this phone." : "This page or search has a blocked word in it.", true));
            overlay.addView(Ui.button(this, "Go to the start page", Ui.TONAL, v -> load(HOME_URL)));
            return true;
        }
        if (WebFilter.youtubeRestricted(this) && isYoutubeAddress(url)) {
            int kind = SitePolicy.youtubeKind(url);
            if (kind == SitePolicy.YT_HOME) {
                hideOverlay();
                webView.loadDataWithBaseURL(null, YoutubeRestricted.searchPageHtml(), "text/html", "utf-8", null);
                return true;
            }
            if (SitePolicy.youtubeRestrictedAllows(url)) {
                hideOverlay();
                return false;
            }
            webView.setVisibility(View.GONE);
            ensureOverlay();
            overlay.removeAllViews();
            overlay.addView(Ui.titleText(this, "Not available"));
            overlay.addView(Ui.body(this, "This part of YouTube isn't available.", true));
            overlay.addView(Ui.button(this, "Go to the start page", Ui.TONAL, v -> load(HOME_URL)));
            return true;
        }
        List<SitePolicy.Site> sites = currentSites();
        if (SitePolicy.allowed(url, sites)) {
            approvedPageHost = SitePolicy.hostOf(url);
            hideOverlay();
            return false;
        }
        int yt = youtubeCheck(url, sites);
        if (yt == YT_ALLOW) {
            hideOverlay();
            return false;
        }
        if (yt == YT_PENDING) return true;
        if (browseWindowActive()) {
            reportNewHostOnce(url);
            hideOverlay();
            return false;
        }
        // Moderate / Strict filter: everything opens except blocked categories, but only once the lists
        // are downloaded and verified; until then this stays "approved sites only".
        if (WebFilter.levelActive(this)) {
            String host = SitePolicy.hostOf(url);
            if (host != null && !WebFilter.blocks(this, host)) {
                hideOverlay();
                return false;
            }
        }
        showBlocked(url);
        return true;
    }

    private static boolean isYoutubeAddress(String url) {
        String host = SitePolicy.hostOf(url);
        return SitePolicy.isYoutubeHost(host) || "consent.youtube.com".equals(host) || "accounts.youtube.com".equals(host);
    }

    private static final int YT_NO = 0, YT_ALLOW = 1, YT_PENDING = 2;

    /**
     * Allowed YouTube channels: a channel's own pages open, and a video opens when YouTube says it
     * belongs to an allowed channel. Everything else on YouTube is not decided here.
     */
    private int youtubeCheck(final String url, List<SitePolicy.Site> sites) {
        String host = SitePolicy.hostOf(url);
        if (!SitePolicy.isYoutubeHost(host) || !SitePolicy.hasYoutubeChannels(sites)) return YT_NO;
        String handle = SitePolicy.youtubeChannelHandle(url);
        if (handle != null) return SitePolicy.youtubeChannelAllowed(handle, sites) ? YT_ALLOW : YT_NO;
        String video = SitePolicy.youtubeVideoId(url);
        if (video == null) return YT_NO;
        String known = YoutubeLookup.cached(this, video);
        if (known == null) {
            YoutubeLookup.start(this, video, () -> runOnUiThread(() -> {
                if (!isFinishing()) load(url); // now the channel is known, so this decides for real
            }));
            webView.setVisibility(View.GONE);
            ensureOverlay();
            overlay.removeAllViews();
            overlay.addView(Ui.titleText(this, "Checking this video…"));
            overlay.addView(Ui.body(this, "Making sure it is from an allowed channel.", true));
            return YT_PENDING;
        }
        return SitePolicy.youtubeChannelAllowed(known, sites) ? YT_ALLOW : YT_NO;
    }

    /** The start page: every allowed site and channel as a big button, nothing else. */
    private String homeHtml() {
        StringBuilder sb = new StringBuilder("<html><head><meta name='viewport' content='width=device-width,initial-scale=1'></head>"
                + "<body style='font-family:sans-serif;padding:24px'><h2>Browser</h2>");
        List<SitePolicy.Site> sites = currentSites();
        if (sites.isEmpty()) {
            sb.append("<p>No sites are allowed yet.</p>");
        } else {
            sb.append("<p>Allowed sites:</p>");
            for (SitePolicy.Site s : sites) {
                sb.append("<a href=\"").append(android.text.Html.escapeHtml(s.url)).append("\" style='display:block;padding:16px;margin:10px 0;"
                        + "background:#eceff1;border-radius:12px;color:#000;text-decoration:none;font-size:17px'>")
                        .append(android.text.Html.escapeHtml(s.label)).append("</a>");
            }
        }
        return sb.append("</body></html>").toString();
    }

    private List<SitePolicy.Site> currentSites() {
        try {
            JSONObject policy = new JSONObject(Agent.prefs(this).getString("policy", "{}"));
            return SitePolicy.parse(policy.optJSONArray("sites"));
        } catch (Exception e) {
            return new java.util.ArrayList<>();
        }
    }

    /** "Browse freely for a while" (a code redeemed on the agent's main screen): true until it expires. */
    private boolean browseWindowActive() {
        return Agent.prefs(this).getLong("browseUntil", 0) > System.currentTimeMillis();
    }

    /** Queues a site visited during a free-browsing window for the administrator's approval, once per host. */
    private void reportNewHostOnce(String url) {
        String host = SitePolicy.hostOf(url);
        if (host == null || !reportedHostsThisSession.add(host)) return;
        Agent.addSiteRequest(this, "https://" + host + "/");
        toast("Free browsing: \"" + host + "\" will need the administrator's approval afterward.");
    }

    // ---------- blocked pages ----------

    private void showAdultBlocked() {
        webView.setVisibility(View.GONE);
        ensureOverlay();
        overlay.removeAllViews();
        overlay.addView(Ui.titleText(this, "Not available"));
        overlay.addView(Ui.body(this, "This kind of site isn't available in this browser.", true));
        overlay.addView(Ui.button(this, "Go to the start page", Ui.TONAL, v -> load(HOME_URL)));
    }

    private void showBlocked(final String url) {
        webView.setVisibility(View.GONE);
        ensureOverlay();
        overlay.removeAllViews();
        overlay.addView(Ui.titleText(this, "This page isn't allowed"));
        String kindOfSite = com.familymdm.agent.sitepolicy.SiteCategory.labelFor(url);
        if (!com.familymdm.agent.sitepolicy.SiteCategory.MISC.equals(kindOfSite)) overlay.addView(Ui.body(this, "Kind of site: " + kindOfSite, true));
        overlay.addView(Ui.body(this, url, true));
        overlay.addView(Ui.button(this, "Ask for just this page", Ui.TONAL, v -> {
            Requests.pickTime(this, url, minutes -> {
                Agent.addSiteRequest(this, url, null, minutes);
                AgentService.requestSync();
                toast("Sent. You get a notification when your parent answers.");
            });
        }));
        final String siteHost = SitePolicy.hostOf(url);
        if (siteHost != null && !SitePolicy.isYoutubeHost(siteHost)) {
            overlay.addView(Ui.button(this, "Ask for the whole site (" + siteHost + ")", Ui.TONAL, v -> {
                Requests.pickTime(this, siteHost, minutes -> {
                    Agent.addSiteRequest(this, "https://" + siteHost + "/", "Wants the whole site.", minutes);
                    AgentService.requestSync();
                    toast("Sent. You get a notification when your parent answers.");
                });
            }));
        }
        // The user code (not the administrator's): opens the whole site (or, on YouTube, this page) for a while, if the parent allows it.
        if (UnlockCode.siteCodesPossible(this)) {
            final String codeType = siteHost != null && !SitePolicy.isYoutubeHost(siteHost) ? "domain" : "exact";
            overlay.addView(Ui.button(this, "I have a code", Ui.TONAL, v -> {
                String why = UnlockCode.adultRefusal(this, url);
                if (why != null) {
                    toast(why);
                    return;
                }
                UnlockCode.ask(this, "Open " + ("domain".equals(codeType) ? siteHost : "this page"), (code, minutes) -> UnlockCode.openSite(this, code, url, codeType, minutes), () -> load(url));
            }));
        }        if (UserActivity.menuOn(this, "codes")) {
            overlay.addView(Ui.button(this, "Allow this page (master code)", Ui.OUTLINED, v -> promptApprove(url, "exact")));
            overlay.addView(Ui.button(this, "Allow the whole site (master code)", Ui.OUTLINED, v -> promptApprove(url, "domain")));
        }
        overlay.addView(Ui.button(this, "Go to the start page", Ui.OUTLINED, v -> load(HOME_URL)));
    }

    private void ensureOverlay() {
        if (overlay == null) {
            overlay = new LinearLayout(this);
            overlay.setOrientation(LinearLayout.VERTICAL);
            int pad = Ui.dp(this, 20);
            overlay.setPadding(pad, pad, pad, pad);
            contentHost.addView(overlay, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        }
        overlay.setVisibility(View.VISIBLE);
    }

    private void hideOverlay() {
        webView.setVisibility(View.VISIBLE);
        if (overlay != null) overlay.setVisibility(View.GONE);
    }

    /** Same door the separate Browser app uses for this (BrowserBridgeProvider), just called
     * in-process since this screen now lives inside the agent that owns it. */
    private void promptApprove(final String url, final String type) {
        final EditText input = Ui.field(this, "Master code");
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        Sheet dialog = Ui.alertDialog(this)
                .setTitle("Master code")
                .setView(input)
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Allow", (d, w) -> {
                    Bundle extras = new Bundle();
                    extras.putString("url", url);
                    extras.putString("type", type);
                    extras.putString("code", input.getText().toString());
                    Bundle result = getContentResolver().call(BRIDGE, "approveSite", null, extras);
                    String err = result == null ? "No response" : result.getString("error");
                    if (err != null) {
                        toast(err);
                    } else {
                        toast("Allowed.");
                        load(url);
                    }
                })
                .create();
        dialog.show();
    }

    private void toast(String s) {
        Say.it(this, s, true);
    }
}
