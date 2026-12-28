package com.familymdm.agent.sitepolicy;

/** Run with: java com.familymdm.agent.sitepolicy.WhoWroteCheck */
public final class WhoWroteCheck {
    private static int bad;

    private static void is(String what, Object got, Object want) {
        if (got == null ? want == null : got.equals(want)) return;
        bad++;
        System.out.println("FAIL " + what + ": " + got + ", expected " + want);
    }

    public static void main(String[] a) {
        String wa = "com.whatsapp", sc = "com.snapchat.android", dc = "com.discord";
        is("short, left", WhoWrote.bySide(wa, 40, 300, 1080), "them");
        is("short, right", WhoWrote.bySide(wa, 800, 1040, 1080), "me");
        is("long, left", WhoWrote.bySide(wa, 40, 860, 1080), "them");
        is("long, right", WhoWrote.bySide(wa, 220, 1040, 1080), "me");
        is("in a group, next to the picture", WhoWrote.bySide("com.instagram.android", 150, 700, 1080), "them");
        is("a notice in the middle", WhoWrote.bySide(wa, 200, 880, 1080), null);
        is("the whole width", WhoWrote.bySide(wa, 0, 1080, 1080), null);
        is("no size", WhoWrote.bySide(wa, 0, 0, 1080), null);
        is("Snapchat has no sides", WhoWrote.bySide(sc, 40, 300, 1080), null);
        is("an AI has no sides", WhoWrote.bySide("com.openai.chatgpt", 800, 1040, 1080), null);
        is("Snapchat, own", WhoWrote.byName(sc, "ME"), "me");
        is("Snapchat, friend", WhoWrote.byName(sc, " Dan "), "Dan");
        is("Discord, somebody called Me", WhoWrote.byName(dc, "Me"), "Me");
        is("no name", WhoWrote.byName(dc, "  "), null);
        is("WhatsApp goes by side", WhoWrote.byName(wa, "Dan"), null);
        is("title view", WhoWrote.titleViews(wa)[0], "com.whatsapp:id/conversation_contact_name");
        is("no title view", WhoWrote.titleViews("com.kik.android").length, 0);
        if (bad > 0) System.exit(1);
        System.out.println("WhoWroteCheck: all right");
    }
}
