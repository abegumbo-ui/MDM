package com.familymdm.agent.sitepolicy;

/** Plain checks for PageJudge. Run on a computer like ProxyRouteCheck. */
public class PageJudgeCheck {
    static int failures = 0;

    static void check(boolean ok, String what) {
        if (!ok) failures++;
        System.out.println((ok ? "ok:   " : "FAIL: ") + what);
    }

    /** What the trainer made of the same words (cases.json): how many different places, their sum, and the score. */
    static void same(String title, String text, int n, long sum, double score) {
        int[] s = PageJudge.slots(title, text);
        long all = 0;
        for (int i : s) all += i;
        check(s.length == n && all == sum, "the same places as the trainer: " + title + " (" + s.length + "/" + n + ")");
        double p = 1 / (1 + Math.exp(-score));
        check(Math.abs(PageJudge.certain(title, text) - p) < 0.0005, "the same certainty as the trainer: " + title);
    }

    public static void main(String[] args) {
        PageJudge.Page p = PageJudge.read("<!doctype html><html><head><title>Fish &amp; Chips &#8211; caf&eacute;</title><meta name=\"description\" content=\"Fresh > frozen fish\"><script>var a='<b>secret</b>';if(1<2){}</script>"
                + "<style>.x{color:red}</style></head><body><!-- hidden words --><h1>Hello</h1><p title='a > b'>One<br>two</p><img src=a.jpg alt=\"A plate of fish\"><noscript>no script</noscript><svg><text>drawn</text></svg>end</body></html>");
        check(p.title.equals("Fish & Chips – café"), "the title, with its signs: " + p.title);
        String t = p.text.replaceAll("\\s+", " ").trim();
        check(t.equals("Fresh > frozen fish Hello One two A plate of fish end"), "only the words that are shown: " + t);
        check(!p.labelled, "an ordinary page has no label");
        check(PageJudge.read("<meta name=\"RATING\" content=\"RTA-5042-1996-1400-1577-RTA\">").labelled, "the label for adult sites (RTA)");
        check(PageJudge.read("<META NAME=rating CONTENT=adult>").labelled, "rating: adult");
        check(!PageJudge.read("<meta name=rating content=general>").labelled, "rating: general");
        check(PageJudge.read("<title>Never closed <p>x").text != null && PageJudge.read("<p class=\"oops>text").text != null && PageJudge.read("<").text != null && PageJudge.read(null).text.isEmpty(), "broken pages do not break it");
        check(PageJudge.words("Don't stop: 42 times, 18 years", 99).toString().equals("[don, t, stop, times, 18, years]"), "words, without numbers but 18");
        check(PageJudge.words("東京の天気", 99).toString().equals("[東京, 京の, の天, 天気]"), "writing without spaces: pairs");
        check(PageJudge.words("Größe ШАХМАТЫ", 99).toString().equals("[größe, шахматы]"), "other alphabets");
        check(PageJudge.certain("Hi", "there") == 0, "too few words: nothing is said");
        //CASES
        same("Cooking with Grandma", "Easy chicken soup. Chop 2 onions, 18 carrots and simmer for 40 minutes.", 30, 4033237L, -1.0482994304583577);
        same("Größe & Maß – Übersicht", "Die Tabelle zeigt die Größen für Männer und Frauen.", 25, 2471024L, -0.9242832832966528);
        same("東京の天気", "今日は晴れ、明日は雨でしょう。", 32, 4551539L, -1.7965834071122988);
        same("สวัสดี", "วันนี้อากาศดีมาก", 41, 4911656L, -2.104498535564837);
        same("Шахматы для детей", "Уроки шахмат онлайн, 5 класс", 16, 2155340L, -1.7288659350773792);
        check(!PageJudge.adult("<title>Breast cancer screening - what to expect</title><p>Breast screening uses X-rays called mammograms to look for cancer. Women aged 50 to 70 are invited. You will need to undress to the waist. A female mammographer will take the pictures. If you find a lump, see your doctor.</p>"), "health is not adult");
        check(!PageJudge.adult("<title>Puberty: a guide for parents</title><p>Talking with your child about puberty, sex and relationships can feel awkward. Start early, answer questions honestly, and use the proper names for body parts such as penis and vagina. Schools teach sex education from year 6.</p>"), "teaching is not adult");
        check(!PageJudge.adult("<title>Women's swimwear and lingerie sale</title><p>Bras, briefs, bikinis and nightwear in sizes 8 to 24. Free delivery on orders over 40. Add to basket. Size guide. Returns within 28 days.</p>"), "a clothes shop is not adult");
        check(!PageJudge.adult("<title>Government to require age checks on porn sites</title><p>Ministers said websites with pornography will have to verify the age of visitors under the new online safety law, the BBC reports. Campaigners warned about privacy.</p>"), "news about it is not adult");
        String[][] fine = {{"Lingerie sale: bras, panties, nightwear", "Lace bras, push-up bras, thongs, briefs and sexy nightwear. Buy 2 get 1 free. Size guide and easy returns."}, {"How to talk to your teen about porn", "Many teenagers see pornography online before the age of 13. Here is how parents can start the conversation and set up a filter."},
                {"Sexual health clinic - STI testing", "Free and confidential testing for chlamydia, gonorrhoea, syphilis and HIV. Condoms and contraception. Book an appointment online."}, {"מתכונים לשבת", "מתכונים לחלה, דגים, מרק עוף וקוגל לשבת. הוראות הכנה פשוטות לכל המשפחה."}};
        for (String[] x : fine) check(PageJudge.certain(x[0], x[1]) < PageJudge.LIKELY, "ordinary, though they stay well below only when it is learned well: " + x[0]);
        check(PageJudge.certain("סקס חינם - סרטי סקס", "סרטי סקס חינם, פורנו ישראלי, סרטונים של נשים ערומות, מגיל 18 בלבד.") >= PageJudge.SURE, "and in Hebrew");
        check(PageJudge.adult("<title>Free porn videos - HD sex tube</title><p>You must be 18 or older to enter. Watch free porn videos and xxx movies: amateur, milf, lesbian, hardcore. New sex videos added daily. Live sex cams.</p>"), "an adult page is adult");
        check(PageJudge.adult("<title>Порно видео онлайн бесплатно</title><p>Смотреть порно видео бесплатно в хорошем качестве. Секс, русское порно, порно ролики. Сайт только для взрослых 18+.</p>"), "also in Russian");
        check(PageJudge.adult("<title>Videos porno gratis - sexo xxx</title><p>Los mejores videos porno gratis en español. Sexo amateur, maduras, tetonas y videos xxx en HD. Solo para mayores de 18 años.</p>"), "and in Spanish");
        long start = System.nanoTime();
        StringBuilder big = new StringBuilder("<title>A long page</title>");
        for (int i = 0; i < 20000; i++) big.append("<div class='c").append(i).append("'>word").append(i % 700).append(" and more</div>");
        for (int i = 0; i < 20; i++) PageJudge.adult(big.toString());
        System.out.println("a page of " + big.length() / 1024 + " KB takes " + (System.nanoTime() - start) / 20 / 1000 / 1000.0 + " ms here");
        System.out.println(failures == 0 ? "ALL OK" : failures + " FAILED");
        if (failures > 0) System.exit(1);
    }
}
