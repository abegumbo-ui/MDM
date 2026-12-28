package com.familymdm.agent.sitepolicy;

public final class ChatAiCheck {
    static final String G = ChatAi.MESSAGES, W = "com.whatsapp";

    static void check(boolean ok, String what) {
        if (!ok) throw new AssertionError(what);
    }

    public static void main(String[] a) {
        check(ChatAi.has(G) && ChatAi.has(W) && ChatAi.has("com.whatsapp.w4b") && !ChatAi.has("com.instagram.android") && !ChatAi.has(null), "which apps");
        check(ChatAi.screen(G, "com.google.android.apps.messaging.penpal.settings.GeminiSettingsActivity"), "Gemini's settings page");
        check(!ChatAi.screen(G, "com.google.android.apps.messaging.main.MainActivity") && !ChatAi.screen(W, "com.whatsapp.Conversation"), "ordinary screens stay");
        ChatAi g = new ChatAi(G);
        check(g.part(G + ":id/penpal_fab", null, "Gemini", false) == ChatAi.COVER && g.part("penpal_fab", null, null, false) == ChatAi.COVER, "Gemini's button is covered");
        check(g.part(null, "Gemini", null, true) == ChatAi.NOTHING && !g.closes(), "the name alone (a list, a search) closes nothing");
        check(g.part(G + ":id/compose_message_text", "", null, false) == ChatAi.NOTHING && g.closes(), "a chat with Gemini closes");
        ChatAi m = new ChatAi(G);
        m.part(null, "Mom", null, true);
        m.part(G + ":id/compose_message_text", "ask Gemini about it", null, false);
        m.part(null, "Gemini", null, false);
        check(!m.closes(), "a message that says Gemini stays");
        check(m.part(G + ":id/compose_message_text", "@Gemini hello", null, false) == ChatAi.WIPE, "@Gemini is wiped");
        ChatAi w = new ChatAi(W);
        check(w.part(W + ":id/fab_second", null, "Meta AI", false) == ChatAi.COVER && !w.closes(), "Meta AI's button is covered, the chat list stays");
        check(w.part(W + ":id/search_text", "Ask Meta AI or Search", null, true) == ChatAi.NOTHING, "the search bar stays");
        check(w.part(W + ":id/entry", "@Meta AI tell me", null, false) == ChatAi.WIPE, "@Meta AI is wiped");
        check(w.part(W + ":id/conversation_contact_name", "Mom", null, true) == ChatAi.NOTHING && !w.closes(), "a chat with Mom stays");
        w.part(W + ":id/conversation_contact_name", "Meta AI", null, true);
        check(w.closes(), "a chat with Meta AI closes");
        System.out.println("ChatAiCheck OK");
    }
}