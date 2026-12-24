package com.familymdm.agent;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/**
 * The parent's rules for LockGuard's own app store (dashboard → Apps → App store), from policy.store:
 * {on, mode: "all" | "chosen", cats: [category ids], maxAge: 0 | 3..18, allowApps: [pkg], blockApps: [pkg], ask: bool}
 *  - mode "all": every category except the ones in cats; "chosen": only the categories in cats.
 *  - maxAge: apps rated above it never show at all (0 = no limit).
 *  - an app outside the open categories (or every app, with ask on) can be asked for; the parent decides.
 */
final class StoreRules {
    private StoreRules() {}

    /** HOLD: "any app, it waits for your OK" is on: it installs now and opens once the parent says yes. */
    enum Kind { OK, ASK, NO, HIDE, HOLD }

    static final class Verdict {
        final Kind kind;
        final String why;

        Verdict(Kind kind, String why) {
            this.kind = kind;
            this.why = why;
        }
    }

    static JSONObject cfg(Context c) {
        try {
            JSONObject o = new JSONObject(Agent.prefs(c).getString("policy", "{}")).optJSONObject("store");
            return o == null ? defaults() : o;
        } catch (Exception e) {
            return defaults();
        }
    }

    /** Before the dashboard has sent any store settings: no store at all. (Once it is on: everything but dating, rated Teen at most.) */
    private static JSONObject defaults() {
        try {
            return new JSONObject().put("on", false).put("mode", "all").put("cats", new JSONArray().put("DATING")).put("maxAge", 13);
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    static boolean on(Context c) {
        return cfg(c).optBoolean("on", false);
    }

    private static Set<String> set(JSONArray a) {
        Set<String> s = new HashSet<>();
        if (a != null) for (int i = 0; i < a.length(); i++) s.add(a.optString(i));
        return s;
    }

    /** Category id as the parent sees it: every kind of game is just "GAME". */
    static String catKey(String categoryId) {
        return categoryId != null && categoryId.startsWith("GAME") ? "GAME" : categoryId == null ? "" : categoryId;
    }

    /** "Everyone" 0, "Everyone 10+" 10, "Teen" 13, "Mature 17+" 17, "Adults only 18+" 18, "PEGI 16" 16 ... ; unknown = 18. */
    static int age(String rating) {
        if (rating == null || rating.trim().isEmpty()) return 18;
        String r = rating.toLowerCase(Locale.ROOT);
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("(\\d{1,2})").matcher(r);
        if (m.find()) return Integer.parseInt(m.group(1));
        if (r.contains("everyone") || r.contains("all ages")) return 0;
        if (r.contains("teen")) return 13;
        if (r.contains("mature")) return 17;
        if (r.contains("adult")) return 18;
        return 18;
    }

    static Verdict check(Context c, PlayAnon.StoreApp a) {
        JSONObject s = cfg(c);
        if (!s.optBoolean("on", false)) return new Verdict(Kind.HIDE, "The app store is off on this phone.");
        if (set(s.optJSONArray("blockApps")).contains(a.pkg)) return new Verdict(Kind.NO, "Your parent blocked this app.");
        if (blockedOnPhone(c, a.pkg)) return new Verdict(Kind.NO, "This app is blocked on this phone.");
        boolean allowed = set(s.optJSONArray("allowApps")).contains(a.pkg);
        int max = s.optInt("maxAge", 13);
        if (!allowed && max > 0 && age(a.ageRating) > max) {
            return new Verdict(Kind.HIDE, "Rated " + (a.ageRating.isEmpty() ? "with no age rating" : a.ageRating) + ".");
        }
        if (!a.free) return new Verdict(Kind.NO, "This app costs money, so it can't be installed from here.");
        if (allowed) return new Verdict(Kind.OK, null);
        Set<String> cats = set(s.optJSONArray("cats"));
        String key = catKey(a.categoryId);
        boolean chosen = "chosen".equals(s.optString("mode", "all"));
        boolean anyHeld = s.optBoolean("anyHeld", false);
        if (chosen ? !cats.contains(key) : cats.contains(key)) {
            if (anyHeld) return new Verdict(Kind.HOLD, "It installs now and opens once your parent says yes.");
            return new Verdict(Kind.ASK, (a.category.isEmpty() ? "This kind of app" : a.category + " apps") + " need your parent's OK.");
        }
        if (s.optBoolean("ask", false)) return anyHeld ? new Verdict(Kind.HOLD, "It installs now and opens once your parent says yes.")
                : new Verdict(Kind.ASK, "Your parent checks each app first.");
        return new Verdict(Kind.OK, null);
    }

    /** Blocked by the parent's app rules (it would be hidden right after installing anyway). */
    private static boolean blockedOnPhone(Context c, String pkg) {
        try {
            JSONObject p = new JSONObject(Agent.prefs(c).getString("policy", "{}"));
            JSONArray hide = p.optJSONArray("hide");
            JSONObject apps = p.optJSONObject("apps");
            if (apps != null && apps.optJSONObject(pkg) != null && "block".equals(apps.optJSONObject(pkg).optString("mode"))) return true;
            return hide != null && set(hide).contains(pkg) && !set(p.optJSONArray("pending")).contains(pkg);
        } catch (Exception e) {
            return false;
        }
    }

    /** Installed from the store with the parent's rules allowing it: not held for approval afterwards. */
    static void markInstalled(Context c, String pkg) {
        Set<String> s = Agent.getSet(c, "storeInstalled");
        s.add(pkg);
        Agent.putSet(c, "storeInstalled", s);
    }

    /** Installed, but held (hidden) until the parent approves it on the dashboard. */
    static void holdAfterInstall(Context c, String pkg) {
        Set<String> s = Agent.getSet(c, "storeInstalled");
        if (s.remove(pkg)) Agent.putSet(c, "storeInstalled", s);
        Set<String> h = Agent.getSet(c, "dashHold");
        h.add(pkg);
        Agent.putSet(c, "dashHold", h);
    }

    static boolean preApproved(Context c, String pkg) {
        if (Agent.getSet(c, "storeInstalled").contains(pkg)) return true;
        return set(cfg(c).optJSONArray("allowApps")).contains(pkg);
    }
}
