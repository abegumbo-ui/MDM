package com.familymdm.agent.sitepolicy;

import org.json.JSONArray;

public final class SiteScheduleCheck {
    static void check(boolean ok, String what) {
        if (!ok) throw new AssertionError("FAILED: " + what);
        System.out.println("ok:   " + what);
    }

    static int at(String hhmm) {
        return SiteSchedule.minutesOf(hhmm);
    }

    public static void main(String[] args) {
        JSONArray only = new JSONArray("[{\"host\":\"youtube.com\",\"mode\":\"only\",\"days\":[0,1,2,3,4],\"from\":\"16:00\",\"to\":\"18:00\"}]");
        check(SiteSchedule.closedNow(only, "youtube.com", 1, at("17:00")) == null, "only 16-18 Sun-Thu: open Monday 17:00");
        check(SiteSchedule.closedNow(only, "www.youtube.com", 1, at("15:59")) != null, "closed Monday 15:59 (www. counts as the site)");
        check(SiteSchedule.closedNow(only, "m.youtube.com", 1, at("18:00")) != null, "closed at 18:00 sharp, sub-site too");
        check(SiteSchedule.closedNow(only, "youtube.com", 5, at("17:00")) != null, "closed on Friday (not one of its days)");
        check(SiteSchedule.closedNow(only, "notyoutube.com", 5, at("17:00")) == null, "another site that only ends the same is not touched");
        check(SiteSchedule.closedNow(only, "news.com", 1, at("03:00")) == null, "a site with no hours is open");
        String msg = SiteSchedule.closedNow(only, "youtube.com", 1, at("09:00"));
        check("youtube.com opens only 16:00-18:00 Sun-Thu.".equals(msg), "the message says when it opens: " + msg);

        JSONArray two = new JSONArray("[{\"host\":\"game.io\",\"mode\":\"only\",\"days\":[6],\"from\":\"10:00\",\"to\":\"12:00\"},"
                + "{\"host\":\"game.io\",\"mode\":\"only\",\"days\":[6],\"from\":\"20:00\",\"to\":\"21:00\"}]");
        check(SiteSchedule.closedNow(two, "game.io", 6, at("20:30")) == null, "two 'only' times add up: open in the second one");
        check(SiteSchedule.closedNow(two, "game.io", 6, at("13:00")) != null, "closed between them");

        JSONArray never = new JSONArray("[{\"host\":\"chat.com\",\"mode\":\"never\",\"days\":[0,1,2,3,4,5,6],\"from\":\"22:00\",\"to\":\"06:00\"}]");
        check(SiteSchedule.closedNow(never, "chat.com", 2, at("23:00")) != null, "closed 22:00-06:00: closed at 23:00");
        check(SiteSchedule.closedNow(never, "chat.com", 3, at("05:59")) != null, "past midnight: still closed at 05:59 the next day");
        check(SiteSchedule.closedNow(never, "chat.com", 3, at("06:00")) == null, "open again at 06:00");
        check(SiteSchedule.closedNow(never, "chat.com", 3, at("12:00")) == null, "open at noon");
        check("chat.com is closed now, until 06:00.".equals(SiteSchedule.closedNow(never, "chat.com", 2, at("23:00"))), "the 'never' message says until when");

        JSONArray nested = new JSONArray("[{\"host\":\"google.com\",\"mode\":\"never\",\"days\":[1],\"from\":\"08:00\",\"to\":\"15:00\"},"
                + "{\"host\":\"maps.google.com\",\"mode\":\"only\",\"days\":[1],\"from\":\"07:00\",\"to\":\"16:00\"}]");
        check(SiteSchedule.closedNow(nested, "maps.google.com", 1, at("09:00")) == null, "hours for a sub-site win over the whole site's");
        check(SiteSchedule.closedNow(nested, "google.com", 1, at("09:00")) != null, "the whole site keeps its own hours");

        JSONArray friSat = new JSONArray("[{\"host\":\"x.com\",\"mode\":\"never\",\"days\":[5],\"from\":\"18:00\",\"to\":\"02:00\"}]");
        check(SiteSchedule.closedNow(friSat, "x.com", 6, at("01:00")) != null, "Friday 18:00 to 02:00 still closes Saturday 01:00");
        check(SiteSchedule.closedNow(friSat, "x.com", 4, at("01:00")) == null, "but not Thursday 01:00");
        check("Mon-Fri".equals(SiteSchedule.daysText(new JSONArray("[1,2,3,4,5]"))), "Mon-Fri in words");
        System.out.println("SiteScheduleCheck: all passed");
    }
}
