package com.familymdm.agent.sitepolicy;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Details a child should not write to anyone in a chat: a bank card's number, a Social Security number, a home address, a password.
 * Only what kind it is goes to the parent, never the number or the password itself. Pure Java, checked by PrivateDetailsCheck.
 */
public final class PrivateDetails {
    private PrivateDetails() {}

    private static final Pattern CARD = Pattern.compile("(?<![\\d.+-])\\d(?:[ -]?\\d){12,18}(?![\\d-])");
    private static final Pattern SSN = Pattern.compile("(?<![\\d-])(\\d{3})([- ])(\\d{2})\\2(\\d{4})(?![\\d-])");
    private static final Pattern STREET = Pattern.compile("(?i)(?<![\\w$.:/-])\\d{1,5}[a-z]?\\s+(?:(?:north|south|east|west|[nsew])\\.?\\s+)?(?:[a-z0-9'.]+\\s+){1,3}?"
            + "(?:street|st|avenue|ave|road|rd|boulevard|blvd|lane|ln|drive|dr|court|ct|place|pl|terrace|ter|parkway|pkwy|highway|hwy)(?![\\w'])");
    private static final Pattern PASSWORD = Pattern.compile("(?i)\\b(?:my|the|our)\\s+(?:\\w+\\s+){0,2}?(?:password|passcode)\\s*(?:is|=|:)\\s*(\\S+)");
    /** "5 minutes drive", "2 of the best place": words that come between a number and a street word in ordinary sentences. */
    private static final Pattern NOT_A_STREET = Pattern.compile("(?i)\\b(?:min|mins|minutes?|hours?|hrs?|days?|weeks?|miles?|people|more|of|the|a|an|in|at|to|from|and|or|for|is|my|your|times?|percent|dollars|bucks|pm|am)\\b");
    /** "my password is wrong": what follows is not the password. */
    private static final Pattern NOT_A_PASSWORD = Pattern.compile("(?i)(?:not|wrong|too|so|the|a|on|in|right|correct|different|weak|strong|bad|good|old|new|same|gone|broken|expired|saved|secret|hard|easy|long|short|like|stupid|private|written|really|very)[.,!?]*");

    /** "a card number", "a Social Security number", "a home address", "a password", or null. */
    public static String kind(String text) {
        if (text == null || text.length() < 6 || text.length() > 2000) return null;
        Matcher m = CARD.matcher(text);
        while (m.find()) if (card(m.group().replaceAll("\\D", ""))) return "a card number";
        m = SSN.matcher(text);
        while (m.find()) {
            String area = m.group(1);
            if (!area.equals("000") && !area.equals("666") && area.charAt(0) != '9' && !m.group(3).equals("00") && !m.group(4).equals("0000")) return "a Social Security number";
        }
        m = PASSWORD.matcher(text);
        while (m.find()) if (!NOT_A_PASSWORD.matcher(m.group(1)).matches()) return "a password";
        m = STREET.matcher(text);
        while (m.find()) if (!NOT_A_STREET.matcher(m.group()).find()) return "a home address";
        return null;
    }

    /** The check digit every bank card has, and the first digit of the big card companies: a phone or tracking number does not pass both. */
    private static boolean card(String d) {
        char first = d.charAt(0);
        if (d.length() < 13 || d.length() > 19 || first < '2' || first > '6') return false;
        int sum = 0;
        for (int i = 0; i < d.length(); i++) {
            int n = d.charAt(d.length() - 1 - i) - '0';
            if (i % 2 == 1 && (n *= 2) > 9) n -= 9;
            sum += n;
        }
        return sum % 10 == 0 && d.chars().distinct().count() > 1;
    }
}
