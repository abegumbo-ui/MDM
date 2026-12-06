package com.familymdm.agent;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.app.Notification;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Path;
import android.hardware.display.DisplayManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.util.Base64;
import android.util.DisplayMetrics;
import android.util.Log;
import android.view.Display;
import android.view.accessibility.AccessibilityNodeInfo;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * Remote control from the dashboard (Safety -> Remote control, Raspberry Pi only).
 * While it runs the phone sends a picture of its screen again and again (/agent/control) and gets back what the
 * parent did on that picture: taps, long presses, swipes, typing, Back / Home / Recents and so on, which the
 * accessibility service performs as if a finger did them. Nothing on the phone has to be accepted, and the
 * accessibility service cannot be switched off (SelfSetup keeps it on), so the child cannot stop it.
 * Meanwhile the phone's own blocks stay out of the way (BlockAccessibilityService), so the parent can open Settings
 * even when it is kept closed. The child is told when it starts and sees a notice while it runs.
 * It ends when the parent presses Stop, closes the dashboard page (the server says "stop" after 25 seconds without
 * the page asking), the Pi cannot be reached, or after 30 minutes.
 */
final class RemoteControl {
    private RemoteControl() {}

    private static final int NOTE_ID = 47;
    private static final String TAG = "LGRemote";
    private static volatile Thread loop;
    private static volatile long until;
    private static PowerManager.WakeLock wake;

    /** True while the parent is controlling the phone: the phone's own blocks do nothing meanwhile. */
    static boolean active() {
        return loop != null && System.currentTimeMillis() < until;
    }

    /** blackout: the child's screen is black and takes no touches while the parent controls it (Blackout). */
    static String start(Context c, boolean blackout) {
        if (blackout && Build.VERSION.SDK_INT < 34) {
            return start(c) + " (This phone's Android is too old to black out the screen (needs Android 14).)";
        }
        // Blacked out only once the Pi answers that the parent is really watching (see run): a request that arrives late,
        // after the parent gave up, must not flash the child's screen black.
        blackoutWanted = blackout;
        return start(c);
    }

    private static volatile boolean blackoutWanted;

    static String start(Context c) {
        if (Build.VERSION.SDK_INT < 30) return "This phone's Android is too old for remote control (needs Android 11 or later).";
        if (BlockAccessibilityService.instance == null) return "The phone's LockGuard accessibility switch is off (Safety -> Health check).";
        final Context app = c.getApplicationContext();
        until = System.currentTimeMillis() + 30 * 60_000L;
        if (loop == null) {
            Thread t = new Thread(() -> run(app), "remote-control");
            t.setDaemon(true);
            loop = t;
            t.start();
            tell(app, true);
            Agent.addEvent(app, "restriction", "Remote control started from the dashboard");
        }
        return "Remote control started";
    }

    private static volatile JSONObject picked;

    private static void run(Context c) {
        String server = Agent.prefs(c).getString("server", "");
        String token = Agent.prefs(c).getString("token", "");
        int failures = 0;
        try {
            while (System.currentTimeMillis() < until) {
                BlockAccessibilityService svc = BlockAccessibilityService.instance;
                if (svc == null) break;
                keepScreenOn(c);
                JSONObject body = new JSONObject();
                try {
                    // With the child's screen black: the picture of what is under the black layer.
                    Bitmap b = Blackout.on() ? Blackout.grabUnder(svc) : Monitor.grab(svc, c);
                    body.put("blackout", Blackout.on());
                    int w = b.getWidth(), h = b.getHeight();
                    float scale = Math.min(1f, 600f / Math.max(1, Math.min(w, h)));
                    Bitmap small = scale < 1f ? Bitmap.createScaledBitmap(b, Math.round(w * scale), Math.round(h * scale), true) : b;
                    if (NudityCheck.score(c, small) >= com.familymdm.agent.sitepolicy.NudityPrep.THRESHOLD) {
                        body.put("held", true); // never sent: it may show nudity
                    } else {
                        ByteArrayOutputStream out = new ByteArrayOutputStream();
                        small.compress(Bitmap.CompressFormat.JPEG, 60, out);
                        body.put("jpeg", Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP));
                    }
                    body.put("w", w).put("h", h);
                } catch (Exception e) {
                    body.put("problem", String.valueOf(e.getMessage())); // a black or refused picture: the taps still work
                }
                body.put("app", Monitor.topApp(svc));
                // The screen shown, as the phone's own "block a screen" picker would save it: the dashboard offers
                // "Block this screen" with it.
                try {
                    String[] sc = PartBlocker.currentScreen(svc);
                    if (sc != null) body.put("screen", sc[0]).put("appLabel", sc[1]);
                } catch (Exception ignored) {
                }
                // "Pick a part to block": what is under the spot the parent pointed at, sent once.
                JSONObject pk = picked;
                if (pk != null) {
                    picked = null;
                    body.put("pick", pk.optJSONArray("parts")).put("pickPkg", pk.optString("pkg"));
                }
                // The site a browser shows, for "Block this website".
                String host = BrowserSites.hostNow(svc);
                if (host != null) body.put("host", host);
                JSONObject r;
                try {
                    r = Api.post(server + "/agent/control", body, token);
                    failures = 0;
                } catch (Exception e) {
                    Log.w(TAG, "control request failed: " + e);
                    if (++failures >= 3) break; // the Pi is gone (or this is the Cloudflare backup, which has no remote control)
                    Thread.sleep(1500);
                    continue;
                }
                if (r.optBoolean("stop")) {
                    Log.i(TAG, "the Pi says stop (no dashboard is watching)");
                    break;
                }
                if (blackoutWanted) {
                    blackoutWanted = false;
                    Blackout.show(svc);
                }
                JSONArray acts = r.optJSONArray("actions");
                if (acts != null && acts.length() > 0) {
                    for (int i = 0; i < acts.length(); i++) {
                        try {
                            act(svc, c, acts.getJSONObject(i));
                        } catch (Exception ignored) {
                        }
                    }
                    Thread.sleep(250); // let the screen change before the next picture
                }
            }
        } catch (InterruptedException ignored) {
        } catch (Throwable t) {
            Log.w(TAG, "remote control stopped by an error", t);
        } finally {
            blackoutWanted = false;
            BlockAccessibilityService bs = BlockAccessibilityService.instance;
            if (bs != null) Blackout.hide(bs); // the child's screen always comes back when control ends
            until = 0;
            loop = null;
            releaseScreen();
            tell(c, false);
            Agent.addEvent(c, "restriction", "Remote control ended");
        }
    }

    /** One thing the parent did on the picture. x and y are 0..1 across the picture, the same as across the screen. */
    private static void act(BlockAccessibilityService svc, Context c, JSONObject a) throws Exception {
        String t = a.optString("t");
        DisplayMetrics m = screen(c);
        float x = (float) a.optDouble("x", 0) * m.widthPixels, y = (float) a.optDouble("y", 0) * m.heightPixels;
        switch (t) {
            case "tap":
                gesture(svc, line(x, y, x, y), 60);
                break;
            case "long":
                gesture(svc, line(x, y, x, y), 800);
                break;
            case "swipe": {
                float x2 = (float) a.optDouble("x2", 0) * m.widthPixels, y2 = (float) a.optDouble("y2", 0) * m.heightPixels;
                gesture(svc, line(x, y, x2, y2), Math.max(50, Math.min(3000, a.optInt("ms", 300))));
                break;
            }
            case "key":
                key(svc, c, a.optString("k"));
                break;
            case "text":
                type(svc, a.optString("s"), false);
                break;
            case "backspace":
                type(svc, "", true);
                break;
            case "enter": {
                AccessibilityNodeInfo f = focused(svc);
                if (f != null && Build.VERSION.SDK_INT >= 30) f.performAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_IME_ENTER.getId());
                break;
            }
            case "open":
                open(c, a.optString("p"));
                break;
            case "blackout": // the switch on the dashboard, during the session
                if (a.optBoolean("on")) Blackout.show(svc);
                else Blackout.hide(svc);
                break;
            case "pick": // not a tap: the phone says what is there (the dashboard offers to block it)
                picked = PartBlocker.describeAt(svc, Math.round(x), Math.round(y));
                break;
            default:
                break;
        }
    }

    private static Path line(float x, float y, float x2, float y2) {
        Path p = new Path();
        p.moveTo(Math.max(0, x), Math.max(0, y));
        if (x2 != x || y2 != y) p.lineTo(Math.max(0, x2), Math.max(0, y2));
        return p;
    }

    /** Performs a finger movement and waits until Android has played it. */
    private static void gesture(AccessibilityService svc, Path p, long ms) throws InterruptedException {
        final CountDownLatch done = new CountDownLatch(1);
        GestureDescription g = new GestureDescription.Builder().addStroke(new GestureDescription.StrokeDescription(p, 0, ms)).build();
        // The black layer lets this one movement through, and takes the child's touches again right after.
        boolean black = Blackout.on();
        if (black) {
            Blackout.passTouches(svc, true);
            Thread.sleep(150); // the window manager applies "let touches through" a moment later; a finger sent before still hits the black
        }
        try {
            gestureNow(svc, g, ms);
        } finally {
            if (black) Blackout.passTouches(svc, false);
        }
    }

    private static void gestureNow(AccessibilityService svc, GestureDescription g, long ms) throws InterruptedException {
        final CountDownLatch done = new CountDownLatch(1);
        boolean sent = svc.dispatchGesture(g, new AccessibilityService.GestureResultCallback() {
            @Override
            public void onCompleted(GestureDescription d) {
                done.countDown();
            }

            @Override
            public void onCancelled(GestureDescription d) {
                Log.w(TAG, "gesture cancelled by Android");
                done.countDown();
            }
        }, new Handler(Looper.getMainLooper()));
        if (!sent) Log.w(TAG, "Android refused the gesture");
        if (sent) done.await(ms + 2000, TimeUnit.MILLISECONDS);
    }

    private static void key(AccessibilityService svc, Context c, String k) {
        switch (k) {
            case "back": svc.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK); break;
            case "home": svc.performGlobalAction(AccessibilityService.GLOBAL_ACTION_HOME); break;
            case "recents": svc.performGlobalAction(AccessibilityService.GLOBAL_ACTION_RECENTS); break;
            case "notifications": svc.performGlobalAction(AccessibilityService.GLOBAL_ACTION_NOTIFICATIONS); break;
            case "quicksettings": svc.performGlobalAction(AccessibilityService.GLOBAL_ACTION_QUICK_SETTINGS); break;
            case "power": svc.performGlobalAction(AccessibilityService.GLOBAL_ACTION_POWER_DIALOG); break;
            case "lock":
                if (Build.VERSION.SDK_INT >= 28) svc.performGlobalAction(AccessibilityService.GLOBAL_ACTION_LOCK_SCREEN);
                break;
            case "wake": keepScreenOn(c); break;
            default: break;
        }
    }

    private static AccessibilityNodeInfo focused(AccessibilityService svc) {
        try {
            AccessibilityNodeInfo root = svc.getRootInActiveWindow();
            return root == null ? null : root.findFocus(AccessibilityNodeInfo.FOCUS_INPUT);
        } catch (Exception e) {
            return null;
        }
    }

    /** Adds text to the box the cursor is in (or takes the last letter away). In a password box the text replaces what is there. */
    private static void type(AccessibilityService svc, String s, boolean backspace) {
        AccessibilityNodeInfo f = focused(svc);
        if (f == null) return;
        CharSequence curCs = f.isPassword() || (Build.VERSION.SDK_INT >= 26 && f.isShowingHintText()) ? "" : f.getText();
        String cur = curCs == null ? "" : curCs.toString();
        String next = backspace ? (cur.isEmpty() ? "" : cur.substring(0, cur.length() - 1)) : (f.isPassword() ? s : cur + s);
        Bundle b = new Bundle();
        b.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, next);
        f.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, b);
    }

    /** Opens an app by its package name, or one of the phone's settings screens. */
    private static void open(Context c, String p) {
        Intent i = null;
        if ("settings".equals(p)) i = new Intent(Settings.ACTION_SETTINGS);
        else if ("accessibility".equals(p)) i = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);
        else if ("apps".equals(p)) i = new Intent(Settings.ACTION_MANAGE_ALL_APPLICATIONS_SETTINGS);
        else if ("wifi".equals(p)) i = new Intent(Settings.ACTION_WIFI_SETTINGS);
        else if (p.startsWith("appinfo:")) i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + p.substring(8)));
        else if (!p.isEmpty()) i = c.getPackageManager().getLaunchIntentForPackage(p);
        if (i == null) return;
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            c.startActivity(i);
        } catch (Exception ignored) {
        }
    }

    private static DisplayMetrics screen(Context c) {
        DisplayMetrics m = new DisplayMetrics();
        Display d = c.getSystemService(DisplayManager.class).getDisplay(Display.DEFAULT_DISPLAY);
        d.getRealMetrics(m);
        return m;
    }

    /** Turns the screen on and keeps it on for the next minute (renewed while the parent is working). */
    @SuppressWarnings("deprecation")
    private static synchronized void keepScreenOn(Context c) {
        try {
            if (wake == null) {
                wake = c.getSystemService(PowerManager.class).newWakeLock(
                        PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP | PowerManager.ON_AFTER_RELEASE, "familymdm:remote");
                wake.setReferenceCounted(false);
            }
            wake.acquire(60_000);
        } catch (Exception ignored) {
        }
    }

    /** Turns the screen on for half a minute (for the agent's own work in Settings). */
    @SuppressWarnings("deprecation")
    static void wakeBriefly(Context c) {
        try {
            PowerManager.WakeLock w = c.getSystemService(PowerManager.class).newWakeLock(
                    PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP, "familymdm:grant");
            w.setReferenceCounted(false);
            w.acquire(30_000);
        } catch (Exception ignored) {
        }
    }

    private static synchronized void releaseScreen() {
        try {
            if (wake != null && wake.isHeld()) wake.release();
        } catch (Exception ignored) {
        }
    }

    private static void tell(Context c, boolean on) {
        new Handler(Looper.getMainLooper()).post(() -> {
            try {
                Toast.makeText(c, on ? "Your parent is controlling this phone from the dashboard." : "Remote control ended.", Toast.LENGTH_LONG).show();
            } catch (Exception ignored) {
            }
        });
        try {
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            if (!on) {
                nm.cancel(NOTE_ID);
                return;
            }
            NoBadge.install(nm, "monitor2", "What your parent can see", NotificationManager.IMPORTANCE_DEFAULT, "monitor");
            nm.notify(NOTE_ID, new Notification.Builder(c, "monitor2")
                    .setContentTitle("Remote control is on")
                    .setContentText("Your parent can see this screen and use it from the dashboard.")
                    .setSmallIcon(android.R.drawable.ic_dialog_info)
                    .setOngoing(true)
                    .build());
        } catch (Exception ignored) {
        }
    }
}
