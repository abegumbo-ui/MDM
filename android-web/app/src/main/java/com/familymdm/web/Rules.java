package com.familymdm.web;

import android.content.Context;
import android.net.Uri;
import android.os.Bundle;

/** Asks LockGuard, which holds all the rules. No answer means no: without LockGuard nothing opens. */
final class Rules {
    private Rules() {}

    static final Uri DOOR = Uri.parse("content://com.familymdm.agent.provider");
    private static final String NO_ANSWER = "<!doctype html><meta name=viewport content='width=device-width'><body style='font:18px sans-serif;padding:32px'>"
            + "<h2>LockGuard did not answer</h2><p>Pages open here only when LockGuard is running.</p>";

    static final class Answer {
        final boolean allow;
        final String url, html;

        Answer(boolean allow, String url, String html) {
            this.allow = allow;
            this.url = url;
            this.html = html;
        }
    }

    /** Never on the screen's own thread. */
    static Answer page(Context c, String url) {
        try {
            Bundle in = new Bundle();
            in.putString("url", url);
            Bundle b = c.getContentResolver().call(DOOR, "webPage", null, in);
            if (b != null && b.containsKey("allow"))
                return new Answer(b.getBoolean("allow"), b.getString("url", url), b.getString("html", NO_ANSWER));
        } catch (RuntimeException ignored) {
        }
        return new Answer(false, url, NO_ANSWER);
    }

    /** Typed words as a search address, or null when searching is off. */
    static String search(Context c, String words) {
        try {
            Bundle b = c.getContentResolver().call(DOOR, "webSearch", words, null);
            return b == null ? null : b.getString("url");
        } catch (RuntimeException e) {
            return null;
        }
    }

    /** Five more seconds on this page: null, or what to show because its time is up or it is closed now. */
    static String tick(Context c, String url) {
        try {
            Bundle b = c.getContentResolver().call(DOOR, "webTick", url, null);
            return b == null ? NO_ANSWER : b.getString("html");
        } catch (RuntimeException e) {
            return NO_ANSWER;
        }
    }

    static boolean ask(Context c, String url) {
        try {
            Bundle b = c.getContentResolver().call(DOOR, "webAsk", url, null);
            return b != null && b.getBoolean("sent");
        } catch (RuntimeException e) {
            return false;
        }
    }
}
