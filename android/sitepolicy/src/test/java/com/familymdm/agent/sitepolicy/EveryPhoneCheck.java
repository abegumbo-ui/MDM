package com.familymdm.agent.sitepolicy;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;

public final class EveryPhoneCheck {
    static void check(boolean ok, String what) {
        if (!ok) throw new AssertionError(what);
    }

    public static void main(String[] a) {
        List<String> yt = Collections.singletonList("YouTube"), none = Collections.emptyList();
        check(IconWords.is("YouTube", yt, null) && IconWords.is("YouTube", yt, "YouTube") && IconWords.is("YouTube", none, "YouTube"), "the name alone");
        check(IconWords.is("YouTube", yt, "Predicted app: YouTube"), "a Pixel's suggestion");
        check(IconWords.is("YouTube", yt, "YouTube has 2 notifications") && IconWords.is("YouTube", yt, "YouTube, 1 new notification"), "with a dot on it");
        check(!IconWords.is("YouTube", yt, "Folder: YouTube") && !IconWords.is("YouTube", yt, "YouTube, folder, 3 items"), "a folder is not the app");
        check(!IconWords.is("YouTube", yt, "YouTube Music") && !IconWords.is("YouTube", Collections.singletonList("YouTube Music"), null), "another app");
        check(!IconWords.is("YouTube", Arrays.asList("YouTube", "Maps"), null) && !IconWords.is("YouTube", none, null) && !IconWords.is("", yt, null), "more than one, or nothing");
        check(MakerPages.of("Xiaomi").length > 0 && MakerPages.of("OnePlus").length > 0 && MakerPages.of("HUAWEI").length > 0 && MakerPages.of("vivo").length > 0, "makers with a list");
        check(MakerPages.of("samsung").length == 0 && MakerPages.of("Google").length == 0 && MakerPages.of(null).length == 0, "and without");
        System.out.println("EveryPhoneCheck OK");
    }
}