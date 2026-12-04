package com.familymdm.agent.sitepolicy;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Locale;

/**
 * Website hours from the dashboard (siteSchedules): [{host, mode, days:[0-6, Sunday=0], from:"HH:MM", to:"HH:MM"}].
 * mode "only" = the site opens only in these hours (several "only" entries for one site add up); "never" = the site is
 * closed in these hours. A time may run past midnight (22:00 to 06:00 covers the early morning of the next day).
 *
 * One rule set for the whole phone: the phone's filter (every browser and app), the address-bar watch in Chrome and the
 * other browsers, our Browser and the YouTube icon all ask here. Pure Java so it is checked on a computer too.
 */
public final class SiteSchedule {
    private SiteSchedule() {}

    private static final String[] DAY = {"Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"};

    /** host (lower case, no "www.") is covered by an entry for `site` (the site itself or one of its sub-sites). */
    static boolean covers(String site, String host) {
        return host.equals(site) || host.endsWith("." + site);
    }

    static String clean(String host) {
        if (host == null) return null;
        String h = host.trim().toLowerCase(Locale.ROOT);
        if (h.endsWith(".")) h = h.substring(0, h.length() - 1);
        if (h.startsWith("www.")) h = h.substring(4);
        return h.isEmpty() ? null : h;
    }

    static int minutesOf(String hhmm) {
        try {
            return Integer.parseInt(hhmm.substring(0, 2)) * 60 + Integer.parseInt(hhmm.substring(3, 5));
        } catch (RuntimeException e) {
            return -1;
        }
    }

    static boolean hasDay(JSONArray days, int dow) {
        for (int i = 0; days != null && i < days.length(); i++) if (days.optInt(i, -1) == dow) return true;
        return false;
    }

    /** Is (dow, mins) inside this entry's hours? Hours past midnight belong to the day they started on. */
    static boolean inside(JSONObject e, int dow, int mins) {
        int from = minutesOf(e.optString("from")), to = minutesOf(e.optString("to"));
        if (from < 0 || to < 0 || from == to) return false;
        JSONArray days = e.optJSONArray("days");
        if (from < to) return hasDay(days, dow) && mins >= from && mins < to;
        return (hasDay(days, dow) && mins >= from) || (hasDay(days, (dow + 6) % 7) && mins < to);
    }

    /**
     * Why this host is closed right now, in words for the child, or null when it is open (or has no hours).
     * dow = 0 (Sunday) .. 6, mins = minutes since midnight, both by the phone's own clock.
     */
    public static String closedNow(JSONArray list, String rawHost, int dow, int mins) {
        String host = clean(rawHost);
        if (list == null || list.length() == 0 || host == null) return null;
        // The most specific site wins: hours for m.example.com are not overruled by hours for example.com.
        String best = null;
        for (int i = 0; i < list.length(); i++) {
            JSONObject e = list.optJSONObject(i);
            String site = e == null ? null : clean(e.optString("host", null));
            if (site != null && covers(site, host) && (best == null || site.length() > best.length())) best = site;
        }
        if (best == null) return null;
        boolean anyOnly = false, insideOnly = false;
        JSONObject firstOnly = null;
        for (int i = 0; i < list.length(); i++) {
            JSONObject e = list.optJSONObject(i);
            if (e == null || !best.equals(clean(e.optString("host", null)))) continue;
            boolean in = inside(e, dow, mins);
            if ("never".equals(e.optString("mode"))) {
                if (in) return best + " is closed now, until " + e.optString("to") + ".";
            } else {
                anyOnly = true;
                if (firstOnly == null) firstOnly = e;
                if (in) insideOnly = true;
            }
        }
        if (anyOnly && !insideOnly) return best + " opens only " + hoursText(list, best) + ".";
        return null;
    }

    /** "16:00-18:00 Sun-Thu" for every "only" entry of this site, joined with " and ". */
    static String hoursText(JSONArray list, String site) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < list.length(); i++) {
            JSONObject e = list.optJSONObject(i);
            if (e == null || !site.equals(clean(e.optString("host", null))) || "never".equals(e.optString("mode"))) continue;
            if (sb.length() > 0) sb.append(" and ");
            sb.append(e.optString("from")).append('-').append(e.optString("to")).append(' ').append(daysText(e.optJSONArray("days")));
        }
        return sb.toString();
    }

    static String daysText(JSONArray days) {
        boolean[] on = new boolean[7];
        int n = 0;
        for (int i = 0; days != null && i < days.length(); i++) {
            int d = days.optInt(i, -1);
            if (d >= 0 && d <= 6 && !on[d]) {
                on[d] = true;
                n++;
            }
        }
        if (n == 7) return "every day";
        if (n == 5 && on[1] && on[2] && on[3] && on[4] && on[5]) return "Mon-Fri";
        if (n == 5 && on[0] && on[1] && on[2] && on[3] && on[4]) return "Sun-Thu";
        StringBuilder sb = new StringBuilder();
        for (int d = 0; d < 7; d++) if (on[d]) sb.append(sb.length() > 0 ? ", " : "").append(DAY[d]);
        return sb.toString();
    }
}
