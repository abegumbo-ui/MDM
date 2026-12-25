package com.familymdm.agent;

import android.app.Activity;
import android.app.Dialog;
import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Outline;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.os.Handler;
import android.os.Looper;
import android.text.TextUtils;
import android.util.LruCache;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewOutlineProvider;
import android.view.Window;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

import java.io.File;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * The pieces our YouTube screens are made of (downloads, their player, the pop-ups), measured after the YouTube app: near-black pages, rows with
 * a 160 x 90 picture, and pop-ups that float a little above the bottom edge.
 */
final class YtUi {
    private YtUi() {}

    static final int BG = 0xFF0F0F0F, SHEET = 0xFF212121, CHIP = 0xFF272727, TEXT = 0xFFF1F1F1, SOFT = 0xFFAAAAAA, LINE = 0x1FFFFFFF, BLUE = 0xFF3EA6FF, RED = 0xFFFF0033;
    static final Typeface PLAIN = Typeface.create("sans-serif", Typeface.NORMAL), MEDIUM = Typeface.create("sans-serif-medium", Typeface.NORMAL);

    static int dp(Context c, float v) {
        return Math.round(v * c.getResources().getDisplayMetrics().density);
    }

    /** Dark bars above and below the page, with light icons. */
    static void bars(Activity a) {
        Window w = a.getWindow();
        w.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        w.setStatusBarColor(BG);
        w.setNavigationBarColor(BG);
        if (android.os.Build.VERSION.SDK_INT >= 29) w.setNavigationBarContrastEnforced(false);
        View d = w.getDecorView();
        d.setSystemUiVisibility(d.getSystemUiVisibility() & ~(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR));
    }

    static TextView text(Context c, CharSequence s, float sp, int color, boolean medium) {
        TextView t = new TextView(c);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        t.setTypeface(medium ? MEDIUM : PLAIN);
        t.setIncludeFontPadding(false);
        return t;
    }

    static TextView lines(TextView t, int max, float spLine) {
        t.setMaxLines(max);
        t.setEllipsize(TextUtils.TruncateAt.END);
        if (spLine > 0) t.setLineHeight(Math.round(spLine * t.getResources().getDisplayMetrics().scaledDensity));
        return t;
    }

    static GradientDrawable shape(int color, float radius) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(radius);
        return g;
    }

    /** A press shows as a light wash, in the shape of what is pressed. */
    static void press(View v, android.graphics.drawable.Drawable under, float radius) {
        v.setBackground(new RippleDrawable(ColorStateList.valueOf(0x33FFFFFF), under, shape(Color.WHITE, radius)));
    }

    /** A 48dp round button with one icon. */
    static ImageView button(Context c, int icon, String says, View.OnClickListener l) {
        ImageView v = new ImageView(c);
        v.setImageResource(icon);
        v.setColorFilter(TEXT);
        int p = dp(c, 12);
        v.setPadding(p, p, p, p);
        v.setContentDescription(says);
        v.setBackground(new RippleDrawable(ColorStateList.valueOf(0x33FFFFFF), null, null));
        v.setOnClickListener(l);
        v.setLayoutParams(new LinearLayout.LayoutParams(dp(c, 48), dp(c, 48)));
        return v;
    }

    /** The app's pill button: 40dp high. */
    static TextView pill(Context c, String label, int fill, int ink, View.OnClickListener l) {
        TextView t = text(c, label, 14, ink, true);
        t.setGravity(Gravity.CENTER);
        t.setPadding(dp(c, 16), 0, dp(c, 16), 0);
        t.setMinHeight(dp(c, 40));
        press(t, fill == 0 ? null : shape(fill, dp(c, 20)), dp(c, 20));
        t.setOnClickListener(l);
        return t;
    }

    static void round(View v, final float radius) {
        v.setOutlineProvider(new ViewOutlineProvider() {
            @Override
            public void getOutline(View w, Outline o) {
                o.setRoundRect(0, 0, w.getWidth(), w.getHeight(), radius);
            }
        });
        v.setClipToOutline(true);
    }

    static String length(long seconds) {
        long h = seconds / 3600, m = seconds / 60 % 60, s = seconds % 60;
        return h > 0 ? String.format(Locale.US, "%d:%02d:%02d", h, m, s) : String.format(Locale.US, "%d:%02d", m, s);
    }

    static String size(long bytes) {
        double mb = bytes / 1048576.0;
        if (bytes <= 0) return "";
        return mb >= 1024 ? String.format(Locale.US, "%.1f GB", mb / 1024) : mb >= 10 ? Math.round(mb) + " MB" : mb >= 1 ? String.format(Locale.US, "%.1f MB", mb) : (bytes / 1024) + " KB";
    }

    /** YouTube's short way: 3h ago, 2d ago. */
    static String ago(long at) {
        long m = Math.max(0, System.currentTimeMillis() - at) / 60000;
        return m < 1 ? "just now" : m < 60 ? m + "m ago" : m < 1440 ? m / 60 + "h ago" : m < 10080 ? m / 1440 + "d ago" : m < 43200 ? m / 10080 + "w ago" : m < 525600 ? m / 43200 + "mo ago" : m / 525600 + "y ago";
    }

    // ---------- pictures: from the phone's own copy, so they are there without internet ----------

    private static final LruCache<String, Bitmap> SEEN = new LruCache<String, Bitmap>(12 * 1024 * 1024) {
        @Override
        protected int sizeOf(String k, Bitmap b) {
            return b.getByteCount();
        }
    };
    private static final ExecutorService READ = Executors.newFixedThreadPool(2);
    private static final Handler MAIN = new Handler(Looper.getMainLooper());

    static void picture(final ImageView into, final String id) {
        into.setTag(id);
        Bitmap b = SEEN.get(id);
        into.setImageBitmap(b);
        if (b != null) return;
        final Context app = into.getContext().getApplicationContext();
        READ.execute(() -> {
            Bitmap got = null;
            try {
                File f = Downloads.picture(app, id);
                if (f.exists()) {
                    BitmapFactory.Options o = new BitmapFactory.Options();
                    o.inPreferredConfig = Bitmap.Config.RGB_565;
                    got = BitmapFactory.decodeFile(f.getAbsolutePath(), o);
                }
            } catch (Throwable ignored) {
                // no picture: the dark box stays
            }
            if (got == null) return;
            SEEN.put(id, got);
            final Bitmap done = got;
            MAIN.post(() -> {
                if (id.equals(into.getTag())) into.setImageBitmap(done);
            });
        });
    }

    static void forget(String id) {
        SEEN.remove(id);
    }

    /** The 16:9 picture with its length in the corner (a square one for a song). Its tag "bar" is the thin line of how much was watched. */
    static FrameLayout thumb(Context c, JSONObject o, int widthDp, int heightDp) {
        FrameLayout f = new FrameLayout(c);
        f.setBackgroundColor(CHIP);
        round(f, dp(c, 8));
        ImageView i = new ImageView(c);
        i.setScaleType(ImageView.ScaleType.CENTER_CROP);
        f.addView(i, new FrameLayout.LayoutParams(-1, -1));
        picture(i, o.optString("id"));
        long secs = o.optLong("d", 0);
        boolean song = "music".equals(o.optString("k"));
        if (secs > 0 && !song) {
            TextView t = text(c, length(secs), 12, Color.WHITE, true);
            t.setPadding(dp(c, 4), dp(c, 2), dp(c, 4), dp(c, 2));
            t.setBackground(shape(0xB3000000, dp(c, 4)));
            FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(-2, -2, Gravity.BOTTOM | Gravity.END);
            lp.setMargins(0, 0, dp(c, 5), dp(c, 6));
            f.addView(t, lp);
            long pos = o.optLong("pos", 0) / 1000;
            if (pos > 4) { // how far it was watched, as the app shows it
                View back = new View(c), done = new View(c);
                back.setBackgroundColor(0x99FFFFFF);
                done.setBackgroundColor(RED);
                f.addView(back, new FrameLayout.LayoutParams(-1, dp(c, 3), Gravity.BOTTOM));
                f.addView(done, new FrameLayout.LayoutParams((int) (dp(c, widthDp) * Math.min(1f, pos / (float) secs)), dp(c, 3), Gravity.BOTTOM));
            }
        }
        f.setLayoutParams(new LinearLayout.LayoutParams(dp(c, widthDp), dp(c, heightDp)));
        return f;
    }

    /** One line of a list: picture, title, two grey lines, three dots. */
    static LinearLayout row(Context c, JSONObject o, String second, String third, View.OnClickListener open, View.OnClickListener more) {
        boolean song = "music".equals(o.optString("k"));
        LinearLayout r = new LinearLayout(c);
        r.setOrientation(LinearLayout.HORIZONTAL);
        r.setPadding(dp(c, 16), dp(c, 6), 0, dp(c, 6));
        r.setBackground(new RippleDrawable(ColorStateList.valueOf(0x22FFFFFF), null, new ColorDrawable(Color.WHITE)));
        r.setOnClickListener(open);
        r.addView(thumb(c, o, song ? 56 : 160, song ? 56 : 90));
        LinearLayout words = new LinearLayout(c);
        words.setOrientation(LinearLayout.VERTICAL);
        words.setPadding(dp(c, 12), song ? dp(c, 6) : 0, 0, 0);
        String title = o.optString("t");
        words.addView(lines(text(c, title.isEmpty() ? (song ? "Song" : "Video") : title, 15, TEXT, true), song ? 1 : 2, 20));
        TextView s = lines(text(c, second, 12, SOFT, false), 1, 17);
        s.setPadding(0, dp(c, 4), 0, 0);
        s.setTag("second");
        words.addView(s);
        TextView t3 = lines(text(c, third, 12, SOFT, false), 1, 17);
        t3.setVisibility(third.isEmpty() ? View.GONE : View.VISIBLE);
        words.addView(t3);
        r.addView(words, new LinearLayout.LayoutParams(0, -2, 1));
        if (more != null) {
            ImageView dots = button(c, R.drawable.ic_yt_more, "More", more);
            dots.setPadding(dp(c, 10), dp(c, 6), dp(c, 10), dp(c, 6));
            r.addView(dots, new LinearLayout.LayoutParams(dp(c, 44), dp(c, 36)));
        } else r.addView(new View(c), new LinearLayout.LayoutParams(dp(c, 16), 1));
        return r;
    }

    // ---------- the pop-up from below ----------

    /** Floats 8dp above the bottom edge, round corners, with the small handle; pressing beside it or Back closes it. */
    static final class Pop {
        final Dialog dialog;
        final LinearLayout box;
        private final Context c;

        Pop(Context c) {
            this.c = c;
            dialog = new Dialog(c, android.R.style.Theme_Translucent_NoTitleBar);
            box = new LinearLayout(c);
            box.setOrientation(LinearLayout.VERTICAL);
            box.setBackground(shape(SHEET, dp(c, 12)));
            box.setPadding(0, dp(c, 8), 0, dp(c, 10));
            View handle = new View(c);
            handle.setBackground(shape(0x4DFFFFFF, dp(c, 2)));
            LinearLayout.LayoutParams hl = new LinearLayout.LayoutParams(dp(c, 40), dp(c, 4));
            hl.gravity = Gravity.CENTER_HORIZONTAL;
            hl.bottomMargin = dp(c, 8);
            box.addView(handle, hl);
            FrameLayout all = new FrameLayout(c);
            all.setOnClickListener(v -> dialog.dismiss());
            android.widget.ScrollView scroll = new android.widget.ScrollView(c);
            scroll.setVerticalScrollBarEnabled(false);
            scroll.addView(box);
            box.setClickable(true);
            boolean wide = c.getResources().getDisplayMetrics().widthPixels > dp(c, 600);
            FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(wide ? dp(c, 480) : -1, -2, Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
            lp.setMargins(dp(c, 8), dp(c, 24), dp(c, 8), dp(c, 8));
            all.addView(scroll, lp);
            dialog.setContentView(all);
            Window w = dialog.getWindow();
            if (w != null) {
                w.setLayout(-1, -1);
                w.addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND | WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
                w.setDimAmount(0.6f);
                w.setNavigationBarColor(BG);
            }
            dialog.setOnShowListener(d -> {
                scroll.setTranslationY(scroll.getHeight());
                scroll.animate().translationY(0).setDuration(200).setInterpolator(new android.view.animation.DecelerateInterpolator(1.6f)).start();
            });
        }

        Pop title(String s) {
            TextView t = text(c, s, 20, TEXT, false);
            t.setPadding(dp(c, 16), dp(c, 10), dp(c, 16), dp(c, 12));
            box.addView(t);
            return this;
        }

        Pop say(String s) {
            TextView t = lines(text(c, s, 14, SOFT, false), 6, 20);
            t.setPadding(dp(c, 16), 0, dp(c, 16), dp(c, 10));
            box.addView(t);
            return this;
        }

        /** A line with an icon; closes the pop-up and then does it. */
        Pop line(int icon, String label, String right, Runnable then) {
            LinearLayout r = new LinearLayout(c);
            r.setGravity(Gravity.CENTER_VERTICAL);
            r.setMinimumHeight(dp(c, 48));
            r.setPadding(dp(c, 16), dp(c, 4), dp(c, 16), dp(c, 4));
            r.setBackground(new RippleDrawable(ColorStateList.valueOf(0x22FFFFFF), null, new ColorDrawable(Color.WHITE)));
            ImageView i = new ImageView(c);
            i.setImageResource(icon);
            i.setColorFilter(TEXT);
            r.addView(i, new LinearLayout.LayoutParams(dp(c, 24), dp(c, 24)));
            TextView t = text(c, label, 16, TEXT, false);
            t.setPadding(dp(c, 16), 0, dp(c, 8), 0);
            r.addView(t, new LinearLayout.LayoutParams(0, -2, 1));
            if (right != null) r.addView(text(c, right, 14, SOFT, false));
            r.setOnClickListener(v -> {
                dialog.dismiss();
                then.run();
            });
            box.addView(r);
            return this;
        }

        /** The buttons at the bottom right: the plain one, then the blue one. */
        Pop buttons(String no, Runnable onNo, String yes, Runnable onYes) {
            View line = new View(c);
            line.setBackgroundColor(LINE);
            LinearLayout.LayoutParams ll = new LinearLayout.LayoutParams(-1, Math.max(1, dp(c, 0.7f)));
            ll.topMargin = dp(c, 8);
            box.addView(line, ll);
            LinearLayout r = new LinearLayout(c);
            r.setGravity(Gravity.END | Gravity.CENTER_VERTICAL);
            r.setPadding(dp(c, 16), dp(c, 14), dp(c, 16), dp(c, 6));
            if (no != null) r.addView(pill(c, no, 0, BLUE, v -> {
                dialog.dismiss();
                if (onNo != null) onNo.run();
            }));
            if (yes != null) {
                LinearLayout.LayoutParams yl = new LinearLayout.LayoutParams(-2, -2);
                yl.leftMargin = dp(c, 8);
                r.addView(pill(c, yes, BLUE, 0xFF0F0F0F, v -> {
                    dialog.dismiss();
                    onYes.run();
                }), yl);
            }
            box.addView(r);
            return this;
        }

        Pop show() {
            dialog.show();
            return this;
        }
    }
}
