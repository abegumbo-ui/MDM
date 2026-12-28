package com.familymdm.agent;

import android.content.Context;
import android.util.Log;

import org.json.JSONObject;

/** Self-update from the latest GitHub build. Android only accepts it if it is signed with the same key. */
final class Updater {
    private static final String TAG = "MdmAgent";
    private static final String REPO = "abegumbo-ui/MDM";
    private static final long AUTO_CHECK_MS = 60L * 60 * 1000;
    /** The build being fetched now: the dashboard, the phone's own look and the Updates page can all ask for the same one at once. */
    private static volatile int fetching;
    private static volatile long fetchingAt;

    private Updater() {}

    /** What the person sees when checking or updating fails: never the technical reason (that goes to the log). */
    static String tryLater(String what, Object raw) {
        Log.w(TAG, what + ": " + raw);
        return "Something went wrong, " + what + ". Please try again in a few minutes.";
    }

    static int currentBuild(Context c) {
        try {
            return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionCode;
        } catch (Exception e) {
            return 0;
        }
    }

    /**
     * {versionCode, apkUrl} of the newest build, or null if it can't be found. Always tries GitHub
     * directly first -- the builds are public, so there's never a real need to go through the
     * dashboard for this, and the main screen now checks automatically on every open. Only falls
     * back to the dashboard's own /agent/update route if GitHub itself can't be reached and this
     * phone actually has a dashboard to fall back to.
     */
    static JSONObject latest(Context c) throws Exception {
        try {
            String base = "https://github.com/" + REPO + "/releases/download/latest";
            byte[] raw = Api.getBytes(base + "/version.json", null);
            JSONObject v = new JSONObject(new String(raw, "UTF-8"));
            return new JSONObject().put("versionCode", v.getInt("versionCode")).put("apkUrl", base + "/mdm-agent.apk");
        } catch (Exception direct) {
            String server = Agent.prefs(c).getString("server", null);
            String token = Agent.prefs(c).getString("token", null);
            if (server == null || token == null) throw direct;
            return Api.post(server + "/agent/update", new JSONObject(), token).optJSONObject("latest");
        }
    }

    static String update(Context c, boolean force) throws Exception {
        return update(c, force, null);
    }

    static String update(Context c, boolean force, Installer.Progress progress) throws Exception {
        JSONObject latest = latest(c);
        if (latest == null) throw new Exception("could not find the latest build");
        int mine = currentBuild(c);
        int theirs = latest.getInt("versionCode");
        if (theirs <= mine && !force) return "already up to date (build " + mine + ")";
        synchronized (Updater.class) {
            if (!force && fetching == theirs && System.currentTimeMillis() - fetchingAt < 3 * 60_000L) return "build " + theirs + " is already on its way";
            fetching = theirs;
            fetchingAt = System.currentTimeMillis();
        }
        Agent.prefs(c).edit().putInt("selfUpdateTried", theirs).putLong("selfUpdateTriedAt", System.currentTimeMillis()).apply();
        Agent.addEvent(c, "update", "Updating the agent from build " + mine + " to build " + theirs);
        try {
            Installer.installSaved(c, latest.getString("apkUrl"), theirs, progress);
        } catch (Exception e) {
            fetching = 0; // it can be tried again at once
            throw e;
        }
        return "downloading build " + theirs + " (was " + mine + "); the agent restarts when it is installed";
    }

    /** The small first-install build has no picture checks: it always fetches the full one, whatever "automatic updates" says. */
    static boolean slim(Context c) {
        return c.getResources().getBoolean(R.bool.slim_build);
    }

    private static final long SLIM_CHECK_MS = 5L * 60 * 1000;

    /** Automatic updates are on, and this build was not just tried without success: it goes in without anybody pressing Update. */
    static boolean byItself(Context c, int build) {
        try {
            if (!slim(c) && !new JSONObject(Agent.prefs(c).getString("policy", "{}")).optBoolean("autoUpdate", false)) return false;
        } catch (Exception e) {
            return false;
        }
        return Agent.prefs(c).getInt("selfUpdateTried", 0) != build || System.currentTimeMillis() - Agent.prefs(c).getLong("selfUpdateTriedAt", 0) > (slim(c) ? SLIM_CHECK_MS : AUTO_CHECK_MS);
    }

    /** With auto-update on, look for a newer build every hour. */
    static void maybeAutoUpdate(Context c, JSONObject policy) {
        boolean slim = slim(c);
        if (!slim && !policy.optBoolean("autoUpdate", false)) return;
        long last = Agent.prefs(c).getLong("lastUpdateCheck", 0);
        if (System.currentTimeMillis() - last < (slim ? SLIM_CHECK_MS : AUTO_CHECK_MS)) return;
        Agent.prefs(c).edit().putLong("lastUpdateCheck", System.currentTimeMillis()).apply();
        try {
            update(c, false);
        } catch (Exception e) {
            Log.w(TAG, "auto-update failed: " + e);
        }
    }
}
