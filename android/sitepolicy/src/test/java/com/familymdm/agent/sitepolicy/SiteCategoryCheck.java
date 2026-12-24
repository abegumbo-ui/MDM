package com.familymdm.agent.sitepolicy;

public final class SiteCategoryCheck {
    static void check(boolean ok, String what) {
        if (!ok) throw new AssertionError("FAILED: " + what);
        System.out.println("ok:   " + what);
    }

    public static void main(String[] args) {
        check("News".equals(SiteCategory.of("www.foxnews.com")), "Fox News is News (a www. host)");
        check("News".equals(SiteCategory.of("foxnews.com")), "foxnews.com is News");
        check("News".equals(SiteCategory.of("FOXNEWS.COM.")), "case and a trailing dot do not matter");
        check("Social media".equals(SiteCategory.of("m.facebook.com")), "a sub-domain of a listed site has the same kind");
        check("Shopping".equals(SiteCategory.of("smile.amazon.com")), "amazon sub-domains are Shopping");
        check(SiteCategory.of("notfoxnews.com") == null, "a look-alike name is not News");
        check(SiteCategory.of("foxnews.com.attacker.example") == null, "a look-alike longer name is not News");
        check("Search".equals(SiteCategory.of("www.google.com")), "www.google.com is Search");
        check(SiteCategory.of("docs.google.com") == null, "docs.google.com is NOT Search (exact entries only)");
        check("Music".equals(SiteCategory.of("music.youtube.com")), "YouTube Music is Music");
        check("Video and streaming".equals(SiteCategory.of("www.youtube.com")), "YouTube is Video and streaming");
        check("Email".equals(SiteCategory.of("mail.google.com")), "Gmail is Email");
        check(SiteCategory.of(null) == null && SiteCategory.of("") == null, "null and empty never throw");

        check("News".equals(SiteCategory.labelFor("https://www.foxnews.com/politics/some-article")), "labelFor reads the host of an address");
        check(SiteCategory.MISC.equals(SiteCategory.labelFor("https://some-small-site.example/page")), "an unknown site is Miscellaneous");
        check(SiteCategory.MISC.equals(SiteCategory.labelFor(null)), "no address is Miscellaneous");

        String form = BlockedPage.ask("https://ask.example/ask", null, null, "https://www.foxnews.com/politics/x", false);
        String page = BlockedPage.notAllowed("https://www.foxnews.com/politics/x", "Only the sites that were approved open on this phone.", form);
        check(page.contains(">foxnews.com is blocked<") && page.contains("Ask to open it"), "the blocked page says which site it is, and can be asked for");
        check(!page.contains("Only the sites that were approved") && !page.contains("<p>"), "a reason that only says it is blocked is left out");
        check(page.contains("Just this page") && page.contains("Why do you need it?") && page.contains("method=post"), "the panel: which part, why, for how long");
        check(!BlockedPage.ask("https://ask.example/ask", null, null, "https://foxnews.com/", false).contains("Just this page"), "a front page: only the whole site");
        check(BlockedPage.ask("https://ask.example/ask", null, null, "https://foxnews.com/", true).contains("Asked<"), "asked for already: the button says so");
        String neither = BlockedPage.ask(null, null, null, "https://foxnews.com/", false);
        check(!neither.contains("Ask") && !neither.contains("code") && neither.contains(">Back<"), "what can't be asked for: only the way back");
        String code = BlockedPage.ask(null, "https://ask.example/unlock", "<option value='60'>1 hour</option>", "https://foxnews.com/", false);
        check(code.contains("I have a code") && !code.contains("Why do you need it?"), "only a code");
        check(BlockedPage.notAllowed("https://game.example/", "Closed right now. It opens at 3:00 PM.", null).contains("It opens at 3:00 PM."), "when it opens is said");
        BlockedPage.setLook("Not in our home.", "#FFE066");
        String own = BlockedPage.notAllowed("https://game.example/", "Closed right now.", null);
        check(own.contains("Not in our home.") && own.contains("--p:#FFE066") && own.contains("--i:#17181A"), "the parent's own words and color, with words that can be read on it");
        BlockedPage.setLook("", "");
        check(BlockedPage.notAllowed("not-an-address", "why", null).contains(BlockedPage.NOT_ALLOWED), "no web address: a plain title");
        check(BlockedPage.notAllowed("https://x.example/?a='><script>", null, BlockedPage.ask("https://ask.example/ask", null, null, "https://x.example/?a='><script>", false)).indexOf("<script") < 0, "an address cannot put anything on the page");
        System.out.println("SiteCategoryCheck OK");
    }
}
