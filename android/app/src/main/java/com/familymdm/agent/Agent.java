package com.familymdm.agent;

import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/** Shared helpers: preferences, device-policy handles, and the queue of command results. */
final class Agent {
    private Agent() {}

    /** Packages this agent just changed, so its own hide/show broadcasts aren't logged as user activity. */
    static final Map<String, Long> TOUCHED = new ConcurrentHashMap<>();

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("agent", Context.MODE_PRIVATE);
    }

    static ComponentName admin(Context c) {
        return new ComponentName(c, AdminReceiver.class);
    }

    static DevicePolicyManager dpm(Context c) {
        return (DevicePolicyManager) c.getSystemService(Context.DEVICE_POLICY_SERVICE);
    }

    /** A custom icon downloaded from the dashboard for the home screen. */
    static File iconFile(Context c, String pkg) {
        File dir = new File(c.getFilesDir(), "icons");
        //noinspection ResultOfMethodCallIgnored
        dir.mkdirs();
        return new File(dir, pkg + ".png");
    }

    static File logoFile(Context c) {
        return new File(c.getFilesDir(), "logo.png");
    }

    static boolean isOwner(Context c) {
        return dpm(c).isDeviceOwnerApp(c.getPackageName());
    }

    /**
     * Whether this phone's accessibility service (BlockAccessibilityService) is currently turned
     * on -- read the same way Settings itself does, from the system list of enabled services, not
     * from anything this app stores, since enabling it always happens outside this app.
     */
    static boolean accessibilityServiceOn(Context c) {
        String enabled = android.provider.Settings.Secure.getString(
                c.getContentResolver(), android.provider.Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
        // Switched on by hand in Settings, Android writes the full name (pkg/pkg.BlockAccessibilityService); by LockGuard or adb, the
        // short one (pkg/.BlockAccessibilityService). Both mean on. (Only the short one was recognised: with the switch on by hand,
        // the "needs Accessibility" screen kept coming back.) A running service counts as on too.
        if (BlockAccessibilityService.instance != null) return true;
        if (enabled == null) return false;
        String p = c.getPackageName();
        return enabled.contains(p + "/.BlockAccessibilityService") || enabled.contains(p + "/" + BlockAccessibilityService.class.getName());
    }

    private static final long STARTED = android.os.SystemClock.elapsedRealtime();

    /**
     * Whether the accessibility service really works, not only whether its switch is on: Android can leave it "connecting"
     * for ever (it did on the S25, 2026-12-23, when an update of LockGuard came while it was being connected). Right after
     * LockGuard starts it gets a minute and a half.
     */
    static boolean accessibilityWorks(Context c) {
        if (BlockAccessibilityService.instance != null) return true;
        return accessibilityServiceOn(c) && android.os.SystemClock.elapsedRealtime() - STARTED < 90_000;
    }

    /** Whether "Usage access" (PACKAGE_USAGE_STATS) is actually granted right now -- it's a special
     * app-op permission, not a normal runtime one, so the only reliable check is AppOpsManager. */
    static boolean usageAccessOn(Context c) {
        try {
            android.app.AppOpsManager aom = (android.app.AppOpsManager) c.getSystemService(Context.APP_OPS_SERVICE);
            int mode = aom.checkOpNoThrow(android.app.AppOpsManager.OPSTR_GET_USAGE_STATS,
                    android.os.Process.myUid(), c.getPackageName());
            return mode == android.app.AppOpsManager.MODE_ALLOWED;
        } catch (Exception e) {
            return false;
        }
    }

    /**
     * This phone's own recovery code: generated once on first use, kept forever after that (works
     * with no internet, ever, even with no master code set). Different per phone, and only ever
     * known once this phone has reported it -- unlike a code baked into every build, it's not
     * something reading the app's own source or APK could ever reveal.
     */
    static String fallbackCode(Context c) {
        String v = prefs(c).getString("fallbackCode", null);
        // Ten digits (ten billion possibilities, not a million). A phone that still has an old six-digit code gets a new
        // one once; the dashboard shows it after the next check-in.
        if (v == null || v.length() < 10) {
            boolean had = v != null;
            java.security.SecureRandom r = new java.security.SecureRandom();
            StringBuilder sb = new StringBuilder();
            sb.append(1 + r.nextInt(9)); // never starts with 0, so it is always read as ten digits
            for (int i = 1; i < 10; i++) sb.append(r.nextInt(10));
            v = sb.toString();
            prefs(c).edit().putString("fallbackCode", v).apply();
            if (had) addEvent(c, "restriction", "The phone's recovery code is now 10 digits (the old 6-digit one no longer works); the dashboard shows the new one");
        }
        return v;
    }

    /** Offline mode: no dashboard; the settings live on this phone and are applied from here. */
    static boolean standalone(Context c) {
        return prefs(c).getBoolean("standalone", false);
    }

    /**
     * No Parent tab on this phone: its settings can only be changed from the dashboard. That is how it is unless the parent switched "The dashboard
     * inside the phone" on. Never on a phone without a dashboard (this is the only place it has), and not while the phone cannot be reached from
     * there: the connection was switched off here, or nothing was heard from the dashboard for a week. It stays behind the parent code then too.
     */
    static boolean phoneAdminLocked(Context c) {
        if (standalone(c) || !enrolled(c) || syncPaused(c)) return false;
        long last = prefs(c).getLong("lastSync", 0);
        if (last > 0 && System.currentTimeMillis() - last > 7 * 24 * 3600_000L) return false;
        try {
            return !new JSONObject(prefs(c).getString("policy", "{}")).optBoolean("phoneDashboard", false);
        } catch (JSONException e) {
            return true;
        }
    }

    /**
     * Battery saving: an enrolled device that has stopped checking in with the dashboard, on
     * purpose, until someone turns it back on from this phone's own Admin screen. Unlike
     * standalone(), this phone still has a dashboard and a token -- it is just not using them
     * right now. The last policy it received keeps being enforced locally in the meantime.
     */
    static boolean syncPaused(Context c) {
        return prefs(c).getBoolean("syncPaused", false);
    }

    static boolean enrolled(Context c) {
        return prefs(c).getString("token", null) != null;
    }

    static void startServiceIfEnrolled(Context c) {
        if (enrolled(c) || standalone(c)) {
            c.startForegroundService(new Intent(c, AgentService.class));
        }
    }

    /** Shared by the manual "Enroll" button and the QR-code provisioning callback, which has no form to read from. */
    /** The Raspberry Pi's public address: an enrollment code made on its dashboard only exists there. */
    static final String PI_SERVER = "https://mdmpi.tail67992b.ts.net";

    /**
     * Enrollment codes live only on the server whose dashboard made them (the Raspberry Pi or Cloudflare), so the
     * address typed in, the one built into the app and the Pi are all tried, in that order, until one knows the code.
     */
    private static java.util.List<String> enrollServers(Context c, String typed) {
        String built = "";
        try {
            built = c.getString(R.string.default_server).trim().replaceAll("/+$", "");
        } catch (Exception ignored) {
        }
        java.util.LinkedHashSet<String> all = new java.util.LinkedHashSet<>();
        // An address someone typed on purpose goes first; the built-in one is just a default, so the Pi (the main
        // server) goes before it, and a code made on the Pi lands on the Pi instead of on its Cloudflare copy.
        if (!typed.equals(built)) all.add(typed);
        all.add(PI_SERVER);
        all.add(typed);
        if (!built.isEmpty()) all.add(built);
        return new java.util.ArrayList<>(all);
    }

    static void enrollWith(Context c, String server, String code) throws Exception {
        JSONObject info = new JSONObject();
        info.put("manufacturer", android.os.Build.MANUFACTURER);
        info.put("model", android.os.Build.MODEL);
        JSONObject body = new JSONObject();
        body.put("code", code);
        body.put("info", info);
        // A phone that was used offline takes its own settings to the dashboard, instead of starting again from nothing.
        if (standalone(c)) {
            try {
                JSONObject local = LocalConfig.load(c);
                Object known = local.remove("known");
                body.put("config", local);
                if (known instanceof org.json.JSONArray) body.put("known", known);
            } catch (Exception ignored) {
            }
        }
        // Set up already, but the dashboard lost it: only its own servers, and only a reconnect code made for this very phone.
        String own = enrolled(c) ? prefs(c).getString("token", "").split("\\.")[0] : null;
        java.util.List<String> servers = enrollServers(c, server);
        if (own != null) {
            body.put("reconnect", own);
            servers = new java.util.ArrayList<>();
            for (String k : new String[] {"server", "serverPrimary", "serverBackup"}) {
                String s = prefs(c).getString(k, null);
                if (s != null && !servers.contains(s)) servers.add(s);
            }
        }
        JSONObject reply = null;
        Exception first = null;
        for (String candidate : servers) {
            try {
                reply = Api.post(candidate + "/agent/enroll", body, null);
                server = candidate; // the phone keeps the address that knew the code
                break;
            } catch (Exception e) {
                if (first == null) first = e; // the error of the address that was asked for is the one shown
            }
        }
        if (reply == null) throw first;
        if (own != null && !reply.getString("token").startsWith(own + ".")) throw new Exception("That code is not for this phone.");
        prefs(c).edit()
                .remove("unauthorizedSince")
                .putString("server", server)
                .putString("token", reply.getString("token"))
                .putBoolean("standalone", false)
                .apply();
    }

    static Set<String> getSet(Context c, String key) {
        return new HashSet<>(prefs(c).getStringSet(key, new HashSet<String>()));
    }

    static void putSet(Context c, String key, Set<String> value) {
        prefs(c).edit().putStringSet(key, new HashSet<>(value)).apply();
    }

    // ---- results waiting to be reported to the server on the next sync ----

    static synchronized void addResult(Context c, String id, String type, boolean ok, String msg) {
        try {
            JSONArray arr = new JSONArray(prefs(c).getString("results", "[]"));
            JSONObject r = new JSONObject();
            r.put("id", id);
            r.put("type", type);
            r.put("ok", ok);
            r.put("msg", msg == null ? "" : msg);
            arr.put(r);
            prefs(c).edit().putString("results", arr.toString()).apply();
        } catch (JSONException ignored) {
        }
    }

    static synchronized JSONArray peekResults(Context c) {
        try {
            return new JSONArray(prefs(c).getString("results", "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    /** Drops the first {@code count} results (the ones that were just delivered). */
    static synchronized void dropResults(Context c, int count) {
        try {
            JSONArray arr = new JSONArray(prefs(c).getString("results", "[]"));
            JSONArray rest = new JSONArray();
            for (int i = count; i < arr.length(); i++) rest.put(arr.get(i));
            prefs(c).edit().putString("results", rest.toString()).apply();
        } catch (JSONException ignored) {
        }
    }

    // ---------- phone log: events reported to the dashboard on the next sync ----------

    static synchronized void addEvent(Context c, String kind, String msg) {
        try {
            JSONArray arr = new JSONArray(prefs(c).getString("events", "[]"));
            JSONObject e = new JSONObject();
            e.put("k", kind);
            e.put("m", msg);
            e.put("at", System.currentTimeMillis());
            arr.put(e);
            JSONArray keep = new JSONArray();
            for (int i = Math.max(0, arr.length() - 100); i < arr.length(); i++) keep.put(arr.get(i));
            prefs(c).edit().putString("events", keep.toString()).apply();
        } catch (JSONException ignored) {
        }
    }

    static synchronized JSONArray peekEvents(Context c) {
        try {
            return new JSONArray(prefs(c).getString("events", "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    static synchronized void dropEvents(Context c, int count) {
        try {
            JSONArray arr = new JSONArray(prefs(c).getString("events", "[]"));
            JSONArray rest = new JSONArray();
            for (int i = count; i < arr.length(); i++) rest.put(arr.get(i));
            prefs(c).edit().putString("events", rest.toString()).apply();
        } catch (JSONException ignored) {
        }
    }

    // ---------- browser: pages requested that weren't on the allowlist, reported on the next sync ----------

    static synchronized void addSiteRequest(Context c, String url) {
        addSiteRequest(c, url, null);
    }

    /** A request for the dashboard, with the child's own message (optional). */
    static synchronized void addSiteRequest(Context c, String url, String note) {
        addSiteRequest(c, url, note, 0);
    }

    /** minutes = how long the child asks to have it for (0 = no end asked). */
    static synchronized void addSiteRequest(Context c, String url, String note, int minutes) {
        try {
            JSONArray arr = new JSONArray(prefs(c).getString("siteRequests", "[]"));
            for (int i = 0; i < arr.length(); i++) {
                if (url.equals(arr.getJSONObject(i).optString("url")) && !arr.getJSONObject(i).optBoolean("cancelled")) return; // already queued
            }
            askedAgain(c, requestKey("site", url));
            JSONObject r = new JSONObject();
            r.put("url", url);
            if (minutes > 0) r.put("minutes", minutes);
            if (note != null && !note.trim().isEmpty()) r.put("note", note.trim().length() > 300 ? note.trim().substring(0, 300) : note.trim());
            // Abe reads the page first (a few seconds): the request waits for that, so the dashboard gets it with his
            // verdict. Held for 15 seconds at most; it goes without one if the page takes longer.
            r.put("hold", System.currentTimeMillis());
            long until = AskLog.until(c, "site", url);
            r.put("until", until);
            AskLog.asked(c, url.replaceFirst("^https?://(www\\.|m\\.)?", ""), until, requestKey("site", url));
            arr.put(r);
            JSONArray keep = new JSONArray();
            for (int i = Math.max(0, arr.length() - 30); i < arr.length(); i++) keep.put(arr.get(i));
            prefs(c).edit().putString("siteRequests", keep.toString()).apply();
            final Context app = c.getApplicationContext();
            new Thread(() -> abeRead(app, url), "abe-page").start();
        } catch (JSONException ignored) {
        }
    }

    /** Abe on the phone reads a requested page and adds what he made of it to its request (PageCheck). */
    private static void abeRead(Context c, String url) {
        JSONObject abe = null;
        try {
            PageCheck.Verdict v = PageCheck.check(url);
            abe = new JSONObject().put("v", v.verdict).put("k", v.kind).put("w", v.why).put("t", v.title.length() > 120 ? v.title.substring(0, 120) : v.title);
        } catch (Throwable ignored) {
        }
        synchronized (Agent.class) {
            try {
                JSONArray arr = new JSONArray(prefs(c).getString("siteRequests", "[]"));
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject r = arr.getJSONObject(i);
                    if (!url.equals(r.optString("url"))) continue;
                    r.remove("hold");
                    if (abe != null) r.put("abe", abe);
                }
                prefs(c).edit().putString("siteRequests", arr.toString()).apply();
            } catch (JSONException ignored) {
            }
        }
        AgentService.requestSync();
    }

    static synchronized JSONArray peekSiteRequests(Context c) {
        try {
            // Up to the first one Abe is still reading (held at most 15 seconds): dropSiteRequests drops by count.
            JSONArray all = new JSONArray(prefs(c).getString("siteRequests", "[]")), out = new JSONArray();
            long now = System.currentTimeMillis();
            for (int i = 0; i < all.length(); i++) {
                JSONObject r = all.getJSONObject(i);
                long hold = r.optLong("hold", 0);
                if (hold > 0 && now - hold < 15_000 && now >= hold) break;
                out.put(r);
            }
            return out;
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    static synchronized void dropSiteRequests(Context c, int count) {
        try {
            JSONArray arr = new JSONArray(prefs(c).getString("siteRequests", "[]"));
            JSONArray rest = new JSONArray();
            for (int i = count; i < arr.length(); i++) rest.put(arr.get(i));
            prefs(c).edit().putString("siteRequests", rest.toString()).apply();
        } catch (JSONException ignored) {
        }
    }

    // ---------- asked for on the User screen: "open the Play Store" or one blocked app, reported on the next sync ----------

    static synchronized void addAppRequest(Context c, String kind, String pkg, String label) {
        addAppRequest(c, kind, pkg, label, 0);
    }

    static synchronized void addAppRequest(Context c, String kind, String pkg, String label, int minutes) {
        addAppRequest(c, kind, pkg, label, minutes, null);
    }

    /** minutes = how long the child asks to have the app for (0 = no end asked); note = why, in their own words (optional). */
    static synchronized void addAppRequest(Context c, String kind, String pkg, String label, int minutes, String note) {
        String why = note == null ? "" : note.trim();
        // A dashboard from before requests had a reason in them gets it as a message.
        if (!why.isEmpty() && !prefs(c).getBoolean("askNotes", false)) addMessage(c, ("time".equals(kind) ? "About more time: " : "About " + (label == null ? "the Play Store" : label) + ": ") + why);
        try {
            JSONArray arr = new JSONArray(prefs(c).getString("appRequests", "[]"));
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.getJSONObject(i);
                if (kind.equals(o.optString("kind")) && (pkg == null ? "" : pkg).equals(o.optString("pkg")) && !o.optBoolean("cancelled")) return; // already queued
            }
            askedAgain(c, requestKey(kind, pkg));
            JSONObject r = new JSONObject();
            r.put("kind", kind);
            long until = AskLog.until(c, kind, pkg);
            r.put("until", until);
            AskLog.asked(c, "time".equals(kind) ? "More screen time" : "store".equals(kind) ? (label == null ? "Play Store" : "Update for " + label) : label == null ? pkg : label, until, requestKey(kind, pkg));
            if (pkg != null) r.put("pkg", pkg);
            if (label != null) r.put("label", label);
            if (minutes > 0) r.put("minutes", minutes);
            if (!why.isEmpty()) r.put("note", why.length() > 300 ? why.substring(0, 300) : why);
            arr.put(r);
            JSONArray keep = new JSONArray();
            for (int i = Math.max(0, arr.length() - 20); i < arr.length(); i++) keep.put(arr.get(i));
            prefs(c).edit().putString("appRequests", keep.toString()).apply();
        } catch (JSONException ignored) {
        }
    }

    /** An app file another app wants to install: pkg = the app in it (named), or the one that opened it when Android did not say. */
    static synchronized void addFileRequest(Context c, String pkg, String label, String by, boolean named) {
        try {
            JSONArray arr = new JSONArray(prefs(c).getString("appRequests", "[]"));
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.getJSONObject(i);
                if ("filein".equals(o.optString("kind")) && pkg.equals(o.optString("pkg")) && !o.optBoolean("cancelled")) return; // already queued
            }
            long until = AskLog.until(c, "filein", pkg);
            askedAgain(c, requestKey("filein", pkg));
            arr.put(new JSONObject().put("kind", "filein").put("pkg", pkg).put("label", label).put("by", by).put("named", named).put("until", until));
            AskLog.asked(c, label, until, requestKey("filein", pkg));
            prefs(c).edit().putString("appRequests", arr.toString()).apply();
        } catch (JSONException ignored) {
        }
    }

    /** "Please update this app" from the Updates screen, for an app they may not update themselves. */
    static synchronized void addUpdateRequest(Context c, String pkg, String label) {
        try {
            JSONArray arr = new JSONArray(prefs(c).getString("appRequests", "[]"));
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.getJSONObject(i);
                if ("store".equals(o.optString("kind")) && pkg.equals(o.optString("pkg")) && !o.optBoolean("cancelled")) return; // already queued
            }
            askedAgain(c, requestKey("store", pkg));
            arr.put(new JSONObject().put("kind", "store").put("pkg", pkg).put("label", label == null ? pkg : label).put("update", true));
            AskLog.asked(c, "Update for " + (label == null ? pkg : label), System.currentTimeMillis() + AskLog.DAY, requestKey("store", pkg));
            JSONArray keep = new JSONArray();
            for (int i = Math.max(0, arr.length() - 20); i < arr.length(); i++) keep.put(arr.get(i));
            prefs(c).edit().putString("appRequests", keep.toString()).apply();
        } catch (JSONException ignored) {
        }
    }

    // ---------- a request taken back on the phone: it goes away on the dashboard too ----------

    /** The name a request has on both sides: "time", "app:com.game", "site:https://...". */
    static String requestKey(String kind, String what) {
        return what == null || what.isEmpty() ? kind : kind + ":" + what;
    }

    static synchronized void cancelRequest(Context c, String key) {
        try {
            SharedPreferences p = prefs(c);
            // One that was not sent yet stays in its list, marked: what is on its way right now is dropped by how many there were.
            for (String list : new String[]{"appRequests", "siteRequests"}) {
                JSONArray arr = new JSONArray(p.getString(list, "[]"));
                boolean hit = false;
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject o = arr.getJSONObject(i);
                    if (!key.equals(list.startsWith("site") ? requestKey("site", o.optString("url")) : requestKey(o.optString("kind"), o.optString("pkg")))) continue;
                    o.put("cancelled", true).remove("hold");
                    hit = true;
                }
                if (hit) p.edit().putString(list, arr.toString()).apply();
            }
            JSONArray old = new JSONArray(p.getString("cancelRequests", "[]")), out = new JSONArray();
            for (int i = Math.max(0, old.length() - 29); i < old.length(); i++) out.put(old.get(i));
            p.edit().putString("cancelRequests", out.put(key).toString()).apply();
        } catch (JSONException ignored) {
        }
    }

    /** Asked for again before "taken back" was sent: then it is not taken back. */
    private static void askedAgain(Context c, String key) {
        JSONArray old = peekCancelled(c), out = new JSONArray();
        for (int i = 0; i < old.length(); i++) if (!key.equals(old.optString(i))) out.put(old.opt(i));
        if (out.length() != old.length()) prefs(c).edit().putString("cancelRequests", out.toString()).apply();
    }

    static synchronized JSONArray peekCancelled(Context c) {
        try {
            return new JSONArray(prefs(c).getString("cancelRequests", "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    /** Sent: these are done (by name, not by number: one may have been asked for again meanwhile). */
    static synchronized void dropCancelled(Context c, JSONArray sent) {
        if (sent.length() == 0) return;
        java.util.Set<String> done = new java.util.HashSet<>();
        for (int i = 0; i < sent.length(); i++) done.add(sent.optString(i));
        JSONArray all = peekCancelled(c), rest = new JSONArray();
        for (int i = 0; i < all.length(); i++) if (!done.contains(all.optString(i))) rest.put(all.opt(i));
        prefs(c).edit().putString("cancelRequests", rest.toString()).apply();
    }

    static synchronized JSONArray peekAppRequests(Context c) {
        try {
            return new JSONArray(prefs(c).getString("appRequests", "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    static synchronized void dropAppRequests(Context c, int count) {
        try {
            JSONArray arr = new JSONArray(prefs(c).getString("appRequests", "[]"));
            JSONArray rest = new JSONArray();
            for (int i = count; i < arr.length(); i++) rest.put(arr.get(i));
            prefs(c).edit().putString("appRequests", rest.toString()).apply();
        } catch (JSONException ignored) {
        }
    }

    // ---------- free-text messages to the administrator (bug reports, questions, anything), reported on the next sync ----------

    static synchronized void addMessage(Context c, String text) {
        try {
            JSONArray arr = new JSONArray(prefs(c).getString("messages", "[]"));
            JSONObject m = new JSONObject();
            m.put("msg", text);
            arr.put(m);
            JSONArray keep = new JSONArray();
            for (int i = Math.max(0, arr.length() - 10); i < arr.length(); i++) keep.put(arr.get(i));
            prefs(c).edit().putString("messages", keep.toString()).apply();
        } catch (JSONException ignored) {
        }
    }

    static synchronized JSONArray peekMessages(Context c) {
        try {
            return new JSONArray(prefs(c).getString("messages", "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    static synchronized void dropMessages(Context c, int count) {
        try {
            JSONArray arr = new JSONArray(prefs(c).getString("messages", "[]"));
            JSONArray rest = new JSONArray();
            for (int i = count; i < arr.length(); i++) rest.put(arr.get(i));
            prefs(c).edit().putString("messages", rest.toString()).apply();
        } catch (JSONException ignored) {
        }
    }

    // ---------- overrides made on the phone with the master code ----------

    static synchronized JSONObject getOverrides(Context c) {
        try {
            return new JSONObject(prefs(c).getString("overrides", "{}"));
        } catch (JSONException e) {
            return new JSONObject();
        }
    }

    static long overridesRev(Context c) {
        return prefs(c).getLong("overridesRev", 0);
    }

    /** mode: "allow", "block", or null to remove the override. Bumps the revision so the dashboard adopts it. */
    static synchronized void setOverride(Context c, String pkg, String mode) {
        try {
            JSONObject o = getOverrides(c);
            if (mode == null) o.remove(pkg);
            else o.put(pkg, mode);
            prefs(c).edit().putString("overrides", o.toString()).putLong("overridesRev", System.currentTimeMillis()).apply();
        } catch (JSONException ignored) {
        }
    }

    /** Adopts the dashboard's list when it is newer than ours (e.g. "clear local changes"). */
    static synchronized void adoptOverrides(Context c, JSONObject map, long rev) {
        adoptOverrides(c, map, rev, -1);
    }

    /**
     * sentRev: the revision this phone sent in the check-in being answered. If it changed since (a
     * switch was flipped while the check-in was on its way), the answer does not know about that
     * change yet, so it must not replace it; the next check-in sends it.
     */
    static synchronized void adoptOverrides(Context c, JSONObject map, long rev, long sentRev) {
        if (map == null) return;
        if (sentRev >= 0) {
            if (overridesRev(c) != sentRev) return;
        } else if (rev <= overridesRev(c)) return;
        JSONObject clean = new JSONObject();
        Iterator<String> it = map.keys();
        try {
            while (it.hasNext()) {
                String k = it.next();
                String v = map.optString(k);
                if (v.equals("allow") || v.equals("block")) clean.put(k, v);
            }
        } catch (JSONException ignored) {
        }
        prefs(c).edit().putString("overrides", clean.toString()).putLong("overridesRev", rev).apply();
    }

    // ---------- restrictions flipped on the phone with the master code ----------

    static synchronized JSONObject getRestrictionOverrides(Context c) {
        try {
            return new JSONObject(prefs(c).getString("restrictionOverrides", "{}"));
        } catch (JSONException e) {
            return new JSONObject();
        }
    }

    static long restrictionOverridesRev(Context c) {
        return prefs(c).getLong("restrictionOverridesRev", 0);
    }

    /** key is the raw android.os.UserManager restriction key (e.g. "no_camera"). Bumps the revision so the dashboard adopts it. */
    static synchronized void setRestrictionOverride(Context c, String key, boolean on) {
        try {
            JSONObject o = getRestrictionOverrides(c);
            o.put(key, on);
            prefs(c).edit().putString("restrictionOverrides", o.toString()).putLong("restrictionOverridesRev", System.currentTimeMillis()).apply();
        } catch (JSONException ignored) {
        }
    }

    /** Adopts the dashboard's cleared map once it has folded our change in (same dance as adoptOverrides). */
    static synchronized void adoptRestrictionOverrides(Context c, JSONObject map, long rev) {
        adoptRestrictionOverrides(c, map, rev, -1);
    }

    /** Same as adoptOverrides: never replaces a switch flipped after the check-in was sent. */
    static synchronized void adoptRestrictionOverrides(Context c, JSONObject map, long rev, long sentRev) {
        if (map == null) return;
        if (sentRev >= 0) {
            if (restrictionOverridesRev(c) != sentRev) return;
        } else if (rev <= restrictionOverridesRev(c)) return;
        prefs(c).edit().putString("restrictionOverrides", map.toString()).putLong("restrictionOverridesRev", rev).apply();
    }
}
