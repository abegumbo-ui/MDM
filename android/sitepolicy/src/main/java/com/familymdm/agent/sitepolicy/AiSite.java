package com.familymdm.agent.sitepolicy;

import java.net.URI;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Is this website an AI? For the ones no list has: new ones come up every day. By its name, by what its front page says first of all, and the AI that
 * search engines have built in. Tried in December 2026 on 16,000 AI sites and on 160 ordinary ones.
 */
public final class AiSite {
    private AiSite() {}

    /** ".ai" is a country's ending, but practically everybody who takes it makes AI. */
    private static final Pattern NAME = Pattern.compile("\\.ai$|chatgpt|(?:^|[.\\-])gpt(?=[.\\-0-9])|gpt(?=[.\\-])|(?:^|[.\\-])openai(?=[.\\-0-9])|chat-?bots?(?=[.\\-])|(?:^|[.\\-])(?:ai-?chat|chat-?ai)(?=[.\\-])"
            + "|(?:^|[.])ai(?=[.])|-ai(?=[.])|(?:^|[.\\-])(?:deepseek|midjourney|perplexity)(?=[.\\-])|ai-?(?:girlfriend|boyfriend)s?(?=[.\\-])|(?:^|[.\\-])ai-?(?:companion|writer|essay|humanizer|image|video|art)s?(?=[.\\-])");

    public static boolean says(String host) {
        if (host == null) return false;
        String h = host.trim().toLowerCase(Locale.ROOT);
        while (h.endsWith(".")) h = h.substring(0, h.length() - 1);
        return h.length() < 254 && h.indexOf('.') > 0 && NAME.matcher(h).find();
    }

    private static final Pattern PAGE = Pattern.compile("\\b(?:AI|artificial intelligence)\\b(?:[\\s-]+[\\w&,]+){0,3}?[\\s-]+(?:chats?|chat ?bots?|conversations?|assistants?|agents?|companions?|friends?|girlfriends?|boyfriends?|characters?|tutors?|models?"
            + "|writers?|generators?|makers?|creators?|editors?|humanizers?|detectors?|search engine|helpers?|roleplay|tools?|images?|videos?|photos?|art|music|songs?|voices?|avatars?|porn|nsfw|filters?|headshots?|face ?swap)\\b"
            + "|\\b(?:chat|talk) (?:with|to) (?:an? |our |your )?AI\\b|\\bpersonal AI\\b|\\b(?:ChatGPT|GPT-?\\d|large language models?|LLMs?|text[- ]to[- ](?:image|video|speech)|generative AI|deepfakes?)\\b"
            + "|\\b(?:image|video|art|music|song|voice|text|photo|essay|code|porn) generators?\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern TITLE = Pattern.compile("<title[^>]*>([^<]{1,400})", Pattern.CASE_INSENSITIVE), META = Pattern.compile("<meta\\b[^>]{1,3000}>", Pattern.CASE_INSENSITIVE),
            ABOUT = Pattern.compile("(?:name|property)\\s*=\\s*[\"']?(?:og:|twitter:)?description[\"'\\s]", Pattern.CASE_INSENSITIVE), SAID = Pattern.compile("content\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)')", Pattern.CASE_INSENSITIVE);

    /** The title and the first words of a front page. Further on, ordinary firms too say that they use some AI. */
    public static boolean page(String html) {
        if (html == null) return false;
        String head = html.substring(0, Math.min(html.length(), 200_000)), about = "";
        Matcher t = TITLE.matcher(head);
        if (t.find() && PAGE.matcher(plain(t.group(1))).find()) return true;
        for (Matcher m = META.matcher(head); about.isEmpty() && m.find(); ) {
            if (!ABOUT.matcher(m.group()).find()) continue;
            Matcher s = SAID.matcher(m.group());
            if (s.find()) about = plain(s.group(1) == null ? s.group(2) : s.group(1));
        }
        return PAGE.matcher(about.substring(0, Math.min(about.length(), 120))).find();
    }

    private static String plain(String s) {
        return s.replace("&amp;", "&").replace("&nbsp;", " ").replaceAll("\\s+", " ").trim();
    }

    /** A front page: only that one says what the site is. An article about ChatGPT does not make a newspaper an AI. */
    public static boolean front(String url) {
        try {
            String p = new URI(url).getPath();
            return p == null || p.isEmpty() || p.equals("/") || p.matches("/(?:[a-z]{2}(?:-[a-zA-Z]{2})?|home|index\\.html?)/?");
        } catch (Exception e) {
            return false;
        }
    }

    /** The AI inside a search engine or another big site: Google's AI Mode, Bing's Copilot, DuckDuckGo's and Brave's chat, Grok on X. */
    public static boolean inside(String url) {
        if (url == null) return false;
        try {
            URI u = new URI(url.contains("://") ? url : "https://" + url);
            String host = u.getHost() == null ? "" : u.getHost().toLowerCase(Locale.ROOT), path = u.getPath() == null ? "" : u.getPath().toLowerCase(Locale.ROOT);
            String q = u.getRawQuery() == null ? "" : "&" + u.getRawQuery().toLowerCase(Locale.ROOT) + "&";
            if (host.startsWith("www.") || host.startsWith("m.")) host = host.substring(host.indexOf('.') + 1);
            if (host.matches("google\\.[a-z.]{2,7}")) return path.equals("/ai") || path.startsWith("/ai/") || path.equals("/aimode") || path.equals("/search") && q.contains("&udm=50&");
            if (host.equals("bing.com")) return path.equals("/chat") || path.startsWith("/chat/") || path.startsWith("/copilotsearch") || path.startsWith("/images/create") || path.startsWith("/videos/create");
            if (host.equals("duckduckgo.com")) return q.contains("&ia=chat&") || path.startsWith("/duckchat") || path.startsWith("/aichat");
            if (host.equals("search.brave.com")) return path.startsWith("/ask") || path.startsWith("/chat");
            if (host.equals("x.com") || host.equals("twitter.com")) return path.startsWith("/i/grok");
            return host.equals("github.com") && (path.equals("/copilot") || path.startsWith("/copilot/"));
        } catch (Exception e) {
            return false;
        }
    }
}
