package com.familymdm.agent;

import android.content.Context;

import com.familymdm.agent.sitepolicy.ProtectionRules;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.HashSet;
import java.util.Set;

/**
 * Three dashboard switches the phone-wide filter (DnsFilterVpnService, TcpRelay, UdpRelay) and
 * the Agent's browser check:
 * - "Pause web filtering until ...": site lists, categories, blocked words, SafeSearch and YouTube
 *   Restricted Mode stand down until then, then come back by themselves even with no internet.
 *   App controls (blocked apps, cut-off apps, internet-only-for-these-apps) are not paused.
 * - "Internet only for these apps": every other app gets no internet (see ProtectionRules).
 * - "Block image search" in Google, Bing and DuckDuckGo.
 */
final class Protection {
    private Protection() {}

    private static volatile Set<String> cachedApps;
    private static volatile String cachedFrom;

    static void apply(Context c, JSONObject policy) {
        JSONArray a = policy.optJSONArray("internetApps");
        StringBuilder sb = new StringBuilder();
        for (int i = 0; a != null && i < a.length(); i++) {
            String p = a.optString(i, "").trim();
            if (!p.isEmpty()) sb.append(sb.length() == 0 ? "" : ",").append(p);
        }
        Agent.prefs(c).edit()
                .putLong("pauseUntil", policy.optLong("pauseUntil", 0))
                .putBoolean("internetOnlyApps", policy.optBoolean("internetOnlyApps", false))
                .putString("internetApps", sb.toString())
                .putBoolean("blockImageSearch", policy.optBoolean("blockImageSearch", false))
                .putString("filterSkipApps", join(policy.optJSONArray("filterSkipApps")))
                .putString("filterSkipOwn", policy.has("filterSkipOwn") ? "," + join(policy.optJSONArray("filterSkipOwn")) + "," : "")
                .putString("crashApps", join(policy.optJSONArray("crashApps")))
                .remove("crashPlain") // until 2026-12-24: apps that showed only Android's box
                .putString("crashClose", join(policy.optJSONArray("crashClose")))
                .putBoolean("filterFast", policy.optBoolean("filterFast", false))
                .putString("assistKey", policy.optString("assistKey", ""))
                .putBoolean("freezeOnVpnDrop", policy.optBoolean("freezeOnVpnDrop", false))
                .putBoolean("filterLockdown", policy.optBoolean("filterLockdown", false))
                .putInt("autoShotEvery", policy.optInt("autoShotEvery", 0))
                .putString("inAppMode", policy.optString("inAppBrowsers", "off"))
                .putString("inAppExceptions", join(policy.optJSONArray("inAppExceptions")))
                .putBoolean("waStatus", policy.optBoolean("blockWaStatus", false))
                .putBoolean("waChannels", policy.optBoolean("blockWaChannels", false))
                .putBoolean("chatAi", policy.optBoolean("blockChatAi", false))
                .putBoolean("blockGboardSearch", policy.optBoolean("blockGboardSearch", false))
                .putString("storeControl", policy.optString("storeControl", "open"))
                .putBoolean("safesearch", policy.optBoolean("safesearch", false))
                .putLong("internetOffUntil", policy.optLong("internetOffUntil", 0))
                .putString("adsAllowedApps", join(policy.optJSONArray("adsAllowedApps")))
                .putString("appInternet", policy.optJSONObject("appInternet") == null ? "{}" : policy.optJSONObject("appInternet").toString())
                .putString("lockedInternet", join(policy.optJSONArray("lockedInternet")))
                .apply();
        appInternetCache = null;
        holdSuspended(c);
        VpnFreeze.kick(c);
        if ((!"off".equals(inAppMode(c)) || waStatus(c) || waChannels(c) || Agent.prefs(c).getBoolean("chatAi", false)
                || Agent.prefs(c).getBoolean("blockGboardSearch", false) || !"open".equals(Agent.prefs(c).getString("storeControl", "open"))
                || Agent.prefs(c).getBoolean("safesearch", false)
                || !Agent.prefs(c).getString("crashApps", "").isEmpty()) && !Agent.accessibilityServiceOn(c)) remindAccessibility(c);
    }

    /**
     * "Looks broken" apps are kept suspended (frozen) by Android itself, not closed after they open: a suspended app is never
     * started, so not even its first screen is drawn. Tapping its icon makes Android show a small "not available" box, which
     * the accessibility service swaps at once for the parent's choice (LockGuard's blocked screen or "keeps stopping").
     * Only the person's own apps: never system apps, Settings, the phone/dialer, the home screen or LockGuard.
     */
    static void holdSuspended(Context c) {
        try {
            android.app.admin.DevicePolicyManager dpm = Agent.dpm(c);
            if (!dpm.isDeviceOwnerApp(c.getPackageName())) return;
            android.content.pm.PackageManager pm = c.getPackageManager();
            Set<String> never = mustKeepRunning(c);
            Set<String> want = new HashSet<>();
            // Every locked app is frozen, so none of them can open even if the accessibility service is off. The ones set to "just
            // not allowed" keep Android's box; for the others the service covers that box at once and shows LockGuard's own screen.
            for (String p : Agent.prefs(c).getString("crashApps", "").split(",")) {
                if (p.isEmpty() || never.contains(p) || closedOnly(c, p) || (GOOGLE.equals(p) && GeminiPass.on())) continue;
                // Google too: it is woken only while Gemini, which lives inside it, is on the screen (GeminiPass).
                try {
                    pm.getApplicationInfo(p, 0);
                } catch (Exception e) {
                    continue; // not installed
                }
                want.add(p);
            }
            // Apps locked by a schedule (open hours not open now) or by their daily time limit are frozen the same way, so a
            // time lock can't be dodged by switching the accessibility service off. Tapping one shows LockGuard's page.
            for (String p : Agent.prefs(c).getString("scheduleLocked", "").split(",")) {
                if (p.isEmpty() || never.contains(p) || (GOOGLE.equals(p) && GeminiPass.on())) continue;
                try {
                    pm.getApplicationInfo(p, 0);
                } catch (Exception e) {
                    continue; // not installed
                }
                want.add(p);
            }
            if (StoreAccess.frozen(c)) want.add(StoreAccess.PKG); // most phones refuse (it checks installs for Android): then its page covers it, see crashes()
            if (EmergencyUnlock.isActive(c)) want.clear();
            Set<String> had = Agent.getSet(c, "heldSuspend");
            Set<String> off = new HashSet<>(had);
            off.removeAll(want);
            Set<String> on = new HashSet<>(want);
            on.removeAll(had);
            off.removeAll(Agent.getSet(c, "vpnFrozen")); // frozen while the filter is down: VpnFreeze lifts those
            if (!off.isEmpty()) dpm.setPackagesSuspended(Agent.admin(c), off.toArray(new String[0]), false);
            Set<String> failed = new HashSet<>();
            if (!on.isEmpty()) for (String f : dpm.setPackagesSuspended(Agent.admin(c), on.toArray(new String[0]), true)) failed.add(f);
            want.removeAll(failed);
            if (!want.equals(had)) Agent.putSet(c, "heldSuspend", want);
            on.removeAll(failed);
            on.remove(GOOGLE); // woken and frozen again for Gemini all day long
            on.removeAll(new HashSet<>(java.util.Arrays.asList(Agent.prefs(c).getString("scheduleLocked", "").split(",")))); // closed by the clock, not by the parent
            ClosedNote.closed(c, on);
            for (String p : off) ClosedNote.opened(c, p);
            AssistKey.check(c, want); // the side button, when the assistant is one of them (Google's: it opens Gemini)
        } catch (Exception ignored) {
        }
    }

    /**
     * Apps never frozen, even when set to look broken: LockGuard, Settings (kept closed the old way), the phone's system UI, and
     * whatever is the home screen, dialer, texting app and app installer right now. Android itself also refuses a few of these.
     * Built-in apps like the Google app can be frozen (the S25, 2026-12-17: the Google app opened and was only closed after).
     */
    static Set<String> mustKeepRunning(Context c) {
        Set<String> s = new HashSet<>();
        s.add(c.getPackageName());
        s.add("com.android.settings");
        s.add("com.android.systemui");
        s.add("com.google.android.packageinstaller");
        s.add("com.android.packageinstaller");
        s.add("com.google.android.permissioncontroller");
        s.add("com.android.permissioncontroller");
        android.content.pm.PackageManager pm = c.getPackageManager();
        for (android.content.Intent i : new android.content.Intent[]{
                new android.content.Intent(android.content.Intent.ACTION_MAIN).addCategory(android.content.Intent.CATEGORY_HOME),
                new android.content.Intent(android.content.Intent.ACTION_DIAL),
                new android.content.Intent(android.content.Intent.ACTION_SENDTO, android.net.Uri.parse("smsto:"))}) {
            try {
                android.content.pm.ResolveInfo ri = pm.resolveActivity(i, android.content.pm.PackageManager.MATCH_DEFAULT_ONLY);
                if (ri != null && ri.activityInfo != null && !"android".equals(ri.activityInfo.packageName)) s.add(ri.activityInfo.packageName);
            } catch (Exception ignored) {
            }
        }
        try {
            String dialer = ((android.telecom.TelecomManager) c.getSystemService(Context.TELECOM_SERVICE)).getDefaultDialerPackage();
            if (dialer != null) s.add(dialer);
        } catch (Exception ignored) {
        }
        try {
            String sms = android.provider.Telephony.Sms.getDefaultSmsPackage(c);
            if (sms != null) s.add(sms);
        } catch (Exception ignored) {
        }
        return s;
    }

    static boolean heldSuspended(Context c, String pkg) {
        return Agent.getSet(c, "heldSuspend").contains(pkg);
    }

    private static String join(JSONArray a) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; a != null && i < a.length(); i++) {
            String p = a.optString(i, "").trim();
            if (!p.isEmpty()) sb.append(sb.length() == 0 ? "" : ",").append(p);
        }
        return sb.toString();
    }

    private static volatile Set<String> cachedSkip;
    private static volatile String cachedSkipFrom;

    /** "Not filtered" apps (dashboard: Internet for apps): the site filter leaves them alone. */
    static boolean skips(Context c, String pkg) {
        if (pkg == null) return false;
        String s = Agent.prefs(c).getString("filterSkipApps", "");
        if (s.isEmpty() || mustFilter(c, pkg)) return false;
        if (!s.equals(cachedSkipFrom) || cachedSkip == null) {
            Set<String> out = new HashSet<>();
            for (String p : s.split(",")) if (!p.isEmpty()) out.add(p);
            cachedSkip = out;
            cachedSkipFrom = s;
        }
        return cachedSkip.contains(pkg);
    }

    /**
     * Most apps are "Not filtered" unless the parent says otherwise. That never goes for a browser, whatever it is called (the dashboard only knows
     * the usual names), nor for an app from a file that the parent let online. A choice made for this very app does count.
     */
    private static boolean mustFilter(Context c, String pkg) {
        String own = Agent.prefs(c).getString("filterSkipOwn", "");
        if (own.isEmpty() || own.contains("," + pkg + ",")) return false; // the parent's own choice (or a dashboard that does not say which are)
        // "Faster internet": only name lookups come to the filter. That slows no app down, so every app is in it: a page opened inside one is covered as well.
        if (Agent.prefs(c).getBoolean("filterFast", false)) return true;
        return BrowserCategoryFilter.isBrowser(c, pkg) || AppOrigin.watched(c, pkg);
    }

    /**
     * The apps left out of the filter altogether, so nothing they do passes through it. An app with any rule of its own has to pass through: a site or
     * its pictures closed in it, no internet, only on Wi-Fi or at set hours, a limit on its data.
     *
     * Android Auto is always left out: it talks to the car over the car's own Wi-Fi, and inside the filter it says "Turn off VPN" and does not connect.
     * It opens no websites; the apps shown on the car's screen (Waze, music) are apps of their own and stay filtered.
     */
    static Set<String> outside(Context c) {
        Set<String> out = new java.util.TreeSet<>();
        for (String p : (Agent.prefs(c).getString("filterSkipApps", "") + "," + SettingsMenu.ANDROID_AUTO_PKG).split(",")) {
            if (p.isEmpty() || p.equals(c.getPackageName()) || (!p.equals(SettingsMenu.ANDROID_AUTO_PKG) && mustFilter(c, p)) || NetworkBlocklist.listed(c, p) || AppOrigin.closed(c, p)
                    || AppSiteBlocks.has(c, p) || appInternet(c).has(p) || DataLimits.has(c, p)) continue;
            out.add(p);
        }
        return out;
    }

    private static volatile Set<String> cachedCrash;
    private static volatile String cachedCrashFrom;

    /** Apps locked with "Just not allowed" (frozen; LockGuard shows nothing of its own when they are tapped). */
    static final String GOOGLE = "com.google.android.googlequicksearchbox";
    static final String GEMINI = "com.google.android.apps.bard";

    /** One of Gemini's screens (and the "Hey Google" panel): they run inside the Google app. */
    static boolean isGeminiScreen(String cls) {
        if (cls == null) return false;
        String l = cls.toLowerCase();
        return l.contains(".assistant.surfaces.voice") || l.contains("robin") || l.contains("gemini") || l.contains("bard");
    }

    private static final java.util.concurrent.ConcurrentHashMap<String, Boolean> GOOGLE_SCREENS = new java.util.concurrent.ConcurrentHashMap<>();

    /**
     * Is this window of the Google app a screen of its own, so that its name says whose it is ("...googlequicksearchbox.SearchActivity", "...robin.main.MainActivity")?
     * Android knows: only real screens are listed with an app. Anything else (a pop-up, called "ia" in Gemini's sign-in, or a plain window) belongs to the screen it
     * is on, and so does the neutral hand-over from the Gemini app.
     */
    static boolean googleScreen(Context c, String cls) {
        if (cls == null || cls.contains(".nav.gateway.")) return false;
        Boolean known = GOOGLE_SCREENS.get(cls);
        if (known != null) return known;
        boolean yes;
        try {
            c.getPackageManager().getActivityInfo(new android.content.ComponentName(GOOGLE, cls),
                    android.content.pm.PackageManager.MATCH_DISABLED_COMPONENTS | android.content.pm.PackageManager.MATCH_UNINSTALLED_PACKAGES);
            yes = true;
        } catch (Exception notOne) {
            yes = false;
        }
        GOOGLE_SCREENS.put(cls, yes);
        return yes;
    }

    /** The name of this app's screen that came to the front last, in the last few seconds (Android's usage events); "" when there was none. */
    static String lastScreen(Context c, String pkg) {
        String last = "";
        try {
            android.app.usage.UsageStatsManager usm = (android.app.usage.UsageStatsManager) c.getSystemService(Context.USAGE_STATS_SERVICE);
            long now = System.currentTimeMillis();
            android.app.usage.UsageEvents ev = usm == null ? null : usm.queryEvents(now - 5000, now);
            android.app.usage.UsageEvents.Event e = new android.app.usage.UsageEvents.Event();
            while (ev != null && ev.hasNextEvent()) {
                ev.getNextEvent(e);
                if (e.getEventType() == android.app.usage.UsageEvents.Event.ACTIVITY_RESUMED && pkg.equals(e.getPackageName()) && e.getClassName() != null) last = e.getClassName();
            }
        } catch (Exception ignored) {
        }
        return last;
    }

    /** True if the Google screen that most recently came to the front (Android's usage events, exact screen names) is one of Gemini's. */
    static boolean googleScreenIsGemini(Context c) {
        try {
            android.app.usage.UsageStatsManager usm = (android.app.usage.UsageStatsManager) c.getSystemService(Context.USAGE_STATS_SERVICE);
            if (usm == null) return false;
            long now = System.currentTimeMillis();
            // Awake only for Gemini: everything since it woke counts, because Gemini can be open for minutes without a new screen.
            android.app.usage.UsageEvents ev = usm.queryEvents(now - Math.max(4000, GeminiPass.age() + 1000), now);
            android.app.usage.UsageEvents.Event e = new android.app.usage.UsageEvents.Event();
            String lastCls = null;
            while (ev.hasNextEvent()) {
                ev.getNextEvent(e);
                if (e.getEventType() == android.app.usage.UsageEvents.Event.ACTIVITY_RESUMED && GOOGLE.equals(e.getPackageName())) lastCls = e.getClassName();
            }
            return isGeminiScreen(lastCls);
        } catch (Exception ex) {
            return false;
        }
    }

    /**
     * The app a screen really belongs to when it is a window of another app, else null. Blocking the host must not block it, and
     * blocking it must not block the host: each follows its own rule. Add a line here for any other app that lives inside another.
     */
    static String embeddedOwner(String pkg, String cls) {
        if (GOOGLE.equals(pkg) && isGeminiScreen(cls)) return GEMINI;
        return null;
    }

    /** Windows that appear over whatever is in front without replacing it: the keyboard and the status bar. */
    static boolean isOverlayPackage(String pkg) {
        if (pkg == null) return false;
        return pkg.equals("com.android.systemui") || pkg.contains("inputmethod") || pkg.contains("keyboard") || pkg.contains("honeyboard");
    }

    /**
     * Closed, but not frozen (the parent's choice, for the Google app): it keeps running in the background, so its voice works in Android Auto,
     * and its screens are closed the moment they open. A weaker lock: it hangs on the accessibility service alone.
     */
    static boolean closedOnly(Context c, String pkg) {
        String s = Agent.prefs(c).getString("crashClose", "");
        return pkg != null && !s.isEmpty() && java.util.Arrays.asList(s.split(",")).contains(pkg);
    }

    private static String cachedSchedFrom;
    private static Set<String> cachedSched;

    /** Apps with an allowed-hours schedule that are outside those hours right now (PolicyApplier keeps this list). */
    static boolean scheduleLocked(Context c, String pkg) {
        String s = Agent.prefs(c).getString("scheduleLocked", "");
        if (s.isEmpty()) return false;
        if (!s.equals(cachedSchedFrom) || cachedSched == null) {
            Set<String> out = new HashSet<>();
            for (String p : s.split(",")) if (!p.isEmpty()) out.add(p);
            cachedSched = out;
            cachedSchedFrom = s;
        }
        return cachedSched.contains(pkg);
    }

    /** Apps that look broken when opened (dashboard: Apps -> "Looks broken", and "Keep Settings closed"). */
    static boolean crashes(Context c, String pkg) {
        if (pkg == null) return false;
        if (scheduleLocked(c, pkg)) return true;
        if (StoreAccess.PKG.equals(pkg) && StoreAccess.frozen(c)) return true;
        String s = Agent.prefs(c).getString("crashApps", "");
        if (s.isEmpty()) return false;
        if (!s.equals(cachedCrashFrom) || cachedCrash == null) {
            Set<String> out = new HashSet<>();
            for (String p : s.split(",")) if (!p.isEmpty()) out.add(p);
            cachedCrash = out;
            cachedCrashFrom = s;
        }
        return cachedCrash.contains(pkg);
    }

    /** Is the AI inside this chat app closed (Gemini in Google Messages, Meta AI in WhatsApp)? */
    static boolean chatAi(Context c, String pkg) {
        return com.familymdm.agent.sitepolicy.ChatAi.has(pkg) && Agent.prefs(c).getBoolean("chatAi", false);
    }

    static boolean waStatus(Context c) {
        return Agent.prefs(c).getBoolean("waStatus", false);
    }

    static boolean waChannels(Context c) {
        return Agent.prefs(c).getBoolean("waChannels", false);
    }

    /** "Web pages inside apps": off, tabs or all (see InAppRules and BlockAccessibilityService). */
    static String inAppMode(Context c) {
        return Agent.prefs(c).getString("inAppMode", "off");
    }

    private static volatile Set<String> cachedInApp;
    private static volatile String cachedInAppFrom;

    static Set<String> inAppExceptions(Context c) {
        String s = Agent.prefs(c).getString("inAppExceptions", "");
        if (!s.equals(cachedInAppFrom) || cachedInApp == null) {
            Set<String> out = new HashSet<>();
            for (String p : s.split(",")) if (!p.isEmpty()) out.add(p);
            cachedInApp = out;
            cachedInAppFrom = s;
        }
        return cachedInApp;
    }

    /** A notification that opens Settings → Accessibility, where the Agent is switched on once. At most every 6 hours. */
    static void remindAccessibility(Context c) {
        android.content.SharedPreferences p = Agent.prefs(c);
        long now = System.currentTimeMillis();
        if (now - p.getLong("a11yReminded", 0) < 6 * 3600 * 1000L) return;
        p.edit().putLong("a11yReminded", now).apply();
        try {
            android.app.NotificationManager nm = c.getSystemService(android.app.NotificationManager.class);
            NoBadge.install(nm, "setup2", "Setup steps", android.app.NotificationManager.IMPORTANCE_DEFAULT, "setup");
            android.content.Intent i = new android.content.Intent(android.provider.Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
            android.app.PendingIntent pi = android.app.PendingIntent.getActivity(c, 42, i, android.app.PendingIntent.FLAG_IMMUTABLE | android.app.PendingIntent.FLAG_UPDATE_CURRENT);
            nm.notify(42, new android.app.Notification.Builder(c, "setup2")
                    .setContentTitle("Finish setting up: turn on LockGuard")
                    .setContentText("Tap, choose LockGuard, switch it on. Needed once.")
                    .setSmallIcon(R.drawable.ic_shield)
                    .setContentIntent(pi)
                    .setAutoCancel(true)
                    .build());
        } catch (Exception ignored) {
        }
    }

    /** Web filtering paused right now? Uses the phone's own clock, so it ends on time offline too. */
    static boolean paused(Context c) {
        return Agent.prefs(c).getLong("pauseUntil", 0) > System.currentTimeMillis() || EmergencyUnlock.isActive(c);
    }

    /** True while "internet only for these apps" is on, so the filter has to work out which app is asking. */
    /** "Turn the internet off for a while": every app but Android's essentials and the "internet only" apps. */
    static boolean internetOff(Context c) {
        return Agent.prefs(c).getLong("internetOffUntil", 0) > System.currentTimeMillis() || QuietMode.noInternet(c); // Shabbos mode can turn it off too
    }

    /** When the current "internet off" ends (0 = not on): a connection checked for one period is checked again for the next. */
    static long internetOffUntil(Context c) {
        long until = Agent.prefs(c).getLong("internetOffUntil", 0);
        return until > System.currentTimeMillis() ? until : 0;
    }

    static boolean needsUid(Context c) {
        return internetOff(c) || Agent.prefs(c).getBoolean("internetOnlyApps", false) || !Agent.prefs(c).getString("filterSkipApps", "").isEmpty()
                || hasAppInternetRules(c) || AppOrigin.anyClosed(c) || !Agent.getSet(c, "heldSuspend").isEmpty() || !Agent.prefs(c).getString("adsAllowedApps", "").isEmpty() || DataLimits.any(c) || QuietMode.active(c);
    }

    static boolean internetAllowed(Context c, String pkg) {
        if (internetOff(c)) return ProtectionRules.internetAllowedWhileOff(pkg, Agent.prefs(c).getBoolean("internetOnlyApps", false) ? apps(c) : new HashSet<>());
        if (AppOrigin.closed(c, pkg)) return false; // from a file, and the parent has not let it online
        if (AppOrigin.DOWNLOADER.equals(pkg) && AppOrigin.maybeAsked(c)) return false; // nor through Android's downloader
        if (!appInternetAllows(c, pkg)) return false;
        if (offWhileFrozen(c, pkg)) return false;
        if (DataLimits.over(c, pkg)) return false; // used its data for today
        boolean on = Agent.prefs(c).getBoolean("internetOnlyApps", false);
        if (!on) return true;
        return ProtectionRules.internetAllowed(pkg, true, apps(c));
    }

    /**
     * A frozen (locked) app has no internet, so nothing can load in it even if some part of it runs (Google's Discover page, left of
     * the home screen, is drawn by the frozen Google app). The parent can keep one online while locked (policy lockedInternet),
     * e.g. Google, so Android Auto and the Assistant keep working.
     */
    static boolean offWhileFrozen(Context c, String pkg) {
        if (pkg == null || paused(c) || EmergencyUnlock.isActive(c)) return false;
        if (!Agent.getSet(c, "heldSuspend").contains(pkg)) return false;
        for (String p : Agent.prefs(c).getString("lockedInternet", "").split(",")) if (p.equals(pkg)) return false;
        return true;
    }

    // ---------- internet per app: only on Wi-Fi, or only at set hours (the app itself always opens and works offline) ----------

    private static volatile JSONObject appInternetCache;
    private static volatile long wifiCheckedAt;
    private static volatile boolean onWifi;

    private static JSONObject appInternet(Context c) {
        JSONObject j = appInternetCache;
        if (j != null) return j;
        try {
            j = new JSONObject(Agent.prefs(c).getString("appInternet", "{}"));
        } catch (Exception e) {
            j = new JSONObject();
        }
        appInternetCache = j;
        return j;
    }

    static boolean hasAppInternetRules(Context c) {
        return appInternet(c).length() > 0;
    }

    /** False while this app's own rule keeps it offline: on mobile data when it is "Wi-Fi only", or outside its hours. */
    static boolean appInternetAllows(Context c, String pkg) {
        if (pkg == null || paused(c)) return true;
        JSONObject r = appInternet(c).optJSONObject(pkg);
        if (r == null) return true;
        String mode = r.optString("mode");
        if ("wifi".equals(mode)) return onWifi(c);
        if ("hours".equals(mode)) return insideHours(r);
        return true;
    }

    /** Is it now within {days, from, to} on the phone's own clock? A window past midnight (20:00 to 07:00) belongs to the day it starts on. */
    static boolean insideHours(JSONObject r) {
        JSONArray days = r.optJSONArray("days");
        java.util.Calendar now = java.util.Calendar.getInstance();
        int day = now.get(java.util.Calendar.DAY_OF_WEEK) - 1, min = now.get(java.util.Calendar.HOUR_OF_DAY) * 60 + now.get(java.util.Calendar.MINUTE);
        int from = minutes(r.optString("from")), to = minutes(r.optString("to"));
        if (from < 0 || to < 0 || days == null) return false;
        return from < to ? hasDay(days, day) && min >= from && min < to
                : (hasDay(days, day) && min >= from) || (hasDay(days, (day + 6) % 7) && min < to);
    }

    private static boolean hasDay(JSONArray days, int d) {
        for (int i = 0; i < days.length(); i++) if (days.optInt(i, -1) == d) return true;
        return false;
    }

    private static int minutes(String hhmm) {
        try {
            String[] p = hhmm.split(":");
            return Integer.parseInt(p[0]) * 60 + Integer.parseInt(p[1]);
        } catch (Exception e) {
            return -1;
        }
    }

    /** Is the phone's way out a Wi-Fi network right now (not mobile data)? Looked up at most every 5 seconds. */
    static boolean onWifi(Context c) {
        long now = System.currentTimeMillis();
        if (now - wifiCheckedAt < 5000) return onWifi;
        boolean wifi = false;
        try {
            android.net.ConnectivityManager cm = c.getSystemService(android.net.ConnectivityManager.class);
            for (android.net.Network n : cm.getAllNetworks()) {
                android.net.NetworkCapabilities nc = cm.getNetworkCapabilities(n);
                if (nc == null || nc.hasTransport(android.net.NetworkCapabilities.TRANSPORT_VPN)) continue;
                if (nc.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI) && nc.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_INTERNET)) {
                    wifi = true;
                    break;
                }
            }
        } catch (Exception ignored) {
        }
        onWifi = wifi;
        wifiCheckedAt = now;
        return wifi;
    }

    // ---------- ads: one part at a time ----------

    /** Is ad blocking on right now (switched on, and not paused until later by "turn it off for a while")? */
    static boolean adsOn(JSONObject policy) {
        return policy != null && policy.optBoolean("blockAds", false) && System.currentTimeMillis() >= policy.optLong("adsOffUntil", 0);
    }

    /** YouTube's own ads removed (in YouTube pages and our YouTube icon)? */
    static boolean youtubeAdsOff(JSONObject policy) {
        return adsOn(policy) && !policy.optBoolean("adsYoutubeOff", false);
    }

    /** An app that breaks with ads blocked, chosen on the dashboard: its ad servers are let through. */
    static boolean adsAllowedFor(Context c, String pkg) {
        if (pkg == null) return false;
        for (String p : Agent.prefs(c).getString("adsAllowedApps", "").split(",")) if (p.equals(pkg)) return true;
        return false;
    }

    private static Set<String> apps(Context c) {
        String s = Agent.prefs(c).getString("internetApps", "");
        if (s.equals(cachedFrom) && cachedApps != null) return cachedApps;
        Set<String> out = new HashSet<>();
        for (String p : s.split(",")) if (!p.isEmpty()) out.add(p);
        cachedApps = out;
        cachedFrom = s;
        return out;
    }

    static boolean blocksImageSearch(Context c, String url) {
        return Agent.prefs(c).getBoolean("blockImageSearch", false) && ProtectionRules.isImageSearch(url);
    }
}
