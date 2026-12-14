package com.familymdm.agent;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.text.InputType;
import android.widget.EditText;

import com.familymdm.agent.sitepolicy.SitePolicy;

import org.json.JSONArray;
import org.json.JSONObject;

import java.security.MessageDigest;

/**
 * The user's code: a second code, NOT the administrator (master) code. It opens only what the parent allows on the dashboard
 * (policy unlockCodeRules: blocked websites, blocked apps, the Play Store), each only for a while (at most maxMinutes), and never
 * an adult site, a kind of site the parent locked, or a site on the parent's own block list. It cannot change any setting.
 *
 * Like the master code it works with no internet: the dashboard sends only a salted PBKDF2 hash ("unlockCode" in the check-in
 * reply), checked here, with its own lockout after 5 wrong tries (15 minutes).
 *
 * Sites opened with it are kept on the phone ("codeUnlocks": [{type, url, until}]) and added to the policy's approved sites every
 * time a policy is saved (merge), so a check-in does not take them away early; each ends by itself at its time (SitePolicy.Site.live).
 */
final class UnlockCode {
    private UnlockCode() {}

    private static final int MAX_FAILS = 5;
    private static final long LOCKOUT_MS = 15 * 60 * 1000;

    static boolean isSet(Context c) {
        return Agent.prefs(c).getString("unlockHash", null) != null;
    }

    /** From the check-in reply: the code's hash, or null when there is none. */
    static void store(Context c, JSONObject h) {
        SharedPreferences.Editor e = Agent.prefs(c).edit();
        if (h == null) e.remove("unlockSalt").remove("unlockHash").remove("unlockIter");
        else e.putString("unlockSalt", h.optString("salt")).putString("unlockHash", h.optString("hash")).putInt("unlockIter", h.optInt("iterations", 10000));
        e.apply();
    }

    /** Is this the user code? Doesn't count a wrong try (for boxes that take several kinds of code). */
    static boolean matchesQuiet(Context c, String code) {
        SharedPreferences p = Agent.prefs(c);
        if (!isSet(c) || code == null || code.isEmpty() || p.getLong("unlockLockUntil", 0) > System.currentTimeMillis()) return false;
        try {
            return MessageDigest.isEqual(Master.derive(code, p.getString("unlockSalt", ""), p.getInt("unlockIter", 10000)).getBytes(), p.getString("unlockHash", "").getBytes());
        } catch (Exception e) {
            return false;
        }
    }

    /** Null if the code is right, otherwise what to tell the person. Counts wrong tries. */
    static String check(Context c, String code) {
        SharedPreferences p = Agent.prefs(c);
        if (!isSet(c)) return "No user code is set for this phone.";
        long now = System.currentTimeMillis();
        long lockUntil = p.getLong("unlockLockUntil", 0);
        if (lockUntil > now) return "Too many wrong tries. Try again in " + Math.max(1, (lockUntil - now) / 60000) + " minutes.";
        boolean ok;
        try {
            ok = code != null && !code.isEmpty() && MessageDigest.isEqual(Master.derive(code, p.getString("unlockSalt", ""), p.getInt("unlockIter", 10000)).getBytes(),
                    p.getString("unlockHash", "").getBytes());
        } catch (Exception e) {
            ok = false;
        }
        if (ok) {
            p.edit().putInt("unlockFails", 0).apply();
            return null;
        }
        int fails = p.getInt("unlockFails", 0) + 1;
        if (fails >= MAX_FAILS) {
            p.edit().putInt("unlockFails", 0).putLong("unlockLockUntil", now + LOCKOUT_MS).apply();
            Agent.addEvent(c, "security", "User code: too many wrong tries, locked for 15 minutes");
            return "Wrong code. Too many tries: locked for 15 minutes.";
        }
        p.edit().putInt("unlockFails", fails).apply();
        return "Wrong code.";
    }

    /* ---------------- the parent's rules ---------------- */

    static JSONObject rules(Context c) {
        try {
            JSONObject r = new JSONObject(Agent.prefs(c).getString("policy", "{}")).optJSONObject("unlockCodeRules");
            if (r != null) return r;
        } catch (Exception ignored) {
        }
        try {
            return new JSONObject("{\"sites\":true,\"apps\":true,\"store\":true,\"maxMinutes\":60,\"lockedKinds\":[\"gambling\",\"drugs\",\"scams\"]}");
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    static boolean may(Context c, String what) {
        return isSet(c) && rules(c).optBoolean(what, true);
    }

    static int maxMinutes(Context c) {
        int m = rules(c).optInt("maxMinutes", 60);
        return m < 15 ? 60 : Math.min(m, 1440);
    }

    /** Null when the user code may open this address, otherwise why not. */
    static String siteRefusal(Context c, String url) {
        String host = SitePolicy.hostOf(url);
        if (host == null) return "That is not a web address.";
        if (!may(c, "sites")) return "The user code cannot open websites on this phone.";
        if (SitePolicy.isBlockedAdult(url)) return "This site can't be opened with a code.";
        String list = WebFilter.blockingList(c, host);
        if ("adult".equals(list)) return "This site can't be opened with a code.";
        JSONArray locked = rules(c).optJSONArray("lockedKinds");
        for (int i = 0; list != null && locked != null && i < locked.length(); i++) {
            if (list.equals(locked.optString(i))) return "This kind of site (" + WebFilter.listWords(list) + ") can't be opened with a code.";
        }
        String h = host.toLowerCase(java.util.Locale.ROOT);
        for (String b : DnsBlocklist.list(c)) {
            if (h.equals(b) || h.endsWith("." + b)) return "Your parent blocked this site; it can't be opened with a code.";
        }
        return null;
    }

    /** A website code made on the dashboard: 8 letters/digits (0-9, A-F), checked online, one use. */
    static boolean looksOneTime(String code) {
        return code != null && code.trim().matches("(?i)[0-9a-f]{8}");
    }

    /** "I have a code" for websites shows when the user code may open sites, or when the phone can check a dashboard website code. */
    static boolean siteCodesPossible(Context c) {
        return may(c, "sites") || (!Agent.standalone(c) && Agent.prefs(c).getString("token", null) != null);
    }

    /** Never opened by any code: adult sites. */
    static String adultRefusal(Context c, String url) {
        String host = SitePolicy.hostOf(url);
        if (host == null) return "That is not a web address.";
        if (SitePolicy.isBlockedAdult(url) || "adult".equals(WebFilter.blockingList(c, host))) return "This site can't be opened with a code.";
        return null;
    }

    /** Checks a dashboard website code with the server (safe from any thread). Minutes it is good for, or -1 with why[0] set. */
    private static int redeemWebsiteCode(Context c, String code, String[] why) {
        final String server = Agent.prefs(c).getString("server", null);
        final String token = Agent.prefs(c).getString("token", null);
        if (server == null || token == null) { why[0] = "This phone isn't connected to the dashboard."; return -1; }
        final int[] out = {-1};
        Thread t = new Thread(() -> {
            try {
                JSONObject body = new JSONObject();
                body.put("type", "freebrowse");
                body.put("code", code.trim().toUpperCase(java.util.Locale.ROOT));
                out[0] = Api.post(server + "/agent/redeem", body, token).optInt("minutes", 60);
            } catch (Exception e) {
                why[0] = e instanceof Api.HttpException && ((Api.HttpException) e).code == 403
                        ? "That code is wrong, already used, or expired." : "Could not check the code: " + e.getMessage();
            }
        });
        t.start();
        try { t.join(15_000); } catch (InterruptedException ignored) {}
        if (out[0] < 0 && why[0] == null) why[0] = "Could not check the code. Check the internet and try again.";
        return out[0];
    }

    /** Opens a site (type "domain" = the whole site, "exact" = this page) for minutes. Null when done, otherwise why not. */
    static String openSite(Context c, String code, String url, String type, int minutes) {
        // A website code from the dashboard (the parent made it for this phone): opens any site but adult ones, for the parent's time.
        if (looksOneTime(code) && !matchesQuiet(c, code)) {
            String no = adultRefusal(c, url);
            if (no != null) return no;
            String[] why = new String[1];
            int allowed = redeemWebsiteCode(c, code, why);
            if (allowed < 0) return why[0];
            return unlock(c, url, type, Math.max(1, Math.min(minutes, allowed)), "Website code from the dashboard");
        }
        String why = siteRefusal(c, url);
        if (why != null) return why;
        String err = check(c, code);
        if (err != null) return err;
        return unlock(c, url, type, Math.max(1, Math.min(minutes, maxMinutes(c))), "User code");
    }

    /** How long the last site opened with a code is open for (the answer page shows it). */
    static volatile int lastMinutes;

    private static String unlock(Context c, String url, String type, int minutes, String by) {
        lastMinutes = minutes;
        try {
            String site = "domain".equals(type) ? SitePolicy.hostOf(url) : url;
            long until = System.currentTimeMillis() + minutes * 60_000L;
            SharedPreferences p = Agent.prefs(c);
            JSONArray now = live(new JSONArray(p.getString("codeUnlocks", "[]")));
            JSONObject e = new JSONObject();
            e.put("type", "domain".equals(type) ? "domain" : "exact");
            e.put("url", site);
            e.put("until", until);
            now.put(e);
            p.edit().putString("codeUnlocks", now.toString()).apply();
            Agent.addEvent(c, "local", by + ": opened " + site + " for " + Requests.words(minutes));
            applyNow(c);
            return null;
        } catch (Exception e) {
            return "Could not open it: " + e.getMessage();
        }
    }

    /** Opens a blocked app for minutes (blocked again by itself afterwards). Null when done. */
    static String openApp(Context c, String code, String pkg, int minutes) {
        // The parent's administrator code: opens it for the time picked, or for good ("Always").
        if (Master.matches(c, code)) {
            String e = PolicyApplier.applyOverride(c, pkg, "allow");
            if (e != null) return e;
            if (minutes > 0) Requests.allowLocallyFor(c, pkg, minutes); else Requests.clearLocal(c, pkg);
            Agent.addEvent(c, "local", "Administrator code: opened the app " + pkg + (minutes > 0 ? " for " + Requests.words(minutes) : " for good"));
            AgentService.requestSync();
            return null;
        }
        if (minutes <= 0) return "Always needs your parent's administrator code. The user code opens apps only for a while.";
        if (!may(c, "apps")) return "The user code cannot open apps on this phone.";
        String err = check(c, code);
        if (err != null) return err;
        minutes = Math.max(1, Math.min(minutes, maxMinutes(c)));
        String e = PolicyApplier.applyOverride(c, pkg, "allow");
        if (e != null) return e;
        Requests.allowLocallyFor(c, pkg, minutes);
        Agent.addEvent(c, "local", "User code: opened the app " + pkg + " for " + Requests.words(minutes));
        AgentService.requestSync();
        return null;
    }

    /** Opens the Play Store for minutes. Null when done. */
    static String openStore(Context c, String code, int minutes) {
        if (!may(c, "store")) return "The user code cannot open the Play Store on this phone.";
        String err = check(c, code);
        if (err != null) return err;
        minutes = Math.max(1, Math.min(minutes, maxMinutes(c)));
        StoreAccess.start(c, minutes, "the user code");
        return null;
    }

    /* ---------------- sites opened with the code, kept in the policy ---------------- */

    private static JSONArray live(JSONArray a) {
        JSONArray out = new JSONArray();
        long now = System.currentTimeMillis();
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (o != null && o.optLong("until") > now) out.put(o);
        }
        return out;
    }

    /** Adds the sites still open with the code to a policy's approved sites (called before every policy is saved). */
    static void merge(Context c, JSONObject policy) {
        try {
            JSONArray mine = live(new JSONArray(Agent.prefs(c).getString("codeUnlocks", "[]")));
            if (mine.length() == 0) return;
            JSONArray sites = policy.optJSONArray("sites");
            if (sites == null) sites = new JSONArray();
            for (int i = 0; i < mine.length(); i++) {
                JSONObject u = mine.getJSONObject(i);
                String host = SitePolicy.hostOf(u.getString("url").contains("://") ? u.getString("url") : "https://" + u.getString("url"));
                JSONObject s = new JSONObject();
                s.put("type", u.getString("type"));
                s.put("url", u.getString("url").contains("://") ? u.getString("url") : "https://" + u.getString("url"));
                s.put("host", host);
                s.put("label", host);
                s.put("blockImages", false);
                s.put("installable", false);
                s.put("until", u.getLong("until"));
                sites.put(s);
            }
            policy.put("sites", sites);
        } catch (Exception ignored) {
        }
    }

    /** Puts a newly opened site into the policy in force right now. */
    private static void applyNow(Context c) throws Exception {
        String stored = Agent.prefs(c).getString("policy", null);
        if (stored == null) return;
        JSONObject policy = new JSONObject(stored);
        merge(c, policy);
        Agent.prefs(c).edit().putString("policy", policy.toString()).apply();
        PolicyApplier.apply(c, policy);
    }

    /* ---------------- the "I have a code" screens ---------------- */

    interface Done {
        void ok();
    }

    /** Asks for the code (and how long, up to the parent's longest time), then runs action(code, minutes): null = done. */
    interface Action {
        String run(String code, int minutes);
    }

    static void ask(Activity a, String title, Action action, Done done) {
        ask(a, title, action, done, false);
    }

    /** always: offer "Always" first (only the administrator code can do that; minutes 0 = for good). */
    static void ask(Activity a, String title, Action action, Done done, boolean always) {
        // With no user code (only dashboard website codes), offer up to 4 hours; the code's own time limits it anyway.
        int max = isSet(a) ? maxMinutes(a) : 240;
        java.util.List<String> labels = new java.util.ArrayList<>();
        java.util.List<Integer> mins = new java.util.ArrayList<>();
        int[] all = {15, 30, 60, 120, 240, 1440};
        for (int m : all) {
            if (m > max) break;
            mins.add(m);
            labels.add(m == 1440 ? "A whole day" : Requests.words(m));
        }
        if (mins.isEmpty() || mins.get(mins.size() - 1) != max) {
            mins.add(max);
            labels.add(Requests.words(max));
        }
        if (always) {
            mins.add(0, 0);
            labels.add(0, "Always (your parent's code)");
        }
        Ui.alertDialog(a)
                .setTitle("For how long?")
                .setItems(labels.toArray(new String[0]), (d, which) -> {
                    int minutes = mins.get(which);
                    EditText input = Ui.field(a, "Code");
                    input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
                    Ui.alertDialog(a)
                            .setTitle(title)
                            .setMessage("Type the code.")
                            .setView(input)
                            .setNegativeButton("Cancel", null)
                            .setPositiveButton("Open", (d2, w2) -> {
                                String err = action.run(input.getText().toString(), minutes);
                                if (err != null) android.widget.Toast.makeText(a, err, android.widget.Toast.LENGTH_LONG).show();
                                else {
                                    android.widget.Toast.makeText(a, minutes > 0 ? "Open for " + Requests.words(minutes) + "." : "Open for good.", android.widget.Toast.LENGTH_LONG).show();
                                    if (done != null) done.ok();
                                }
                            })
                            .show();
                })
                .setNegativeButton("Cancel", null)
                .show();
    }
}
