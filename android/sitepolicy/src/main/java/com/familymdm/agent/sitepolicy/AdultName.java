package com.familymdm.agent.sitepolicy;

import java.util.Locale;
import java.util.regex.Pattern;

/**
 * An adult site that says so in its own name. New ones come up every day, days before a list has them, and most are a well-known word with a number or
 * another ending behind it. Only words that are practically never in an ordinary site's name: each was counted among the million most visited sites
 * (December 2026), and the ordinary names that do have one in them (a town, a furniture shop, a medical word) are taken out again.
 */
public final class AdultName {
    private AdultName() {}

    private static final Pattern WORD = Pattern.compile("porn|xnxx|xxnx|xhamster|hentai|redtube|brazzers|blowjob|handjob|gangbang|creampie|bukkake|cumshot|onlyfans|fansly"
            + "|stripchat|chaturbate|bongacam|camsoda|spankbang|camgirl|shemale|ladyboy|gloryhole|voyeur|upskirt|cuckold|dildo|rule34|nudes|titten|bokep|antarvasna"
            + "|(?:^|[.\\-0-9])xvideos"
            // "xxx" is also how people write "foxxx" or "maxxx": at the start or the end of a word, or next to one that settles it
            + "|(?:^|[.\\-0-9])xxx(?!l)|(?<![aeiouy])xxx(?=$|[.\\-0-9])|xxx(?:tube|vid|film|movie|cam|sex|teen|hub|clip)|(?:free|hot|tube|videos?|films?|movies?|sex|teen)xxx"
            + "|(?<!es|us|dle|uni)sex(?:tube|vid|cam|chat|porn)|(?:live|free|web)sex|eroti[ck]"
            + "|(?<![a-z])bdsm(?=$|[.\\-0-9]|porn|sex|tube|vid|gear|toy|shop|club|cam|chat|equip)|pussy|(?:^|[.\\-])nsfw|nsfw$");

    /** Ordinary names with one of those words in them. */
    private static final Pattern NOT = Pattern.compile("pornic|(?:food|earth|car|space|word|design|city|map|room|house|book)porn|sporn|odporn|shentaichi|nudestix|scooterotic|hyperotic|scleroti|imeroti|heroti|pussy(?:cat|riot|willow|hat|888|777|bet)");

    /** Endings only such sites have. */
    private static final Pattern ENDING = Pattern.compile(".*\\.(?:xxx|porn|adult|sex)");

    public static boolean says(String host) {
        if (host == null) return false;
        String h = host.trim().toLowerCase(Locale.ROOT);
        while (h.endsWith(".")) h = h.substring(0, h.length() - 1);
        if (h.length() > 253 || h.indexOf('.') < 1) return false;
        if (ENDING.matcher(h).matches()) return true;
        // Ordinary words are taken out first, so that "pornic-porn.com" still counts.
        String rest = NOT.matcher(h.substring(0, h.lastIndexOf('.'))).replaceAll("_");
        return WORD.matcher(rest).find();
    }
}
