package com.familymdm.agent.inspect;

/** Checks that a browser's saved pictures follow the picture settings. */
public final class PictureCacheCheck {
    private static int bad;

    private static void check(boolean ok, String what) {
        System.out.println((ok ? "ok   " : "FAIL ") + what);
        if (!ok) bad++;
    }

    private static InspectProxy.Headers headers(String... namesAndValues) {
        InspectProxy.Headers h = new InspectProxy.Headers();
        for (int i = 0; i < namesAndValues.length; i += 2) h.set(namesAndValues[i], namesAndValues[i + 1]);
        return h;
    }

    public static void main(String[] a) {
        long now = 1798000000000L, hour = 3600000L;
        InspectProxy.Headers h = headers("Content-Type", "image/jpeg", "Cache-Control", "public, max-age=31536000", "ETag", "\"abc\"", "Last-Modified", "Mon, 01 Jan 2024 00:00:00 GMT", "Expires", "Fri, 01 Jan 2038 00:00:00 GMT", "Age", "12");
        PictureCache.checked(h, "skin|all|swim", now);
        String mark = h.get("ETag");
        check("private, no-cache".equals(h.get("Cache-Control")) && mark.startsWith("\"lg-") && h.get("Last-Modified") == null && h.get("Expires") == null && h.get("Age") == null
                && "image/jpeg".equals(h.get("Content-Type")), "a checked picture: the browser has to ask before it shows its copy again");
        check(mark.equals(PictureCache.good(mark, "skin|all|swim", now + hour)) && mark.equals(PictureCache.good("W/" + mark, "skin|all|swim", now)), "the same settings: its copy is good");
        check(PictureCache.good(mark, "skin|all|women", now) == null && PictureCache.good(mark, "nudity|all|swim", now) == null, "other settings, stricter or looser: checked again");
        check(PictureCache.good(mark, null, now) == null, "the filter was switched off: fetched again as it is");
        check(PictureCache.good(mark, "skin|all|swim", now + 25 * hour) == null, "a day later it is fetched again");
        check(PictureCache.good(mark, "skin|all|swim", now - 48 * hour) == null, "a mark from the future (the clock was changed) is not believed");
        check(mark.equals(PictureCache.good("\"abc\", " + mark, "skin|all|swim", now)), "found among several");
        check(PictureCache.good("\"abc\"", "skin|all|swim", now) == null && !PictureCache.ours("\"abc\"") && !PictureCache.ours(null) && PictureCache.ours(mark), "a website's own mark is left to the website");
        check(PictureCache.good("\"lg-zz\"", "skin|all|swim", now) == null && PictureCache.good(mark.substring(0, mark.length() - 4), "skin|all|swim", now) == null, "a broken mark is not good");

        h = headers("Cache-Control", "no-store, private", "ETag", "\"x\"");
        PictureCache.checked(h, "s", now);
        check("no-store".equals(h.get("Cache-Control")) && h.get("ETag") == null, "a picture the website does not want kept is not kept");

        h = headers("Cache-Control", "public, max-age=31536000, immutable", "ETag", "\"x\"", "Expires", "Fri, 01 Jan 2038 00:00:00 GMT");
        PictureCache.unchecked(h);
        check("private, max-age=3600".equals(h.get("Cache-Control")) && "\"x\"".equals(h.get("ETag")) && h.get("Expires") == null, "no filter on: kept for an hour at most, and the website's own mark stays");
        h = headers("Cache-Control", "max-age=60");
        PictureCache.unchecked(h);
        check("max-age=60".equals(h.get("Cache-Control")), "a shorter time stays");
        h = headers("Cache-Control", "s-maxage=60, max-age=99999");
        PictureCache.unchecked(h);
        check("private, max-age=3600".equals(h.get("Cache-Control")), "the time for shared caches is not taken for the browser's");
        h = headers("Cache-Control", "no-cache");
        PictureCache.unchecked(h);
        check("no-cache".equals(h.get("Cache-Control")), "\"ask every time\" stays");
        h = headers("Content-Type", "image/png");
        PictureCache.unchecked(h);
        check(h.get("Cache-Control") == null, "nothing said, nothing added");
        if (bad > 0) System.exit(1);
    }
}
