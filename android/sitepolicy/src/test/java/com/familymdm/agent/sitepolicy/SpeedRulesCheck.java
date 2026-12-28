package com.familymdm.agent.sitepolicy;

/** Run with: java com.familymdm.agent.sitepolicy.SpeedRulesCheck */
public final class SpeedRulesCheck {
    private static int bad;

    private static void is(String what, Object got, Object want) {
        if (got.equals(want)) return;
        bad++;
        System.out.println("FAIL " + what + ": " + got + ", expected " + want);
    }

    private static final double M = 0.44704;

    public static void main(String[] a) {
        is("a mile in a minute", SpeedRules.riding(1600, 100, 100, 60_000), true);
        is("walking", SpeedRules.riding(90, 10, 10, 60_000), false);
        is("a rough position that jumps", SpeedRules.riding(1600, 900, 900, 60_000), false);
        is("too long ago to say", SpeedRules.riding(50_000, 10, 10, 3_600_000), false);
        is("between", SpeedRules.between(300, 10_000), 30.0);
        is("between, same moment", SpeedRules.between(300, 0), -1.0);
        is("mph", SpeedRules.mph(31.2928), 70);

        SpeedRules r = new SpeedRules();
        is("first", r.add(82 * M, 5, 0, 70), 0);
        is("second", r.add(82 * M, 5, 5_000, 70), 0);
        is("third: tell", r.add(82 * M, 5, 10_000, 70), 82);
        is("not again right away", r.add(83 * M, 5, 15_000, 70), 0);
        is("much worse: again", r.add(95 * M, 5, 20_000, 70), 95);
        is("slower", r.add(60 * M, 5, 25_000, 70), 0);
        is("over again, soon", r.add(80 * M, 5, 30_000, 70) + r.add(80 * M, 5, 35_000, 70) + r.add(80 * M, 5, 40_000, 70), 0);
        long later = 20 * 60_000L;
        is("a quarter of an hour later", r.add(80 * M, 5, later, 70) + r.add(80 * M, 5, later + 5_000, 70) + r.add(80 * M, 5, later + 10_000, 70), 80);

        SpeedRules one = new SpeedRules();
        is("one wrong reading", one.add(90 * M, 5, 0, 70) + one.add(40 * M, 5, 5_000, 70) + one.add(90 * M, 5, 10_000, 70) + one.add(40 * M, 5, 15_000, 70), 0);
        SpeedRules at = new SpeedRules();
        is("exactly the limit is fine", at.add(70 * M, 5, 0, 70) + at.add(70 * M, 5, 5_000, 70) + at.add(70 * M, 5, 10_000, 70), 0);
        SpeedRules air = new SpeedRules();
        is("a plane", air.add(500 * M, 5, 0, 70) + air.add(500 * M, 5, 5_000, 70) + air.add(500 * M, 5, 10_000, 70), 0);
        SpeedRules off = new SpeedRules();
        is("off", off.add(90 * M, 5, 0, 0) + off.add(90 * M, 5, 5_000, 0) + off.add(90 * M, 5, 10_000, 0), 0);
        SpeedRules gaps = new SpeedRules();
        is("readings minutes apart do not add up", gaps.add(90 * M, 5, 0, 70) + gaps.add(90 * M, 5, 60_000, 70) + gaps.add(90 * M, 5, 120_000, 70), 0);

        if (bad > 0) System.exit(1);
        System.out.println("SpeedRules OK");
    }
}
