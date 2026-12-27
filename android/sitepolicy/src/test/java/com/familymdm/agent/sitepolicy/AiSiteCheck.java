package com.familymdm.agent.sitepolicy;

/** Run on a computer: java com.familymdm.agent.sitepolicy.AiSiteCheck */
public final class AiSiteCheck {
    private static int bad;

    private static void is(boolean got, boolean want, String what) {
        if (got != want) bad++;
        System.out.println((got == want ? "ok   " : "FAIL ") + what + " -> " + got);
    }

    public static void main(String[] a) {
        for (String h : new String[] {"chatgpt.site", "www.somebody.ai", "api.somebody.ai", "flowgpt.app", "gpt4free.example", "zeta-ai.io", "ai.com", "ai.google.dev", "my-chatbot.example", "aichat.example", "AIGIRLFRIEND.EXAMPLE.",
                "nano-gpt.com", "deepseek.example"}) is(AiSite.says(h), true, h);
        for (String h : new String[] {"google.com", "openaire.eu", "openair.com", "openairinfo.com", "openaid.be", "gptw.com.br", "aircanada.com", "hawaii.edu", "mail.google.com", "said.com", "thai.com", "cheapair.com", "dubai.com", "rainai.example",
                "egypt.com", "chatham.org", "kawaii-art.example", "bonsai-art.com", "ai", "", "wikipedia.org"}) is(AiSite.says(h), false, h);
        is(AiSite.says(null), false, "null");
        for (String p : new String[] {"<html><head><title>Zebra - AI Chat &amp; Companion</title>", "<title>Zebra</title><meta name=\"description\" content=\"Zebra is your personal AI for everything.\">", "<TITLE>Free Essay Generator</TITLE>",
                "<title>Make it</title><meta content='Free text-to-image in seconds' property='og:description'>", "<title>AI Video Maker Free</title>"}) is(AiSite.page(p), true, p);
        for (String p : new String[] {"<title>Joe's Plumbing</title><meta name=\"description\" content=\"Plumbers in Ohio since 1950.\">", "<title>The Daily News</title><p>ChatGPT is in the news again", "", "<title>Hawaii photos</title>",
                "<title>The Sports Geek</title><meta name=\"description\" content=\"Expert tips and predictions, reviews of every sportsbook, strategy guides for every sport there is, and also some numbers from our AI model.\">"}) is(AiSite.page(p), false, p);
        is(AiSite.page(null), false, "no page");
        for (String u : new String[] {"https://a.example/", "https://a.example", "https://a.example/en/", "https://a.example/?x=1"}) is(AiSite.front(u), true, u);
        is(AiSite.front("https://news.example/2026/12/chatgpt-is-here"), false, "an article");
        for (String u : new String[] {"https://www.google.com/search?q=cats&udm=50", "https://google.co.il/search?udm=50&q=x", "https://www.google.com/ai", "https://www.bing.com/chat?q=x", "https://duckduckgo.com/?q=x&ia=chat", "https://search.brave.com/ask?q=x", "https://x.com/i/grok"})
            is(AiSite.inside(u), true, u);
        for (String u : new String[] {"https://www.google.com/search?q=udm%3D50", "https://www.google.com/search?q=cats", "https://www.google.com/aircraft", "https://www.bing.com/search?q=chat", "https://duckduckgo.com/?q=chat", "https://x.com/i/bookmarks", "not a url %%", ""})
            is(AiSite.inside(u), false, u);
        is(AiSite.inside(null), false, "nothing");
        System.out.println(bad == 0 ? "ALL OK" : bad + " FAILED");
        if (bad != 0) System.exit(1);
    }
}
