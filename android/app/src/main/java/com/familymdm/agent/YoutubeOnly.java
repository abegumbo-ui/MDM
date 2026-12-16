package com.familymdm.agent;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.HashSet;
import java.util.Set;

/**
 * "YouTube only works in the apps I allow" (policy ytOnly): YouTube's addresses (the site, its videos and pictures, its
 * API) are refused for every app that isn't on the parent's list. LockGuard itself (our YouTube and YouTube Music) is
 * always allowed. This is what stops a modded YouTube (Morphe, ReVanced) or any other app from playing YouTube.
 * Checked where the filter knows which app is connecting: the secure-connection name (TcpRelay) and, when Android says
 * which app asked, the address lookup (DnsFilterVpnService); QUIC is dropped while it's on so the name is always seen.
 */
final class YoutubeOnly {
    private YoutubeOnly() {}

    private static volatile long at;
    private static volatile String seen;
    private static volatile Set<String> allow;

    /** The allowed apps, or null when the rule is off. Read from the policy at most every 2 seconds. */
    static Set<String> allowed(Context c) {
        long now = System.currentTimeMillis();
        if (now - at < 2000) return allow;
        at = now;
        String p = Agent.prefs(c).getString("policy", "{}");
        if (p.equals(seen)) return allow;
        seen = p;
        Set<String> out = null;
        try {
            JSONArray a = new JSONObject(p).optJSONArray("ytOnly");
            if (a != null) {
                out = new HashSet<>();
                for (int i = 0; i < a.length(); i++) out.add(a.optString(i));
            }
        } catch (Exception ignored) {
        }
        allow = out;
        return out;
    }

    static boolean on(Context c) {
        return allowed(c) != null;
    }

    static boolean isYoutubeHost(String host) {
        if (host == null) return false;
        String h = host.toLowerCase();
        if (h.endsWith(".")) h = h.substring(0, h.length() - 1);
        return is(h, "youtube.com") || is(h, "youtu.be") || is(h, "youtube-nocookie.com") || is(h, "googlevideo.com")
                || is(h, "ytimg.com") || h.equals("youtubei.googleapis.com") || h.equals("youtube.googleapis.com")
                || h.equals("youtubeandroidplayer.googleapis.com");
    }

    private static boolean is(String h, String d) {
        return h.equals(d) || h.endsWith("." + d);
    }

    /** True when this app may not reach this YouTube address. An unknown app is left to the other check. */
    static boolean blocks(Context c, String pkg, String host) {
        if (pkg == null || !isYoutubeHost(host)) return false;
        Set<String> a = allowed(c);
        if (a == null) return false;
        if (pkg.equals(c.getPackageName())) return false;
        return !a.contains(pkg);
    }
}
