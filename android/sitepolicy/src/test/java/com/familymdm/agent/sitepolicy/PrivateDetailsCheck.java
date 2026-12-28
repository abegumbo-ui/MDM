package com.familymdm.agent.sitepolicy;

/** Run with: java com.familymdm.agent.sitepolicy.PrivateDetailsCheck */
public final class PrivateDetailsCheck {
    private static int bad;

    private static void is(String text, String want) {
        String got = PrivateDetails.kind(text);
        if (got == null ? want == null : got.equals(want)) return;
        bad++;
        System.out.println("FAIL \"" + text + "\": " + got + ", expected " + want);
    }

    public static void main(String[] a) {
        String card = "a card number", ssn = "a Social Security number", home = "a home address", pass = "a password";
        // The card companies' own published test numbers.
        is("4242 4242 4242 4242", card);
        is("its 4111-1111-1111-1111 exp 12/30", card);
        is("378282246310005", card);
        is("4242 4242 4242 4241", null); // the check digit is wrong
        is("call me 1 718 555 0199 or 718 555 0123", null);
        is("tracking 9400111899223197428490", null);
        is("0000 0000 0000 0000", null);
        is("my social is 123-45-6789", ssn);
        is("000-12-3456", null);
        is("718-555-0123", null);
        is("I live at 1234 Ocean Avenue", home);
        is("come to 55 W 12th St.", home);
        is("742 Evergreen Terrace, apt 2", home);
        is("its a 5 minute drive", null);
        is("10 more minutes to the place", null);
        is("we were 3 people in a court", null);
        is("I got 2 new shirts and 4 dresses", null);
        is("chapter 3 verse 4", null);
        is("my password is Blue1234", pass);
        is("my netflix password: hunter2", pass);
        is("my password is wrong", null);
        is("the password is not working", null);
        is("I forgot my password", null);
        is("hi", null);
        is(null, null);
        if (bad > 0) System.exit(1);
        System.out.println("PrivateDetails OK");
    }
}
