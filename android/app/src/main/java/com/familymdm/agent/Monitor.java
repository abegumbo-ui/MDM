package com.familymdm.agent;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.graphics.Bitmap;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.view.accessibility.AccessibilityNodeInfo;
import android.widget.Toast;

import com.familymdm.agent.sitepolicy.MessageRules;
import com.familymdm.agent.sitepolicy.PrivateDetails;
import com.familymdm.agent.sitepolicy.WhoWrote;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.util.ArrayDeque;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Two things a parent switches on from the dashboard, both open to the child, never hidden:
 * 1. Message alerts: while a chat app (WhatsApp, Instagram, texts...) or a chat with an AI is on the screen, the text
 *    shown is checked against the dashboard's word list; a match is sent to the parent with the
 *    sentence it was in. Nothing else is kept or sent: no other messages, no other apps. When it is
 *    switched on, the phone shows a notice saying so.
 * 2. Screenshot on request: the parent taps "Take a screenshot" on the dashboard; the phone takes
 *    one picture of the screen, sends it, and shows "A screenshot was sent to your parent".
 * Both use the Agent's accessibility service (Settings → Accessibility → LockGuard, switched on once).
 */
final class Monitor {
    private Monitor() {}

    private static final String PENDING = "msgAlertPending";
    private static final int MAX_PENDING = 40;
    private static final LinkedHashSet<Integer> recent = new LinkedHashSet<>();
    private static long lastScanAt;
    private static volatile List<String> cachedWords;
    private static volatile String cachedFrom;

    static void apply(Context c, JSONObject policy) {
        boolean on = policy.optBoolean("messageAlerts", false);
        JSONArray w = policy.optJSONArray("messageWords");
        StringBuilder sb = new StringBuilder();
        for (int i = 0; w != null && i < w.length(); i++) {
            String s = w.optString(i, "").trim();
            if (!s.isEmpty()) sb.append(sb.length() == 0 ? "" : "\n").append(s);
        }
        boolean searches = policy.optBoolean("recordSearches", false);
        boolean hadSearches = Agent.prefs(c).getBoolean("recordSearches", false);
        Agent.prefs(c).edit().putBoolean("recordSearches", searches).apply();
        if (searches && !hadSearches) tellChild(c, "Searches are kept", "Your parent can see what is searched for on this phone (Google, YouTube, browsers).");
        boolean videos = policy.optBoolean("recordVideos", false);
        boolean hadVideos = Agent.prefs(c).getBoolean("recordVideos", false);
        Agent.prefs(c).edit().putBoolean("recordVideos", videos).apply();
        // Told once more on phones where it was on before TikTok was looked at too.
        if (videos && (!hadVideos || !Agent.prefs(c).getBoolean("videosTikTokTold", false))) {
            tellChild(c, "Videos are listed", "Your parent can see the names of the YouTube and TikTok videos watched on this phone.");
            Agent.prefs(c).edit().putBoolean("videosTikTokTold", true).apply();
        }
        boolean nudity = policy.optBoolean("nudityAlerts", false);
        boolean hadNudity = Agent.prefs(c).getBoolean("nudityAlerts", false);
        PhotoWatch.apply(c, nudity);
        // Told once more on phones where it was on before videos were checked too.
        if (nudity && (!hadNudity || !Agent.prefs(c).getBoolean("nudityVideosTold", false))) {
            tellChild(c, "Photo alerts are on",
                    "New photos and videos on this phone are checked on the phone itself. If one may show nudity, your parent is told when it was saved. It is never sent to anyone.");
            Agent.prefs(c).edit().putBoolean("nudityVideosTold", true).apply();
        }
        boolean was = Agent.prefs(c).getBoolean("msgAlerts", false);
        Agent.prefs(c).edit().putBoolean("msgAlerts", on).putString("msgWords", sb.toString()).apply();
        // Told once more on phones where it was on before chats with an AI were looked at too.
        // ...and before it was said who wrote it.
        if (on && (!was || !Agent.prefs(c).getBoolean("msgAlertsWhoTold", false))) {
            tellChild(c, "Message alerts are on",
                    "Your parent gets the sentence, who wrote it and in which chat, if worrying words (bullying, sexual, self-harm, drugs) appear in chats on this phone, also in chats with an AI.");
            Agent.prefs(c).edit().putBoolean("msgAlertsWhoTold", true).apply();
        }
        boolean details = policy.optBoolean("privateAlerts", false);
        if (details != privates(c)) {
            Agent.prefs(c).edit().putBoolean("privateAlerts", details).apply();
            if (details) tellChild(c, "Private details in chats", "If a card number, a Social Security number, a home address or a password is written in a chat on this phone, your parent is told which kind it was. The number or password itself is not sent.");
        }
        if ((on || details) && !Agent.accessibilityServiceOn(c)) Protection.remindAccessibility(c);
    }

    /** Is there anything to look for in chats? (With only private details on, the list of words is empty.) */
    static boolean on(Context c) {
        return Agent.prefs(c).getBoolean("msgAlerts", false) || privates(c);
    }

    private static boolean privates(Context c) {
        return Agent.prefs(c).getBoolean("privateAlerts", false);
    }

    private static String warnedOf;
    private static long warnedAt;

    /** Said to the child while it is still in the box and not sent yet. */
    private static void warnBeforeSending(Context c, String kind, long now) {
        if (kind.equals(warnedOf) && now - warnedAt < 5 * 60_000L) return;
        warnedOf = kind;
        warnedAt = now;
        tellChildBriefly(c, "That looks like " + kind + ". Don't send it to someone you don't know.");
    }

    private static List<String> words(Context c) {
        String s = Agent.prefs(c).getString("msgWords", "");
        if (!s.equals(cachedFrom) || cachedWords == null) {
            cachedWords = MessageRules.parse(s);
            cachedFrom = s;
        }
        return cachedWords;
    }

    /** Search boxes of browsers, YouTube and the Google app: what is typed there is checked too. */
    static final java.util.Set<String> SEARCH_APPS = java.util.Set.of(
            "com.android.chrome", "org.mozilla.firefox", "com.sec.android.app.sbrowser", "com.brave.browser", "com.opera.browser",
            "com.microsoft.emmx", "com.duckduckgo.mobile.android", "com.google.android.youtube", "com.google.android.googlequicksearchbox",
            "com.familymdm.browser", "com.zhiliaoapp.musically", "com.instagram.android", "com.pinterest");
    private static long lastSearchScanAt;

    /** Worrying words typed into a search box (only with message alerts on). At most every 2 s. */
    static void scanSearch(Context c, String pkg, AccessibilityNodeInfo root) {
        if (root == null || !on(c) || pkg == null || !SEARCH_APPS.contains(pkg)) return;
        long now = System.currentTimeMillis();
        if (now - lastSearchScanAt < 2000) return;
        lastSearchScanAt = now;
        List<String> words = words(c);
        if (words.isEmpty()) return;
        ArrayDeque<AccessibilityNodeInfo> q = new ArrayDeque<>();
        q.add(root);
        int seen = 0;
        while (!q.isEmpty() && seen++ < 400) {
            AccessibilityNodeInfo n = q.poll();
            if (n.isEditable() && n.getText() != null && n.getText().length() >= 3 && !n.isPassword()) {
                String text = n.getText().toString();
                String word = MessageRules.match(text, words);
                if (word != null) found(c, pkg, word, "Searched: " + text, now, null, null);
            }
            for (int i = 0; i < n.getChildCount(); i++) {
                AccessibilityNodeInfo ch = n.getChild(i);
                if (ch != null) q.add(ch);
            }
        }
    }

    /* ---- "Oh come on, you're better than that" in any browser ---- */
    private static long lastBadSearchAt;

    /**
     * A search for explicit things (Strict) or with a blocked word, once it has been SENT (the box is no
     * longer being typed in, or the address bar shows the search address): the browser goes back and
     * the child sees "Oh come on, you're better than that." Never while still typing.
     */
    static void watchBadSearch(Context c, String pkg, AccessibilityNodeInfo root) {
        if (root == null || pkg == null || !SEARCH_APPS.contains(pkg)) return;
        boolean strict = WebFilter.tier(c).startsWith("strict");
        List<String> words = BlockedWords.list(c);
        // SafeSearch off while adult sites are closed: the search engine cleans nothing, so a search for porn is stopped here.
        boolean raw = !strict && !Agent.prefs(c).getBoolean("safeSearch", false) && WebFilter.closes(c, "adult") && !Protection.paused(c);
        if (!strict && !raw && (words == null || words.isEmpty())) return;
        long now = System.currentTimeMillis();
        if (now - lastBadSearchAt < 2500) return;
        ArrayDeque<AccessibilityNodeInfo> q = new ArrayDeque<>();
        q.add(root);
        int seen = 0;
        while (!q.isEmpty() && seen++ < 300) {
            AccessibilityNodeInfo n = q.poll();
            if (n.isEditable() && !n.isPassword() && n.getText() != null && !(android.os.Build.VERSION.SDK_INT >= 26 && n.isShowingHintText())) {
                String t = n.getText().toString().trim();
                String searched = null;
                if (t.startsWith("http") || t.contains("/search?") || t.contains("/results?")) searched = com.familymdm.agent.sitepolicy.BadSearch.query(t.startsWith("http") ? t : "https://" + t);
                else if (!n.isFocused() && !com.familymdm.agent.sitepolicy.BadSearch.isAddress(t)) searched = t; // the search was sent; the box shows what was searched
                if (searched != null && (com.familymdm.agent.sitepolicy.BadSearch.isBad(searched, strict, words) || raw && com.familymdm.agent.sitepolicy.BadSearch.isPorn(searched))) {
                    lastBadSearchAt = now;
                    Agent.addEvent(c, "restriction", "Search stopped (" + pkg + "): " + (searched.length() > 60 ? searched.substring(0, 60) + "…" : searched));
                    // The message covers the screen. The browser goes back when it is closed: done meanwhile, the step back closed the message itself (A16).
                    try {
                        c.startActivity(new android.content.Intent(c, BetterThanThatActivity.class).addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK
                                | android.content.Intent.FLAG_ACTIVITY_SINGLE_TOP | android.content.Intent.FLAG_ACTIVITY_NO_ANIMATION));
                    } catch (Exception ignored) {
                    }
                    return;
                }
            }
            for (int i = 0; i < n.getChildCount(); i++) {
                AccessibilityNodeInfo ch = n.getChild(i);
                if (ch != null) q.add(ch);
            }
        }
    }

    /* ---- searches list ("Keep a list of searches") ---- */
    private static final String SEARCHES = "searchPending";
    private static String typingPkg, typing, lastKept;

    /** Watches search boxes; a search is kept once the screen moves on from it (results opened). */
    static void trackSearch(Context c, String pkg, AccessibilityNodeInfo root, boolean newScreen) {
        if (!Agent.prefs(c).getBoolean("recordSearches", false) || pkg == null) return;
        if (newScreen || (typingPkg != null && !typingPkg.equals(pkg))) keepTyped(c);
        if (root == null || !SEARCH_APPS.contains(pkg)) return;
        String now = null;
        ArrayDeque<AccessibilityNodeInfo> q = new ArrayDeque<>();
        q.add(root);
        int seen = 0;
        while (!q.isEmpty() && seen++ < 300) {
            AccessibilityNodeInfo n = q.poll();
            if (n.isEditable() && !n.isPassword() && n.getText() != null && !(android.os.Build.VERSION.SDK_INT >= 26 && n.isShowingHintText())) {
                String t = n.getText().toString().trim();
                if (t.length() >= 2 && t.length() <= 200 && !t.startsWith("http")) { now = t; break; }
            }
            for (int i = 0; i < n.getChildCount(); i++) {
                AccessibilityNodeInfo ch = n.getChild(i);
                if (ch != null) q.add(ch);
            }
        }
        if (now == null) { keepTyped(c); return; }
        typingPkg = pkg;
        typing = now;
    }

    private static synchronized void keepTyped(Context c) {
        String q = typing, pkg = typingPkg;
        typing = null;
        typingPkg = null;
        if (q == null || q.equals(lastKept)) return;
        lastKept = q;
        try {
            JSONArray list = new JSONArray(Agent.prefs(c).getString(SEARCHES, "[]"));
            JSONObject o = new JSONObject();
            o.put("app", pkg);
            o.put("q", q);
            o.put("at", System.currentTimeMillis());
            list.put(o);
            JSONArray out = new JSONArray();
            for (int i = Math.max(0, list.length() - 100); i < list.length(); i++) out.put(list.get(i));
            Agent.prefs(c).edit().putString(SEARCHES, out.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    static synchronized JSONArray peekSearches(Context c) {
        try {
            return new JSONArray(Agent.prefs(c).getString(SEARCHES, "[]"));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    static synchronized void dropSearches(Context c, int count) {
        try {
            JSONArray list = peekSearches(c), out = new JSONArray();
            for (int i = count; i < list.length(); i++) out.put(list.get(i));
            Agent.prefs(c).edit().putString(SEARCHES, out.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    /* ---- YouTube videos watched ("Keep a list of YouTube videos") ---- */
    private static final String VIDEOS = "videoPending";
    private static String seenTitle, keptTitle;
    private static long seenSince, lastVideoLook;

    /**
     * Reads the title of the video playing in the YouTube app from the screen: only while a player is
     * on the screen (the watch page or the mini player), and only once the same title has stayed for
     * 10 seconds, so scrolling past videos in the feed is not counted. YouTube's screen layout is not
     * documented, so this looks for views whose id mentions "player" and "title".
     */
    static void trackVideo(Context c, String pkg, AccessibilityNodeInfo root) {
        if (!Agent.prefs(c).getBoolean("recordVideos", false)) return;
        long now = System.currentTimeMillis();
        if (TIKTOK.contains(pkg)) {
            trackTikTok(c, root, now);
            return;
        }
        if (tikSeen != null && !"com.android.systemui".equals(pkg)) tikTokNow(c, null, null, now); // another app is in front
        if (root == null || !"com.google.android.youtube".equals(pkg)) return;
        if (now - lastVideoLook < 2000) return;
        lastVideoLook = now;
        boolean player = false;
        String title = null;
        ArrayDeque<AccessibilityNodeInfo> q = new ArrayDeque<>();
        q.add(root);
        int seen = 0;
        while (!q.isEmpty() && seen++ < 600) {
            AccessibilityNodeInfo n = q.poll();
            String id = n.getViewIdResourceName();
            if (id != null) {
                String low = id.toLowerCase(java.util.Locale.ROOT);
                if (low.contains("player")) player = true;
                if (title == null && low.contains("title") && !low.contains("channel") && n.getText() != null) {
                    String t = n.getText().toString().trim();
                    if (t.length() >= 3 && t.length() <= 200) title = t;
                }
            }
            for (int i = 0; i < n.getChildCount(); i++) {
                AccessibilityNodeInfo ch = n.getChild(i);
                if (ch != null) q.add(ch);
            }
        }
        if (!player || title == null) { seenTitle = null; return; }
        if (!title.equals(seenTitle)) { seenTitle = title; seenSince = now; return; }
        if (now - seenSince < 10000 || title.equals(keptTitle)) return;
        keptTitle = title;
        keepVideo(c, title, null, seenSince);
    }

    /** TikTok, its version for other countries, and TikTok Lite. */
    private static final java.util.Set<String> TIKTOK = java.util.Set.of("com.zhiliaoapp.musically", "com.ss.android.ugc.trill", "com.zhiliaoapp.musically.go");
    private static String tikSeen, tikBy;
    private static final ArrayDeque<String> tikKept = new ArrayDeque<>(); // the last ones listed: scrolling back does not list them again
    private static long tikSince, lastTikLook;

    /**
     * The video on TikTok's screen: who posted it (the view "title") and its words ("desc"; when TikTok gives those another name, the
     * text right under the poster). TikTok keeps the video before and the one after ready as well, so only what is really on the
     * screen counts, and the people in the comments, a list with "title"s of its own, do not.
     */
    private static void trackTikTok(Context c, AccessibilityNodeInfo root, long now) {
        if (root == null || now - lastTikLook < 1500) return;
        lastTikLook = now;
        String pkg = String.valueOf(root.getPackageName());
        if (!TIKTOK.contains(pkg)) return;
        AccessibilityNodeInfo poster = shown(root, pkg + ":id/title"), caption = shown(root, pkg + ":id/desc");
        String by = wordsOf(poster), words = wordsOf(caption);
        if (words == null && poster != null) words = under(root, poster);
        tikTokNow(c, words == null ? by : words, by, now); // a video without words goes by who posted it
    }

    private static AccessibilityNodeInfo shown(AccessibilityNodeInfo root, String id) {
        List<AccessibilityNodeInfo> found = root.findAccessibilityNodeInfosByViewId(id);
        for (int i = 0; found != null && i < found.size(); i++) {
            AccessibilityNodeInfo n = found.get(i);
            if (n != null && n.isVisibleToUser() && wordsOf(n) != null && !inComments(n)) return n;
        }
        return null;
    }

    private static boolean inComments(AccessibilityNodeInfo n) {
        AccessibilityNodeInfo p = n.getParent(), g = p == null ? null : p.getParent();
        return g != null && String.valueOf(g.getClassName()).endsWith("RecyclerView");
    }

    private static String wordsOf(AccessibilityNodeInfo n) {
        if (n == null) return null;
        CharSequence t = n.getText() != null && n.getText().length() > 0 ? n.getText() : n.getContentDescription();
        String s = t == null ? "" : t.toString().replaceAll("\\s+", " ").trim();
        return s.isEmpty() || s.equalsIgnoreCase("See translation") ? null : s.length() > 200 ? s.substring(0, 200) : s;
    }

    /** The text that starts right under the poster's name, at the same left edge. */
    private static String under(AccessibilityNodeInfo root, AccessibilityNodeInfo poster) {
        android.graphics.Rect p = new android.graphics.Rect(), r = new android.graphics.Rect();
        poster.getBoundsInScreen(p);
        ArrayDeque<AccessibilityNodeInfo> q = new ArrayDeque<>();
        q.add(root);
        for (int seen = 0; !q.isEmpty() && seen < 600; seen++) {
            AccessibilityNodeInfo n = q.poll();
            if (String.valueOf(n.getClassName()).endsWith("TextView") && n.isVisibleToUser() && wordsOf(n) != null) {
                n.getBoundsInScreen(r);
                if (r.left == p.left && r.top >= p.bottom && r.top < p.bottom + p.height()) return wordsOf(n);
            }
            for (int i = 0; i < n.getChildCount(); i++) {
                AccessibilityNodeInfo ch = n.getChild(i);
                if (ch != null) q.add(ch);
            }
        }
        return null;
    }

    /** A video that plays may leave the screen's words as they are for its whole length, so the 10 seconds are also looked at when the next one comes. */
    private static void tikTokNow(Context c, String title, String by, long now) {
        if (tikSeen != null && now - tikSince >= 10000 && !tikKept.contains(tikSeen)) {
            tikKept.add(tikSeen);
            if (tikKept.size() > 10) tikKept.poll();
            keepVideo(c, tikSeen, tikBy == null ? "" : tikBy, tikSince);
        }
        if (title == null || !title.equals(tikSeen)) {
            tikSeen = title;
            tikBy = by;
            tikSince = now;
        }
    }

    /** by: who posted it, for TikTok ("" when it isn't known); null = a YouTube video. */
    private static synchronized void keepVideo(Context c, String title, String by, long at) {
        try {
            JSONArray list = new JSONArray(Agent.prefs(c).getString(VIDEOS, "[]"));
            JSONObject o = new JSONObject();
            o.put("title", title);
            o.put("at", at);
            if (by != null) o.put("app", "tiktok");
            if (by != null && !by.isEmpty() && !by.equals(title)) o.put("by", by);
            list.put(o);
            JSONArray out = new JSONArray();
            for (int i = Math.max(0, list.length() - 100); i < list.length(); i++) out.put(list.get(i));
            Agent.prefs(c).edit().putString(VIDEOS, out.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    static synchronized JSONArray peekVideos(Context c) {
        try {
            return new JSONArray(Agent.prefs(c).getString(VIDEOS, "[]"));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    static synchronized void dropVideos(Context c, int count) {
        try {
            JSONArray list = peekVideos(c), out = new JSONArray();
            for (int i = count; i < list.length(); i++) out.put(list.get(i));
            Agent.prefs(c).edit().putString(VIDEOS, out.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    /** Called by the accessibility service when a chat app's screen changes. At most every 1.5 s. */
    static void scan(Context c, String pkg, AccessibilityNodeInfo root) {
        if (root == null || !on(c)) return;
        boolean browser = BrowserSites.isBrowser(pkg);
        if (!browser && !MessageRules.watched(pkg)) return;
        long now = System.currentTimeMillis();
        if (now - lastScanAt < 1500) return;
        lastScanAt = now;
        List<String> words = words(c);
        boolean details = privates(c);
        if (words.isEmpty() && !details) return;
        if (browser) { // a browser is read only while it shows a website where one talks to an AI
            BlockAccessibilityService s = BlockAccessibilityService.instance;
            String host = s == null ? null : BrowserSites.siteShown(s);
            if (!MessageRules.aiSite(host)) return;
            pkg = "site:" + host;
        }
        List<Object[]> hits = new java.util.ArrayList<>(), secrets = new java.util.ArrayList<>();
        boolean typing = false;
        ArrayDeque<AccessibilityNodeInfo> q = new ArrayDeque<>();
        q.add(root);
        int seen = 0;
        while (!q.isEmpty() && seen++ < 800) {
            AccessibilityNodeInfo n = q.poll();
            CharSequence t = n.getText();
            if (t != null && t.length() >= 3 && t.length() <= 20000) {
                String text = t.toString();
                String word = MessageRules.match(text, words);
                if (word != null) hits.add(new Object[]{n, word, text});
                String kind = details ? PrivateDetails.kind(text) : null;
                if (kind != null) secrets.add(new Object[]{n, kind, text});
            }
            if (n.isEditable()) typing = true;
            for (int i = 0; i < n.getChildCount(); i++) {
                AccessibilityNodeInfo ch = n.getChild(i);
                if (ch != null) q.add(ch);
            }
        }
        if (hits.isEmpty() && secrets.isEmpty() || !typing && MessageRules.CHAT_INSIDE.contains(pkg)) return;
        // Only an open chat has a box to write in. In the list of chats everything is on the left, whoever wrote it.
        String chat = typing ? chatName(pkg, root) : null;
        for (Object[] h : hits) found(c, pkg, (String) h[1], (String) h[2], now, typing ? writer(pkg, root, (AccessibilityNodeInfo) h[0]) : null, chat);
        // Private details count only when this phone wrote them. While they are still being typed the child is warned, and nobody is told.
        if (typing) for (Object[] h : secrets) {
            AccessibilityNodeInfo n = (AccessibilityNodeInfo) h[0];
            if (n.isEditable()) warnBeforeSending(c, (String) h[1], now);
            else if (WhoWrote.CHILD.equals(writer(pkg, root, n))) found(c, pkg, (String) h[1], (String) h[2], now, WhoWrote.CHILD, chat, true);
        }
    }

    private static String chatName(String pkg, AccessibilityNodeInfo root) {
        for (String id : WhoWrote.titleViews(pkg)) {
            AccessibilityNodeInfo n = shown(root, id);
            if (n != null) return wordsOf(n);
        }
        return null;
    }

    /** "me", "them" or a name; null when it cannot be told (see WhoWrote). */
    private static String writer(String pkg, AccessibilityNodeInfo root, AccessibilityNodeInfo n) {
        if (n.isEditable()) return WhoWrote.CHILD; // still being typed
        android.graphics.Rect r = new android.graphics.Rect(), w = new android.graphics.Rect();
        n.getBoundsInScreen(r);
        String names = WhoWrote.nameView(pkg);
        if (names == null) {
            root.getBoundsInScreen(w);
            return WhoWrote.bySide(pkg, r.left - w.left, r.right - w.left, w.width());
        }
        // The nearest name above it: several messages in a row share one.
        List<AccessibilityNodeInfo> all = root.findAccessibilityNodeInfosByViewId(names);
        String who = null;
        int nearest = Integer.MIN_VALUE;
        for (int i = 0; all != null && i < all.size(); i++) {
            AccessibilityNodeInfo one = all.get(i);
            if (one == null) continue;
            one.getBoundsInScreen(w);
            if (w.top > r.top || w.top <= nearest) continue;
            String name = wordsOf(one);
            if (name == null && one.getChildCount() == 1) name = wordsOf(one.getChild(0));
            if (name == null) continue;
            nearest = w.top;
            who = WhoWrote.byName(pkg, name);
        }
        return who;
    }

    private static void found(Context c, String pkg, String word, String text, long now, String by, String chat) {
        found(c, pkg, word, text, now, by, chat, false);
    }

    /** secret: only which kind of private detail it was is sent, never the message. */
    private static synchronized void found(Context c, String pkg, String word, String text, long now, String by, String chat, boolean secret) {
        int key = (pkg + "\u0000" + text).hashCode();
        if (recent.contains(key)) return; // the same message, still on the screen
        recent.add(key);
        if (recent.size() > 300) recent.remove(recent.iterator().next());
        try {
            JSONArray list = new JSONArray(Agent.prefs(c).getString(PENDING, "[]"));
            JSONObject o = new JSONObject();
            o.put("app", pkg);
            o.put("word", word);
            o.put("text", secret ? "" : MessageRules.snippet(text, word, 300));
            if (secret) o.put("secret", true);
            o.put("at", now);
            if (by != null) o.put("by", by);
            if (chat != null) o.put("chat", chat);
            list.put(o);
            JSONArray out = new JSONArray();
            for (int i = Math.max(0, list.length() - MAX_PENDING); i < list.length(); i++) out.put(list.get(i));
            Agent.prefs(c).edit().putString(PENDING, out.toString()).apply();
            AgentService.requestSync();
        } catch (Exception ignored) {
        }
    }

    static synchronized JSONArray peek(Context c) {
        try {
            return new JSONArray(Agent.prefs(c).getString(PENDING, "[]"));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    static synchronized void drop(Context c, int count) {
        try {
            JSONArray list = peek(c), out = new JSONArray();
            for (int i = count; i < list.length(); i++) out.put(list.get(i));
            Agent.prefs(c).edit().putString(PENDING, out.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    /**
     * "Take a screenshot" from the dashboard. Takes one picture of the screen (Android 11 and later,
     * accessibility service on), sends it as a small JPEG, and tells the child. Returns a result line.
     */
    static String screenshot(Context c) throws Exception {
        return screenshotTo(c, "/agent/screenshot", "A screenshot of this screen was sent to your parent.");
    }

    /** One picture of the screen, sent to path (/agent/screenshot, or /agent/live for the live view); tell = what the child is told, or null. */
    static String screenshotTo(Context c, String path, String tell) throws Exception {
        if (Build.VERSION.SDK_INT < 30) return "This phone's Android is too old for screenshots (needs Android 11 or later).";
        BlockAccessibilityService svc = BlockAccessibilityService.instance;
        if (svc == null) return "Turn on LockGuard in the phone's Settings → Accessibility first (needed once).";
        Bitmap b;
        try {
            b = grab(svc, c);
        } catch (Exception e) {
            return e.getMessage();
        }
        int w = b.getWidth(), h = b.getHeight();
        boolean live = path.endsWith("/live"); // smaller and lighter for the live view, so more pictures go a second
        float scale = Math.min(1f, (live ? 540f : 720f) / Math.max(1, Math.min(w, h)));
        Bitmap small = scale < 1f ? Bitmap.createScaledBitmap(b, Math.round(w * scale), Math.round(h * scale), true) : b;
        // Never send a picture of the screen that may show nudity (it could be of a child).
        float nude = NudityCheck.score(c, small);
        if (nude >= com.familymdm.agent.sitepolicy.NudityPrep.THRESHOLD)
            return "Not sent: the screen may show nudity, so the picture stayed on the phone.";
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        small.compress(Bitmap.CompressFormat.JPEG, live ? 55 : 70, out);
        String server = Agent.prefs(c).getString("server", "");
        String token = Agent.prefs(c).getString("token", "");
        JSONObject body = new JSONObject();
        body.put("jpeg", Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP));
        body.put("app", topApp(svc));
        Api.post(server + path, body, token);
        // no toast: a screenshot taken by the parent is silent on the phone (tell is kept only so the callers read the same)
        return "Screenshot sent (" + (out.size() / 1024) + " KB)";
    }

    /** One picture of the whole screen at full size (Android 11+, accessibility service on). Throws with a reason to show. */
    @android.annotation.TargetApi(30)
    static Bitmap grab(BlockAccessibilityService svc, Context c) throws Exception {
        // Android takes at most about one picture a second for an app: when the live view, an automatic screenshot or remote
        // control just took one, the next is refused (code 3). Waiting a moment and trying again gets it.
        for (int attempt = 0; ; attempt++) {
            try {
                return grabOnce(svc, c);
            } catch (TooSoon e) {
                // Newer Android allows a picture every third of a second, older ones one a second.
                if (attempt >= 8) throw new Exception("The phone was busy taking another picture. Try again in a moment.");
                Thread.sleep(attempt < 3 ? 200 : 400);
            }
        }
    }

    private static final class TooSoon extends Exception {
    }

    private static Bitmap grabOnce(BlockAccessibilityService svc, Context c) throws Exception {
        if (Build.VERSION.SDK_INT < 30) throw new Exception("This phone's Android is too old for screenshots (needs Android 11 or later).");
        final java.util.concurrent.atomic.AtomicInteger failCode = new java.util.concurrent.atomic.AtomicInteger(-1);
        final CountDownLatch done = new CountDownLatch(1);
        final AtomicReference<Bitmap> shot = new AtomicReference<>();
        final AtomicReference<String> err = new AtomicReference<>();
        svc.takeScreenshot(android.view.Display.DEFAULT_DISPLAY, c.getMainExecutor(),
                new android.accessibilityservice.AccessibilityService.TakeScreenshotCallback() {
                    @Override
                    public void onSuccess(android.accessibilityservice.AccessibilityService.ScreenshotResult r) {
                        try {
                            Bitmap hw = Bitmap.wrapHardwareBuffer(r.getHardwareBuffer(), r.getColorSpace());
                            if (hw != null) shot.set(hw.copy(Bitmap.Config.ARGB_8888, false));
                            r.getHardwareBuffer().close();
                        } catch (Exception e) {
                            err.set(e.toString());
                        }
                        done.countDown();
                    }

                    @Override
                    public void onFailure(int code) {
                        failCode.set(code);
                        err.set(code == android.accessibilityservice.AccessibilityService.ERROR_TAKE_SCREENSHOT_SECURE_WINDOW
                                ? "The app on the screen does not allow pictures of it."
                                : "The phone could not take the picture just now. Try again in a moment.");
                        done.countDown();
                    }
                });
        if (!done.await(15, TimeUnit.SECONDS)) throw new Exception("The screenshot took too long.");
        if (failCode.get() == android.accessibilityservice.AccessibilityService.ERROR_TAKE_SCREENSHOT_INTERVAL_TIME_SHORT) throw new TooSoon();
        Bitmap b = shot.get();
        if (b == null) throw new Exception(err.get() != null ? err.get() : "No picture came back.");
        return b;
    }

    static String topApp(BlockAccessibilityService svc) {
        try {
            AccessibilityNodeInfo root = svc.getRootInActiveWindow();
            return root != null && root.getPackageName() != null ? root.getPackageName().toString() : "";
        } catch (Exception e) {
            return "";
        }
    }

    private static void tellChildBriefly(Context c, String text) {
        new Handler(Looper.getMainLooper()).post(() -> Say.it(c.getApplicationContext(), text, true));
    }

    /** A plain notification on the child's phone, so monitoring is never secret. */
    static void tellChild(Context c, String title, String text) {
        try {
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            NoBadge.install(nm, "monitor2", "What your parent can see", NotificationManager.IMPORTANCE_DEFAULT, "monitor");
            nm.notify(43, new Notification.Builder(c, "monitor2")
                    .setContentTitle(title)
                    .setContentText(text)
                    .setStyle(new Notification.BigTextStyle().bigText(text))
                    .setSmallIcon(R.drawable.ic_shield)
                    .build());
        } catch (Exception ignored) {
        }
    }
}
