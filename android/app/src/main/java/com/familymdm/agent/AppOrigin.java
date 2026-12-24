package com.familymdm.agent;

import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.content.pm.InstallSourceInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.os.Build;
import android.util.Log;

import com.familymdm.agent.sitepolicy.AppOriginRules;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.FileInputStream;
import java.io.InputStream;
import java.security.MessageDigest;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Apps that did not come from an app store have no internet until the parent lets them online (on by default, "Apps from a file" on the
 * dashboard). The website filter knows browsers by what they say about themselves; one built at home can say anything, skip the phone's
 * proxy, bring its own certificate and throw the picture covers away. Without internet none of that matters.
 *
 * What counts as "from a file" is in AppOriginRules. This class asks Android who put each app on and who signed it, keeps the notes, and
 * answers the filter's question for every connection from memory. Files that were on the phone before this began keep working.
 */
final class AppOrigin {
    private AppOrigin() {}

    private static final String BOOK = "originBook"; // {package: {s: who signed it, h: "store" or "old"}}
    private static final String HELD = "originFiles"; // put on by LockGuard, but from a file somebody opened on the phone
    private static final String START = "originStart"; // when this began on this phone
    private static final String IDS = "originIds"; // {package: {p: where its file is, f: which file it is}}, so a big file is read once
    private static final String TOLD = "originTold";
    static final String RULE = "fileApps"; // the dashboard's: {open: true if they may all go online, let: {package: {s: maker} or {f: this file}}}

    private static final Object ONE_AT_A_TIME = new Object(), NOTES = new Object();
    private static final Map<String, Integer> STATE = new ConcurrentHashMap<>();
    private static volatile JSONArray report = new JSONArray();
    private static volatile boolean anyClosed;
    private static volatile boolean started;
    private static volatile String mine;

    /** Called whenever the service starts. usedBefore: this phone already ran an earlier LockGuard, so what is on it stays as it is. */
    static void start(Context c, boolean usedBefore) {
        if (started) return;
        started = true;
        final Context app = c.getApplicationContext();
        // A new phone: from this moment on. Written down at once, so a restart a second later does not take it for one that was in use.
        if (!usedBefore && !Agent.prefs(app).contains(START)) Agent.prefs(app).edit().putLong(START, System.currentTimeMillis()).commit();
        new Thread(() -> {
            if (!Agent.prefs(app).contains(START)) {
                noteEarlier(app);
                Agent.prefs(app).edit().putLong(START, System.currentTimeMillis()).apply();
                STATE.clear();
            }
            refresh(app);
        }, "app-origin").start();
    }

    static void apply(Context c, JSONObject policy) {
        JSONObject r = policy.optJSONObject(RULE);
        String now = r == null ? "" : r.toString();
        if (now.equals(Agent.prefs(c).getString(RULE, ""))) return;
        Agent.prefs(c).edit().putString(RULE, now).apply();
        later(c);
        DnsFilterVpnService.lookAgain();
    }

    /** An app was put on, updated, hidden or taken off. */
    static void changed(Context c, String pkg) {
        if (pkg != null) {
            STATE.remove(pkg);
            if (closed(c, pkg)) anyClosed = true; // counts from its first connection, not only once the list is made
        }
        later(c);
    }

    /** Once for all the changes of the next moment: a mode that begins hides dozens of apps, one after the other. */
    private static void later(Context c) {
        if (!SOON.compareAndSet(false, true)) return;
        final Context app = c.getApplicationContext();
        new Thread(() -> {
            android.os.SystemClock.sleep(1500);
            SOON.set(false);
            refresh(app);
        }, "app-origin").start();
    }

    private static final java.util.concurrent.atomic.AtomicBoolean SOON = new java.util.concurrent.atomic.AtomicBoolean();

    /** A dashboard that knows about this, and a parent who did not switch it off. */
    private static boolean on(Context c) {
        String r = Agent.prefs(c).getString(RULE, "");
        return !r.isEmpty() && !r.contains("\"open\":true") && Agent.prefs(c).contains(START);
    }

    /** No internet for this app, because of where it came from. */
    static boolean closed(Context c, String pkg) {
        return pkg != null && on(c) && state(c, pkg) == AppOriginRules.CLOSED && !Protection.paused(c) && !EmergencyUnlock.isActive(c);
    }

    static boolean anyClosed(Context c) {
        return anyClosed && on(c);
    }

    // ---------- Android's downloader ----------

    /**
     * It fetches a page for any app that asks, under its own name, and does not say who asked. A home-made app without internet got its pages that
     * way (tried on the A16). So while such an app is in use, and for a while after, the downloader gets nothing; and as long as one is on the phone it
     * only opens the sites a browser could (BrowserCategoryFilter). Other apps' downloads wait: Android tries them again by itself.
     */
    static final String DOWNLOADER = "com.android.providers.downloads";
    private static final long ASKED_MS = 15 * 60_000, AT_MOST_MS = 60 * 60_000; // the downloader's own tries come at most 12 minutes apart
    private static volatile boolean closedInFront;
    private static volatile long usedAt, triedAt;

    /** An app came to the front (from the accessibility service). */
    static void front(Context c, String pkg) {
        boolean shut = anyClosed && closed(c, pkg);
        if (shut || closedInFront) usedAt = triedAt = android.os.SystemClock.elapsedRealtime();
        closedInFront = shut;
    }

    /** Could an app without internet be behind what the downloader fetches now? */
    static boolean maybeAsked(Context c) {
        if (!anyClosed(c)) return false;
        if (closedInFront) return true;
        long now = android.os.SystemClock.elapsedRealtime();
        if (usedAt == 0 || now - usedAt > AT_MOST_MS || now - triedAt > ASKED_MS) return false;
        triedAt = now; // it is still trying: the next one could be the same page again
        return true;
    }

    /** From a file, and only online because the parent let it: never "not filtered" just because most apps are. */
    static boolean watched(Context c, String pkg) {
        return pkg != null && on(c) && state(c, pkg) >= AppOriginRules.LET;
    }

    /** From a file, new since this began. */
    static boolean fromFile(Context c, String pkg) {
        return pkg != null && Agent.prefs(c).contains(START) && state(c, pkg) >= AppOriginRules.LET;
    }

    private static int state(Context c, String pkg) {
        Integer s = STATE.get(pkg);
        if (s != null) return s;
        return judge(c, pkg, false);
    }

    /** read: a file whose number is not known yet may be read for it (up to a second for a big app: never on the filter's own thread). */
    private static int judge(Context c, String pkg, boolean read) {
        PackageManager pm = c.getPackageManager();
        ApplicationInfo ai;
        try {
            ai = pm.getApplicationInfo(pkg, PackageManager.MATCH_UNINSTALLED_PACKAGES);
        } catch (Exception e) {
            return AppOriginRules.KNOWN; // not on the phone: nothing to judge, and nothing kept
        }
        int s;
        boolean sure = true;
        if (partOfPhone(ai) || pkg.equals(c.getPackageName())) s = AppOriginRules.KNOWN;
        else {
            String signer = signer(pm, pkg);
            JSONObject was = map(c, BOOK).optJSONObject(pkg), let = let(c, pkg);
            boolean store = signer != null && signer.equals(mine(c));
            if (!store) {
                String by = putOnBy(pm, pkg);
                store = AppOriginRules.fromStore(by, isPartOfPhone(pm, by), c.getPackageName().equals(by), Agent.getSet(c, HELD).contains(pkg));
                if (store && signer != null && (was == null || !signer.equals(was.optString("s")) || !"store".equals(was.optString("h")))) note(c, pkg, signer, "store");
            }
            String letFile = let == null || let.optString("f").isEmpty() ? null : let.optString("f");
            String file = store || letFile == null ? null : fileId(c, ai, read);
            sure = store || letFile == null || file != null;
            s = AppOriginRules.state(store, signer, was == null ? null : was.optString("s", null), was != null && "store".equals(was.optString("h")), file,
                    let == null || let.optString("s").isEmpty() ? null : let.optString("s"), letFile);
        }
        if (sure) STATE.put(pkg, s);
        return s;
    }

    /** Every app that did not come with the phone, looked at again; the dashboard hears when something changed. Never on the main thread. */
    private static void refresh(Context c) {
        synchronized (ONE_AT_A_TIME) {
            look(c);
        }
    }

    private static void look(Context c) {
        try {
            if (!Agent.prefs(c).contains(START)) return;
            PackageManager pm = c.getPackageManager();
            Set<String> hidden = Agent.getSet(c, "hidden");
            JSONArray out = new JSONArray(), old = new JSONArray(); // the ones there is something to decide about first
            boolean any = false;
            StringBuilder news = new StringBuilder();
            Set<String> told = Agent.getSet(c, TOLD), still = new java.util.HashSet<>();
            for (ApplicationInfo ai : pm.getInstalledApplications(PackageManager.MATCH_UNINSTALLED_PACKAGES)) {
                if (partOfPhone(ai)) continue;
                if ((ai.flags & ApplicationInfo.FLAG_INSTALLED) == 0 && !hidden.contains(ai.packageName)) continue; // taken off, only its data is left
                int s = judge(c, ai.packageName, true);
                if (s == AppOriginRules.KNOWN) continue;
                String label = MyAppsActivity.labelOf(pm, ai.packageName);
                if (label == null) label = ai.packageName;
                JSONObject o = new JSONObject().put("p", ai.packageName).put("l", label).put("st", s == AppOriginRules.CLOSED ? "closed" : s == AppOriginRules.LET ? "let" : "old");
                String signer = signer(pm, ai.packageName);
                if (signer != null) o.put("s", signer);
                if (s != AppOriginRules.EARLIER) {
                    String f = fileId(c, ai, true);
                    if (f != null) o.put("f", f);
                    o.put("by", source(pm, ai.packageName));
                    PackageInfo pi = pm.getPackageInfo(ai.packageName, PackageManager.MATCH_UNINSTALLED_PACKAGES);
                    o.put("at", pi.lastUpdateTime);
                    if (pi.versionName != null) o.put("v", pi.versionName);
                }
                if (s == AppOriginRules.CLOSED) {
                    any |= !hidden.contains(ai.packageName); // a hidden one does nothing
                    String key = ai.packageName + " " + o.optString("f");
                    still.add(key);
                    if (!told.contains(key)) news.append(news.length() == 0 ? "" : ", ").append(label);
                }
                (s == AppOriginRules.EARLIER ? old : out).put(o);
            }
            for (int i = 0; i < old.length() && out.length() < 60; i++) out.put(old.get(i));
            boolean same = out.toString().equals(report.toString());
            report = out;
            anyClosed = any;
            if (on(c) && !still.equals(told)) Agent.putSet(c, TOLD, still); // each one is told once
            if (news.length() > 0 && on(c)) Agent.addEvent(c, "app", "Not from an app store, so it has no internet until you say so: " + news);
            if (!same) {
                DnsFilterVpnService.lookAgain();
                AgentService.requestSync();
            }
        } catch (Throwable t) {
            Log.w("MdmAgent", "app origin: " + t);
        }
    }

    /** For the dashboard: [{p, l, st: closed / let / old, s: who made it, f: which file, by: where it came from, at, v}]. */
    static JSONArray report() {
        return report;
    }

    /** Apps from a file that have no icon: they show in no list of apps, so they are named here (and wait for the parent like any new app). */
    static java.util.List<String> withoutIcon(Context c) {
        java.util.List<String> out = new java.util.ArrayList<>();
        JSONArray r = report;
        for (int i = 0; i < r.length(); i++) {
            JSONObject o = r.optJSONObject(i);
            if (o == null || "old".equals(o.optString("st"))) continue;
            if (c.getPackageManager().getLaunchIntentForPackage(o.optString("p")) == null) out.add(o.optString("p"));
        }
        return out;
    }

    /** LockGuard is putting on a file somebody opened on the phone (the parent said yes, or a one-time code was used). */
    static void held(Context c, String pkg) {
        Set<String> s = Agent.getSet(c, HELD);
        if (pkg != null && s.add(pkg)) Agent.putSet(c, HELD, s);
    }

    /** LockGuard put this on from the dashboard, or from Google Play itself. */
    static void notHeld(Context c, String pkg) {
        Set<String> s = Agent.getSet(c, HELD);
        if (pkg == null || !s.remove(pkg)) return;
        Agent.putSet(c, HELD, s);
        changed(c, pkg);
    }

    /** The first time on a phone that already had LockGuard: files that are on it now go on working, unless they still wait for the parent. */
    private static void noteEarlier(Context c) {
        Set<String> waiting = Agent.getSet(c, "storeHeld");
        try {
            JSONArray p = new JSONObject(Agent.prefs(c).getString("policy", "{}")).optJSONArray("pending");
            for (int i = 0; p != null && i < p.length(); i++) waiting.add(p.optString(i));
        } catch (Exception ignored) {
        }
        PackageManager pm = c.getPackageManager();
        for (ApplicationInfo ai : pm.getInstalledApplications(PackageManager.MATCH_UNINSTALLED_PACKAGES)) {
            if (partOfPhone(ai) || waiting.contains(ai.packageName) || ai.packageName.equals(c.getPackageName())) continue;
            String by = putOnBy(pm, ai.packageName), signer = signer(pm, ai.packageName);
            if (signer == null || AppOriginRules.fromStore(by, isPartOfPhone(pm, by), c.getPackageName().equals(by), false)) continue;
            note(c, ai.packageName, signer, "old");
        }
    }

    private static void note(Context c, String pkg, String signer, String how) {
        synchronized (NOTES) {
            try {
                JSONObject b = map(c, BOOK);
                b.put(pkg, new JSONObject().put("s", signer).put("h", how));
                Agent.prefs(c).edit().putString(BOOK, b.toString()).apply();
            } catch (Exception ignored) {
            }
        }
    }

    private static JSONObject map(Context c, String key) {
        try {
            return new JSONObject(Agent.prefs(c).getString(key, "{}"));
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    private static JSONObject let(Context c, String pkg) {
        JSONObject l = map(c, RULE).optJSONObject("let");
        return l == null ? null : l.optJSONObject(pkg);
    }

    // ---------- what Android knows about an app ----------

    private static boolean partOfPhone(ApplicationInfo ai) {
        return (ai.flags & (ApplicationInfo.FLAG_SYSTEM | ApplicationInfo.FLAG_UPDATED_SYSTEM_APP)) != 0;
    }

    private static boolean isPartOfPhone(PackageManager pm, String pkg) {
        if (pkg == null) return false;
        try {
            return partOfPhone(pm.getApplicationInfo(pkg, PackageManager.MATCH_UNINSTALLED_PACKAGES));
        } catch (Exception e) {
            return false;
        }
    }

    /** Who really put it on. The name an installer gives itself can be made up from a computer; the one Android noted cannot. */
    private static String putOnBy(PackageManager pm, String pkg) {
        try {
            if (Build.VERSION.SDK_INT < 30) return pm.getInstallerPackageName(pkg);
            InstallSourceInfo i = pm.getInstallSourceInfo(pkg);
            // Empty for apps that were on the phone before it got Android 11: then the other name is all there is.
            return i.getInitiatingPackageName() != null ? i.getInitiatingPackageName() : i.getInstallingPackageName();
        } catch (Exception e) {
            return null;
        }
    }

    /** In a word, for the parent. */
    private static String source(PackageManager pm, String pkg) {
        String by = putOnBy(pm, pkg);
        if ("com.android.shell".equals(by)) return "computer";
        if ("com.sec.android.easyMover".equals(by) || "com.google.android.apps.restore".equals(by)) return "phone";
        if (by == null || by.contains("packageinstaller") || by.equals("com.familymdm.agent")) return "file";
        String label = MyAppsActivity.labelOf(pm, by);
        return label == null ? "file" : label;
    }

    /** Who signed it: 24 letters of a fingerprint nobody else can make. */
    private static String signer(PackageManager pm, String pkg) {
        try {
            Signature[] all;
            if (Build.VERSION.SDK_INT >= 28) {
                PackageInfo pi = pm.getPackageInfo(pkg, PackageManager.GET_SIGNING_CERTIFICATES | PackageManager.MATCH_UNINSTALLED_PACKAGES);
                all = pi.signingInfo == null ? null : pi.signingInfo.getApkContentsSigners();
            } else all = pm.getPackageInfo(pkg, PackageManager.GET_SIGNATURES | PackageManager.MATCH_UNINSTALLED_PACKAGES).signatures;
            if (all == null || all.length == 0) return null;
            MessageDigest d = MessageDigest.getInstance("SHA-256");
            for (Signature s : all) d.update(s.toByteArray());
            return hex(d);
        } catch (Exception e) {
            return null;
        }
    }

    private static String mine(Context c) {
        if (mine == null) mine = String.valueOf(signer(c.getPackageManager(), c.getPackageName()));
        return mine;
    }

    /** Which file it is, exactly: any change to the app gives another number. Android puts every install in a new place, so the place tells when to look again. */
    private static String fileId(Context c, ApplicationInfo ai, boolean read) {
        if (ai.sourceDir == null) return null;
        JSONObject had = map(c, IDS).optJSONObject(ai.packageName);
        if (had != null && ai.sourceDir.equals(had.optString("p"))) return had.optString("f");
        if (!read) return null;
        try {
            MessageDigest d = MessageDigest.getInstance("SHA-256");
            byte[] buf = new byte[65536];
            java.util.List<String> parts = new java.util.ArrayList<>();
            parts.add(ai.sourceDir);
            if (ai.splitSourceDirs != null) java.util.Collections.addAll(parts, ai.splitSourceDirs);
            for (String part : parts) {
                try (InputStream in = new FileInputStream(part)) {
                    for (int n; (n = in.read(buf)) > 0; ) d.update(buf, 0, n);
                }
            }
            String f = hex(d);
            synchronized (NOTES) {
                JSONObject m = map(c, IDS);
                m.put(ai.packageName, new JSONObject().put("p", ai.sourceDir).put("f", f));
                Agent.prefs(c).edit().putString(IDS, m.toString()).apply();
            }
            return f;
        } catch (Exception e) {
            return null;
        }
    }

    private static String hex(MessageDigest d) {
        StringBuilder sb = new StringBuilder();
        byte[] b = d.digest();
        for (int i = 0; i < 12; i++) sb.append(String.format(java.util.Locale.ROOT, "%02x", b[i]));
        return sb.toString();
    }
}
