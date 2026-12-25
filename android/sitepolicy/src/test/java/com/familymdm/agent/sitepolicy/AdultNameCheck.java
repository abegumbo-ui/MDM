package com.familymdm.agent.sitepolicy;

/** Run on a computer: java com.familymdm.agent.sitepolicy.AdultNameCheck */
public final class AdultNameCheck {
    private static int bad;

    private static void is(String host, boolean want) {
        boolean got = AdultName.says(host);
        if (got != want) bad++;
        System.out.println((got == want ? "ok   " : "FAIL ") + host + " -> " + got);
    }

    public static void main(String[] a) {
        for (String h : new String[] {"pornhub.com", "www.pornhub999.xyz", "cdn.freeporn.example", "xvideos.com", "www.xvideos4.net", "my-xvideos.com", "xnxx.tv", "xhamster20.desi",
                "sextube.example", "sexvideos.example", "livesexcams.example", "something.xxx", "anything.porn", "site.adult", "best-hentai.net", "kingbokep.tv", "xxx-films.example", "erotica.example",
                "erotikfilme.example", "nsfw.example", "PORNHUB.COM.", "pornic-porn.com", "rule34.example", "bdsm.example", "porno666.example", "freexxx.example", "arabxxx.example", "xxxtube4.example", "xnxxtubexxx.example"}) is(h, true);
        for (String h : new String[] {"google.com", "www.wikipedia.org", "essex.ac.uk", "sussexexpress.co.uk", "middlesexcountynj.gov", "fromewessexcameraclub.co.uk", "unisexvideo.example", "ot-pornic.fr", "pornichet.fr",
                "foodporn.com", "nflxvideo.net", "jeuxvideo.com", "jeuxvideos.example", "xxxlutz.de", "xxxlesnina.si", "scooterotica.org", "enimerotiko.gr", "atherosclerotic.example", "nudestix.com",
                "bdsmovement.net", "bdsmotos.example", "sbdsmart.example", "odpornosc.org.pl", "shentaichiacademy.co.uk", "maxxxmoveis.com.br", "foxxxylife.example", "matrixxx.example", "pussyhatproject.com", "pussycatdolls.com", "pussyriot.example", "milforddailynews.com", "java.com", "dnsexit.com", "analytics.google.com", "classexplorer.example", "canalplus.com", "amazon.com",
                "translate.google.com", "news.bbc.co.uk", "xxx", "porn", "", "localhost"}) is(h, false);
        is(null, false);
        System.out.println(bad == 0 ? "ALL OK" : bad + " FAILED");
        if (bad != 0) System.exit(1);
    }
}
