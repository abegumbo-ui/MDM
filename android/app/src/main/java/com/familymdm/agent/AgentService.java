package com.familymdm.agent;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.app.PendingIntent;
import android.app.admin.DevicePolicyManager;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;

/** Foreground service: checks in with the dashboard, applies policy, runs commands. */
public class AgentService extends Service {
    private static final String TAG = "MdmAgent";
    private static volatile AgentService instance;

    /** True while the check-in service is up (FilterGuard starts it again when it is not). */
    static boolean isRunning() {
        return instance != null;
    }
    private volatile boolean running;
    private volatile boolean ranCommands;
    private Thread thread;
    private BroadcastReceiver packageReceiver;

    /** How a check-in goes: to the dashboard, to the built-in server (a phone with no dashboard), or to the built-in server
     *  only to apply changes made offline on a phone that has a dashboard (nothing reported is used up then). */
    private static final int REMOTE = 0, LOCAL = 1, LIGHT = 2;
    private volatile boolean localApplyWanted;

    /** The Administrator screen changed something with no internet (or no dashboard): apply it on the phone now. */
    static void requestLocalApply() {
        AgentService s = instance;
        if (s == null) return;
        s.localApplyWanted = true;
        s.wake();
    }

    /** Ask the running service to check in right now (used by the on-phone admin panel). */
    static void requestSync() {
        AgentService s = instance;
        if (s != null) s.wake();
    }

    /** The wait between two check-ins. */
    private final Object pause = new Object();
    private boolean wakeWanted;

    /**
     * Ends the wait. A check-in that is running right now is left to finish and the next one follows at once: cutting it off (this used to
     * interrupt the thread) threw its answer away, counted as "the Raspberry Pi does not answer" and sent the phone to the backup, with its older
     * settings, for a minute.
     */
    private void wake() {
        synchronized (pause) {
            wakeWanted = true;
            pause.notifyAll();
        }
    }

    private void rest(long ms) throws InterruptedException {
        synchronized (pause) {
            long end = android.os.SystemClock.elapsedRealtime() + ms;
            for (long left = ms; !wakeWanted && running && left > 0; left = end - android.os.SystemClock.elapsedRealtime()) pause.wait(left);
            wakeWanted = false;
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        startForeground(1, notification());
        AutoShots.start(this); // automatic screenshots and live view (both off until switched on from the dashboard)
        instance = this;
        int build = Updater.currentBuild(this);
        int before = Agent.prefs(this).getInt("knownBuild", 0);
        if (before != 0 && before != build) Agent.addEvent(this, "update", "Agent updated: build " + before + " to build " + build);
        Agent.prefs(this).edit().putInt("knownBuild", build).apply();
        if (packageReceiver == null) registerPackageReceiver();
        AppOrigin.start(this, before != 0); // apps that did not come from an app store
        AppBlocklist.start(this);
        ScreenTime.start(this);
        Downloads.goOn(this); // a video that was being downloaded when this app was updated
        SelfSetup.watch(this); // the accessibility switch cannot be left off
        SelfSetup.connectSoon(this); // and on has to mean connected, also after an update
        FilterGuard.start(this); // the website filter cannot stay down (it did after an update, on the S25)
        if (thread == null || !thread.isAlive()) {
            running = true;
            thread = new Thread(this::loop, "mdm-agent");
            thread.start();
            Kiosk.ensureHome(this); // after a reboot or restart, bring the home screen back
        }
        startWaker();
        return START_STICKY;
    }

    // ---- instant wake-up (Raspberry Pi): see Api.waitForWake ----
    private Thread waker;
    private volatile long lastSleepSeconds = 300;

    /**
     * While the phone is on its slow timer and talks to the Raspberry Pi, one request is kept waiting there. The Pi answers it the moment a
     * dashboard is opened or something is queued, and the phone checks in at once. Quiet when the phone already checks in every few seconds,
     * when it is using the backup, and against Cloudflare (which says it does not do this).
     */
    private void startWaker() {
        if (waker != null && waker.isAlive()) return;
        waker = new Thread(() -> {
            String unsupportedFor = null;
            while (running) {
                try {
                    String origin = Api.primaryOrigin();
                    String token = Agent.prefs(this).getString("token", null);
                    boolean idle = origin == null || token == null || origin.equals(unsupportedFor) || Api.onBackup
                            || Agent.syncPaused(this) || Agent.standalone(this) || lastSleepSeconds < 30;
                    if (idle) {
                        Thread.sleep(10000);
                        continue;
                    }
                    JSONObject r = Api.waitForWake(origin, token);
                    if (r.optBoolean("unsupported")) {
                        unsupportedFor = origin;
                    } else if (r.optBoolean("wake")) {
                        WebPush.take(this);
                        requestSync();
                        Thread.sleep(3000);
                    }
                } catch (InterruptedException e) {
                    return;
                } catch (Exception e) {
                    try {
                        Thread.sleep(30000);
                    } catch (InterruptedException ie) {
                        return;
                    }
                }
            }
        }, "mdm-waker");
        waker.setDaemon(true);
        waker.start();
    }

    @Override
    public void onDestroy() {
        running = false;
        if (instance == this) instance = null;
        AppBlocklist.stop(this);
        SelfSetup.stopWatching(this);
        if (packageReceiver != null) {
            try {
                unregisterReceiver(packageReceiver);
            } catch (Exception ignored) {
            }
            packageReceiver = null;
        }
        if (thread != null) thread.interrupt();
        if (waker != null) waker.interrupt();
        super.onDestroy();
    }

    /**
     * Ways around LockGuard that can't be used on this phone right now, whoever sees to it: our own locks, or Android itself (a phone run by an app has no
     * work profile, app copies or private space; many phones have only one user). Named as the dashboard names them.
     */
    private JSONArray shut() {
        JSONArray out = new JSONArray();
        try {
            android.os.UserManager um = getSystemService(android.os.UserManager.class);
            String[][] all = {{"factoryResetDisabled", "no_factory_reset"}, {"safeBootDisabled", "no_safe_boot"}, {"debuggingDisabled", "no_debugging_features"}, {"vpnConfigDisabled", "no_config_vpn"},
                    {"installUnknownSourcesDisabled", "no_install_unknown_sources"}, {"addUserDisabled", "no_add_user"}, {"networkResetDisabled", "no_network_reset"}, {"oemUnlockDisabled", "no_oem_unlock"},
                    {"privateDnsDisabled", "disallow_config_private_dns"}, {"dateTimeDisabled", "no_config_date_time"}, {"addManagedProfileDisabled", "no_add_managed_profile"},
                    {"addCloneProfileDisabled", "no_add_clone_profile"}, {"addPrivateProfileDisabled", "no_add_private_profile"}};
            for (String[] x : all) if (um.hasUserRestriction(x[1]) || "addUserDisabled".equals(x[0]) && !android.os.UserManager.supportsMultipleUsers()) out.put(x[0]);
        } catch (Exception ignored) {
        }
        return out;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    /** Reacts within seconds when an app is installed or removed, so new apps can be held for approval quickly. */
    private void registerPackageReceiver() {
        packageReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (intent.getData() == null) return;
                String pkg = intent.getData().getSchemeSpecificPart();
                if (Intent.ACTION_PACKAGE_ADDED.equals(intent.getAction())) { // new, updated, or shown again: judged afresh
                    BrowserCategoryFilter.appsChanged();
                    BrowserCheck.changed(context, pkg);
                    AppTells.changed(pkg);
                    AppOrigin.changed(context, pkg);
                } else if (!intent.getBooleanExtra(Intent.EXTRA_REPLACING, false)) AppOrigin.changed(context, pkg);
                if (intent.getBooleanExtra(Intent.EXTRA_REPLACING, false)) return;
                Long touched = Agent.TOUCHED.get(pkg);
                if (touched != null && System.currentTimeMillis() - touched < 20000) return; // our own hide/show
                boolean added = Intent.ACTION_PACKAGE_ADDED.equals(intent.getAction());
                // The Browser app just arrived: hand it the rules right away (it shows "connect" until it has them).
                if (added && "com.familymdm.browser".equals(pkg)) Agent.prefs(context).edit().remove("browserConfigApplied").apply();
                Agent.addEvent(context, "app", (added ? "App installed: " : "App removed: ") + pkg);
                if (added) context.getSystemService(NotificationManager.class).cancel(5998); // "...needs your parent's OK"
                if (added && !PolicyApplier.holdIfNew(context, pkg)) AppCheck.later(context, pkg);
                if (added) AppKinds.justCame(context, pkg);
                wake();
            }
        };
        IntentFilter f = new IntentFilter(Intent.ACTION_PACKAGE_ADDED);
        f.addAction(Intent.ACTION_PACKAGE_REMOVED);
        f.addDataScheme("package");
        registerReceiver(packageReceiver, f);
    }

    /** Channel ID "agent2", not "agent" -- Android ignores importance on a channel ID that
     * already exists (by design, so a user's own manual override is never silently clobbered),
     * so the "agent" channel from before this app ever set IMPORTANCE_MIN would otherwise stay
     * stuck at its original IMPORTANCE_LOW forever on an already-enrolled phone. A fresh ID is
     * the standard way around that -- the old "agent" channel is simply left unused. */
    private Notification notification() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        NoBadge.install(nm, "agent3", "LockGuard", NotificationManager.IMPORTANCE_MIN, "agent2");
        return new Notification.Builder(this, "agent3")
                .setContentTitle("LockGuard")
                .setContentText(noteText)
                .setContentIntent(MainActivity.explainIntent(this, "agent"))
                .setSmallIcon(R.drawable.ic_shield)
                .build();
    }

    private volatile String noteText = "Connected to your dashboard";

    /** While the internet is off for a time the notification says how long is left. Filtering paused or everything off: nothing, the child reads this too. */
    private void refreshNotification() {
        try {
            JSONObject p = new JSONObject(Agent.prefs(this).getString("policy", "{}"));
            String t = com.familymdm.agent.sitepolicy.TimerText.describe(System.currentTimeMillis(),
                    p.optLong("internetOffUntil", 0), 0, 0);
            if (t == null) t = "Connected to your dashboard";
            if (t.equals(noteText)) return;
            noteText = t;
            getSystemService(NotificationManager.class).notify(1, notification());
        } catch (Exception ignored) {
            // the notification is only a courtesy; never let it get in the way of a check-in
        }
    }

    private void loop() {
        while (running) {
            long sleepSeconds = 60;
            try {
                // Changes made on the Administrator screen while this phone (which has a dashboard) is offline: the built-in
                // server works out the rules at once (LocalServer); the changes go up to the dashboard at the next check-in.
                if (localApplyWanted && !Agent.standalone(this)) {
                    localApplyWanted = false;
                    try {
                        syncOnce(LIGHT);
                    } catch (Exception e) {
                        Log.w(TAG, "offline changes not applied: " + e);
                    }
                }
                sleepSeconds = Agent.syncPaused(this) ? 1800 : Agent.standalone(this) ? standaloneOnce() : syncOnce(REMOTE);
                if (ranCommands) sleepSeconds = 3; // report what a command did right away
                if (Agent.prefs(this).contains("unauthorizedSince")) Agent.prefs(this).edit().remove("unauthorizedSince").apply();
                // On the backup only because the Pi was away a moment (a restart): Cloudflare says "every 5 minutes", but the phone
                // tries the Pi again within a minute, so remote control, live view and quick changes are back soon.
                // Only the first 15 minutes: a Pi that is off for longer would otherwise eat Cloudflare's free daily limit.
                if (Api.onBackup && Api.primaryOrigin() != null && System.currentTimeMillis() - Api.backupSince < 15 * 60_000L) {
                    sleepSeconds = Math.min(sleepSeconds, 60);
                }
                refreshNotification();
            } catch (Api.HttpException e) {
                Log.w(TAG, "sync failed: " + e.getMessage());
                if (e.code == 401) {
                    // The dashboard says it doesn't know this phone (it was deleted there, or the server lost its data). The phone never lets
                    // itself go for that: every rule stays on and it keeps asking. Only a release, the parent code or a reconnect code ends it.
                    if (!Agent.prefs(this).contains("unauthorizedSince")) Agent.prefs(this).edit().putLong("unauthorizedSince", System.currentTimeMillis()).apply();
                    sleepSeconds = Math.max(sleepSeconds, 600); // try again every 10 minutes meanwhile
                } else Agent.prefs(this).edit().remove("unauthorizedSince").apply();
            } catch (Exception e) {
                Log.w(TAG, "sync failed: " + e);
            }
            try {
                PolicyApplier.applyStoredIfDue(this);
                SelfSetup.ensureUsageAccess(this); // every check-in: usage access cannot stay switched off
            } catch (Exception e) {
                Log.w(TAG, "stored policy failed: " + e);
            }
            try {
                Actions.ensureTimedLock(this);
            } catch (Exception e) {
                Log.w(TAG, "timed lock check failed: " + e);
            }
            try {
                DataLimits.check(this); // daily data per app (every few minutes)
            } catch (Exception e) {
                Log.w(TAG, "data limits: " + e);
            }
            try {
                // Wake up in time to close a Play Store window on the minute, not at the next check-in.
                int storeLeft = StoreAccess.minutesLeft(this);
                if (StoreAccess.open(this) && storeLeft >= 0) sleepSeconds = Math.min(sleepSeconds, storeLeft * 60L + 2);
                long offLeft = Agent.prefs(this).getLong("restrictionsOffUntil", 0) - System.currentTimeMillis();
                if (offLeft > 0) sleepSeconds = Math.min(sleepSeconds, offLeft / 1000 + 2); // wake right when "all off" ends, to put everything back
                WebPush.take(this);
                lastSleepSeconds = Math.max(3, sleepSeconds);
                rest(Math.max(3, sleepSeconds) * 1000L); // or until there is a reason to check in now
            } catch (InterruptedException e) {
                if (!running) return;
            }
        }
    }

    private JSONObject info() throws JSONException {
        JSONObject o = new JSONObject();
        o.put("manufacturer", Build.MANUFACTURER);
        o.put("model", Build.MODEL);
        o.put("android", Build.VERSION.RELEASE);
        o.put("sdk", Build.VERSION.SDK_INT);
        o.put("agent", "0.1.0");
        o.put("deviceOwner", Agent.isOwner(this));
        o.put("screenLock", Actions.hasScreenLock(this));
        Actions.prepareTokenQuietly(this);
        o.put("pinControl", Actions.pinControlActive(this));
        o.put("lockStrength", Actions.lockStrength(this));
        boolean lockByAgent = Agent.prefs(this).getBoolean("lockByAgent", false);
        if (lockByAgent && !Actions.lockStrength(this).equals(Agent.prefs(this).getString("lockByAgentStrength", ""))) {
            lockByAgent = false; // the lock was changed on the phone since the dashboard set it
            Agent.prefs(this).edit().putBoolean("lockByAgent", false).apply();
        }
        o.put("lockByAgent", lockByAgent);
        o.put("appLock", Agent.prefs(this).getBoolean("appLock", false));
        o.put("masterSet", Master.isSet(this));
        o.put("restrictions", new JSONArray(Agent.getSet(this, "restrictions")));
        o.put("hiddenCount", Agent.getSet(this, "hidden").size());
        o.put("versionCode", Updater.currentBuild(this));
        o.put("securityPatch", Build.VERSION.SECURITY_PATCH);
        o.put("bootloader", Telemetry.bootloader(this));
        o.put("frpSupported", Build.VERSION.SDK_INT >= 30);
        if (Build.VERSION.SDK_INT >= 30) {
            try {
                android.app.admin.FactoryResetProtectionPolicy frp =
                        Agent.dpm(this).getFactoryResetProtectionPolicy(Agent.admin(this));
                o.put("frpAccounts", frp == null ? 0 : frp.getFactoryResetProtectionAccounts().size());
                o.put("frpEnabled", frp != null && frp.isFactoryResetProtectionEnabled());
            } catch (Exception e) {
                o.put("frpAccounts", 0);
            }
        }
        o.put("kiosk", Kiosk.active(this));
        JSONObject battery = Telemetry.battery(this);
        if (battery != null) o.put("battery", battery);
        o.put("callControl", Calls.status(this));
        o.put("accessibility", Agent.accessibilityWorks(this));
        JSONObject upd = AppUpdatePolicy.report(this);
        if (upd != null) o.put("appUpdates", upd);
        o.put("heldNew", new JSONArray(Agent.getSet(this, "storeHeld")));
        o.put("heldWhy", AppCheck.reasons(this));
        o.put("siteApps", SiteApps.report(this)); // websites whose icon is on the home screen
        o.put("shut", shut());
        o.put("pageClosed", PageLook.report(this)); // sites closed because of their own words, for the dashboard's Open button
        o.put("installQueue", DashInstalls.report(this)); // the dashboard's install queue (apps sent from a Play link)
        o.put("storeApps", new JSONArray(Agent.getSet(this, "storeInstalled")));
        o.put("fileApps", AppOrigin.report()); // not from an app store: no internet until the parent says so
        o.put("badBrowsers", BrowserCheck.report(this)); // they do not take the filter's certificate, so nothing opens in them
        if (!BlockAccessibilityService.geminiButton.isEmpty()) o.put("geminiButton", BlockAccessibilityService.geminiButton); // how the side button was answered last
        // For the dashboard's health check: is each part actually working on the phone?
        o.put("filterRunning", DnsFilterVpnService.filterRunning);
        o.put("proxyRunning", TlsInspection.running());
        o.put("usbCan", ManagedPhone.usbCan(this));
        o.put("autoTime", android.provider.Settings.Global.getInt(getContentResolver(), android.provider.Settings.Global.AUTO_TIME, 0) == 1);
        o.put("filterLockdown", !Agent.prefs(this).getString("filterLockdownKey", "").isEmpty());
        o.put("secureSettings", checkSelfPermission("android.permission.WRITE_SECURE_SETTINGS") == android.content.pm.PackageManager.PERMISSION_GRANTED);
        o.put("setupHold", PolicyApplier.setupHold(this));
        o.put("usageAccess", Agent.usageAccessOn(this));
        if (SettingsPages.advancedProtection(this)) o.put("advancedProtection", true);
        o.put("locationPerm", checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED);
        try {
            o.put("batteryUnrestricted", ((android.os.PowerManager) getSystemService(POWER_SERVICE)).isIgnoringBatteryOptimizations(getPackageName()));
        } catch (Exception ignored) {
        }
        o.put("canScreenshot", Build.VERSION.SDK_INT >= 30);
        o.put("tz", java.util.TimeZone.getDefault().getOffset(System.currentTimeMillis()) / 60000); // for filter schedules
        o.put("wifi", Telemetry.wifi(this));
        long lockUntil = Agent.prefs(this).getLong("lockUntil", 0);
        if (lockUntil > System.currentTimeMillis()) {
            JSONObject lock = new JSONObject();
            lock.put("until", lockUntil);
            lock.put("msg", Agent.prefs(this).getString("lockMsg", ""));
            o.put("lock", lock);
        }
        long browseUntil = Agent.prefs(this).getLong("browseUntil", 0);
        if (browseUntil > System.currentTimeMillis()) o.put("browseUntil", browseUntil);
        long storeUntil = StoreAccess.reportUntil(this);
        if (storeUntil != 0) o.put("storeUntil", storeUntil); // -1 = open until closed
        return o;
    }

    /**
     * Offline mode: no dashboard. The built-in server (the dashboard's own code, run on the phone: LocalServer) works out
     * the rules from this phone's settings, exactly as a dashboard would. Only when it has never worked on this phone (no
     * usable WebView) does the phone's own smaller copy of the rules (LocalConfig / LocalPolicy) do it instead.
     */
    private long standaloneOnce() throws Exception {
        // A phone with no dashboard has nobody to fetch the server code from (Dash): its own smaller rules do it.
        if (Dash.ready(this)) try {
            long s = syncOnce(LOCAL);
            Agent.prefs(this).edit().putBoolean("localServerOk", true).apply();
            return s;
        } catch (Exception e) {
            Log.w(TAG, "built-in server: " + e);
            if (Agent.prefs(this).getBoolean("localServerOk", false)) return 120; // it worked before: keep its last rules, try again soon
        }
        LocalConfig.refresh(this);
        Agent.prefs(this).edit().putLong("lastSync", System.currentTimeMillis()).apply();
        return 60;
    }

    /** One check-in. Returns how many seconds to wait before the next one. */
    private long syncOnce(int mode) throws Exception {
        String server = Agent.prefs(this).getString("server", null);
        String token = Agent.prefs(this).getString("token", null);
        if (mode == REMOTE && (server == null || token == null)) {
            stopSelf();
            return 60;
        }
        JSONArray results = Agent.peekResults(this);
        JSONObject body = new JSONObject();
        body.put("info", info());
        JSONArray packages = PolicyApplier.collectPackages(this);
        body.put("packages", packages);
        body.put("results", results);
        JSONArray events = Agent.peekEvents(this);
        body.put("events", events);
        JSONArray siteRequests = Agent.peekSiteRequests(this);
        body.put("siteRequests", siteRequests);
        JSONObject usage = AppTimes.add(this, ScreenTime.report(this));
        if (usage != null) body.put("usage", usage);
        JSONArray appRequests = Agent.peekAppRequests(this);
        body.put("appRequests", appRequests);
        JSONArray cancelled = Agent.peekCancelled(this);
        if (cancelled.length() > 0) body.put("cancelRequests", cancelled); // requests taken back on the phone
        JSONArray messages = Agent.peekMessages(this);
        body.put("messages", messages);
        JSONArray trafficLog = TrafficLog.peekPending(this);
        body.put("trafficLog", trafficLog);
        JSONArray locations = Whereabouts.peek(this);
        Calls.collect(this);
        // "Read every text and call": sent at once on the Raspberry Pi (and a new one makes the phone check in within seconds, see CommsWatch),
        // but through Cloudflare, whose free plan is small, at most once every 5 minutes. What waits is kept on the phone, not lost.
        boolean strictComms = CommsWatch.strict(this);
        CommsWatch.ensure(this, strictComms);
        boolean holdComms = strictComms && Api.onBackup && System.currentTimeMillis() - Agent.prefs(this).getLong("commsSentAt", 0) < 5 * 60 * 1000L;
        JSONArray calls = holdComms ? new JSONArray() : Calls.peekCalls(this), texts = holdComms ? new JSONArray() : Calls.peekTexts(this);
        if (calls.length() > 0) body.put("calls", calls);
        if (texts.length() > 0) body.put("texts", texts);
        JSONArray contacts = ContactSync.ifChanged(this);
        if (contacts != null) body.put("contacts", contacts);
        JSONArray downloaded = Downloads.ifChanged(this); // what is downloaded on the phone, for the dashboard
        if (downloaded != null) body.put("downloads", downloaded);
        if (locations.length() > 0) body.put("locations", locations);
        JSONArray msgAlerts = Monitor.peek(this);
        if (msgAlerts.length() > 0) body.put("msgAlerts", msgAlerts);
        JSONArray searches = Monitor.peekSearches(this);
        if (searches.length() > 0) body.put("searches", searches);
        PhotoWatch.scan(this);
        JSONArray nudity = PhotoWatch.peek(this);
        if (nudity.length() > 0) body.put("nudity", nudity);
        JSONArray videos = Monitor.peekVideos(this);
        if (videos.length() > 0) body.put("videos", videos);
        JSONObject configPatch = PhoneRules.pendingPatch(this);
        if (configPatch != null) body.put("configPatch", configPatch); // Administrator → Rules changes
        long sentOverridesRev = Agent.overridesRev(this);
        body.put("overrides", Agent.getOverrides(this));
        body.put("overridesRev", sentOverridesRev);
        long sentRestrictionRev = Agent.restrictionOverridesRev(this);
        body.put("restrictionOverrides", Agent.getRestrictionOverrides(this));
        body.put("restrictionOverridesRev", sentRestrictionRev);
        body.put("fallbackCode", Agent.fallbackCode(this));
        body.put("syncPaused", Agent.syncPaused(this));
        long hsRev = Agent.prefs(this).getLong("homeScreenRev", 0);
        if (hsRev > 0) {
            body.put("homeScreenRev", hsRev);
            body.put("homeScreenValue", Agent.prefs(this).getBoolean("homeScreenValue", false));
        }
        long hiaRev = Agent.prefs(this).getLong("hideAppIconRev", 0);
        if (hiaRev > 0) {
            body.put("hideAppIconRev", hiaRev);
            body.put("hideAppIconValue", Agent.prefs(this).getBoolean("hideAppIconValue", false));
        }
        long dntRev = Agent.prefs(this).getLong("dnsFilterNotifTitleRev", 0);
        if (dntRev > 0) {
            body.put("dnsFilterNotifTitleRev", dntRev);
            body.put("dnsFilterNotifTitleValue", Agent.prefs(this).getString("dnsFilterNotifTitleValue", ""));
        }
        long dnxRev = Agent.prefs(this).getLong("dnsFilterNotifTextRev", 0);
        if (dnxRev > 0) {
            body.put("dnsFilterNotifTextRev", dnxRev);
            body.put("dnsFilterNotifTextValue", Agent.prefs(this).getString("dnsFilterNotifTextValue", ""));
        }
        long hkaRev = Agent.prefs(this).getLong("hideKioskAdminRev", 0);
        if (hkaRev > 0) {
            body.put("hideKioskAdminRev", hkaRev);
            body.put("hideKioskAdminValue", Agent.prefs(this).getBoolean("hideKioskAdminValue", false));
        }
        long baRev = Agent.prefs(this).getLong("browserAddonRev", 0);
        if (baRev > 0) {
            body.put("browserAddonRev", baRev);
            body.put("browserAddonValue", Agent.prefs(this).getBoolean("browserAddonValue", false));
        }
        long wabRev = WholeAppBlocklist.rev(this);
        if (wabRev > 0) {
            body.put("wholeAppBlocklistRev", wabRev);
            body.put("wholeAppBlocklistValue", WholeAppBlocklist.toJson(this));
        }
        long dnsRev = DnsBlocklist.rev(this);
        if (dnsRev > 0) {
            body.put("dnsBlocklistRev", dnsRev);
            body.put("dnsBlocklistValue", DnsBlocklist.toJson(this));
        }
        long dnsAllowRev = DnsAllowlist.rev(this);
        if (dnsAllowRev > 0) {
            body.put("dnsAllowlistRev", dnsAllowRev);
            body.put("dnsAllowlistValue", DnsAllowlist.toJson(this));
        }
        long netBlockRev = NetworkBlocklist.rev(this);
        if (netBlockRev > 0) {
            body.put("networkBlocklistRev", netBlockRev);
            body.put("networkBlocklistValue", NetworkBlocklist.toJson(this));
        }
        long perAppAllowRev = PerAppDnsAllowlist.rev(this);
        if (perAppAllowRev > 0) {
            body.put("perAppDnsAllowlistRev", perAppAllowRev);
            body.put("perAppDnsAllowlistValue", PerAppDnsAllowlist.toJson(this));
        }
        long mRev = Agent.prefs(this).getLong("masterRev", 0);
        if (mRev > 0) {
            body.put("masterRev", mRev);
            JSONObject mv = new JSONObject();
            mv.put("salt", Agent.prefs(this).getString("masterSalt", ""));
            mv.put("hash", Agent.prefs(this).getString("masterHash", ""));
            mv.put("iterations", Agent.prefs(this).getInt("masterIter", 10000));
            String plain = Agent.prefs(this).getString("masterPlain", null); // chosen on the phone: shown on the dashboard
            if (plain != null) mv.put("code", plain);
            body.put("masterValue", mv);
        }
        List<String> iconsSent = new ArrayList<>();
        JSONObject icons = PolicyApplier.collectIcons(this, packages, 8, iconsSent);
        if (icons.length() > 0) body.put("icons", icons);

        // The Raspberry Pi and its backup (set up under "Server" in the dashboard); empty = one server only.
        if (mode != REMOTE) {
            // The built-in server (LocalServer). A phone with no dashboard keeps everything there (it is its dashboard);
            // a phone that has one only borrows it to apply offline changes, so nothing is used up then.
            JSONObject reply = LocalServer.sync(this, body);
            if (reply.has("error")) throw new Exception("built-in server: " + reply.optString("error"));
            if (mode == LOCAL) {
                Agent.dropResults(this, results.length());
                Agent.dropEvents(this, events.length());
                Agent.dropSiteRequests(this, siteRequests.length());
                Agent.dropAppRequests(this, appRequests.length());
        Agent.dropCancelled(this, cancelled);
                Agent.dropMessages(this, messages.length());
                TrafficLog.dropPending(this, trafficLog.length());
                Whereabouts.drop(this, locations.length());
                Monitor.drop(this, msgAlerts.length());
                Monitor.dropSearches(this, searches.length());
                Monitor.dropVideos(this, videos.length());
                PhotoWatch.drop(this, nudity.length());
                Calls.dropCalls(this, calls.length());
                Calls.dropTexts(this, texts.length());
                if (contacts != null) ContactSync.sent(this);
                if (downloaded != null) Downloads.sent(this);
                PhoneRules.adopt(this, reply); // changes from the old Rules screen, once taken
                Agent.adoptOverrides(this, reply.optJSONObject("overrides"), reply.optLong("overridesRev", 0), sentOverridesRev);
                Agent.adoptRestrictionOverrides(this, reply.optJSONObject("restrictionOverrides"), reply.optLong("restrictionOverridesRev", 0), sentRestrictionRev);
                if (!iconsSent.isEmpty()) {
                    Set<String> sent = Agent.getSet(this, "icons_sent");
                    sent.addAll(iconsSent);
                    Agent.putSet(this, "icons_sent", sent);
                }
                // The settings, kept in the phone's own copy too (its smaller rules use them if the built-in server ever cannot start).
                JSONObject cfg = reply.optJSONObject("config");
                if (cfg != null) {
                    Agent.prefs(this).edit().putString("localServerConfig", cfg.toString()).apply();
                    LocalConfig.save(this, cfg);
                }
                Agent.prefs(this).edit().putLong("lastSync", System.currentTimeMillis()).apply();
            }
            JSONObject policy = reply.optJSONObject("policy");
            if (policy != null) {
                UnlockCode.merge(this, policy); // sites opened with the user code stay open until their time
                Agent.prefs(this).edit().putString("policy", policy.toString()).putLong("restrictionsOffUntil", policy.optLong("restrictionsOffUntil", 0)).apply();
                PolicyApplier.applyIfDue(this, policy);
                if (mode == LOCAL) Updater.maybeAutoUpdate(this, policy); AppUpdatePolicy.maybeRun(this);
            }
            JSONArray commands = reply.optJSONArray("commands");
            ranCommands = commands != null && commands.length() > 0;
            if (commands != null) {
                for (int i = 0; i < commands.length(); i++) runCommand(commands.getJSONObject(i));
            }
            return 300; // nothing waits on a server here: changes on the screen ask for a check-in at once
        }
        Api.setServers(Agent.prefs(this).getString("serverPrimary", null), Agent.prefs(this).getString("serverBackup", null));
        JSONObject reply = Api.post(server + "/agent/sync", body, token);
        String problem = Api.takePrimaryProblem();
        if (problem != null && System.currentTimeMillis() - Agent.prefs(this).getLong("primaryProblemAt", 0) > 10 * 60 * 1000L) {
            // The Raspberry Pi failed this check-in and the backup took it: say why, at most every 10 minutes.
            Agent.prefs(this).edit().putLong("primaryProblemAt", System.currentTimeMillis()).apply();
            Agent.addEvent(this, "warning", "The Raspberry Pi did not take a check-in (" + problem + "); the backup did");
        }
        JSONObject servers = reply.optJSONObject("servers");
        Agent.prefs(this).edit()
                .putString("serverPrimary", servers == null ? null : servers.optString("primary", null))
                .putString("serverBackup", servers == null ? null : servers.optString("backup", null)).apply();
        Api.setServers(servers == null ? null : servers.optString("primary", null), servers == null ? null : servers.optString("backup", null));
        Agent.dropResults(this, results.length());
        Agent.dropEvents(this, events.length());
        Agent.dropSiteRequests(this, siteRequests.length());
        Agent.dropAppRequests(this, appRequests.length());
        Agent.dropCancelled(this, cancelled);
        Agent.dropMessages(this, messages.length());
        TrafficLog.dropPending(this, trafficLog.length());
        Whereabouts.drop(this, locations.length());
        Monitor.drop(this, msgAlerts.length());
        Monitor.dropSearches(this, searches.length());
        Monitor.dropVideos(this, videos.length());
        PhotoWatch.drop(this, nudity.length());
        Calls.dropCalls(this, calls.length());
        Calls.dropTexts(this, texts.length());
        if (calls.length() + texts.length() > 0) Agent.prefs(this).edit().putLong("commsSentAt", System.currentTimeMillis()).apply();
        if (contacts != null) ContactSync.sent(this);
        if (downloaded != null) Downloads.sent(this);
        Agent.adoptOverrides(this, reply.optJSONObject("overrides"), reply.optLong("overridesRev", 0), sentOverridesRev);
        Agent.adoptRestrictionOverrides(this, reply.optJSONObject("restrictionOverrides"), reply.optLong("restrictionOverridesRev", 0), sentRestrictionRev);
        Master.store(this, reply.optJSONObject("master"));
        Agent.prefs(this).edit().putBoolean("askNotes", reply.optBoolean("askNotes", false)).apply(); // a request may carry its reason
        // The backup's copy can be older than what this phone already has (a change made on the Pi in the last minutes): then only the settings
        // in this answer are left out. The Pi's own answer always counts.
        long cfgAt = reply.optLong("cfgAt", 0), haveAt = Agent.prefs(this).getLong("cfgAt", 0);
        if (Api.onBackup && haveAt > 0 && cfgAt < haveAt) {
            reply.remove("policy");
            reply.remove("config");
            if (System.currentTimeMillis() - Agent.prefs(this).getLong("olderSettingsAt", 0) > 30 * 60_000L) {
                Agent.prefs(this).edit().putLong("olderSettingsAt", System.currentTimeMillis()).apply();
                Agent.addEvent(this, "local", "The backup had older settings: this phone kept its newer ones");
            }
        } else if (cfgAt > 0) {
            Agent.prefs(this).edit().putLong("cfgAt", cfgAt).apply();
        }
        PhoneRules.adopt(this, reply);
        if (!iconsSent.isEmpty()) {
            Set<String> sent = Agent.getSet(this, "icons_sent");
            sent.addAll(iconsSent);
            Agent.putSet(this, "icons_sent", sent);
        }
        Agent.prefs(this).edit().putLong("lastSync", System.currentTimeMillis()).apply();

        JSONObject policy = reply.optJSONObject("policy");
        if (policy != null) {
            // Set before applying: while everything is off, the rest of the policy is not applied, and the deadline must still be read.
            UnlockCode.merge(this, policy); // sites opened with the user code stay open until their time
                Agent.prefs(this).edit().putString("policy", policy.toString()).putLong("restrictionsOffUntil", policy.optLong("restrictionsOffUntil", 0)).apply();
            PolicyApplier.applyIfDue(this, policy);
            syncCustomIcons(server, token, policy.optJSONObject("customIcons"));
            Updater.maybeAutoUpdate(this, policy); AppUpdatePolicy.maybeRun(this);
        }

        syncLogo(server, token, reply.optLong("logoRev", 0));
        Dash.heard(this, reply.optString("dash", ""));

        JSONArray commands = reply.optJSONArray("commands");
        ranCommands = commands != null && commands.length() > 0;
        if (commands != null) {
            for (int i = 0; i < commands.length(); i++) runCommand(commands.getJSONObject(i));
        }
        return reply.optLong("pollSeconds", 60);
    }

    /** Custom app icons for the home screen: download new or changed ones, drop removed ones. */
    private void syncCustomIcons(String server, String token, JSONObject icons) {
        if (icons == null) return;
        try {
            int downloaded = 0;
            java.util.Iterator<String> keys = icons.keys();
            java.util.Set<String> wanted = new java.util.HashSet<>();
            while (keys.hasNext()) {
                String pkg = keys.next();
                wanted.add(pkg);
                long rev = icons.optLong(pkg, 0);
                if (rev == Agent.prefs(this).getLong("iconRev:" + pkg, 0) || downloaded >= 20) continue;
                byte[] png = Api.getBytes(server + "/agent/icon/" + pkg, token);
                try (java.io.FileOutputStream out = new java.io.FileOutputStream(Agent.iconFile(this, pkg))) {
                    out.write(png);
                }
                Agent.prefs(this).edit().putLong("iconRev:" + pkg, rev).apply();
                downloaded++;
            }
            java.io.File[] files = new java.io.File(getFilesDir(), "icons").listFiles();
            if (files != null) {
                for (java.io.File f : files) {
                    String name = f.getName();
                    String pkg = name.endsWith(".png") ? name.substring(0, name.length() - 4) : name;
                    if (!wanted.contains(pkg)) {
                        //noinspection ResultOfMethodCallIgnored
                        f.delete();
                        Agent.prefs(this).edit().remove("iconRev:" + pkg).apply();
                    }
                }
            }
        } catch (Exception e) {
            Log.w(TAG, "icon sync failed: " + e);
        }
    }

    /** Downloads (or removes) the administrator's logo when its version changed. */
    private void syncLogo(String server, String token, long rev) {
        if (rev == Agent.prefs(this).getLong("logoRev", 0)) return;
        try {
            if (rev == 0) {
                //noinspection ResultOfMethodCallIgnored
                Agent.logoFile(this).delete();
            } else {
                byte[] png = Api.getBytes(server + "/agent/logo", token);
                try (java.io.FileOutputStream out = new java.io.FileOutputStream(Agent.logoFile(this))) {
                    out.write(png);
                }
            }
            Agent.prefs(this).edit().putLong("logoRev", rev).apply();
        } catch (Exception e) {
            Log.w(TAG, "logo sync failed: " + e);
        }
    }

    private void runCommand(JSONObject cmd) {
        String id = cmd.optString("id");
        String type = cmd.optString("type");
        JSONObject args = cmd.optJSONObject("args");
        if (args == null) args = new JSONObject();
        DevicePolicyManager dpm = Agent.dpm(this);
        ComponentName admin = Agent.admin(this);
        String msg = "done";
        boolean ok = true;
        try {
            switch (type) {
                case "lock":
                    msg = Actions.lock(this, args.optInt("minutes", 0), args.optString("message", ""));
                    break;
                case "unlock":
                    msg = Actions.unlock(this);
                    break;
                case "addWifi":
                    msg = Actions.addWifi(this, args.optString("ssid"), args.optString("password"));
                    break;
                case "setPin":
                    msg = Actions.setPin(this, args.optString("pin"));
                    break;
                case "askPinControl":
                    msg = Actions.askPinControl(this);
                    break;
                case "clearPin":
                    msg = Actions.clearPin(this);
                    break;
                case "setAppLockPin":
                    msg = Actions.setAppLockPin(this, args.optString("pin"));
                    break;
                case "clearAppLockPin":
                    msg = Actions.clearAppLockPin(this);
                    break;
                case "reboot":
                    Agent.addResult(this, id, type, true, "rebooting");
                    flushResults();
                    dpm.reboot(admin);
                    return;
                case "wipe":
                    Agent.addResult(this, id, type, true, "wiping");
                    flushResults();
                    dpm.wipeData(0);
                    return;
                case "release":
                    boolean remove = args.optBoolean("uninstall", false);
                    Agent.addResult(this, id, type, true, remove
                            ? "released; tap the notification on the phone to finish removing the agent"
                            : "released; the agent is no longer device owner and can be uninstalled");
                    flushResults();
                    PolicyApplier.release(this);
                    if (remove) notifyRemove();
                    running = false;
                    stopSelf();
                    return;
                case "install":
                    // "Give it every permission it asks for": done when Android reports the install finished (InstallReceiver).
                    Agent.prefs(this).edit().putLong("grantAllAfterInstall", args.optBoolean("grantAll", false) ? System.currentTimeMillis() : 0).apply();
                    if (args.has("apkId")) {
                        String server = Agent.prefs(this).getString("server", "");
                        String token = Agent.prefs(this).getString("token", "");
                        msg = Installer.installFromUrl(this, server + "/agent/apk/" + args.getString("apkId"), token);
                    } else {
                        msg = Installer.installFromUrl(this, args.optString("url"));
                    }
                    break;
                case "installHeld": // the parent approved an app file another app tried to install (HeldInstalls)
                    msg = HeldInstalls.install(this, args.optString("id"));
                    break;
                case "letIn": // an app file that another app installs: this one may come in now
                    msg = SelfUpdates.letIn(this, args.optString("app").isEmpty() ? null : args.optString("app"), args.optString("name"));
                    break;
                case "dropHeld": // the parent said no: the held file is deleted
                    msg = HeldInstalls.drop(this, args.optString("id"));
                    break;
                case "resetAppCode":
                    msg = "no longer used";
                    break;
                case "updateAgent":
                    try {
                        msg = Updater.update(this, false);
                    } catch (Exception e) {
                        throw new Exception(Updater.tryLater("couldn't check for an update", e));
                    }
                    break;
                case "uninstall":
                    msg = Installer.uninstall(this, args.getString("packageName"));
                    break;
                case "download": { // the dashboard (or Abe) asks the phone to download a YouTube video
                    String why = Downloads.request(this, args.optString("url", ""));
                    msg = why == null ? "downloading" : why;
                    break;
                }
                case "deleteDownloads":
                    msg = Downloads.deleteFor(this, args);
                    break;
                case "findScreen":
                    msg = ScreenFinder.find(this, args.optString("name"));
                    break;
                case "sync":
                    break;
                case "openStore": {
                    int minutes = args.optInt("minutes", 60);
                    int secs = args.optInt("seconds", 0); // to the second, from the assistant ("10 minutes and 30 seconds")
                    if (secs > 0) {
                        StoreAccess.startMs(this, secs * 1000L, "from the dashboard");
                        msg = "Play Store open for " + (secs / 60) + " min " + (secs % 60) + " s";
                    } else {
                        StoreAccess.start(this, minutes, "from the dashboard");
                        msg = minutes <= 0 ? "Play Store open until closed" : "Play Store open for " + minutes + " minutes";
                    }
                    break;
                }
                case "addTime": {
                    int minutes = args.optInt("minutes", 15);
                    ScreenTime.grant(this, minutes, "from the dashboard");
                    msg = minutes + " minutes of extra time";
                    break;
                }
                case "endTime":
                    ScreenTime.endGrant(this);
                    msg = "extra time ended";
                    break;
                case "closeStore":
                    StoreAccess.stop(this, "from the dashboard");
                    msg = "Play Store closed";
                    break;
                case "listSystemApps":
                    msg = PolicyApplier.collectSystemPackages(this).toString();
                    break;
                case "locate":
                    msg = Actions.locate(this);
                    break;
                case "message": // words from the parent, shown on the phone at once
                    msg = ParentCallActivity.message(this, args.optString("text"));
                    break;
                case "ring": // to find it: the alarm sound at full volume, also when it is silent
                    msg = ParentCallActivity.ring(this);
                    break;
                case "live":
                    msg = AutoShots.live(this, args.optInt("seconds", 60));
                    ok = msg.startsWith("Live view started");
                    break;
                case "control":
                    msg = RemoteControl.start(this, args != null && args.optBoolean("blackout", false));
                    ok = msg.startsWith("Remote control started");
                    break;
                case "grantAll":
                    RemoteControl.wakeBriefly(this); // the switches in Settings need the screen on (and unlocked)
                    // "Fix now" on the dashboard's health check: LockGuard itself -- its accessibility first (SelfSetup), then the rest.
                    if (getPackageName().equals(args.optString("packageName"))) SelfSetup.run(this, dpm, admin);
                    if (getPackageName().equals(args.optString("packageName")) && !SelfRights.has(this)) {
                        msg = SelfRights.start(this, true); // the special right first; the hourly check gives the rest
                        ok = msg.startsWith("LockGuard");
                        if (ok) break;
                        msg += ". " + PermissionGrant.grantAll(this, args.getString("packageName"), true);
                        break;
                    }
                    msg = PermissionGrant.grantAll(this, args.getString("packageName"), true);
                    ok = !msg.contains("is not on the phone") && !msg.contains("not the phone's device owner");
                    break;
                case "screenshot":
                    msg = Monitor.screenshot(this);
                    ok = msg.startsWith("Screenshot sent");
                    break;
                case "checkUpdates":
                    msg = checkUpdates();
                    break;
                case "updateApp":
                    msg = updateApp(args.getString("packageName"));
                    break;
                case "installApp": {
                    // Installed from the dashboard (a Play Store link). "approve": allowed at once; otherwise it is held
                    // like any new app, waiting for the parent's OK on the dashboard.
                    // The dashboard sends the link as pasted; the phone finds the app in it and looks it up on Google Play.
                    String pkg = args.optString("packageName", "");
                    if (pkg.isEmpty()) pkg = StoreClient.idFromLink(args.optString("link", ""));
                    // By name ("install chess", from Abe): the phone searches Google Play and takes the best match.
                    String byName = args.optString("name", "").trim();
                    if (pkg == null && !byName.isEmpty()) {
                        java.util.List<PlayAnon.StoreApp> found = StoreClient.search(this, byName);
                        PlayAnon.StoreApp pick = null;
                        for (PlayAnon.StoreApp a : found) {
                            if (a == null || a.pkg.isEmpty() || !a.free) continue;
                            if (pick == null) pick = a;
                            if (a.name != null && a.name.toLowerCase(java.util.Locale.ROOT).contains(byName.toLowerCase(java.util.Locale.ROOT))) { pick = a; break; }
                        }
                        if (pick == null) throw new Exception("Google Play has no free app called \"" + byName + "\"");
                        pkg = pick.pkg;
                    }
                    if (pkg == null) throw new Exception("there is no Google Play app in that link");
                    PlayAnon.StoreApp info = null;
                    try { info = StoreClient.app(this, pkg); } catch (Exception ignored) { }
                    if (info == null) throw new Exception("Google Play has no app " + pkg + " (check the link)");
                    if (!info.free) throw new Exception(info.name + " is not free, so it can't be installed this way");
                    java.util.Set<String> dashHold = Agent.getSet(this, "dashHold");
                    if (args.optBoolean("approve")) {
                        StoreRules.markInstalled(this, pkg);
                        dashHold.remove(pkg);
                    } else {
                        dashHold.add(pkg);
                    }
                    Agent.putSet(this, "dashHold", dashHold);
                    String label = info.name == null || info.name.isEmpty() ? pkg : info.name;
                    DashInstalls.track(this, id, pkg, label, args.optBoolean("approve"));
                    UpdateQueue.add(this, pkg, label);
                    msg = "installing " + label + " in the background" + (args.optBoolean("approve") ? " (approved)" : ", then it waits for your OK");
                    break;
                }
                default:
                    ok = false;
                    msg = "unknown command";
            }
        } catch (Exception e) {
            ok = false;
            msg = e.getMessage() == null ? e.toString() : e.getMessage();
        }
        Agent.addResult(this, id, type, ok, msg);
        Agent.addEvent(this, ok ? "command" : "error", type + (ok ? ": " : " failed: ") + msg);
    }

    /** PlayUpdates itself is callback-based (it talks to the Play Store); this command runner is
     * synchronous, so block the sync thread on a latch instead of threading the async result all
     * the way back out -- same shape AdminActivity/UserActivity dodge by running on the UI thread
     * with a callback instead, which isn't available here. */
    private String checkUpdates() throws Exception {
        List<String> eligible;
        try {
            eligible = PolicyApplier.eligiblePackagesForUpdates(this);
        } catch (Exception e) {
            eligible = PlayUpdates.CANDIDATE_PACKAGES;
        }
        final JSONArray[] resultHolder = new JSONArray[1];
        final String[] errorHolder = new String[1];
        java.util.concurrent.CountDownLatch latch = new java.util.concurrent.CountDownLatch(1);
        PlayUpdates.checkForUpdates(this, eligible, (result, error) -> {
            if (error != null) {
                errorHolder[0] = error;
            } else {
                JSONArray arr = new JSONArray();
                try {
                    AppUpdatePolicy.record(this, result);
                    for (PlayUpdates.UpdateInfo u : result) {
                        JSONObject o = new JSONObject();
                        o.put("p", u.getPkg());
                        o.put("l", u.getLabel());
                        o.put("installed", u.getInstalledVersion());
                        o.put("available", u.getAvailableVersion());
                        arr.put(o);
                    }
                } catch (JSONException ignored) {
                }
                resultHolder[0] = arr;
            }
            latch.countDown();
        });
        if (!latch.await(30, java.util.concurrent.TimeUnit.SECONDS)) throw new Exception(Updater.tryLater("couldn't check for updates", "timed out"));
        if (errorHolder[0] != null) throw new Exception(Updater.tryLater("couldn't check for updates", errorHolder[0]));
        return resultHolder[0].toString();
    }

    /** Big apps take minutes to download, so this starts the update in the background and answers
     * right away; how it ends shows up in the phone's activity log. */
    private String updateApp(String pkg) {
        if ("*".equals(pkg)) { // "Update all" on the dashboard: everything waiting, except apps set to never update
            List<String[]> all = AppUpdatePolicy.waiting(this, true);
            for (String[] a : all) UpdateQueue.add(this, a[0], a[1]);
            return all.isEmpty() ? "no updates waiting" : "updating " + all.size() + (all.size() == 1 ? " app" : " apps") + " in the background";
        }
        String label = pkg;
        try {
            label = getPackageManager().getApplicationLabel(getPackageManager().getApplicationInfo(pkg, 0)).toString();
        } catch (Exception ignored) {
        }
        UpdateQueue.add(this, pkg, label);
        return "updating " + label + " in the background";
    }

    /** After release the phone must confirm the uninstall itself; offer it as a tap-to-finish notification. */
    private void notifyRemove() {
        Intent del = new Intent(Intent.ACTION_DELETE, Uri.parse("package:" + getPackageName()))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent pi = PendingIntent.getActivity(this, 2, del, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(this, "agent")
                .setContentTitle("Finish removing LockGuard")
                .setContentText("Tap to uninstall it")
                .setSmallIcon(android.R.drawable.stat_notify_error)
                .setContentIntent(pi)
                .setAutoCancel(true)
                .build();
        getSystemService(NotificationManager.class).notify(2, n);
        try {
            startActivity(del);
        } catch (Exception ignored) {
        }
    }

    /** Let go on the phone itself, with the parent code: tells the dashboard, so it shows "Released". Read the sign-in before it is wiped. */
    static void tellReleased(Context c) {
        final String server = Agent.prefs(c).getString("server", null), token = Agent.prefs(c).getString("token", null);
        if (server == null || token == null) return;
        new Thread(() -> {
            try {
                JSONObject r = new JSONObject().put("id", "phone-release").put("type", "release").put("ok", true).put("msg", "released on the phone, with the parent code");
                Api.post(server + "/agent/sync", new JSONObject().put("results", new JSONArray().put(r)), token);
            } catch (Exception e) {
                Log.w(TAG, "the dashboard was not told about the release: " + e);
            }
        }, "mdm-released").start();
    }

    /** Best-effort immediate report, used before actions that interrupt the app (reboot, wipe, release). */
    private void flushResults() {
        try {
            String server = Agent.prefs(this).getString("server", null);
            String token = Agent.prefs(this).getString("token", null);
            JSONArray results = Agent.peekResults(this);
            JSONObject body = new JSONObject();
            body.put("results", results);
            Api.post(server + "/agent/sync", body, token);
            Agent.dropResults(this, results.length());
        } catch (Exception e) {
            Log.w(TAG, "flush failed: " + e);
        }
    }
}
