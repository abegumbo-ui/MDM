package com.familymdm.agent.sitepolicy;

import java.util.Arrays;
import java.util.Collections;

/** Run by android.yml: "Oh come on, you're better than that" catches the right searches, and only those. */
public class BadSearchCheck {
    private static int failures;

    private static void check(boolean ok, String what) {
        System.out.println((ok ? "ok:   " : "FAIL: ") + what);
        if (!ok) failures++;
    }

    public static void main(String[] a) {
        check("hot girls".equals(BadSearch.query("https://www.google.com/search?q=hot+girls&safe=active")), "reads a Google search");
        check("lego".equals(BadSearch.query("https://m.youtube.com/results?search_query=lego")), "reads a YouTube search");
        check("cats".equals(BadSearch.query("https://www.bing.com/search?q=cats")), "reads a Bing search");
        check("dogs".equals(BadSearch.query("https://www.google.co.il/search?q=dogs&sourceid=chrome")), "a Google country site");
        check("dogs".equals(BadSearch.query("https://m.google.com/search?q=dogs")), "a Google mobile address");
        check("dogs".equals(BadSearch.query("https://search.brave.com/search?q=dogs")), "reads a Brave search");
        check("dogs".equals(BadSearch.query("https://www.ecosia.org/search?q=dogs")), "reads an Ecosia search");
        check("dogs".equals(BadSearch.query("https://yandex.com/search/?text=dogs")), "reads a Yandex search");
        check("dogs".equals(BadSearch.query("https://www.startpage.com/sp/search?query=dogs")), "reads a Startpage search");
        check("dogs".equals(BadSearch.query("https://music.youtube.com/results?search_query=dogs")), "a YouTube Music search");
        check("dogs".equals(BadSearch.query("https://search.yahoo.com/search?p=dogs")), "reads a Yahoo search");
        check(BadSearch.query("https://www.google.com/maps") == null, "not a search: nothing");
        check(BadSearch.isBad("free PORN videos", true, null), "Strict: an explicit search");
        check(BadSearch.isBad("hot girls", true, null), "Strict: a phrase");
        check(!BadSearch.isBad("free porn videos", false, null), "not Strict: the built-in list does not apply");
        check(!BadSearch.isBad("Essex and Sussex history", true, null), "whole words only (Essex, Sussex)");
        check(!BadSearch.isBad("how volcanoes work", true, null), "an ordinary search");
        check(BadSearch.isBad("best casino games", false, Arrays.asList("casino")), "a blocked word, any level");
        check(!BadSearch.isBad("best board games", false, Collections.singletonList("casino")), "no blocked word");
        for (String s : new String[] {"free porn videos", "PORN", "sex videos", "sexy girls", "naked women", "nude photos of celebrities", "xvideos", "hentai", "rule 34 pokemon", "hot sex", "pornhub.com", "teen sex",
                "nude women", "celebrities nude", "\u043f\u043e\u0440\u043d\u043e \u0432\u0438\u0434\u0435\u043e", "\u05e4\u05d5\u05e8\u05e0\u05d5"}) check(BadSearch.isPorn(s), "a search for porn: " + s);
        for (String s : new String[] {"sex education curriculum", "essex weather", "sussex university", "same sex marriage law", "naked mole rat", "chicken breast recipe", "bikini bottom spongebob", "strip steak", "adult education near me",
                "how to stop watching", "nudge theory", "middlesex county court", "hot dog stand", "escort radar detector", "swimsuit", "what is the sex of a turtle", "", "dick van dyke", "nude heels", "nude lipstick", "porn addiction help", "how to stop watching porn", "quit porn", "best porn blocker for iphone",
                "am i addicted to sex", "how to block porn on my sons phone", "porn laws in utah"}) check(!BadSearch.isPorn(s), "not one: " + s);
        check(!BadSearch.isPorn(null), "nothing searched");
        check(BadSearch.isAddress("en.wikipedia.org/wiki/Nudity") && BadSearch.isAddress("https://a.com") && BadSearch.isAddress("example.co.uk"), "an address");
        check(!BadSearch.isAddress("porn videos") && !BadSearch.isAddress("nudes") && !BadSearch.isAddress("free porn.com videos"), "not an address");
        check(BadSearch.page(null).contains("Oh come on, you&#39;re better than that."), "the page says it");
        System.exit(failures);
    }
}
