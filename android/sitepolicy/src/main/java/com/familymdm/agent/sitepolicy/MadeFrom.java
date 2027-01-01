package com.familymdm.agent.sitepolicy;

import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** What an app was made from, by the names of its own screens: the beginning that most of them share. Parts that many apps carry with them don't count. */
public final class MadeFrom {
    private MadeFrom() {}

    private static final Set<String> COMMON = new HashSet<>(Arrays.asList("com.google.android", "com.google.firebase", "com.google.ads", "com.facebook.ads", "com.facebook.FacebookActivity",
            "com.facebook.CustomTabActivity", "com.facebook.CustomTabMainActivity", "com.facebook.react", "com.facebook.login", "com.snap.corekit", "com.unity3d.ads", "com.unity3d.services", "com.android.billingclient"));

    /** "com.instagram.modal" for a list with mostly com.instagram.modal.…; "" when there is nothing to go by. */
    public static String of(List<String> screens) {
        Map<String, Integer> maker = new HashMap<>(), part = new HashMap<>();
        for (String s : screens == null ? new java.util.ArrayList<String>() : screens) {
            String p = first(s, 3);
            if (p == null || COMMON.contains(p) || p.startsWith("androidx.") || p.startsWith("com.google.android.gms")) continue;
            maker.merge(first(s, 2), 1, Integer::sum);
            part.merge(p, 1, Integer::sum);
        }
        // First who made it ("com.instagram": its screens are spread over many parts), then the biggest part of theirs.
        String who = top(maker, ""), out = who.isEmpty() ? "" : top(part, who + ".");
        return out.length() > 120 || !out.matches("[A-Za-z0-9_.]*") ? "" : out;
    }

    private static String top(Map<String, Integer> m, String start) {
        String best = "";
        int n = 0;
        for (Map.Entry<String, Integer> e : m.entrySet()) {
            if (e.getKey().startsWith(start) && (e.getValue() > n || (e.getValue() == n && e.getKey().compareTo(best) < 0))) {
                best = e.getKey();
                n = e.getValue();
            }
        }
        return best;
    }

    private static String first(String s, int parts) {
        if (s == null) return null;
        int at = -1;
        for (int i = 0; i < parts; i++) {
            at = s.indexOf('.', at + 1);
            if (at < 0) return i == parts - 1 && i > 0 ? s : null;
        }
        return s.substring(0, at);
    }
}
