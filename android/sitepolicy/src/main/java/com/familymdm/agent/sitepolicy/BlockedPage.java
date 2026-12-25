package com.familymdm.agent.sitepolicy;

/**
 * The page for a website that does not open, and our other small pages in a browser. It looks like LockGuard's own block page for apps: one strong
 * color, the site's letter with a small lock, a few big words, and one button. Why it is needed, for how long and a code are in the panel that
 * the button pulls down. The same everywhere: LockGuard's browser, our YouTube, and Chrome with Inspection. No script in it, so it works in every
 * browser and in web pages inside apps.
 */
public final class BlockedPage {
    private BlockedPage() {}

    public static final String NOT_ALLOWED = "This site is blocked";
    /** What a blocked page inside YouTube says (the same in the Browser and the YouTube icon). */
    public static final String YOUTUBE_NOT_ALLOWED = "This part of YouTube is blocked";

    /** The title for an address: about YouTube on YouTube and its sign-in, else the site's name ("reddit.com is blocked"). */
    public static String titleFor(String address) {
        String h = host(address);
        if (h == null) return NOT_ALLOWED;
        boolean yt = SitePolicy.isYoutubeHost(h) || "youtu.be".equals(h) || "consent.youtube.com".equals(h);
        return yt || SitePolicy.isYoutubeSignIn(address) ? YOUTUBE_NOT_ALLOWED : h + " is blocked";
    }

    /** "reddit.com" for any address on it; null when it is not a web address. */
    static String host(String address) {
        if (address == null || !address.startsWith("http")) return null;
        String h = SitePolicy.hostOf(address);
        return h == null || h.isEmpty() ? null : h.replaceFirst("^(www|m)\\.(?=.*\\.)", "");
    }

    private static final String SHIELD = "M12,1L3,5v6c0,5.55 3.84,10.74 9,12 5.16,-1.26 9,-6.45 9,-12L21,5l-9,-4z";
    private static final String LOCK = "M17,9V7A5,5 0 0,0 7,7V9A2,2 0 0,0 5,11V19A2,2 0 0,0 7,21H17A2,2 0 0,0 19,19V11A2,2 0 0,0 17,9M9,7A3,3 0 0,1 15,7V9H9Z";
    private static final String CHECK = "M9.2,16.6L4.9,12.3L3.5,13.7L9.2,19.4L21,7.6L19.6,6.2Z";
    private static final String BIG_SHIELD = "<svg class=m viewBox='0 0 24 24' width=60 height=60><path fill='currentColor' d='" + SHIELD + "'/></svg>";

    // The parent's own words and color for this page (dashboard: Browser). Empty = none, and the look's own color.
    private static volatile String customMessage = "";
    private static volatile String customColor = "";

    public static void setLook(String message, String color) {
        customMessage = message == null ? "" : message.trim();
        customColor = color != null && color.matches("^#[0-9A-Fa-f]{6}$") ? color : "";
    }

    // LockGuard's look on this phone: the color of its pages and what is written on them, and the panel's.
    private static volatile int page = 0x0B6847, ink = 0xFFFFFF, panel = 0xFFFFFF, panelInk = 0x111816, field = 0xECEEED, accent = 0x0B6847, onAccent = 0xFFFFFF, corner = 18;

    /** Colors as 0xRRGGBB (anything above is left out); radius in dp. */
    public static void setTheme(int page, int ink, int panel, int panelInk, int field, int accent, int onAccent, int radius) {
        BlockedPage.page = page & 0xFFFFFF;
        BlockedPage.ink = ink & 0xFFFFFF;
        BlockedPage.panel = panel & 0xFFFFFF;
        BlockedPage.panelInk = panelInk & 0xFFFFFF;
        BlockedPage.field = field & 0xFFFFFF;
        BlockedPage.accent = accent & 0xFFFFFF;
        BlockedPage.onAccent = onAccent & 0xFFFFFF;
        corner = Math.max(0, Math.min(28, radius));
    }

    /** The colors of these pages, for a script that draws such a page over another one (JSON): p = page, i = what is written on it, f = its soft tone, r = corners. */
    public static String look() {
        int p = customColor.isEmpty() ? page : Integer.parseInt(customColor.substring(1), 16), i = customColor.isEmpty() ? ink : readable(p);
        return "{\"p\":\"" + hex(p) + "\",\"i\":\"" + hex(i) + "\",\"f\":\"" + hex(mix(i, p, 0.14f)) + "\",\"r\":" + corner + "}";
    }

    /** A complete page. title and lines are plain text; extraHtml (buttons, a form) is trusted HTML. */
    public static String html(String title, String[] lines, String extraHtml) {
        StringBuilder p = new StringBuilder();
        if (lines != null) for (String l : lines) if (l != null && !l.isEmpty()) p.append("<p>").append(esc(l)).append("</p>");
        return raw(title, p.toString(), extraHtml);
    }

    /** Same page, the body given as HTML (the caller escapes what goes into it). */
    public static String raw(String title, String bodyHtml, String extraHtml) {
        return build(BIG_SHIELD, title, bodyHtml, extraHtml);
    }

    /** "reddit.com is blocked", with one more line only when it says something: the parent's own words, or when it opens. bottomHtml: ask() or other buttons. */
    public static String notAllowed(String address, String reason, String bottomHtml) {
        String h = host(address);
        String line = !customMessage.isEmpty() ? customMessage : says(reason) ? reason : "";
        return build(h == null ? BIG_SHIELD : mark(h, LOCK), titleFor(address), line.isEmpty() ? "" : "<p>" + esc(line) + "</p>", bottomHtml);
    }

    /** The answer after Send: "Asked for reddit.com". */
    public static String asked(String target) {
        String h = host(target);
        return build(h == null ? "" : mark(h, CHECK), "Asked for " + (h == null ? target : h), "<p>You get a notification with the answer.</p>",
                "<a class=b href='" + esc(target) + "'>Try it now</a>");
    }

    /** Reasons that only repeat "it is blocked" in other words are left out. */
    private static boolean says(String reason) {
        return reason != null && !reason.isEmpty() && !reason.matches("(?i)this site is (blocked|closed) on this phone\\.?|only the sites that were approved open on this phone\\.?");
    }

    private static String first(String host) {
        return esc(host.substring(0, 1).toUpperCase(java.util.Locale.ROOT));
    }

    /** The site's first letter on a tile, with a small sign on its corner. */
    private static String mark(String host, String sign) {
        return "<div class=k><b>" + first(host) + "</b><i><svg viewBox='0 0 24 24' width=20 height=20><path fill='currentColor' d='" + sign + "'/></svg></i></div>";
    }

    /**
     * The button under a blocked site, a cross to go back, and the panel the button pulls down. ask: where the request goes (a web address), or null when
     * nothing can be asked for; unlock: where a code goes, or null; codeTimes: the lengths of time a code may open it for, as option elements;
     * waiting: it was asked for already.
     */
    public static String ask(String ask, String unlock, String codeTimes, String url, boolean waiting) {
        return ask(ask, unlock, codeTimes, url, waiting, "javascript:history.back()");
    }

    /** A form for an address of ours: to the filter (https) in the body of the request; to the app itself (mdmguard://...) in the address, which never leaves it. */
    private static String form(String to) {
        return "<form class=p action='" + esc(to) + "' " + (to.startsWith("https:") ? "method=post>" : "method=get onsubmit=\"location.href=this.action+'?'+new URLSearchParams(new FormData(this));return false\">");
    }

    /** close: where the cross goes. */
    public static String ask(String ask, String unlock, String codeTimes, String url, boolean waiting, String close) {
        String h = host(url);
        if (h == null) return null;
        String path = url.replaceFirst("^https?://[^/?#]+", "");
        boolean front = path.isEmpty() || path.equals("/");
        if (ask == null && unlock == null) return "<a class=b href='" + esc(close) + "'>Back</a>";
        StringBuilder s = new StringBuilder("<div class=r>");
        if (ask != null) {
            s.append("<details><summary class='b").append(waiting ? " o" : "").append("'>").append(waiting ? "&#10003;&nbsp; Asked" : "Ask to open it").append("</summary>")
                    .append(form(ask)).append("<input type=hidden name=u value='").append(esc(url)).append("'>")
                    .append("<h2><b>").append(first(h)).append("</b>Ask for ").append(esc(h)).append("</h2><textarea name=n rows=2 maxlength=300 placeholder='Why do you need it?'></textarea>");
            if (front) s.append("<input type=hidden name=s value=site>");
            else s.append("<div class=c>").append(chip("s", "site", "The whole site", true)).append(chip("s", "page", "Just this page", false)).append("</div>");
            s.append("<div class=c>").append(chip("m", "15", "15 min", false)).append(chip("m", "30", "30 min", false)).append(chip("m", "60", "1 hour", true))
                    .append(chip("m", "120", "2 hours", false)).append(chip("m", "today", "Today", false)).append(chip("m", "0", "Always", false)).append("</div>")
                    .append("<button class=b>Send</button><u></u></form></details>");
        }
        if (unlock != null) {
            s.append("<details").append(ask == null ? "" : " class=s").append("><summary class='b").append(ask == null ? "" : " o").append("'>").append(ask == null ? "I have a code" : "Code").append("</summary>")
                    .append(form(unlock)).append("<input type=hidden name=u value='").append(esc(url)).append("'>")
                    .append("<h2><b>").append(first(h)).append("</b>Open ").append(esc(h)).append("</h2><input type=password name=code placeholder=Code autocomplete=off><select name=m>").append(codeTimes == null ? "" : codeTimes)
                    .append("</select><button class=b>Open</button><u></u></form></details>");
        }
        return s.append("<a class='b o x' href='").append(esc(close)).append("' aria-label=Close>&#10005;</a></div>").toString();
    }

    private static String chip(String name, String value, String label, boolean on) {
        return "<label><input type=radio name=" + name + " value=" + value + (on ? " checked" : "") + "><span>" + label + "</span></label>";
    }

    /** LockGuard's shield behind the page: big, faint, running off the lower right corner (in the app: Watermark). */
    private static final String WATERMARK = "<svg class=w viewBox='0 0 24 24' aria-hidden=true><path fill='var(--i)' d='M12,1L3,5v6c0,5.55 3.84,10.74 9,12 5.16,-1.26 9,-6.45 9,-12L21,5z'/>"
            + "<rect x='8.3' y='10.3' width='7.4' height='4.9' rx='.9' fill='var(--p)'/><path d='M10.2,12.3v-2a1.8,1.8 0 0 1 3.6,0v2' fill='none' stroke='var(--p)' stroke-width='1.05' stroke-linecap='round'/></svg>";

    private static String build(String mark, String title, String bodyHtml, String bottomHtml) {
        int p = customColor.isEmpty() ? page : Integer.parseInt(customColor.substring(1), 16), i = customColor.isEmpty() ? ink : readable(p);
        return "<!doctype html><html lang=en><head><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><meta name=theme-color content='" + hex(p) + "'><title>" + esc(title) + "</title><style>"
                + ":root{--p:" + hex(p) + ";--i:" + hex(i) + ";--f:" + hex(mix(i, p, 0.14f)) + ";--m:" + hex(mix(i, p, 0.78f)) + ";--b:" + hex(panel) + ";--t:" + hex(panelInk) + ";--s:" + hex(field) + ";--a:" + hex(accent) + ";--o:" + hex(onAccent) + ";--r:" + corner + "px}"
                + "*{box-sizing:border-box}html,body{margin:0;background:var(--p);color:var(--i);font:17px/1.4 system-ui,Roboto,'Segoe UI',sans-serif;-webkit-text-size-adjust:100%;-webkit-tap-highlight-color:transparent}"
                + "body{display:flex;flex-direction:column;min-height:100vh;min-height:100dvh;padding:28px 20px 20px}"
                + "main{flex:1;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;width:100%;max-width:560px;margin:0 auto;padding:0 8px}footer{width:100%;max-width:560px;margin:28px auto 0}"
                + ".w{position:fixed;z-index:0;width:min(130vw,78vh);height:min(130vw,78vh);right:calc(min(130vw,78vh)*-.24);bottom:calc(min(130vw,78vh)*-.1);opacity:.08;pointer-events:none}main,footer{position:relative;z-index:1}"
                + ".m{margin-left:-7px}.k{position:relative;width:93px;height:92px}.k b{display:flex;align-items:center;justify-content:center;width:84px;height:84px;border-radius:24px;background:var(--f);font-size:40px;line-height:1}"
                + ".k i{position:absolute;right:0;bottom:0;width:36px;height:36px;display:flex;align-items:center;justify-content:center;border-radius:18px;background:var(--i);color:var(--p);border:3px solid var(--p)}"
                + "h1{font-size:36px;line-height:1.04;letter-spacing:-.028em;margin:24px 0 0;overflow-wrap:anywhere}h1.l{font-size:28px}p{color:var(--m);margin:12px 0 0;overflow-wrap:anywhere}"
                + ".b{display:flex;align-items:center;justify-content:center;width:100%;min-height:54px;padding:8px 18px;border:0;border-radius:var(--r);background:var(--i);color:var(--p);font:600 16px/1.2 system-ui,Roboto,'Segoe UI',sans-serif;text-align:center;text-decoration:none;cursor:pointer;margin-top:10px}"
                + ".b.o{background:var(--f);color:var(--i)}.r{display:flex;gap:10px;align-items:stretch}.r .b{margin:0}.r details{flex:1;min-width:0}.r details.s{flex:0 0 auto}.x{flex:0 0 54px;padding:0;font-size:18px}"
                + "summary{list-style:none}summary::-webkit-details-marker{display:none}details[open]>summary{position:fixed;left:0;top:0;right:0;bottom:0;z-index:2;border-radius:0;background:rgba(0,0,0,.5);color:transparent;cursor:default}"
                + ".p{position:fixed;left:0;right:0;top:0;z-index:3;max-width:600px;max-height:100vh;margin:0 auto;padding:22px 24px 0;overflow:auto;background:var(--b);color:var(--t);border-radius:0 0 28px 28px;animation:d .28s cubic-bezier(.2,0,0,1)}@keyframes d{from{transform:translateY(-100%)}}"
                + "h2{display:flex;align-items:center;gap:14px;margin:0;font-size:21px;line-height:1.1;letter-spacing:-.014em;overflow-wrap:anywhere}h2 b{flex:0 0 44px;height:44px;display:flex;align-items:center;justify-content:center;border-radius:13px;background:var(--s)}"
                + "input,textarea,select{display:block;width:100%;margin:14px 0 0;padding:14px 16px;border:0;border-radius:var(--r);background:var(--f);color:var(--i);font:inherit;resize:none}::placeholder{color:var(--m);opacity:1}"
                + ".p input,.p textarea,.p select{background:var(--s);color:var(--t);outline-color:var(--a)}.p ::placeholder{color:var(--t);opacity:.62}.p .b{background:var(--a);color:var(--o);margin-top:18px}"
                + ".c{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}.c+.c{margin-top:10px}.c input{position:absolute;width:1px;height:1px;opacity:0;margin:0;padding:0}.c span{display:block;padding:0 15px;border-radius:19px;background:var(--s);font-size:14px;font-weight:600;line-height:38px}.c input:checked+span{background:var(--t);color:var(--b)}.c input:focus-visible+span{outline:2px solid var(--a)}"
                + ".p u{display:block;width:36px;height:4px;margin:12px auto 10px;border-radius:2px;background:var(--t);opacity:.2}@media(prefers-reduced-motion:reduce){.p{animation:none}}"
                + "</style></head><body>" + WATERMARK + "<main>" + mark + "<h1" + (title.length() > 26 ? " class=l" : "") + ">" + esc(title) + "</h1>" + (bodyHtml == null ? "" : bodyHtml) + "</main>"
                + (bottomHtml == null || bottomHtml.isEmpty() ? "" : "<footer>" + bottomHtml + "</footer>") + "</body></html>";
    }

    /* ---------------- colors ---------------- */

    private static String hex(int c) {
        return String.format("#%06X", c & 0xFFFFFF);
    }

    /** part of a over b. */
    private static int mix(int a, int b, float part) {
        int out = 0;
        for (int s = 16; s >= 0; s -= 8) out |= Math.round(((a >> s) & 255) * part + ((b >> s) & 255) * (1 - part)) << s;
        return out;
    }

    /** White or almost black, whichever can be read on this color. */
    private static int readable(int c) {
        double l = 0;
        double[] w = {0.2126, 0.7152, 0.0722};
        for (int k = 0; k < 3; k++) {
            double v = ((c >> (16 - 8 * k)) & 255) / 255.0;
            l += w[k] * (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
        }
        return 1.05 / (l + 0.05) >= (l + 0.05) / 0.06 ? 0xFFFFFF : 0x17181A;
    }

    public static String esc(String s) {
        if (s == null) return "";
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("'", "&#39;").replace("\"", "&quot;");
    }
}
