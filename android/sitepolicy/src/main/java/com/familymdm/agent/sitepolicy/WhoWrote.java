package com.familymdm.agent.sitepolicy;

import java.util.Map;
import java.util.Set;

/**
 * Who wrote a message on a chat's screen? In most chat apps the phone's own messages keep to the right edge and everybody else's to the
 * left. Snapchat and Discord put every message on the left, under the name of who wrote it. When it cannot be told, nothing is said.
 * Pure Java, checked by WhoWroteCheck.
 */
public final class WhoWrote {
    private WhoWrote() {}

    public static final String CHILD = "me", OTHER = "them";

    /** Apps with the phone's own messages on the right. */
    private static final Set<String> SIDES = Set.of("com.whatsapp", "com.whatsapp.w4b", "org.telegram.messenger", "org.thunderdog.challegram",
            "com.instagram.android", "com.facebook.orca", "com.facebook.mlite", "org.thoughtcrime.securesms", "com.google.android.apps.messaging",
            "com.samsung.android.messaging", "kik.android", "com.viber.voip", "jp.naver.line.android", "com.facebook.talk", "com.textmeinc.textme",
            "com.enflick.android.TextNow", "com.google.android.apps.googlevoice", "com.tencent.mm", "com.imo.android.imoim", "com.twitter.android");

    /** The view with the writer's name above a message. */
    private static final Map<String, String> NAMED = Map.of("com.snapchat.android", "sender", "com.discord", "author_name");

    /** The views that may hold the name of the open chat. */
    private static final Map<String, String[]> TITLES = Map.of(
            "com.whatsapp", new String[]{"conversation_contact_name"},
            "com.whatsapp.w4b", new String[]{"conversation_contact_name"},
            "com.instagram.android", new String[]{"header_title", "thread_title"},
            "com.snapchat.android", new String[]{"conversation_title_text_view"},
            "com.discord", new String[]{"toolbar_title"});

    public static String nameView(String pkg) {
        String v = pkg == null ? null : NAMED.get(pkg);
        return v == null ? null : pkg + ":id/" + v;
    }

    public static String[] titleViews(String pkg) {
        String[] t = pkg == null ? null : TITLES.get(pkg);
        if (t == null) return new String[0];
        String[] out = new String[t.length];
        for (int i = 0; i < t.length; i++) out[i] = pkg + ":id/" + t[i];
        return out;
    }

    /** From the message's left and right edge in a chat this wide. Null: a list, a notice in the middle, or an app without sides. */
    public static String bySide(String pkg, int left, int right, int width) {
        if (pkg == null || !SIDES.contains(pkg) || width <= 0 || right <= left) return null;
        int before = Math.max(0, left), after = Math.max(0, width - right);
        if (Math.abs(before - after) * 100 < width * 8) return null;
        return before > after ? CHILD : OTHER;
    }

    /** From the name written above it: Snapchat calls the phone's own messages "Me". Anything that is no name counts as not known. */
    public static String byName(String pkg, String name) {
        if (nameView(pkg) == null || name == null) return null;
        String n = name.trim();
        if (n.isEmpty() || n.length() > 80) return null;
        return "com.snapchat.android".equals(pkg) && n.equalsIgnoreCase("me") ? CHILD : n;
    }
}
