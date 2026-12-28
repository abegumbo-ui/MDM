package com.familymdm.agent.sitepolicy;

import java.util.Locale;

/**
 * The AI chats that live inside chat apps: Gemini in Google Messages and Meta AI in WhatsApp. The app itself stays open; the AI's chat and pages
 * close, its buttons are covered, and calling it into another chat ("@Meta AI") is wiped. Recognised by package, by the names the apps give their
 * parts, and by the AI's own name. Pure Java, checked on a computer (ChatAiCheck). One object looks at one screen.
 */
public final class ChatAi {
    public static final int NOTHING = 0, COVER = 1, WIPE = 2;
    public static final String MESSAGES = "com.google.android.apps.messaging";

    private final boolean google;
    private final String pkgName;
    private boolean named, writing, sure;

    public ChatAi(String pkg) {
        google = MESSAGES.equals(pkg);
        pkgName = pkg;
    }

    public static boolean has(String pkg) {
        return MESSAGES.equals(pkg) || pkg != null && (InAppRules.WHATSAPP.contains(pkg)
                || "com.google.android.googlequicksearchbox".equals(pkg) || "com.google.android.apps.maps".equals(pkg)
                || "com.sec.android.app.sbrowser".equals(pkg) || "com.samsung.android.app.sbrowser".equals(pkg));
    }

    /** A whole screen that is the AI's, by the name of the screen. */
    public static boolean screen(String pkg, String cls) {
        if (cls == null || !has(pkg)) return false;
        if (MESSAGES.equals(pkg)) return cls.endsWith(".GeminiSettingsActivity") || cls.endsWith(".EmotifyActivity");
        String c = cls.toLowerCase(Locale.ROOT);
        if (InAppRules.WHATSAPP.contains(pkg)) return c.contains("metaai") || c.contains("meta_ai");
        if ("com.google.android.apps.maps".equals(pkg)) return c.contains("gemini") || c.contains("assistant");
        if (c.contains("samsung") && c.contains("sbrowser")) return c.contains("assist") || c.contains("aipage");
        return c.contains("metaai") || c.contains("meta_ai") || c.contains("gemini");
    }

    /** One part of the screen. top: it is in the top fifth of the screen, where a chat shows who it is with. */
    public int part(String viewId, CharSequence text, CharSequence desc, boolean top) {
        String id = viewId == null ? "" : viewId.substring(viewId.lastIndexOf('/') + 1), t = clean(text), d = clean(desc);
        if (google) {
            if (id.equals("compose_message_text")) {
                writing = true;
                return t.contains("@gemini") ? WIPE : NOTHING;
            }
            if (id.equals("penpal_express_sign_in") || t.startsWith("chats with gemini aren")) sure = true;
            if (id.startsWith("penpal_") || id.equals("action_penpal")) return COVER;
            if (top && t.equals("gemini")) named = true;
            return NOTHING;
        }
        if (InAppRules.WHATSAPP.contains(pkg())) {
            if (id.equals("entry")) return t.contains("@meta ai") ? WIPE : NOTHING;
            boolean ai = t.equals("meta ai") || d.equals("meta ai");
            if (id.equals("meta_ai_title") || ai && (id.equals("conversation_contact_name") || id.equals("multimodal_composer_toolbar_title"))) sure = true;
            return ai || t.equals("ask meta ai") || d.equals("ask meta ai") || id.equals("icebreaker_layout_header_alt") && t.contains("meta ai") ? COVER : NOTHING;
        }
        if (t.equals("gemini") || t.equals("ask gemini") || d.equals("gemini") || d.equals("ask gemini")) return COVER;
        if (t.equals("meta ai") || t.equals("ask meta ai") || d.equals("meta ai")) return COVER;
        return NOTHING;
    }

    private String pkg() { return pkgName != null ? pkgName : ""; }

    /** After every part: is this the AI's own chat or page? */
    public boolean closes() {
        return sure || named && writing;
    }

    private static String clean(CharSequence s) {
        return s == null ? "" : s.toString().replace('\u00a0', ' ').trim().toLowerCase(Locale.ROOT);
    }
}