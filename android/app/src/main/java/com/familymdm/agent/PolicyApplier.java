package com.familymdm.agent;

import android.app.admin.DevicePolicyManager;
import android.app.admin.FactoryResetProtectionPolicy;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.location.LocationManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Calendar;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Applies the server's instructions with Android's device-owner APIs, and reports installed apps. */
final class PolicyApplier {
    private static final String TAG = "MdmAgent";

    // Only these restriction keys are ever applied, whatever the server sends. Every string here
    // is a real android.os.UserManager.DISALLOW_* value, checked directly against current AOSP
    // source -- not guessed from the naming pattern (that's how the Private DNS one went wrong once).
    private static final Set<String> ALLOWED_RESTRICTIONS = new HashSet<>(Arrays.asList(
            "no_factory_reset", "no_safe_boot", "no_uninstall_apps", "no_control_apps",
            "no_modify_accounts", "no_add_user", "no_install_unknown_sources",
            "no_install_apps", "no_debugging_features", "no_config_credentials",
            "no_config_location", "no_airplane_mode", "no_config_mobile_networks", "no_config_tethering",
            "no_config_vpn", "disallow_config_private_dns",
            "no_config_wifi", "no_change_wifi_state", "no_wifi_tethering", "no_sharing_admin_configured_wifi",
            "no_wifi_direct", "no_add_wifi_config", "no_config_locale", "no_share_location",
            "no_config_brightness", "no_ambient_display", "no_config_screen_timeout", "no_config_bluetooth",
            "no_bluetooth", "no_bluetooth_sharing", "no_usb_file_transfer", "no_remove_user",
            "no_remove_managed_profile", "no_config_date_time", "no_network_reset", "no_add_managed_profile",
            "no_add_clone_profile", "no_add_private_profile", "no_config_cell_broadcasts", "no_physical_media",
            "no_unmute_microphone", "no_adjust_volume", "no_outgoing_calls", "no_sms", "no_fun",
            "no_create_windows", "no_system_error_dialogs", "no_cross_profile_copy_paste", "no_outgoing_beam",
            "no_wallpaper", "no_set_wallpaper", "no_record_audio", "no_run_in_background", "no_camera",
            "disallow_unmute_device", "no_data_roaming", "no_set_user_icon", "no_oem_unlock",
            "no_unified_password", "no_autofill", "no_content_capture", "no_content_suggestions",
            "no_user_switch", "no_sharing_into_profile", "no_printing", "disallow_microphone_toggle",
            "disallow_camera_toggle", "disallow_biometric", "disallow_config_default_apps", "no_cellular_2g",
            "no_ultra_wideband_radio", "no_near_field_communication_radio", "no_change_near_field_communication_radio",
            "no_thread_network", "no_sim_globally", "no_assist_content", "no_install_unknown_sources_globally"));

    // Restrictions that would also stop the agent's own installs, updates and uninstalls.
    private static final Set<String> INSTALL_RELATED = new HashSet<>(Arrays.asList(
            "no_install_apps", "no_install_unknown_sources", "no_uninstall_apps", "no_control_apps"));

    private static final Map<String, String> LABELS = new LinkedHashMap<>();

    private PolicyApplier() {}

    /** What makes a second copy of an app: Samsung's Dual Messenger, and the same thing from Oppo, OnePlus, Realme and Vivo. */
    private static final String[] DUAL_APPS = {"com.samsung.android.da.daagent", "com.oplus.multiapp", "com.coloros.oppomultiapp", "com.vivo.doubleinstance"};

    private static boolean onPhone(Context c, String pkg) {
        try {
            c.getPackageManager().getPackageInfo(pkg, android.content.pm.PackageManager.MATCH_UNINSTALLED_PACKAGES);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    /** Packages that must never be hidden, whatever the server says. */
    static Set<String> neverHide(Context c) {
        Set<String> s = new HashSet<>();
        s.add(c.getPackageName());
        s.add("android");
        s.add("com.android.systemui");
        Intent home = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
        for (ResolveInfo ri : c.getPackageManager().queryIntentActivities(home, 0)) {
            s.add(ri.activityInfo.packageName);
        }
        return s;
    }

    /**
     * The browsers other than this app that the "only browser" setting hides. A browser is an app with a launcher icon that
     * opens plain web addresses (a host-less http/https filter, the standard way to list browsers). A hidden app no longer
     * answers that query, so the ones hidden earlier are remembered ("hiddenBrowsers") and stay hidden until the setting is
     * switched off, which empties the list so the generic "no longer hidden" step brings them back.
     */
    static Set<String> otherBrowsers(Context c, boolean restrict, Set<String> never) {
        Set<String> remembered = Agent.getSet(c, "hiddenBrowsers");
        if (!restrict) {
            if (!remembered.isEmpty()) Agent.putSet(c, "hiddenBrowsers", new HashSet<>());
            return new HashSet<>();
        }
        Set<String> out = new LinkedHashSet<>(remembered);
        try {
            PackageManager pm = c.getPackageManager();
            String webview = null;
            try {
                android.content.pm.PackageInfo wv = android.webkit.WebView.getCurrentWebViewPackage();
                if (wv != null) webview = wv.packageName;
            } catch (Exception ignored) {
            }
            for (String scheme : new String[] {"http://", "https://"}) {
                for (ResolveInfo ri : pm.queryIntentActivities(new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(scheme)), PackageManager.MATCH_ALL)) {
                    if (ri.activityInfo == null) continue;
                    String pkg = ri.activityInfo.packageName;
                    if (pkg == null || pkg.equals(c.getPackageName()) || pkg.equals(webview) || never.contains(pkg)) continue;
                    if (pm.getLaunchIntentForPackage(pkg) == null) continue; // not something with an icon: not a browser anyone opens
                    out.add(pkg);
                }
            }
        } catch (Exception e) {
            Log.w("PolicyApplier", "could not list the browsers: " + e);
        }
        if (!out.equals(remembered)) {
            Agent.putSet(c, "hiddenBrowsers", out);
            for (String pkg : out) if (!remembered.contains(pkg)) Agent.addEvent(c, "restriction", "Other browser hidden (Browser is the only one): " + nameOf(pkg));
        }
        out.removeAll(never);
        return out;
    }

    /** {"host":"off"|"nudity"|"skin"}: the per-site choices for pictures (or videos), as text for the Browser. */
    static String siteModes(JSONObject policy, String showKey, String nudityKey, String skinKey) {
        JSONObject o = new JSONObject();
        String[][] keys = {{showKey, "off"}, {nudityKey, "nudity"}, {skinKey, "skin"}};
        try {
            for (String[] k : keys) {
                JSONArray a = policy.optJSONArray(k[0]);
                for (int i = 0; a != null && i < a.length(); i++) {
                    String h = a.optString(i, "").trim().toLowerCase(java.util.Locale.ROOT);
                    if (!h.isEmpty()) o.put(h, k[1]);
                }
            }
        } catch (JSONException ignored) {
        }
        return o.toString();
    }

    /** Launchable apps (what shows in the app drawer) plus apps this agent has hidden. */
    static JSONArray collectPackages(Context c) throws JSONException {
        PackageManager pm = c.getPackageManager();
        DevicePolicyManager dpm = Agent.dpm(c);
        ComponentName admin = Agent.admin(c);
        Map<String, JSONObject> out = new LinkedHashMap<>();

        Intent main = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        for (ResolveInfo ri : pm.queryIntentActivities(main, 0)) {
            String pkg = ri.activityInfo.packageName;
            if (out.containsKey(pkg)) continue;
            boolean system = (ri.activityInfo.applicationInfo.flags & android.content.pm.ApplicationInfo.FLAG_SYSTEM) != 0;
            out.put(pkg, entry(pkg, label(pm, ri), system, false));
            if (ri.activityInfo.applicationInfo.category >= 0) out.get(pkg).put("c", ri.activityInfo.applicationInfo.category);
            if (!system) { int day = installDay(pm, pkg); if (day > 0) out.get(pkg).put("i", day); } // so Abe can answer "what did he install this week"
        }
        Set<String> hiddenByUs = Agent.getSet(c, "hidden"), gone = new HashSet<>();
        for (String pkg : hiddenByUs) {
            if (out.containsKey(pkg)) continue;
            boolean system = false;
            String label = pkg;
            int category = -1;
            try {
                android.content.pm.ApplicationInfo ai =
                        pm.getApplicationInfo(pkg, PackageManager.MATCH_UNINSTALLED_PACKAGES);
                system = (ai.flags & android.content.pm.ApplicationInfo.FLAG_SYSTEM) != 0;
                label = ai.loadLabel(pm).toString();
                category = ai.category;
            } catch (PackageManager.NameNotFoundException taken) {
                gone.add(pkg); // taken off the phone while it was hidden: it would wait on the dashboard for ever
                continue;
            }
            boolean hidden = dpm.isApplicationHidden(admin, pkg);
            out.put(pkg, entry(pkg, LABELS.containsKey(pkg) ? LABELS.get(pkg) : label, system, hidden));
            if (category >= 0) out.get(pkg).put("c", category); // what kind of app it says it is (0 = game, 2 = video...)
        }
        if (!gone.isEmpty()) {
            hiddenByUs.removeAll(gone);
            Agent.putSet(c, "hidden", hiddenByUs);
        }
        for (String pkg : AppOrigin.withoutIcon(c)) { // from a file and without an icon: it would show nowhere
            if (out.containsKey(pkg)) continue;
            String l = MyAppsActivity.labelOf(pm, pkg);
            boolean hidden = false;
            try { hidden = dpm.isApplicationHidden(admin, pkg); } catch (Exception ignored) { }
            out.put(pkg, entry(pkg, l == null ? pkg : l, false, hidden));
        }
        AppKinds.addTo(c, out); // Play's kind of each app ("COMMUNICATION", "SOCIAL", games...), for Abe
        for (Map.Entry<String, JSONObject> e : out.entrySet()) if (!e.getKey().equals(c.getPackageName()) && AppTells.vpn(c, e.getKey())) e.getValue().put("v", 1); // a VPN, whatever its name
        for (Map.Entry<String, JSONObject> e : out.entrySet()) if (!e.getKey().equals(c.getPackageName()) && AppTells.browser(c, e.getKey())) e.getValue().put("w", 1); // a browser, whatever its name
        for (Map.Entry<String, JSONObject> e : out.entrySet()) { // not one Google Play knows: what was it made from? (a rebuilt Instagram under another name)
            if (e.getValue().optBoolean("s") || e.getValue().has("k") || e.getKey().equals(c.getPackageName())) continue;
            String made = AppTells.madeFrom(c, e.getKey());
            if (!made.isEmpty()) e.getValue().put("o", made);
        }
        for (String pkg : inUse(c)) if (out.containsKey(pkg)) out.get(pkg).put("u", 1); // no plan on the dashboard closes these
        JSONArray arr = new JSONArray();
        for (JSONObject o : out.values()) arr.put(o);
        return arr;
    }

    /**
     * The apps this phone is working with right now: its phone app, texting app, keyboard and home screen, whoever made them. A plan (or a whole
     * kind of apps) on the dashboard never closes them: a phone without a keyboard cannot even be unlocked. The parent can still close one by hand.
     */
    static Set<String> inUse(Context c) {
        Set<String> s = new HashSet<>();
        try {
            s.add(((android.telecom.TelecomManager) c.getSystemService(Context.TELECOM_SERVICE)).getDefaultDialerPackage());
        } catch (Exception ignored) {
        }
        try {
            s.add(android.provider.Telephony.Sms.getDefaultSmsPackage(c));
        } catch (Exception ignored) {
        }
        try {
            ComponentName keyboard = ComponentName.unflattenFromString(String.valueOf(android.provider.Settings.Secure.getString(c.getContentResolver(), android.provider.Settings.Secure.DEFAULT_INPUT_METHOD)));
            if (keyboard != null) s.add(keyboard.getPackageName());
        } catch (Exception ignored) {
        }
        try {
            ResolveInfo home = c.getPackageManager().resolveActivity(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), PackageManager.MATCH_DEFAULT_ONLY);
            if (home != null) s.add(home.activityInfo.packageName);
        } catch (Exception ignored) {
        }
        s.remove(null);
        return s;
    }

    /**
     * System apps with no launcher icon (e.g. a lock-screen component bundled with the phone) --
     * these never show up in {@link #collectPackages}, which only reports what's launchable (plus
     * whatever this agent has already hidden). Fetched on demand, not on every sync: a full system
     * app list can run to a few hundred entries, and nobody needs it refreshed every 15 seconds.
     */
    static JSONArray collectSystemPackages(Context c) throws JSONException {
        PackageManager pm = c.getPackageManager();
        DevicePolicyManager dpm = Agent.dpm(c);
        ComponentName admin = Agent.admin(c);
        Set<String> launcher = new HashSet<>();
        Intent main = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        for (ResolveInfo ri : pm.queryIntentActivities(main, 0)) launcher.add(ri.activityInfo.packageName);
        JSONArray arr = new JSONArray();
        for (android.content.pm.ApplicationInfo ai : pm.getInstalledApplications(PackageManager.MATCH_UNINSTALLED_PACKAGES)) {
            if (launcher.contains(ai.packageName)) continue;
            if ((ai.flags & android.content.pm.ApplicationInfo.FLAG_SYSTEM) == 0) continue;
            boolean hidden = dpm.isApplicationHidden(admin, ai.packageName);
            arr.put(entry(ai.packageName, ai.loadLabel(pm).toString(), true, hidden));
        }
        return arr;
    }

    private static final Map<String, Integer> INSTALL_DAYS = new java.util.concurrent.ConcurrentHashMap<>();

    /** The day an app was first installed (days since 1970, UTC), cached: it only changes if the app is removed and installed again. */
    private static int installDay(PackageManager pm, String pkg) {
        Integer d = INSTALL_DAYS.get(pkg);
        if (d != null) return d;
        int day = 0;
        try {
            day = (int) (pm.getPackageInfo(pkg, 0).firstInstallTime / 86_400_000L);
        } catch (Exception ignored) {
        }
        INSTALL_DAYS.put(pkg, day);
        return day;
    }

    private static String label(PackageManager pm, ResolveInfo ri) {
        String pkg = ri.activityInfo.packageName;
        String cached = LABELS.get(pkg);
        if (cached != null) return cached;
        String l = ri.loadLabel(pm).toString();
        LABELS.put(pkg, l);
        return l;
    }

    private static JSONObject entry(String pkg, String label, boolean system, boolean hidden) throws JSONException {
        JSONObject o = new JSONObject();
        o.put("p", pkg);
        o.put("l", label);
        o.put("s", system);
        o.put("h", hidden);
        return o;
    }

    private static String lastAppliedSig = null;
    private static long lastAppliedAt = 0;

    /**
     * For the passes that come with every check-in (every few seconds while a dashboard is open): the full apply runs only
     * when the rules changed, or once a minute for anything time-based. Every full apply made Android announce "device
     * policy changed", which redrew the status bar (the VPN key icon blinked every 3-4 seconds) and cost battery.
     * Changes made on the phone itself (overrides, installs, store time, limits) still call apply/applyStored directly.
     */
    static void applyIfDue(Context c, JSONObject policy) {
        String sig = policy.toString();
        synchronized (PolicyApplier.class) {
            if (sig.equals(lastAppliedSig) && System.currentTimeMillis() - lastAppliedAt < 60_000L) return;
        }
        apply(c, policy);
    }

    static void applyStoredIfDue(Context c) {
        String stored = Agent.prefs(c).getString("policy", null);
        if (stored == null) return;
        try {
            applyIfDue(c, new JSONObject(stored));
        } catch (JSONException e) {
            Log.w(TAG, "stored policy unreadable: " + e);
        }
    }

    static void apply(Context c, JSONObject policy) {
        DevicePolicyManager dpm = Agent.dpm(c);
        ComponentName admin = Agent.admin(c);
        if (!dpm.isDeviceOwnerApp(c.getPackageName())) return;
        synchronized (PolicyApplier.class) {
            lastAppliedSig = policy.toString();
            lastAppliedAt = System.currentTimeMillis();
        }

        protectSelf(c, dpm, admin);
        if (EmergencyUnlock.isActive(c)) {
            // A timed "all off" keeps the Agent itself protected (it cannot be uninstalled or its data cleared); the emergency file lets go of that too.
            releaseManagedState(c, dpm, admin, !EmergencyUnlock.fileActive(c));
            if (!Agent.prefs(c).getBoolean("offActiveNoted", false)) {
                Agent.prefs(c).edit().putBoolean("offActiveNoted", true).apply();
                long until = Agent.prefs(c).getLong("restrictionsOffUntil", 0);
                Agent.addEvent(c, "restriction", EmergencyUnlock.timedOff(c)
                        ? "All restrictions are OFF until " + new java.text.SimpleDateFormat("h:mm a", java.util.Locale.US).format(new java.util.Date(until)) + " (from the dashboard)"
                        : "All restrictions are OFF (emergency unlock)");
            }
            return;
        }
        if (Agent.prefs(c).getBoolean("offActiveNoted", false)) {
            Agent.prefs(c).edit().putBoolean("offActiveNoted", false).apply();
            Agent.addEvent(c, "restriction", "Restrictions are back ON");
            // releaseManagedState unhid every whole-app block while restrictions were off; nothing else
            // re-asserts that state (WholeAppBlocklist only re-hides on an actual add/remove/pause), so
            // put every still-wanted one (not paused) back here, now that it is safe to.
            Set<String> paused = WholeAppBlocklist.pausedList(c);
            for (String pkg : WholeAppBlocklist.list(c)) {
                if (paused.contains(pkg)) continue;
                try {
                    dpm.setApplicationHidden(admin, pkg, true);
                } catch (Exception ignored) {
                }
            }
        }
        applyFrp(c, dpm, admin, policy.optJSONArray("frpAccounts"));
        SelfSetup.run(c, dpm, admin); // grants itself what it needs, switches its accessibility service on, keeps it on
        removeOldBrowserApp(c); // the Browser is an add-on of this app now: the separate Browser app goes
        // Location for the agent, granted by itself and Android's Location switched on: for the Wi-Fi name and for location history.
        if (policy.optBoolean("reportWifi", true) || policy.optInt("locationEvery", 0) > 0
                || policy.optInt("speedAlert", 0) > 0 || policy.optJSONArray("locationTimes") != null) enableWifiName(c, dpm, admin);
        applyUpdateFreeze(c, dpm, admin, policy.optBoolean("freezeUpdates", false));
        applyAccessibilityLock(c, dpm, admin, policy.optBoolean("blockAccessibility", false));
        applyBiometricLock(c, dpm, admin, policy.optBoolean("disableBiometricUnlock", false));
        // Works the same whether the phone has a dashboard or not -- SecretCodeReceiver is the
        // recovery path either way (dialing *#*#636#*#* brings the icon straight back), with the
        // dashboard as a second, remote way back for a non-standalone phone.
        applyHideAppIcon(c, policy.optBoolean("hideAppIcon", false));
        applyDnsFilterNotifText(c, policy.optString("dnsFilterNotifTitle", null), policy.optString("dnsFilterNotifText", null));
        ManagedPhone.apply(c, dpm, admin, policy); // backup, the words Android shows on closed things, USB
        QuietSystem.apply(c, policy.optBoolean("clearSystemNotes", false), policy.optBoolean("noteImages", false)); // "installed by your admin" and the certificate message
        // Seed guards: the Browser add-on and the whole-app blocklist both existed as phone-local
        // features for a long time before either became syncable. Without this, the very first
        // sync on an already-updated phone would see the dashboard's brand new, still-empty/false
        // config for these fields and silently stomp whatever was really set on the phone (turning
        // the add-on back off, or un-hiding every already-blocked app) -- so if nothing has ever
        // been pushed up for a field yet (its rev is still 0) and the phone already has real state
        // for it, push that real state up first instead of adopting the server's default over it.
        if (Agent.prefs(c).getLong("browserAddonRev", 0) == 0 && BrowserAddon.isEnabled(c)) {
            Agent.prefs(c).edit().putLong("browserAddonRev", System.currentTimeMillis()).putBoolean("browserAddonValue", true).apply();
        } else {
            applyBrowserAddon(c, policy.optBoolean("browserAddonEnabled", false));
        applyYoutubeAddon(c, policy.optBoolean("youtubeAddon", false));
        applyYoutubeMusicAddon(c, policy.optBoolean("youtubeMusicAddon", false));
        }
        if (ownLists(c) && WholeAppBlocklist.rev(c) == 0 && !WholeAppBlocklist.list(c).isEmpty()) {
            WholeAppBlocklist.seed(c);
        } else {
            WholeAppBlocklist.adopt(c, policy.optJSONObject("wholeAppBlocklist"));
        }
        // The browser filter level (Moderate / Strict) also applies phone-wide through the DNS/TLS filter.
        String filterTier = policy.optString("browserFilter", "off");
        String filterBase = policy.optString("browserFilterBase", "");
        try {
            // "Block ads" asks for the level's "+ads" lists (the same level without ads until they are published).
            // On "Approved sites only" it is the ad servers alone ("ads"), so ads are blocked on every level.
            String withAds = !Protection.adsOn(policy) ? filterTier : "off".equals(filterTier) ? "ads" : filterTier + "+ads";
            WebFilter.setExtras(c, policy.optJSONArray("filterExtras")); // news, shopping... on top of the level
            Agent.prefs(c).edit().putBoolean("pageLook", policy.optBoolean("pageLook", true)).apply();
            WebFilter.setPolicy(c, withAds, filterBase); // starts downloading the category lists if needed
            // "Approved sites only" applies in Chrome and every other browser too (BrowserCategoryFilter).
            Agent.prefs(c).edit().putBoolean("approvedOnlyBrowsers", "off".equals(filterTier)).apply();
            // One plain line in the activity log whenever the website level changes.
            org.json.JSONArray extrasNow = policy.optJSONArray("filterExtras");
            String levelNow = ("off".equals(filterTier) ? "Approved sites only" : "strict".equals(filterTier) ? "Strict" : "custom".equals(filterTier) ? "Open, closed:" : "Medium")
                    + (extrasNow != null && extrasNow.length() > 0 && !"off".equals(filterTier) ? " + " + extrasNow.toString().replaceAll("[\\[\\]\"]", "").replace(",", ", ") : "");
            if (!levelNow.equals(Agent.prefs(c).getString("lastFilterLevel", ""))) {
                Agent.prefs(c).edit().putString("lastFilterLevel", levelNow).apply();
                Agent.addEvent(c, "restriction", "Website level on this phone is now: " + levelNow);
            }
        } catch (Exception e) {
            Log.w(TAG, "category lists: " + e);
        }
        // Forced SafeSearch / YouTube Restricted Mode are answered by the same filter (see SafeSearchDns).
        Protection.apply(c, policy); // pause, internet only for chosen apps, image search
        ScreenSound.apply(c, policy, dpm, admin); // black and white, volume limit, never silent, lock screen message
        QuietMode.apply(c, policy); // Shabbos mode
        DataLimits.apply(c, policy); // daily data per app
        SiteSchedules.apply(c, policy); // websites open only (or closed) at set hours
        SiteApps.apply(c); // websites with an icon of their own
        WebBrowserApp.apply(c, policy.optBoolean("webBrowser", false));
        PictureLevel.apply(c, policy); // how strict the picture check is, per app
        AppSiteBlocks.apply(c, policy); // websites blocked inside single apps
        AppOrigin.apply(c, policy); // apps that did not come from an app store: no internet until the parent lets them online
        SelfUpdates.start(c); // apps installing by themselves: allowed ones get through, others are reported
        SelfUpdates.prepare(c); // "Install unknown apps" switched on once for apps that may update themselves
        // The "not allowed" page: the parent's own words and colour (the Browser, YouTube and Chrome all use it).
        SitePages.look(c);
        com.familymdm.agent.sitepolicy.BlockedPage.setLook(policy.optString("blockPageMessage", ""), policy.optString("blockPageColor", ""));
        Whereabouts.apply(c, policy); // location history, and where it is at set times
        Driving.apply(c, policy); // told when the phone goes too fast
        HelpTexts.apply(c, policy); // who is texted when "I need help" is pressed
        Monitor.apply(c, policy); // message alerts (the child is told)
        Calls.apply(c, policy); // who may call, call log, texts log
        ContactSync.apply(c, policy); // contacts shown on the dashboard / allowed numbers in the phone's contacts
        boolean safeSearch = policy.optBoolean("safeSearch", false);
        String youtubeDns = policy.optString("youtubeDns", "off");
        Agent.prefs(c).edit().putBoolean("safeSearch", safeSearch).putString("youtubeDns", youtubeDns).putBoolean("youtubeReal", policy.optBoolean("youtubeReal", false)).apply();
        // "Turn the web filter off completely": no VPN at all, whatever else is set (app controls keep working).
        applyDnsFilter(c, dpm, admin, policy.optJSONArray("dnsBlocklist"), !policy.optBoolean("networkFilterOff", false) && (
                (!"off".equals(filterTier) && !filterBase.isEmpty()) || "off".equals(filterTier) || safeSearch || !"off".equals(youtubeDns)
                        || (policy.optJSONArray("blockedWords") != null && policy.optJSONArray("blockedWords").length() > 0)
                || policy.optBoolean("internetOnlyApps", false)
                || policy.optLong("internetOffUntil", 0) > System.currentTimeMillis()
                || policy.optBoolean("recordSites", false)
                || Protection.adsOn(policy)));
        applyDnsAllowlist(c, policy.optJSONArray("dnsAllowlist"));
        if (ownLists(c) && NetworkBlocklist.rev(c) == 0 && !NetworkBlocklist.list(c).isEmpty()) {
            NetworkBlocklist.seed(c);
        } else {
            NetworkBlocklist.adopt(c, policy.optJSONObject("networkBlocklist"));
        }
        if (ownLists(c) && PerAppDnsAllowlist.rev(c) == 0 && !PerAppDnsAllowlist.isEmpty(c)) {
            PerAppDnsAllowlist.seed(c);
        } else {
            PerAppDnsAllowlist.adopt(c, policy.optJSONObject("perAppDnsAllowlist"));
        }
        if (ownLists(c)) Agent.prefs(c).edit().putBoolean("listsHandedOver", true).apply(); // all five have been looked at

        Set<String> never = neverHide(c);
        Set<String> hiddenByUs = Agent.getSet(c, "hidden");

        Requests.keepAppsUntil(c, policy); // apps allowed for a while: hidden again on time by the phone itself
        Plans.keep(c, policy); // things planned ahead ("open the Play Store every Thursday at 2"): run by the phone on time
        Set<String> hideSet = new LinkedHashSet<>(strings(policy.optJSONArray("hide")));
        Set<String> showSet = new LinkedHashSet<>(strings(policy.optJSONArray("show")));
        // Home-screen mode: only these apps may be opened. Harsh-blocked apps are still disabled
        // outright (below); "soft" apps are left running, just excluded from this launcher's list.
        Set<String> allowedSet = new LinkedHashSet<>(strings(policy.optJSONArray("allowed")));

        // "Make it the only browser": every other browser goes away (hidden), on top of the link default. Android 12+ hands web links
        // only to the phone's default-browser holder (Chrome), so a preferred-activity entry for our Browser alone never took effect;
        // with the others hidden, ours is the only one left and every link opens in it. Done before the master-code overrides so a
        // parent can still allow one on the phone.
        for (String pkg : otherBrowsers(c, policy.optBoolean("restrictBrowsing", false), never)) {
            hideSet.add(pkg);
            showSet.remove(pkg);
            allowedSet.remove(pkg);
        }

        // Changes made on the phone with the master code win over the dashboard.
        JSONObject overrides = Agent.getOverrides(c);
        // Installed from our store, from the dashboard or while the Play Store was open with a code: hidden until the parent allows it. Only their
        // own yes ends that. "allowed" names the apps allowed one by one; "show" is no yes, it has every app without a rule, also in the answer
        // to a check-in that was written just before this app was held (2026-12-23: an app was held, and shown again three seconds later).
        // heldSeen: what the server knew to be held when it made these rules. One of those in "show" was let go on purpose.
        Set<String> storeHeld = Agent.getSet(c, "storeHeld"), heldSeen = new LinkedHashSet<>(strings(policy.optJSONArray("heldSeen")));
        if (!storeHeld.isEmpty()) {
            Set<String> still = new LinkedHashSet<>();
            for (String pkg : storeHeld) {
                boolean installed;
                try { c.getPackageManager().getPackageInfo(pkg, android.content.pm.PackageManager.MATCH_UNINSTALLED_PACKAGES); installed = true; } catch (Exception e) { installed = false; }
                if (!installed || allowedSet.contains(pkg) || "allow".equals(overrides.optString(pkg)) || StoreRules.preApproved(c, pkg)
                        || (heldSeen.contains(pkg) && showSet.contains(pkg))) continue;
                still.add(pkg);
                hideSet.add(pkg);
                showSet.remove(pkg);
            }
            if (still.size() != storeHeld.size()) Agent.putSet(c, "storeHeld", still);
        }
        // "New apps wait for my approval": the same for one held a moment ago. After that the dashboard has heard of it and says so itself.
        for (String pkg : justHeld(c)) {
            if (!policy.optBoolean("approveNew") || allowedSet.contains(pkg) || "allow".equals(overrides.optString(pkg))) continue;
            hideSet.add(pkg);
            showSet.remove(pkg);
        }
        Iterator<String> oit = overrides.keys();
        while (oit.hasNext()) {
            String pkg = oit.next();
            if ("block".equals(overrides.optString(pkg))) {
                hideSet.add(pkg);
                showSet.remove(pkg);
                allowedSet.remove(pkg);
            } else if ("allow".equals(overrides.optString(pkg))) {
                hideSet.remove(pkg);
                showSet.add(pkg);
                allowedSet.add(pkg);
            }
        }

        // Apps with a schedule are hidden outside their allowed window (checked against the phone's own clock).
        // With the accessibility service on, such an app is not hidden: it stays on the phone and opening it shows LockGuard's
        // block page with the hours it can be used (Protection.crashes reads "scheduleLocked"). Without it, nothing could catch
        // the open, so it is hidden as before.
        JSONObject schedules = policy.optJSONObject("schedules");
        StringBuilder schedLocked = new StringBuilder();
        if (schedules != null) {
            boolean pageWorks = Agent.accessibilityServiceOn(c);
            Iterator<String> keys = schedules.keys();
            while (keys.hasNext()) {
                String pkg = keys.next();
                if (!"block".equals(overrides.optString(pkg)) && !withinSchedule(schedules.optJSONObject(pkg))) {
                    if (pageWorks) {
                        schedLocked.append(schedLocked.length() == 0 ? "" : ",").append(pkg);
                        continue;
                    }
                    hideSet.add(pkg);
                    showSet.remove(pkg);
                    allowedSet.remove(pkg);
                }
            }
        }
        // Apps that have used up their own daily time limit (see ScreenTime) are closed until midnight: with the accessibility
        // service on they stay and opening one shows LockGuard's page ("used up today's time"); without it they are hidden.
        boolean limitPageWorks = Agent.accessibilityServiceOn(c);
        for (String pkg : Agent.getSet(c, "overLimit")) {
            if (limitPageWorks) {
                schedLocked.append(schedLocked.length() == 0 ? "" : ",").append(pkg);
                continue;
            }
            hideSet.add(pkg);
            showSet.remove(pkg);
            allowedSet.remove(pkg);
        }
        // Paused by the parent for some minutes: the same, whatever else is set for it.
        for (Iterator<String> it = ClosedTime.pauses(c).keys(); it.hasNext(); ) schedLocked.append(schedLocked.length() == 0 ? "" : ",").append(it.next());
        ClosedTime.wakeAtEnd(c);
        Set<String> justLocked = new java.util.HashSet<>(java.util.Arrays.asList(schedLocked.toString().split(",")));
        justLocked.removeAll(java.util.Arrays.asList(Agent.prefs(c).getString("scheduleLocked", "").split(",")));
        Agent.prefs(c).edit().putString("scheduleLocked", schedLocked.toString()).apply();
        BlockAccessibilityService.shutIfOpen(justLocked); // the one they are in right now closes too
        Protection.holdSuspended(c); // schedule- and limit-locked apps are frozen too (and unfrozen when their time comes)

        // Samsung's Dual Messenger makes a second copy of a chat app, and the copy is outside every rule set here (hours, limits, closed
        // apps). It has no icon, so the dashboard never lists it: put away as long as anything is closed or limited on this phone.
        if (!hideSet.isEmpty() || schedLocked.length() > 0 || policy.optJSONObject("screenTime") != null) for (String dual : DUAL_APPS) {
            if ("allow".equals(overrides.optString(dual)) || !onPhone(c, dual)) continue;
            hideSet.add(dual);
            showSet.remove(dual);
        }

        // A Play Store window (see StoreAccess): while it is open the store is not hidden, whatever the lists say.
        StoreAccess.expireIfDue(c);
        if (StoreAccess.open(c)) {
            hideSet.remove(StoreAccess.PKG);
            showSet.add(StoreAccess.PKG);
            allowedSet.add(StoreAccess.PKG);
        }

        // "Keep it working in the background": the closed Play Store stays on the phone, covered by the block page (StoreAccess.frozen).
        boolean quietStore = policy.optBoolean("storeBackground", false) && hideSet.contains(StoreAccess.PKG);
        if (quietStore) {
            hideSet.remove(StoreAccess.PKG);
            showSet.add(StoreAccess.PKG);
        }
        boolean storeChanged = quietStore != Agent.prefs(c).getBoolean("storeFrozen", false);
        if (storeChanged) Agent.prefs(c).edit().putBoolean("storeFrozen", quietStore).apply();

        Set<String> justClosed = new LinkedHashSet<>();
        for (String pkg : hideSet) {
            if (never.contains(pkg)) continue;
            try {
                // Re-asserted every sync, even if Android already reported it hidden last time --
                // trusting that cached answer meant a package Android considers "hidden" for some
                // unrelated reason (e.g. shipped as disabled-until-used) could sit here forever
                // with nothing ever attempted and nothing ever logged, looking exactly like nothing
                // was happening at all. The call itself is a no-op on Android's end once it's really hidden.
                boolean wasHidden = dpm.isApplicationHidden(admin, pkg);
                Agent.TOUCHED.put(pkg, System.currentTimeMillis());
                // Android answers false when nothing changed (already hidden): that is success too, and the app must be
                // remembered as hidden by us, or it can never be shown again when the block is removed.
                if (dpm.setApplicationHidden(admin, pkg, true) || dpm.isApplicationHidden(admin, pkg)) {
                    hiddenByUs.add(pkg);
                    if (!wasHidden) {
                        Agent.addEvent(c, "hide", "Hidden: " + nameOf(pkg));
                        justClosed.add(pkg);
                    }
                    errorCleared(c, "hide:" + pkg);
                } else {
                    errorOnce(c, "hide:" + pkg, "Could not hide " + nameOf(pkg) + " (the phone refused)");
                }
            } catch (Exception e) {
                errorOnce(c, "hide:" + pkg, "Could not hide " + nameOf(pkg) + ": " + e.getMessage());
            }
        }
        justClosed.removeAll(Arrays.asList(DUAL_APPS)); // nothing they ever had open: not mentioned on the phone
        ClosedNote.closed(c, justClosed);
        for (String pkg : showSet) {
            try {
                if (dpm.isApplicationHidden(admin, pkg)) {
                    ClosedNote.opened(c, pkg);
                    Agent.TOUCHED.put(pkg, System.currentTimeMillis());
                    // Android also says "hidden" for an app that is not installed at all; then nothing changes and nothing is logged (it was logged every cycle).
                    if (dpm.setApplicationHidden(admin, pkg, false)) Agent.addEvent(c, "show", "Shown again: " + nameOf(pkg));
                }
                hiddenByUs.remove(pkg);
            } catch (Exception e) {
                errorOnce(c, "show:" + pkg, "Could not show " + nameOf(pkg) + ": " + e.getMessage());
            }
        }
        // Anything this agent hid earlier that the dashboard no longer hides comes back. (The "show" list only names apps the
        // dashboard has on its list of installed apps, and a hidden app can be missing from it, so a block that was removed
        // would otherwise leave the app hidden for good.)
        for (String pkg : new java.util.ArrayList<>(hiddenByUs)) {
            if (hideSet.contains(pkg) || showSet.contains(pkg) || never.contains(pkg)) continue;
            try {
                if (dpm.isApplicationHidden(admin, pkg)) {
                    Agent.TOUCHED.put(pkg, System.currentTimeMillis());
                    if (dpm.setApplicationHidden(admin, pkg, false)) Agent.addEvent(c, "show", "Shown again: " + nameOf(pkg));
                }
                hiddenByUs.remove(pkg);
            } catch (Exception e) {
                errorOnce(c, "show:" + pkg, "Could not show " + nameOf(pkg) + ": " + e.getMessage());
            }
        }
        Agent.putSet(c, "hidden", hiddenByUs);
        if (quietStore || storeChanged) Protection.holdSuspended(c); // now that it is on the phone again: frozen, or free
        Kiosk.apply(c, policy, allowedSet);
        // While "unknown sources" is blocked, an app file another app tries to install comes to LockGuard and waits for approval.
        boolean catchInstalls = strings(policy.optJSONArray("restrictions")).contains("no_install_unknown_sources");
        Kiosk.syncPreferredActivities(c, Kiosk.active(c), policy.optBoolean("restrictBrowsing", false), catchInstalls);
        Kiosk.announceChange(c);
        pushBrowserConfig(c, dpm, admin, policy);
        pushChromeConfig(c, dpm, admin, policy);
        TlsInspection.apply(c, dpm, admin, policy); // optional browser inspection; off unless the dashboard turned it on
        String stKey = String.valueOf(policy.optJSONObject("screenTime"));
        if (!stKey.equals(Agent.prefs(c).getString("screenTimeApplied", ""))) {
            Agent.prefs(c).edit().putString("screenTimeApplied", stKey).apply();
            ScreenTime.soon(); // the limits changed: re-check now rather than in half a minute
        }

        Set<String> wanted = new HashSet<>();
        for (String r : strings(policy.optJSONArray("restrictions"))) {
            if (ALLOWED_RESTRICTIONS.contains(r)) wanted.add(r);
        }
        // Switches flipped on this phone that the dashboard has not confirmed yet win over the
        // dashboard's (older) list -- otherwise a switch turned off a moment ago flips back on.
        JSONObject pendingR = Agent.getRestrictionOverrides(c);
        for (java.util.Iterator<String> it = pendingR.keys(); it.hasNext(); ) {
            String k = it.next();
            if (!ALLOWED_RESTRICTIONS.contains(k)) continue;
            if (pendingR.optBoolean(k)) wanted.add(k); else wanted.remove(k);
        }
        if (StoreAccess.frozen(c)) wanted.add("no_install_apps"); // closed, but there: nothing can be installed from it
        // While the agent itself is installing or uninstalling something (an update, an uploaded APK, the
        // Uninstall button), those restrictions are paused for a couple of minutes, then restored.
        boolean window = System.currentTimeMillis() < Agent.prefs(c).getLong("installWindowUntil", 0) || StoreAccess.open(c)
                || System.currentTimeMillis() < Agent.prefs(c).getLong("selfUpdateWindowUntil", 0); // an allowed app updating itself (SelfUpdates)
        Set<String> tempCleared = Agent.getSet(c, "tempCleared");
        if (window) {
            for (String r : liftedForWindow(c)) if (wanted.remove(r)) tempCleared.add(r);
        }
        // The setup app works over USB debugging: on a brand-new phone, blocking it waits until setup had 10 minutes to finish.
        if (wanted.contains("no_debugging_features") && (SelfRights.busy() || setupHold(c))) wanted.remove("no_debugging_features");
        Set<String> applied = Agent.getSet(c, "restrictions");
        Set<String> nowOn = new HashSet<>();
        android.os.Bundle already = null;
        try {
            already = dpm.getUserRestrictions(admin);
        } catch (Exception ignored) {
        }
        for (String r : wanted) {
            try {
                // Already on: not set again (each set made Android announce a policy change and redraw the status bar).
                if (already == null || !already.getBoolean(r)) dpm.addUserRestriction(admin, r);
                nowOn.add(r);
                if (!applied.contains(r) && !tempCleared.remove(r)) Agent.addEvent(c, "restriction", "Restriction on: " + r);
                errorCleared(c, "r:" + r);
            } catch (Exception e) {
                errorOnce(c, "r:" + r, "Restriction " + r + " failed: " + e.getMessage());
            }
        }
        Agent.putSet(c, "tempCleared", tempCleared);
        for (String r : applied) {
            if (!wanted.contains(r)) {
                try {
                    dpm.clearUserRestriction(admin, r);
                    if (!window || !INSTALL_RELATED.contains(r)) Agent.addEvent(c, "restriction", "Restriction off: " + r);
                } catch (Exception e) {
                    errorOnce(c, "rc:" + r, "Could not clear restriction " + r + ": " + e.getMessage());
                    nowOn.add(r);
                }
            }
        }
        wanted = nowOn;
        Agent.putSet(c, "restrictions", wanted);
    }

    /** True during the first 10 minutes after LockGuard became this phone's manager (AdminReceiver / MainActivity note when). */
    static boolean setupHold(Context c) {
        long up = Agent.prefs(c).getLong("ownerSinceUp", 0), now = android.os.SystemClock.elapsedRealtime();
        if (up == 0) return false;
        boolean hold = now >= up && now - up < 10 * 60_000L; // a restart ends it too (the count starts again below "up")
        if (!hold) Agent.prefs(c).edit().putLong("ownerSinceUp", 0).putBoolean("reapplySoon", true).apply();
        return hold;
    }

    /** The locks every managed phone gets the moment LockGuard becomes its manager, before the dashboard's own list has arrived. */
    static void firstLocks(Context c) {
        DevicePolicyManager dpm = Agent.dpm(c);
        if (!dpm.isDeviceOwnerApp(c.getPackageName()) || Agent.prefs(c).getBoolean("firstLocksDone", false)) return;
        android.content.SharedPreferences.Editor ed = Agent.prefs(c).edit().putBoolean("firstLocksDone", true);
        if (Agent.enrolled(c) || Agent.standalone(c)) { // a phone set up before this existed: its own settings rule
            ed.apply();
            return;
        }
        ed.putLong("ownerSinceUp", Math.max(1, android.os.SystemClock.elapsedRealtime())).apply();
        Set<String> on = Agent.getSet(c, "restrictions");
        for (String r : new String[] {"no_factory_reset", "no_safe_boot", "no_config_vpn", "disallow_config_private_dns", "no_config_date_time", "no_add_user"}) {
            try {
                dpm.addUserRestriction(Agent.admin(c), r);
                on.add(r);
            } catch (Exception e) {
                Log.w(TAG, "first lock " + r + ": " + e);
            }
        }
        Agent.putSet(c, "restrictions", on);
        protectSelf(c, dpm, Agent.admin(c));
    }

    /**
     * Lists made on this phone before the dashboard knew them are handed over to it, once. After that a list without a change of its own came from the
     * dashboard: sending that back as the phone's made the first rule somebody took away on the dashboard come back by itself.
     */
    private static boolean ownLists(Context c) {
        return !Agent.prefs(c).getBoolean("listsHandedOver", false);
    }

    /**
     * "Cut the internet if the filter stops" (off by default): Android itself refuses every connection that does not go through LockGuard's filter, also in
     * the seconds while it restarts. LockGuard and the apps set to "Not filtered" are let past it.
     */
    private static void applyFilterLockdown(Context c, DevicePolicyManager dpm, ComponentName admin, boolean filterOn) {
        if (Build.VERSION.SDK_INT < 29) return;
        boolean want = filterOn && Agent.prefs(c).getBoolean("filterLockdown", false) && !EmergencyUnlock.isActive(c);
        Set<String> past = new java.util.TreeSet<>();
        past.add(c.getPackageName());
        for (String p : Protection.outside(c)) {
            try {
                c.getPackageManager().getPackageInfo(p, 0);
                past.add(p);
            } catch (PackageManager.NameNotFoundException ignored) {
            }
        }
        for (String p : DnsFilterVpnService.SIGN_IN) { // the sign-in page of a hotel's Wi-Fi: without it the phone never gets online there
            try {
                c.getPackageManager().getPackageInfo(p, 0);
                past.add(p);
            } catch (PackageManager.NameNotFoundException ignored) {
            }
        }
        String key = want ? String.join(",", past) : "";
        if (key.equals(Agent.prefs(c).getString("filterLockdownKey", ""))) return;
        try {
            if (filterOn) dpm.setAlwaysOnVpnPackage(admin, c.getPackageName(), want, want ? past : null);
            Agent.prefs(c).edit().putString("filterLockdownKey", key).apply();
            Agent.addEvent(c, "restriction", want ? "Cut the internet if the filter stops: on" : "Cut the internet if the filter stops: off");
            errorCleared(c, "vpnlock");
        } catch (Exception e) {
            errorOnce(c, "vpnlock", "Could not change \"Cut the internet if the filter stops\": " + e.getMessage());
        }
    }

    private static String nameOf(String pkg) {
        String l = LABELS.get(pkg);
        return l == null ? pkg : l;
    }

    /** Logs a failure once, so a problem that repeats every minute doesn't flood the phone log. */
    private static void errorOnce(Context c, String key, String msg) {
        Set<String> logged = Agent.getSet(c, "errors");
        if (logged.add(key)) {
            Agent.putSet(c, "errors", logged);
            Agent.addEvent(c, "error", msg);
        }
    }

    private static void errorCleared(Context c, String key) {
        Set<String> logged = Agent.getSet(c, "errors");
        if (logged.remove(key)) Agent.putSet(c, "errors", logged);
    }

    /** Immediate local change from the admin panel; the override list is what syncs to the dashboard. */
    static String applyOverride(Context c, String pkg, String mode) {
        DevicePolicyManager dpm = Agent.dpm(c);
        ComponentName admin = Agent.admin(c);
        if ("block".equals(mode) && neverHide(c).contains(pkg)) {
            return "That is a protected system part and cannot be hidden.";
        }
        try {
            Set<String> hidden = Agent.getSet(c, "hidden");
            Agent.TOUCHED.put(pkg, System.currentTimeMillis());
            if ("block".equals(mode)) {
                dpm.setApplicationHidden(admin, pkg, true);
                hidden.add(pkg);
            } else {
                dpm.setApplicationHidden(admin, pkg, false);
                hidden.remove(pkg);
            }
            Agent.putSet(c, "hidden", hidden);
            Agent.setOverride(c, pkg, mode);
            Agent.addEvent(c, "local", "Master code on phone: " + ("block".equals(mode) ? "blocked " : "allowed ") + nameOf(pkg));
            return null;
        } catch (Exception e) {
            return e.getMessage();
        }
    }

    /** Installed, not hard-blocked/hidden, and not soft-blocked -- same eligibility the Apps grid
     * itself uses -- plus PlayUpdates.CANDIDATE_PACKAGES unconditionally, since those (Play
     * services, the Play Store app, Android Auto) are usually unmanaged, not explicitly "allowed".
     * Shared by AdminActivity, UserActivity and AgentService's checkUpdates command -- same rules
     * everywhere an "Updates" screen decides what it's even allowed to offer. */
    static java.util.List<String> eligiblePackagesForUpdates(Context c) throws JSONException {
        java.util.LinkedHashSet<String> set = new java.util.LinkedHashSet<>(PlayUpdates.CANDIDATE_PACKAGES);
        JSONObject overrides = Agent.getOverrides(c);
        Set<String> hardBlocked = WholeAppBlocklist.list(c);
        JSONArray packages = collectPackages(c);
        for (int i = 0; i < packages.length(); i++) {
            JSONObject a = packages.optJSONObject(i);
            if (a == null) continue;
            String pkg = a.optString("p", "");
            if (pkg.isEmpty() || hardBlocked.contains(pkg) || a.optBoolean("h")) continue;
            if ("block".equals(overrides.optString(pkg, ""))) continue;
            set.add(pkg);
        }
        return new java.util.ArrayList<>(set);
    }

    /** Every restriction key this agent understands, for building a phone-side toggle list. */
    static java.util.List<String> allRestrictionKeys() {
        return new java.util.ArrayList<>(ALLOWED_RESTRICTIONS);
    }

    /** Immediate local change from the admin panel, same shape as applyOverride: applies the
     * restriction (or clears it) right away, and records it as an override so the next sync tells
     * the dashboard, instead of waiting for the dashboard's own policy to catch up on its own. */
    static String applyRestrictionOverride(Context c, String key, boolean on) {
        if (!ALLOWED_RESTRICTIONS.contains(key)) return "Not a restriction this agent knows about.";
        DevicePolicyManager dpm = Agent.dpm(c);
        ComponentName admin = Agent.admin(c);
        try {
            Set<String> applied = Agent.getSet(c, "restrictions");
            if (on) {
                dpm.addUserRestriction(admin, key);
                applied.add(key);
            } else {
                dpm.clearUserRestriction(admin, key);
                applied.remove(key);
            }
            Agent.putSet(c, "restrictions", applied);
            Agent.setRestrictionOverride(c, key, on);
            Agent.addEvent(c, "local", "Master code on phone: restriction " + (on ? "on: " : "off: ") + key);
            return null;
        } catch (Exception e) {
            return e.getMessage();
        }
    }

    /**
     * Approval mode: a launchable app that appeared after the approved baseline is hidden immediately,
     * using the last policy the dashboard sent (so it works offline too). Returns true if it was held.
     */
    static boolean holdIfNew(Context c, String pkg) {
        try {
            String stored = Agent.prefs(c).getString("policy", null);
            if (stored == null) return false;
            JSONObject policy = new JSONObject(stored);
            long holdFrom = Agent.prefs(c).getLong("storeHoldFrom", 0), now = System.currentTimeMillis();
            boolean storeHold = holdFrom > 0 && now < Agent.prefs(c).getLong("storeHoldUntil", 0)
                    && c.getPackageManager().getPackageInfo(pkg, 0).firstInstallTime >= holdFrom; // new since the code opened the store
            // Put on the phone by the closed Play Store in the background (sent from a computer's browser): waits for the parent too.
            if (StoreAccess.frozen(c) && StoreAccess.PKG.equals(c.getPackageManager().getInstallerPackageName(pkg))
                    && now - c.getPackageManager().getPackageInfo(pkg, 0).firstInstallTime < 10 * 60_000L) storeHold = true;
            if (SelfUpdates.letIn(c, pkg)) return false; // the parent's yes was for this very app
            if (SelfUpdates.slippedIn(c, pkg)) storeHold = true;
            Set<String> dashHold = Agent.getSet(c, "dashHold");
            if (dashHold.contains(pkg)) { // installed from the dashboard without "approve right away": waits like a new app
                storeHold = true;
                dashHold.remove(pkg);
                Agent.putSet(c, "dashHold", dashHold);
            }
            if (!policy.optBoolean("approveNew") && !storeHold) return false;
            if (policy.optBoolean("homeScreen", false)) return false; // new apps are simply not allowed on the home screen
            if (!storeHold && strings(policy.optJSONArray("known")).contains(pkg)) return false;
            if (strings(policy.optJSONArray("allowed")).contains(pkg)) return false; // the parent allowed this very app
            if (!storeHold && strings(policy.optJSONArray("show")).contains(pkg)) return false;
            if ("allow".equals(Agent.getOverrides(c).optString(pkg))) return false;
            if (StoreRules.preApproved(c, pkg)) return false; // installed from our store under the parent's rules
            if (neverHide(c).contains(pkg)) return false;
            // No icon: a part of another app, or a keyboard. From a file it waits all the same: a browser needs no icon to be opened from a link.
            if (c.getPackageManager().getLaunchIntentForPackage(pkg) == null && !AppOrigin.fromFile(c, pkg)) return false;
            DevicePolicyManager dpm = Agent.dpm(c);
            ComponentName admin = Agent.admin(c);
            if (!dpm.isDeviceOwnerApp(c.getPackageName())) return false;
            Agent.TOUCHED.put(pkg, System.currentTimeMillis());
            if (!dpm.setApplicationHidden(admin, pkg, true)) return false;
            Set<String> hidden = Agent.getSet(c, "hidden");
            hidden.add(pkg);
            Agent.putSet(c, "hidden", hidden);
            // Always kept on the held list (also when "new apps wait" is on): a sync built before the dashboard heard of this
            // app would otherwise show it again seconds later. Cleared once the parent allows it.
            if (storeHold) {
                Set<String> held = Agent.getSet(c, "storeHeld");
                held.add(pkg);
                Agent.putSet(c, "storeHeld", held);
                AgentService.requestSync(); // shows up on the dashboard for approval
            } else noteJustHeld(c, pkg);
            Agent.addEvent(c, "hide", "Held for your approval: " + nameOf(pkg));
            ClosedNote.closed(c, java.util.Collections.singleton(pkg));
            return true;
        } catch (Exception e) {
            Log.w(TAG, "holdIfNew failed: " + e);
            return false;
        }
    }

    /** Closes this app until the parent decides, for a reason of the phone's own (AppCheck). False when the parent already allowed it. */
    static boolean hold(Context c, String pkg, String why) {
        try {
            JSONObject policy = new JSONObject(Agent.prefs(c).getString("policy", "{}"));
            if (strings(policy.optJSONArray("allowed")).contains(pkg) || "allow".equals(Agent.getOverrides(c).optString(pkg)) || neverHide(c).contains(pkg)) return false;
            DevicePolicyManager dpm = Agent.dpm(c);
            if (!dpm.isDeviceOwnerApp(c.getPackageName())) return false;
            AppCheck.remember(c, pkg, why);
            Set<String> held = Agent.getSet(c, "storeHeld");
            held.add(pkg);
            Agent.putSet(c, "storeHeld", held);
            Agent.TOUCHED.put(pkg, System.currentTimeMillis());
            if (!dpm.setApplicationHidden(Agent.admin(c), pkg, true) && !dpm.isApplicationHidden(Agent.admin(c), pkg)) return false;
            Set<String> hidden = Agent.getSet(c, "hidden");
            hidden.add(pkg);
            Agent.putSet(c, "hidden", hidden);
            Agent.addEvent(c, "security", nameOf(pkg) + " was closed: " + why + ". It waits for you");
            ClosedNote.closed(c, java.util.Collections.singleton(pkg));
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private static final long JUST_HELD_MS = 3 * 60_000L;

    /** New apps held in the last few minutes: package -> when. An answer from the dashboard that was already on its way does not know them yet. */
    private static void noteJustHeld(Context c, String pkg) {
        try {
            JSONObject o = new JSONObject(Agent.prefs(c).getString("justHeld", "{}"));
            Agent.prefs(c).edit().putString("justHeld", o.put(pkg, System.currentTimeMillis()).toString()).apply();
        } catch (Exception ignored) {
        }
    }

    private static Set<String> justHeld(Context c) {
        Set<String> out = new LinkedHashSet<>();
        String raw = Agent.prefs(c).getString("justHeld", "{}");
        if ("{}".equals(raw)) return out;
        try {
            JSONObject o = new JSONObject(raw), keep = new JSONObject();
            for (Iterator<String> it = o.keys(); it.hasNext(); ) {
                String pkg = it.next();
                if (System.currentTimeMillis() - o.optLong(pkg) > JUST_HELD_MS) continue;
                out.add(pkg);
                keep.put(pkg, o.optLong(pkg));
            }
            if (keep.length() != o.length()) Agent.prefs(c).edit().putString("justHeld", keep.toString()).apply();
        } catch (Exception ignored) {
        }
        return out;
    }

    /** Re-applies the last policy the server sent (keeps schedules working while offline). */
    static void applyStored(Context c) {
        String stored = Agent.prefs(c).getString("policy", null);
        if (stored == null) return;
        try {
            apply(c, new JSONObject(stored));
        } catch (JSONException e) {
            Log.w(TAG, "stored policy unreadable: " + e);
        }
    }

    /** True if "now" is inside {days:[0-6, Sunday=0], from:"HH:MM", to:"HH:MM"}. Bad data never blocks an app. */
    static boolean withinSchedule(JSONObject s) {
        if (s == null) return true;
        JSONArray days = s.optJSONArray("days");
        int from = minutes(s.optString("from"));
        int to = minutes(s.optString("to"));
        if (days == null || from < 0 || to < 0 || from == to) return true;
        Calendar now = Calendar.getInstance();
        int dow = now.get(Calendar.DAY_OF_WEEK) - 1;
        int mins = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE);
        if (from < to) return mins >= from && mins < to && hasDay(days, dow);
        // Window crosses midnight: the early part belongs to the day it started on.
        if (mins >= from) return hasDay(days, dow);
        if (mins < to) return hasDay(days, (dow + 6) % 7);
        return false;
    }

    private static boolean hasDay(JSONArray days, int dow) {
        for (int i = 0; i < days.length(); i++) if (days.optInt(i, -1) == dow) return true;
        return false;
    }

    private static int minutes(String hhmm) {
        try {
            String[] parts = hhmm.split(":");
            return Integer.parseInt(parts[0]) * 60 + Integer.parseInt(parts[1]);
        } catch (Exception e) {
            return -1;
        }
    }

    /**
     * App icons (64px PNG, base64) for apps the dashboard hasn't been sent yet, at most {@code max} per call.
     * {@code sentOut} receives the packages to remember as handled once the report succeeds.
     */
    static JSONObject collectIcons(Context c, JSONArray packages, int max, List<String> sentOut) {
        JSONObject out = new JSONObject();
        Set<String> sent = Agent.getSet(c, "icons_sent");
        PackageManager pm = c.getPackageManager();
        for (int i = 0; i < packages.length() && sentOut.size() < max; i++) {
            String pkg = packages.optJSONObject(i) == null ? null : packages.optJSONObject(i).optString("p", null);
            if (pkg == null || sent.contains(pkg)) continue;
            sentOut.add(pkg);
            try {
                Drawable d = pm.getApplicationIcon(pkg);
                Bitmap bmp = Bitmap.createBitmap(64, 64, Bitmap.Config.ARGB_8888);
                d.setBounds(0, 0, 64, 64);
                d.draw(new Canvas(bmp));
                ByteArrayOutputStream bos = new ByteArrayOutputStream();
                bmp.compress(Bitmap.CompressFormat.PNG, 100, bos);
                out.put(pkg, Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP));
            } catch (Exception e) {
                Log.w(TAG, "icon failed for " + pkg + ": " + e);
            }
        }
        return out;
    }

    /** The Browser is part of this app now. A separate Browser app left over from before is removed once. */
    private static void removeOldBrowserApp(Context c) {
        try {
            c.getPackageManager().getPackageInfo("com.familymdm.browser", 0);
        } catch (PackageManager.NameNotFoundException e) {
            return; // not installed
        }
        if (Agent.prefs(c).getLong("oldBrowserRemoveAt", 0) > System.currentTimeMillis() - 6 * 3600 * 1000L) return; // tried lately
        Agent.prefs(c).edit().putLong("oldBrowserRemoveAt", System.currentTimeMillis()).apply();
        try {
            Installer.uninstall(c, "com.familymdm.browser");
            Agent.addEvent(c, "app", "The separate Browser app was removed: the Browser is part of this app now");
        } catch (Exception e) {
            Log.w(TAG, "could not remove the old Browser app: " + e);
        }
    }

    /**
     * Android shows the Wi-Fi network name only to apps holding the location permission while Location is on.
     * This grants the permission to the agent and turns the setting on. No location is read or reported.
     */
    private static void enableWifiName(Context c, DevicePolicyManager dpm, ComponentName admin) {
        try {
            String pkg = c.getPackageName();
            if (PermissionGrant.location(c, dpm, admin)) Agent.addEvent(c, "restriction", "Allowed the agent to use the phone's location");
            if (Build.VERSION.SDK_INT >= 30) {
                LocationManager lm = (LocationManager) c.getSystemService(Context.LOCATION_SERVICE);
                if (lm != null && !lm.isLocationEnabled()) {
                    dpm.setLocationEnabled(admin, true);
                    Agent.addEvent(c, "restriction", "Turned on Android's Location setting so the Wi-Fi name can be shown");
                }
            }
            errorCleared(c, "wifiname");
        } catch (Exception e) {
            errorOnce(c, "wifiname", "Could not enable Wi-Fi name reporting: " + e.getMessage());
        }
    }

    /**
     * There is no Android API for a true permanent freeze of system updates: setSystemUpdatePolicy
     * caps any single freeze at 90 days and forces a 60-day gap before the next one (and Android
     * tracks freezes already applied, so repeatedly resetting the start date to "today" to dodge
     * that limit gets rejected). This instead lays down the densest schedule the OS allows, anchored
     * to whenever this was first turned on, and lets Android's own month/day recurrence repeat it
     * every year from then on -- set once, not reapplied on every sync.
     */
    private static void applyUpdateFreeze(Context c, DevicePolicyManager dpm, ComponentName admin, boolean wanted) {
        boolean applied = Agent.prefs(c).getBoolean("updateFreezeSet", false);
        if (wanted == applied) return;
        if (Build.VERSION.SDK_INT < 28) {
            errorOnce(c, "updatefreeze", "Freezing system updates needs Android 9 or newer; this phone cannot do it.");
            return;
        }
        try {
            if (wanted) {
                java.time.MonthDay cursor = java.time.MonthDay.now();
                List<android.app.admin.FreezePeriod> periods = new ArrayList<>();
                for (int i = 0; i < 3; i++) {
                    java.time.MonthDay start = cursor;
                    java.time.MonthDay end = addDays(start, 89);
                    periods.add(new android.app.admin.FreezePeriod(start, end));
                    cursor = addDays(end, 60);
                }
                android.app.admin.SystemUpdatePolicy sup = android.app.admin.SystemUpdatePolicy.createPostponeInstallPolicy();
                sup = sup.setFreezePeriods(periods);
                dpm.setSystemUpdatePolicy(admin, sup);
                Agent.addEvent(c, "restriction", "Scheduled the densest update freeze Android allows");
            } else {
                dpm.setSystemUpdatePolicy(admin, null);
                Agent.addEvent(c, "restriction", "Removed the update freeze; the phone can update normally again");
            }
            Agent.prefs(c).edit().putBoolean("updateFreezeSet", wanted).apply();
            errorCleared(c, "updatefreeze");
        } catch (Exception e) {
            errorOnce(c, "updatefreeze", "Could not change the update freeze: " + e.getMessage());
        }
    }

    /**
     * A sideloaded app can ask the person to grant it an accessibility service, then use that
     * service's reach (reading the screen, performing clicks) to get around normal app controls --
     * a known MDM bypass. Setting an empty permitted list turns off every accessibility service on
     * the phone, this agent's controls included; it is only meant for phones where nobody needs one.
     */
    private static void applyAccessibilityLock(Context c, DevicePolicyManager dpm, ComponentName admin, boolean wanted) {
        try {
            // Every other app's service is turned off; the Agent's own stays allowed (it is what
            // closes blocked screens and web pages inside apps).
            // Apps the parent gave every permission to (PermissionGrant) keep theirs too.
            ArrayList<String> permitted = new ArrayList<>(java.util.Collections.singletonList(c.getPackageName()));
            permitted.addAll(Agent.getSet(c, "a11yGranted"));
            dpm.setPermittedAccessibilityServices(admin, wanted ? permitted : null);
            Agent.prefs(c).edit().putBoolean("accessibilityLockSet", wanted).apply();
            errorCleared(c, "a11y");
        } catch (Exception e) {
            errorOnce(c, "a11y", "Could not change the accessibility-service lock: " + e.getMessage());
        }
    }

    /**
     * The "Block enrolling fingerprint or face unlock" restriction (DISALLOW_BIOMETRIC) only stops
     * a *new* fingerprint/face from being enrolled -- it does nothing to one already set up, which
     * keeps right on unlocking the phone. This is the actual off switch: disables fingerprint/face
     * at the keyguard itself, forcing PIN/pattern/password, without touching whatever's enrolled.
     * This is the only caller of setKeyguardDisabledFeatures in the app, so setting it outright
     * (rather than OR/AND-ing in a flag) is safe -- nothing else here could be clobbered by it.
     */
    private static void applyBiometricLock(Context c, DevicePolicyManager dpm, ComponentName admin, boolean wanted) {
        try {
            int flags = DevicePolicyManager.KEYGUARD_DISABLE_FEATURES_NONE;
            if (wanted) {
                flags |= DevicePolicyManager.KEYGUARD_DISABLE_FINGERPRINT;
                if (Build.VERSION.SDK_INT >= 28) flags |= DevicePolicyManager.KEYGUARD_DISABLE_FACE;
            }
            dpm.setKeyguardDisabledFeatures(admin, flags);
            errorCleared(c, "biometric");
        } catch (Exception e) {
            errorOnce(c, "biometric", "Could not change the fingerprint/face lock-screen setting: " + e.getMessage());
        }
    }

    /**
     * Disables only MainActivity's own launcher component -- never the whole package, never
     * AdminReceiver -- so the app disappears from the launcher and app drawer while everything
     * else (device-owner status, the background service, every restriction already applied) keeps
     * working exactly as before, completely unaffected. The same safety reasoning the standalone
     * Lockdown app's own "Close Forever" uses, except here it's meant to be reversible: either this
     * same flag turning back off (from the dashboard, next sync), or dialing the secret code
     * (SecretCodeReceiver) right on the phone.
     */
    private static void applyHideAppIcon(Context c, boolean wanted) {
        try {
            PackageManager pm = c.getPackageManager();
            ComponentName launcher = new ComponentName(c, MainActivity.class);
            int current = pm.getComponentEnabledSetting(launcher);
            int target = wanted ? PackageManager.COMPONENT_ENABLED_STATE_DISABLED : PackageManager.COMPONENT_ENABLED_STATE_DEFAULT;
            if (current == target) return;
            pm.setComponentEnabledSetting(launcher, target, PackageManager.DONT_KILL_APP);
            Agent.addEvent(c, "restriction", wanted ? "The app icon is now hidden (dial *#*#636#*#* to bring it back)" : "The app icon is visible again");
        } catch (Exception e) {
            errorOnce(c, "hideicon", "Could not change whether the app icon shows: " + e.getMessage());
        }
    }

    /** The DNS filter notification's title/text (DnsFilterVpnService.notification() reads these
     * same two flat prefs keys) -- editable from either side, dashboard or AdminActivity's own
     * "Notification text" setting, same local-edit-wins-until-the-dashboard-sends-something-newer
     * pattern as hideAppIcon. Empty/missing means "use the built-in default", so a device that was
     * never touched keeps the original wording. Restarts the running service (a no-op if it isn't
     * running) so an already-visible notification updates immediately, not just on its next start. */
    private static void applyDnsFilterNotifText(Context c, String title, String text) {
        SharedPreferences prefs = Agent.prefs(c);
        String curTitle = prefs.getString("dnsFilterNotifTitle", "LockGuard filter");
        String curText = prefs.getString("dnsFilterNotifText", "Keeping you safe");
        String newTitle = (title == null || title.trim().isEmpty()) ? "LockGuard filter" : title.trim();
        String newText = (text == null || text.trim().isEmpty()) ? "Keeping you safe" : text.trim();
        if (newTitle.equals(curTitle) && newText.equals(curText)) return;
        prefs.edit().putString("dnsFilterNotifTitle", newTitle).putString("dnsFilterNotifText", newText).apply();
        // Only refreshes a running filter: starting the service here would switch the VPN on when it is meant to be off.
        if (!DnsFilterVpnService.filterRunning) return;
        try {
            c.startForegroundService(new Intent(c, DnsFilterVpnService.class));
        } catch (Exception ignored) {
            // Only fails if the filter isn't currently running -- nothing to refresh then, the new
            // text applies the next time it starts.
        }
    }

    /**
     * Whether DnsFilterVpnService is running is derived purely from whether the dashboard's
     * hostname list is non-empty -- no separate on/off flag, same idea as WholeAppBlocklist. Turning
     * it on also makes it always-on (so the person can't just disconnect it from Settings) and
     * relies on the existing "Block changing VPN" / "Block changing Private DNS" restrictions,
     * already offered elsewhere, to close the two ordinary ways around it -- those are a deliberate
     * admin choice on the Restrictions screen, not forced on here.
     */
    private static void applyDnsFilter(Context c, DevicePolicyManager dpm, ComponentName admin, JSONArray hostnames, boolean categoryFilterOn) {
        Set<String> had = DnsBlocklist.list(c);
        if (ownLists(c) && DnsBlocklist.rev(c) == 0 && !had.isEmpty()) {
            // Same migration-safety reasoning as WholeAppBlocklist's own: a list already set up
            // locally (this app's own Administrator panel) before the dashboard even offered this
            // field shouldn't be silently wiped by the dashboard's still-empty default on the very
            // first sync after updating.
            DnsBlocklist.seed(c);
        } else {
            DnsBlocklist.set(c, DnsBlocklist.sanitize(hostnames));
        }
        Set<String> want = DnsBlocklist.list(c);
        boolean listChanged = !had.equals(want);
        // Runs when there is a custom block list OR a browser filter level is on (the level needs this same filter).
        boolean wanted = !want.isEmpty() || categoryFilterOn;
        boolean applied = Agent.prefs(c).getBoolean("dnsFilterApplied", false);
        try {
            if (wanted && !applied) {
                c.startForegroundService(new Intent(c, DnsFilterVpnService.class));
                dpm.setAlwaysOnVpnPackage(admin, c.getPackageName(), false);
                Agent.addEvent(c, "restriction", "DNS/TLS filter turned on (" + want.size() + " host(s) blocked" + (categoryFilterOn ? ", plus the browser category filter" : "") + ") -- see Traffic Log");
            } else if (!wanted && applied) {
                dpm.setAlwaysOnVpnPackage(admin, null, false);
                c.stopService(new Intent(c, DnsFilterVpnService.class));
                Agent.addEvent(c, "restriction", "DNS/TLS filter turned off");
            } else if (wanted && listChanged) {
                // Already running: no restart needed, the service reads DnsBlocklist (just updated
                // above) fresh on every lookup, so the new list takes effect on the very next DNS
                // query or TLS handshake. But a content-only change here used to log nothing at
                // all, which looked exactly like the edit never arrived -- same silent-failure
                // shape as the Browser config push once had, same fix: say so, every time it
                // actually changes.
                Agent.addEvent(c, "restriction", "DNS/TLS filter list updated (" + want.size() + " host(s) blocked)");
            }
            Agent.prefs(c).edit().putBoolean("dnsFilterApplied", wanted).apply();
            errorCleared(c, "dnsfilter");
            applyFilterLockdown(c, dpm, admin, wanted);
        } catch (Exception e) {
            errorOnce(c, "dnsfilter", "Could not change the DNS filter: " + e.getMessage());
        }
    }

    /** DnsAllowlist has no on/off switch of its own to flip (DnsFilterVpnService already reads it
     * live, same as DnsBlocklist) -- just the list itself, adopted the same migration-safe way. */
    private static void applyDnsAllowlist(Context c, JSONArray hostnames) {
        Set<String> had = DnsAllowlist.list(c);
        if (ownLists(c) && DnsAllowlist.rev(c) == 0 && !had.isEmpty()) {
            DnsAllowlist.seed(c);
        } else {
            DnsAllowlist.set(c, DnsAllowlist.sanitize(hostnames));
        }
    }

    /** Same on/off switch as the phone's own Add-ons screen (BrowserAddon.setEnabled()), just
     * reachable from the dashboard too -- a no-op when the policy's value already matches what's
     * on the phone, so a local toggle between syncs isn't stomped back and forth needlessly. */
    private static void applyYoutubeAddon(Context c, boolean wanted) {
        try {
            if (YoutubeAddon.isEnabled(c) == wanted) return;
            YoutubeAddon.setEnabled(c, wanted);
            Agent.addEvent(c, "restriction", wanted ? "YouTube add-on turned on" : "YouTube add-on turned off");
        } catch (Exception e) {
            errorOnce(c, "youtubeaddon", "Could not change the YouTube add-on: " + e.getMessage());
        }
    }

    private static void applyYoutubeMusicAddon(Context c, boolean wanted) {
        try {
            if (YoutubeMusicAddon.isEnabled(c) == wanted) return;
            YoutubeMusicAddon.setEnabled(c, wanted);
            Agent.addEvent(c, "restriction", wanted ? "YouTube Music add-on turned on" : "YouTube Music add-on turned off");
        } catch (Exception e) {
            errorOnce(c, "youtubemusicaddon", "Could not change the YouTube Music add-on: " + e.getMessage());
        }
    }

    private static void applyBrowserAddon(Context c, boolean wanted) {
        try {
            if (BrowserAddon.isEnabled(c) == wanted) return;
            BrowserAddon.setEnabled(c, wanted);
            Agent.addEvent(c, "restriction", wanted ? "Browser add-on turned on" : "Browser add-on turned off");
        } catch (Exception e) {
            errorOnce(c, "browseraddon", "Could not change the Browser add-on: " + e.getMessage());
        }
    }

    /** Adds days to a MonthDay via a leap year (so Feb 29 is always a valid intermediate date). */
    private static java.time.MonthDay addDays(java.time.MonthDay md, int days) {
        return java.time.MonthDay.from(java.time.LocalDate.of(2024, md.getMonthValue(), md.getDayOfMonth()).plusDays(days));
    }

    /**
     * Factory Reset Protection for the organisation: after a reset from recovery mode, only these Google
     * accounts can set the phone up again. No account has to be signed in on the phone itself (Android 11+).
     */
    private static void applyFrp(Context c, DevicePolicyManager dpm, ComponentName admin, JSONArray accounts) {
        if (Build.VERSION.SDK_INT < 30) return;
        List<String> ids = strings(accounts);
        String wanted = String.join(",", ids);
        if (wanted.equals(Agent.prefs(c).getString("frpApplied", ""))) return;
        try {
            if (ids.isEmpty()) {
                dpm.setFactoryResetProtectionPolicy(admin, null);
                Agent.addEvent(c, "restriction", "Factory Reset Protection removed");
            } else {
                FactoryResetProtectionPolicy p = new FactoryResetProtectionPolicy.Builder()
                        .setFactoryResetProtectionAccounts(ids)
                        .setFactoryResetProtectionEnabled(true)
                        .build();
                dpm.setFactoryResetProtectionPolicy(admin, p);
                Agent.addEvent(c, "restriction", "Factory Reset Protection set for " + ids.size() + " Google account(s)");
            }
            Agent.prefs(c).edit().putString("frpApplied", wanted).apply();
            errorCleared(c, "frp");
        } catch (Exception e) {
            errorOnce(c, "frp", "Could not set Factory Reset Protection: " + e.getMessage());
        }
    }

    /**
     * Pushes the site allowlist to the separate Browser app through Android's managed-configuration
     * channel. Works whether or not that app is installed yet; it reads these when it starts.
     */
    private static void pushBrowserConfig(Context c, DevicePolicyManager dpm, ComponentName admin, JSONObject policy) {
        try {
            JSONArray sites = policy.optJSONArray("sites");
            String json = sites == null ? "[]" : sites.toString();
            // "Browse freely for a while" (a redeemed one-time code): Browser bypasses the allowlist
            // until this time, reporting every new site it lands on for approval afterward.
            long browseUntil = Agent.prefs(c).getLong("browseUntil", 0);
            // Category filter level (off / moderate / strict) and where the Browser downloads its lists.
            String filterTier = policy.optString("browserFilter", "off");
            // The separate Browser app does not know the "Open: close only what I choose" level: it gets its own "open" mode (the whole web,
            // with its built-in adult-site block and SafeSearch still on), instead of falling back to "approved sites only".
            if ("custom".equals(filterTier)) filterTier = "open";
            String filterBase = policy.optString("browserFilterBase", "");
            String youtubeMode = policy.optString("youtubeMode", "channels");
            JSONObject askRules = policy.optJSONObject("askOff");
            JSONArray askSites = askRules == null ? null : askRules.optJSONArray("sites");
            StringBuilder askKinds = new StringBuilder();
            for (int i = 0; askSites != null && i < askSites.length(); i++) askKinds.append(i == 0 ? "" : ",").append(askSites.optString(i));
            String askOff = AskRules.any(c) && UserActivity.menuOn(c, "site") ? askKinds.toString() : "-";
            JSONArray kindsArr = policy.optJSONArray("youtubeKinds");
            String youtubeKinds = kindsArr == null ? "" : kindsArr.toString(); // kinds of YouTube videos that do not play
            boolean blockImages = policy.optBoolean("blockImages", false);
            boolean blockImageSearch = policy.optBoolean("blockImageSearch", false);
            String pictureGuard = policy.optString("pictureGuard", "off");
            String browserLook = policy.optString("browserLook", "classic");
            String skinWho = policy.optString("skinWho", "all");
            // What was chosen for single sites (host -> "off" = show as they are, "nudity", "skin"): the Browser's own checks look here before the general setting.
            String pictureSiteModes = siteModes(policy, "pictureShowSites", "pictureNudityFilterSites", "pictureFilterSites");
            String videoSiteModes = siteModes(policy, "videoAllow", "videoNudityFilterSites", "videoFilterSites");
            JSONArray acArr = policy.optJSONArray("adsCoveredSites");
            String[] adsCovered = new String[acArr == null ? 0 : acArr.length()];
            for (int i = 0; i < adsCovered.length; i++) adsCovered[i] = acArr.optString(i);
            boolean adsAutoCover = policy.optBoolean("adsAutoCover", true);
            boolean blockAdsB = Protection.adsOn(policy); // off while "turn ad blocking off for a while" runs
            JSONArray npArr = policy.optJSONArray("noPictureSites");
            String[] noPictureSites = new String[npArr == null ? 0 : npArr.length()];
            for (int i = 0; i < noPictureSites.length; i++) noPictureSites[i] = npArr.optString(i);
            JSONArray wordsArr = policy.optJSONArray("blockedWords");
            String[] words = new String[wordsArr == null ? 0 : wordsArr.length()];
            for (int i = 0; i < words.length; i++) words[i] = wordsArr.optString(i);
            // The daily time allowance per site, and until when it is lifted (extra time, or every restriction off): the Browser counts and enforces it.
            JSONObject stForBrowser = policy.optJSONObject("screenTime");
            JSONObject siteLimitsNow = stForBrowser == null ? null : stForBrowser.optJSONObject("siteLimits");
            String siteLimitsStr = siteLimitsNow == null ? "" : siteLimitsNow.toString();
            long siteFreeUntil = Math.max(Agent.prefs(c).getLong("timeFreeUntil", 0), Agent.prefs(c).getLong("restrictionsOffUntil", 0));
            // Website hours (lifted while every restriction is off) and how strict the picture check is in our Browser.
            JSONArray schedArr = policy.optJSONArray("siteSchedules");
            String siteSchedulesStr = schedArr == null || schedArr.length() == 0 || EmergencyUnlock.isActive(c) ? "" : schedArr.toString();
            String browserPictureLevel = PictureLevel.levelFor(policy, PictureLevel.OUR_BROWSER);
            String cacheKey = "bundle5|" + askOff + "|" + youtubeKinds + "|" + policy.optString("pictureRemove", "nudity") + "|" + policy.optBoolean("pictureChipOff") + "|" + policy.optBoolean("coverWhole") + "|" + siteSchedulesStr + "|" + browserPictureLevel + "|" + siteLimitsStr + "|" + siteFreeUntil + "|" + json + "|" + browseUntil + "|" + filterTier + "|" + filterBase + "|" + youtubeMode + "|" + blockImages + "|" + Arrays.toString(words) + "|" + blockImageSearch + "|" + pictureGuard + "|" + browserLook + "|" + Arrays.toString(noPictureSites) + "|" + skinWho + "|" + pictureSiteModes + "|" + videoSiteModes + "|" + Arrays.toString(adsCovered) + "|" + adsAutoCover + "|" + blockAdsB + "|" + policy.optBoolean("youtubeSearch", true) + "|" + policy.optString("youtubeSearchPictures", "hide") + "|" + policy.optBoolean("youtubeSignIn", false) + "|" + policy.optBoolean("downloads", true);
            // Only skip when the Browser really holds these rules now: it loses them when it is removed and
            // installed again, and then it would look "not connected" (the connect screen) until a rule changed.
            Bundle held = null;
            try {
                held = dpm.getApplicationRestrictions(admin, c.getPackageName());
            } catch (Exception ignored) {
            }
            boolean holdsRules = held != null && held.containsKey("sites");
            if (holdsRules && cacheKey.equals(Agent.prefs(c).getString("browserConfigApplied", null))) return;
            Bundle b = new Bundle();
            b.putString("sites", json);
            // Numbers go in as text: Android's policy file cannot hold a long in an application-restrictions bundle (Samsung's One UI on Android 16 throws
            // "ClassCastException: Long cannot be cast to String[]" while saving it, and from then on EVERY policy change fails, PIN control included).
            b.putString("browseUntil", Long.toString(browseUntil));
            b.putString("siteLimits", siteLimitsStr);
            b.putString("siteSchedules", siteSchedulesStr);
            b.putString("pictureLevel", browserPictureLevel);
            b.putString("siteFreeUntil", Long.toString(siteFreeUntil));
            b.putString("filterTier", filterTier);
            b.putString("filterBase", filterBase);
            b.putString("youtubeMode", youtubeMode);
            b.putString("youtubeKinds", youtubeKinds);
            b.putString("askOff", askOff); // what can't be asked for: "-" nothing can, or the kinds of websites
            b.putBoolean("blockImages", blockImages);
            b.putStringArray("blockedWords", words);
            b.putBoolean("blockImageSearch", blockImageSearch);
            b.putString("pictureGuard", pictureGuard);
            b.putString("browserLook", browserLook);
            b.putStringArray("noPictureSites", noPictureSites);
            b.putString("skinWho", skinWho);
            b.putString("pictureRemove", policy.optString("pictureRemove", "nudity"));
        b.putBoolean("pictureChipOff", policy.optBoolean("pictureChipOff"));
        b.putBoolean("coverWhole", policy.optBoolean("coverWhole"));
            b.putString("pictureSiteModes", pictureSiteModes);
            b.putString("videoSiteModes", videoSiteModes);
            b.putStringArray("adsCoveredSites", adsCovered);
            b.putBoolean("adsAutoCover", adsAutoCover);
            b.putBoolean("blockAds", blockAdsB);
            b.putBoolean("youtubeSearch", policy.optBoolean("youtubeSearch", true));
            b.putString("youtubeSearchPictures", policy.optString("youtubeSearchPictures", "hide"));
            b.putBoolean("youtubeSignIn", policy.optBoolean("youtubeSignIn", false));
            b.putBoolean("downloads", policy.optBoolean("downloads", true));
            // The Browser is part of this app now (its rules are read back from this app's own settings); a
            // leftover separate Browser app, if any, gets them too until it is removed (removeOldBrowserApp).
            dpm.setApplicationRestrictions(admin, c.getPackageName(), b);
            dpm.setApplicationRestrictions(admin, "com.familymdm.browser", b);
            Agent.prefs(c).edit().putString("browserConfigApplied", cacheKey).apply();
            errorCleared(c, "browserConfig");
        } catch (Exception e) {
            // Silent before: a persistent failure here looked exactly like nothing happening at
            // all, from the phone opening the Browser app straight to its own "connect me"
            // screen as if this agent didn't exist -- same shape of bug as the stuck Block above.
            Log.w(TAG, "browser config push failed: " + e);
            errorOnce(c, "browserConfig", "Could not hand the site list to the Browser app: " + e.getMessage());
        }
    }

    // Chrome and its test channels all read the same settings.
    private static final String[] CHROMES = {"com.android.chrome", "com.chrome.beta", "com.chrome.dev", "com.chrome.canary"};

    /**
     * Locks Chrome's own settings, the documented way Chrome takes them from a managing app
     * ("managed configurations"); open chrome://policy on the phone to see what it received.
     * Built from the dashboard's Chrome switches plus the phone-wide settings that Chrome can also
     * enforce itself (SafeSearch, YouTube Restricted Mode, pictures). A setting a Chrome version
     * does not know is simply ignored by it.
     */
    private static void pushChromeConfig(Context c, DevicePolicyManager dpm, ComponentName admin, JSONObject policy) {
        try {
            Bundle b = new Bundle();
            // "All restrictions off": Chrome's managed config (SafeSearch, YouTube Restrict, image blocking...) is built
            // straight from the dashboard's policy below, not touched by the early return in apply() -- push an empty
            // bundle instead so Chrome drops every one of those settings too.
            JSONObject cp = EmergencyUnlock.isActive(c) ? null : policy.optJSONObject("chromePolicy");
            if (EmergencyUnlock.isActive(c)) policy = new JSONObject();
            if (cp != null && cp.optBoolean("noIncognito", false)) b.putInt("IncognitoModeAvailability", 1); // 1 = incognito off
            if (cp != null && cp.optBoolean("adultFilter", false)) b.putInt("SafeSitesFilterBehavior", 1); // 1 = Google's adult-site filter on
            if (cp != null && cp.optBoolean("noSignin", false)) b.putInt("BrowserSignin", 0); // 0 = no signing in to Chrome
            if (policy.optBoolean("safeSearch", false)) b.putBoolean("ForceGoogleSafeSearch", true);
            String yt = policy.optString("youtubeDns", "off");
            // Chrome's own secure DNS would look the safe addresses up elsewhere and skip the redirect to the safe servers.
            if (policy.optBoolean("safeSearch", false) || "moderate".equals(yt) || "strict".equals(yt) || !"off".equals(policy.optString("browserFilter", "off"))) b.putString("DnsOverHttpsMode", "off");
            if ("moderate".equals(yt)) b.putInt("ForceYouTubeRestrict", 1);
            if ("strict".equals(yt)) b.putInt("ForceYouTubeRestrict", 2);
            if (policy.optBoolean("blockImages", false)) {
                b.putInt("DefaultImagesSetting", 2); // 2 = do not show pictures
                JSONArray ia = policy.optJSONArray("imagesAllow");
                if (ia != null && ia.length() > 0) {
                    String[] allow = new String[ia.length()];
                    for (int i = 0; i < allow.length; i++) allow[i] = ia.optString(i);
                    b.putStringArray("ImagesAllowedForUrls", allow);
                }
            }
            String key = new java.util.TreeSet<>(b.keySet()).toString() + "|" + bundleValues(b);
            if (key.equals(Agent.prefs(c).getString("chromeConfigApplied", "[]|"))) return;
            for (String pkg : CHROMES) dpm.setApplicationRestrictions(admin, pkg, b); // works whether or not that Chrome is installed
            Agent.prefs(c).edit().putString("chromeConfigApplied", key).apply();
            Agent.addEvent(c, "restriction", b.isEmpty() ? "Chrome settings no longer locked" : "Chrome settings locked: " + new java.util.TreeSet<>(b.keySet()));
            errorCleared(c, "chromeConfig");
        } catch (Exception e) {
            errorOnce(c, "chromeConfig", "Could not lock Chrome's settings: " + e.getMessage());
        }
    }

    private static String bundleValues(Bundle b) {
        StringBuilder sb = new StringBuilder();
        for (String k : new java.util.TreeSet<>(b.keySet())) {
            Object v = b.get(k);
            sb.append(k).append('=').append(v instanceof String[] ? Arrays.toString((String[]) v) : String.valueOf(v)).append(';');
        }
        return sb.toString();
    }

    /** "Browse freely for a while": redeemed on the agent's main screen, applies right away. */
    static void startBrowseWindow(Context c, int minutes) {
        long until = System.currentTimeMillis() + minutes * 60_000L;
        Agent.prefs(c).edit().putLong("browseUntil", until).apply();
        Agent.addEvent(c, "restriction", "Browser can open any site for " + minutes + " minutes; new sites visited will need your approval");
        applyStored(c);
    }

    /**
     * What an install or uninstall by the agent itself needs lifted for its few minutes. "Unknown sources" stays blocked:
     * Android lets the device owner install without it, so an app sent from the dashboard never opens the door for the
     * child too. Only "block all installs" (which stops the device owner as well) is lifted for an install, and the
     * uninstall restrictions for an uninstall. If Android on some phone did refuse the agent's own install while unknown
     * sources was blocked (InstallReceiver notes it once), that phone goes back to lifting everything, as before.
     */
    static Set<String> liftedForWindow(Context c) {
        Set<String> out = new HashSet<>();
        String kind = Agent.prefs(c).getString("installWindowKind", "install");
        boolean timed = System.currentTimeMillis() < Agent.prefs(c).getLong("installWindowUntil", 0);
        if (StoreAccess.open(c) || (timed && "install".equals(kind))) out.add("no_install_apps");
        if (timed && "uninstall".equals(kind)) {
            out.add("no_uninstall_apps");
            out.add("no_control_apps");
        }
        if (timed && Agent.prefs(c).getBoolean("installLiftAll", false)) out.addAll(INSTALL_RELATED);
        // An app allowed to update itself has just started its own install (SelfUpdates): "unknown sources" is lifted for a
        // few minutes so Android lets it through.
        if (System.currentTimeMillis() < Agent.prefs(c).getLong("selfUpdateWindowUntil", 0)) out.add("no_install_unknown_sources");
        return out;
    }

    /** Stops the agent itself from being uninstalled or force-stopped from Settings. */
    private static void protectSelf(Context c, DevicePolicyManager dpm, ComponentName admin) {
        try {
            dpm.setUninstallBlocked(admin, c.getPackageName(), true);
            BatteryAllow.exemptAsOwner(c, dpm); // no question asked, where Android allows it
            if (Build.VERSION.SDK_INT >= 30) {
                List<String> pkgs = new ArrayList<>();
                pkgs.add(c.getPackageName());
                dpm.setUserControlDisabledPackages(admin, pkgs);
            }
        } catch (Exception e) {
            Log.w(TAG, "protectSelf failed: " + e);
        }
    }

    /** Undo everything this agent changed, then give up device-owner status. */
    static void release(Context c) {
        AssistKey.release(c); // the assistant button is Google's again
        SelfSetup.released = true;
        SelfSetup.stopWatching(c);
        DevicePolicyManager dpm = Agent.dpm(c);
        if (dpm.isDeviceOwnerApp(c.getPackageName())) {
            releaseManagedState(c, dpm, Agent.admin(c));
        }
        Agent.prefs(c).edit().clear().apply();
        Dash.clear(c);
        if (dpm.isDeviceOwnerApp(c.getPackageName())) {
            dpm.clearDeviceOwnerApp(c.getPackageName());
        }
    }

    /** Hands device-owner status to another admin app already active on this phone (AdminActivity's
     * "Transfer device owner" button), instead of giving it up outright. Clears this app's own
     * self-protection and policy state first -- otherwise its uninstall-block, disabled-controls
     * flag, kiosk lock, VPN registration and restrictions would all migrate to the new owner as
     * orphaned state nobody here is managing anymore -- then transfers, which is the one part only
     * the current device owner can do. */
    static void transferOwnershipTo(Context c, ComponentName target) throws Exception {
        DevicePolicyManager dpm = Agent.dpm(c);
        ComponentName admin = Agent.admin(c);
        if (dpm.isDeviceOwnerApp(c.getPackageName())) {
            releaseManagedState(c, dpm, admin);
        }
        dpm.transferOwnership(admin, target, null);
        Agent.prefs(c).edit().clear().apply();
    }

    /** The policy-cleanup half of release() -- everything except actually giving up device-owner
     * status, which release() and transferOwnershipTo() each finish differently. */
    private static void releaseManagedState(Context c, DevicePolicyManager dpm, ComponentName admin) {
        releaseManagedState(c, dpm, admin, false);
    }

    private static void releaseManagedState(Context c, DevicePolicyManager dpm, ComponentName admin, boolean keepSelfProtection) {
        ManagedPhone.release(c, dpm, admin, keepSelfProtection);
        TlsInspection.release(c, dpm, admin); // first: stop pointing browsers at the proxy and remove its certificate
        Kiosk.clear(c);
        Kiosk.syncPreferredActivities(c, false, false);
        for (String pkg : Agent.getSet(c, "hidden")) {
            try {
                dpm.setApplicationHidden(admin, pkg, false);
            } catch (Exception ignored) {
            }
        }
        // Whole-app blocks (WholeAppBlocklist) keep their own hidden-package list and are otherwise never
        // touched here: without this they stayed hidden right through "all restrictions off".
        for (String pkg : WholeAppBlocklist.list(c)) {
            try {
                dpm.setApplicationHidden(admin, pkg, false);
            } catch (Exception ignored) {
            }
        }
        for (String r : Agent.getSet(c, "restrictions")) {
            try {
                dpm.clearUserRestriction(admin, r);
            } catch (Exception ignored) {
            }
        }
        // Apps frozen by holdSuspended (locked apps, schedule/time-limit locks, the store) were suspended directly through
        // Android, not through a restriction: clearing restrictions above does nothing for them, so wake them up here too.
        Set<String> held = Agent.getSet(c, "heldSuspend");
        if (!held.isEmpty()) {
            try {
                dpm.setPackagesSuspended(admin, held.toArray(new String[0]), false);
            } catch (Exception ignored) {
            }
            Agent.putSet(c, "heldSuspend", new HashSet<>());
        }
        if (Agent.prefs(c).getBoolean("dnsFilterApplied", false)) {
            try {
                dpm.setAlwaysOnVpnPackage(admin, null, false);
            } catch (Exception ignored) {
            }
            c.stopService(new Intent(c, DnsFilterVpnService.class));
            // The filter is no longer running: forget that it was applied, or the next apply thinks it still is and never starts it again.
            Agent.prefs(c).edit().putBoolean("dnsFilterApplied", false).putString("filterLockdownKey", "").apply();
        }
        if (keepSelfProtection) return;
        sweep(c, dpm, admin);
        try {
            dpm.setUninstallBlocked(admin, c.getPackageName(), false);
            if (Build.VERSION.SDK_INT >= 30) {
                dpm.setUserControlDisabledPackages(admin, new ArrayList<String>());
            }
        } catch (Exception ignored) {
        }
    }

    private interface Step {
        void run() throws Exception;
    }

    private static void step(String what, Step s) {
        try {
            s.run();
        } catch (Throwable t) {
            Log.w(TAG, "letting go, " + what + ": " + t);
        }
    }

    /**
     * Letting the phone go for good: asks Android itself what is still set, instead of trusting LockGuard's own lists, and takes back everything it can
     * set. Each step on its own, so one that this phone does not know never stops the rest. The next manager app, ours or not, finds a clean phone.
     */
    private static void sweep(Context c, DevicePolicyManager dpm, ComponentName admin) {
        PackageManager pm = c.getPackageManager();
        step("restrictions", () -> {
            for (String r : dpm.getUserRestrictions(admin).keySet()) step(r, () -> dpm.clearUserRestriction(admin, r));
        });
        step("apps", () -> {
            for (android.content.pm.PackageInfo p : pm.getInstalledPackages(PackageManager.MATCH_UNINSTALLED_PACKAGES)) {
                final String pkg = p.packageName;
                step(pkg, () -> {
                    if (dpm.isApplicationHidden(admin, pkg)) dpm.setApplicationHidden(admin, pkg, false);
                });
                step(pkg, () -> {
                    if (dpm.isPackageSuspended(admin, pkg)) dpm.setPackagesSuspended(admin, new String[] {pkg}, false);
                });
            }
        });
        step("filter", () -> dpm.setAlwaysOnVpnPackage(admin, null, false));
        step("filter service", () -> c.stopService(new Intent(c, DnsFilterVpnService.class)));
        step("proxy", () -> dpm.setRecommendedGlobalProxy(admin, null));
        step("lock screen", () -> dpm.setKeyguardDisabledFeatures(admin, DevicePolicyManager.KEYGUARD_DISABLE_FEATURES_NONE));
        step("lock screen words", () -> dpm.setDeviceOwnerLockScreenInfo(admin, null));
        step("PIN control", () -> dpm.clearResetPasswordToken(admin));
        step("system updates", () -> dpm.setSystemUpdatePolicy(admin, null));
        step("accessibility", () -> dpm.setPermittedAccessibilityServices(admin, null));
        step("clock", () -> dpm.setAutoTimeRequired(admin, false));
        if (Build.VERSION.SDK_INT >= 30) step("reset protection", () -> dpm.setFactoryResetProtectionPolicy(admin, null));
        for (String pkg : CHROMES) step(pkg, () -> dpm.setApplicationRestrictions(admin, pkg, new Bundle()));
        step("browser", () -> dpm.setApplicationRestrictions(admin, "com.familymdm.browser", new Bundle()));
    }

    private static List<String> strings(JSONArray arr) {
        List<String> out = new ArrayList<>();
        if (arr == null) return out;
        for (int i = 0; i < arr.length(); i++) {
            String s = arr.optString(i, null);
            if (s != null && !s.isEmpty()) out.add(s);
        }
        return out;
    }
}
