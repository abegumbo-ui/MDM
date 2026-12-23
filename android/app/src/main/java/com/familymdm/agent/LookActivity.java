package com.familymdm.agent;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Shader;
import android.os.Bundle;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * Customize: how LockGuard looks and what Home shows. A ready-made look to start from, then any color, the page behind it, the top of Home, icons,
 * corners, letters, a name and a sign, and which parts Home shows in which order. Everything is seen at once: this page changes too.
 */
public class LookActivity extends Screen implements Ui.SubPage {
    private Look look;
    /** Where the line of ready-made looks was scrolled to, kept while the page is drawn again. */
    private int along;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        look = Look.get(this);
        if (savedInstanceState != null) along = savedInstanceState.getInt("along");
        build();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        out.putInt("along", along);
    }

    @Override
    public void finish() {
        super.finish();
        Page.closing(this);
    }

    /** Keeps the choice and shows it, on this page as well. */
    private void changed(boolean own) {
        if (own) look.id = "own";
        Look.keep(this, look);
        Theme.paintWindow(this);
        build();
    }

    private void build() {
        Page page = new Page(this).back().title("Customize");
        final Theme t = Theme.get(this);
        if (!Look.locked(this)) page.action(R.drawable.ic_shuffle, "Surprise me", v -> surprise());
        if (Look.locked(this)) {
            page.put(Ui.note(this, "Your parent chose how LockGuard looks on this phone."), 0);
            LinearLayout middle = new LinearLayout(this);
            middle.setGravity(Gravity.CENTER);
            middle.addView(new Mini(this, t, false), new LinearLayout.LayoutParams(Ui.dp(this, 200), Ui.dp(this, 350)));
            page.put(middle, 24);
            page.nav(Ui.NAV_HOME).show();
            return;
        }

        // ---- ready-made ----
        List<View> ready = new ArrayList<>();
        if ("own".equals(look.id)) ready.add(phone(look, "Yours", true, v -> {}));
        for (final String[] r : Look.READY) {
            Look x = Look.ready(r[0]);
            x.corners = look.corners;
            x.chart = look.chart;
            ready.add(phone(x, r[1], r[0].equals(look.id), v -> {
                look.take(r[0]);
                changed(false);
            }));
        }
        final View line = Ui.chipLine(this, ready);
        line.addOnLayoutChangeListener(new View.OnLayoutChangeListener() {
            @Override
            public void onLayoutChange(View v, int l, int tp, int r, int b, int ol, int ot, int or, int ob) {
                v.removeOnLayoutChangeListener(this);
                v.scrollTo(along, 0);
                v.setOnScrollChangeListener((x, sx, sy, ox, oy) -> along = sx);
            }
        });
        page.put(line, 0);

        // ---- the color ----
        page.put(Ui.section(this, "Color", "Any color", v -> anyColor()), 20);
        List<View> dots = new ArrayList<>();
        boolean known = false;
        for (String h : Look.COLORS) {
            final int c = Color.parseColor(h);
            known |= c == look.color;
            dots.add(new Dot(this, c, c == look.color, v -> {
                look.color = c;
                changed(true);
            }));
        }
        if (!known) dots.add(0, new Dot(this, look.color, true, v -> anyColor()));
        page.put(Ui.wrapRow(this, dots), 4);

        page.put(Ui.section(this, "Background"), 22);
        page.put(choose(Look.BASES, new String[]{"Auto", "White", "Tint", "Dark", "Black"}, look.base, true, s -> look.base = s, (g, p, w, h, v) -> {
            if ("auto".equals(v)) { // white by day, dark by night
                pagePicture(g, p, with("light", null, null), w, h);
                g.save();
                Path half = new Path();
                half.moveTo(w, 0);
                half.lineTo(w, h);
                half.lineTo(0, h);
                half.close();
                g.clipPath(half);
                pagePicture(g, p, with("dark", null, null), w, h);
                g.restore();
            } else pagePicture(g, p, with(v, null, null), w, h);
        }), 4);

        page.put(Ui.section(this, "Top of Home"), 22);
        page.put(choose(new String[]{"full", "quiet"}, new String[]{"Full color", "Quiet"}, look.top, true, s -> look.top = s, (g, p, w, h, v) -> {
            Theme x = with(null, v, null);
            g.drawColor(x.bg);
            p.setColor(x.hero);
            g.drawRect(0, 0, w, h * 0.66f, p);
            bars(g, p, x, d(12), w - d(12), h * 0.66f - d(8), h * 0.4f);
            for (int i = 0; i < 3; i++) {
                p.setColor(Ui.mix(x.text, x.bg, i == 0 ? 0.8f : 0.35f));
                g.drawRoundRect(d(12) + i * d(30), h - d(12), d(34) + i * d(30), h - d(8), d(2), d(2), p);
            }
        }), 4);
        page.put(choose(Look.CHARTS, new String[]{"Bars", "Clock", "Only the time"}, look.chart, false, s -> look.chart = s, (g, p, w, h, v) -> {
            g.drawColor(t.hero);
            if ("bars".equals(v)) bars(g, p, t, w / 2 - d(38), w / 2 + d(38), h - d(12), h - d(24));
            else if ("clock".equals(v)) {
                float r = d(12);
                p.setStrokeCap(Paint.Cap.ROUND);
                p.setStrokeWidth(d(2.4f));
                for (int i = 0; i < 16; i++) {
                    double a = Math.toRadians(i * 22.5 - 90);
                    float to = r + d(i > 5 && i < 13 ? 4 + (i * 5) % 7 : 0.5f), cx = (float) Math.cos(a), sy = (float) Math.sin(a);
                    p.setColor(Ui.mix(t.heroBar, t.hero, i == 11 ? 1f : i > 5 && i < 13 ? 0.6f : 0.35f));
                    g.drawLine(w / 2 + cx * r, h / 2 + sy * r, w / 2 + cx * to, h / 2 + sy * to, p);
                }
            } else word(g, p, "2h 10m", Ui.BOLD, 19, t.onHero, w, h);
        }), 12);

        page.put(Ui.section(this, "Icons and corners"), 22);
        page.put(choose(new String[]{"one", "colored"}, new String[]{"One color", "Many colors"}, look.icons, true, s -> look.icons = s, (g, p, w, h, v) -> {
            Theme x = with(null, null, v);
            g.drawColor(Ui.soft(this));
            int[] icons = {R.drawable.ic_schedule_tile, R.drawable.ic_apps_tile, R.drawable.ic_browser_tile, R.drawable.ic_bag_tile};
            String[] keys = {"time", "app", "site", "store"};
            for (int i = 0; i < 4; i++) {
                android.graphics.drawable.Drawable o = getDrawable(icons[i]).mutate();
                o.setTint(x.colorfulCards ? x.own(keys[i]) : x.text);
                float cx = w / 2 + (i - 1.5f) * d(31);
                o.setBounds(Math.round(cx - d(11)), Math.round(h / 2 - d(11)), Math.round(cx + d(11)), Math.round(h / 2 + d(11)));
                o.draw(g);
            }
        }), 4);
        page.put(choose(new String[]{"soft", "round", "square"}, new String[]{"Soft", "Round", "Square"}, look.corners, false, s -> look.corners = s, (g, p, w, h, v) -> {
            g.drawColor(Ui.soft(this));
            float bw = d(58), bh = d(26), r = "round".equals(v) ? bh / 2 : "square".equals(v) ? d(2) : d(8);
            p.setColor(t.accent);
            g.drawRoundRect((w - bw) / 2, (h - bh) / 2, (w + bw) / 2, (h + bh) / 2, r, r, p);
        }), 12);

        page.put(Ui.section(this, "Letters"), 22);
        page.put(choose(Look.LETTERS, new String[]{"Clean", "Phone's", "Book", "Typed", "Hand"}, look.letters, null, s -> look.letters = s, (g, p, w, h, v) -> {
            g.drawColor(Ui.soft(this));
            word(g, p, "Ag", Ui.face(this, v, true), 21, t.text, w, h);
        }), 4);
        page.put(choose(new String[]{"90", "100", "112", "125"}, new String[]{"Small", "Normal", "Large", "Largest"}, String.valueOf(look.text), null, s -> look.text = Integer.parseInt(s), (g, p, w, h, v) -> {
            g.drawColor(Ui.soft(this));
            word(g, p, "A", Ui.BOLD, Integer.parseInt(v) * 0.6f - 38, t.text, w, h);
        }), 12);

        // ---- Home ----
        page.put(Ui.section(this, "Name on Home"), 20);
        page.put(nameLine(t), 4);
        page.put(Ui.section(this, "What Home shows"), 20);
        List<String> parts = new ArrayList<>(look.home);
        for (String p : Look.PARTS) if (!parts.contains(p)) parts.add(p);
        for (String p : parts) page.put(part(p), 0);

        page.put(Ui.button(this, "Start over", Ui.TONAL, v -> {
            look = new Look();
            Look.keep(this, look);
            recreate();
        }), 26);
        page.nav(Ui.NAV_HOME).show();
    }

    /** A look nobody thought of: any color, page, top and corners. */
    private void surprise() {
        java.util.Random any = new java.util.Random();
        look.color = Color.HSVToColor(new float[]{any.nextInt(360), 0.45f + any.nextFloat() * 0.55f, 0.35f + any.nextFloat() * 0.65f});
        look.base = Look.BASES[1 + any.nextInt(Look.BASES.length - 1)];
        look.top = any.nextInt(4) == 0 ? "quiet" : "full";
        look.icons = any.nextBoolean() ? "one" : "colored";
        look.corners = new String[]{"soft", "round", "square"}[any.nextInt(3)];
        look.chart = any.nextInt(3) == 0 ? "clock" : "bars";
        changed(true);
    }

    /** Home in a look, small, with its name under it. */
    private View phone(Look l, String name, boolean on, View.OnClickListener press) {
        Theme t = Theme.get(this);
        LinearLayout one = new LinearLayout(this);
        one.setOrientation(LinearLayout.VERTICAL);
        one.setGravity(Gravity.CENTER_HORIZONTAL);
        one.setClickable(true);
        one.setFocusable(true);
        one.setContentDescription(name + (on ? ", chosen" : ""));
        one.addView(new Mini(this, new Theme(l, Theme.night(this)), on), new LinearLayout.LayoutParams(Ui.dp(this, 96), Ui.dp(this, 168)));
        TextView words = Ui.text(this, name, 14, on, on ? t.text : t.muted);
        words.setGravity(Gravity.CENTER);
        Ui.add(one, words, 6);
        one.setOnClickListener(press);
        return Ui.springy(one);
    }

    /** The sign and the name that Home begins with. */
    private View nameLine(Theme t) {
        LinearLayout line = new LinearLayout(this);
        line.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout sign = new LinearLayout(this);
        sign.setGravity(Gravity.CENTER);
        sign.setBackground(Ui.press(this, Ui.soft(this), t.buttonRadius));
        sign.setContentDescription("The sign in front of the name");
        if (look.sign.isEmpty()) sign.addView(Ui.icon(this, R.drawable.ic_mark, t.text), new LinearLayout.LayoutParams(Ui.dp(this, 24), Ui.dp(this, 24)));
        else sign.addView(emoji(look.sign, 22));
        sign.setOnClickListener(v -> pickSign());
        line.addView(Ui.springy(sign), new LinearLayout.LayoutParams(Ui.dp(this, 52), Ui.dp(this, 52)));
        final EditText name = Ui.field(this, "LockGuard");
        name.setText(look.name);
        name.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(24)});
        name.setImeOptions(android.view.inputmethod.EditorInfo.IME_ACTION_DONE);
        name.addTextChangedListener(new android.text.TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) {}
            @Override public void onTextChanged(CharSequence s, int a, int b, int c) {}
            @Override public void afterTextChanged(android.text.Editable s) {
                look.name = s.toString().trim();
                Look.keep(LookActivity.this, look);
                Theme.paintWindow(LookActivity.this);
            }
        });
        LinearLayout.LayoutParams nl = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        nl.leftMargin = Ui.dp(this, 8);
        line.addView(name, nl);
        return line;
    }

    private interface Set {
        void to(String value);
    }

    /** Draws what a choice looks like, in a box this wide and high. */
    private interface Picture {
        void draw(Canvas g, Paint p, float w, float h, String value);
    }

    private float d(float v) {
        return Ui.px(this, v);
    }

    /** The look that is on, with one thing different. */
    private Theme with(String base, String top, String icons) {
        Look l = Look.from(look.json());
        if (base != null) l.base = base;
        if (top != null) l.top = top;
        if (icons != null) l.icons = icons;
        return new Theme(l, Theme.night(this));
    }

    /** A page in this look: the strong color, a line of words and a softer tile. */
    private void pagePicture(Canvas g, Paint p, Theme x, float w, float h) {
        g.drawColor(x.bg);
        p.setColor(x.hero);
        g.drawRect(0, 0, w, h * 0.4f, p);
        p.setColor(Ui.mix(x.text, x.bg, 0.8f));
        g.drawRoundRect(d(9), h * 0.4f + d(8), w * 0.72f, h * 0.4f + d(12), d(2), d(2), p);
        p.setColor(x.surfaceHigh);
        g.drawRoundRect(d(9), h * 0.4f + d(17), w - d(9), h * 0.4f + d(26), d(3), d(3), p);
    }

    private void bars(Canvas g, Paint p, Theme x, float left, float right, float base, float tall) {
        float[] v = {0.18f, 0.35f, 0.7f, 1f, 0.6f, 0.82f, 0.45f};
        float slot = (right - left) / v.length, bw = Math.min(slot * 0.62f, d(8));
        for (int i = 0; i < v.length; i++) {
            p.setColor(Ui.mix(x.heroBar, x.hero, i == 5 ? 1f : 0.5f));
            float bx = left + slot * i + (slot - bw) / 2;
            g.drawRoundRect(bx, base - v[i] * tall, bx + bw, base, bw / 2, bw / 2, p);
        }
    }

    private void word(Canvas g, Paint p, String s, android.graphics.Typeface face, float size, int color, float w, float h) {
        p.setTypeface(face);
        p.setTextSize(d(size));
        p.setTextAlign(Paint.Align.CENTER);
        p.setColor(color);
        g.drawText(s, w / 2, h / 2 - (p.ascent() + p.descent()) / 2, p);
    }

    /**
     * One of a few, each a small picture of what it does with its name under it. own: choosing it makes this a look of one's own; null: the
     * letters change, so the whole screen is made again.
     */
    private View choose(String[] values, String[] labels, String now, Boolean own, Set set, Picture picture) {
        final Theme t = Theme.get(this);
        LinearLayout row = new LinearLayout(this);
        row.setClipChildren(false);
        for (int i = 0; i < values.length; i++) {
            final String v = values[i];
            final boolean on = v.equals(now);
            LinearLayout one = new LinearLayout(this);
            one.setOrientation(LinearLayout.VERTICAL);
            one.setClickable(true);
            one.setFocusable(true);
            one.setContentDescription(labels[i] + (on ? ", chosen" : ""));
            one.addView(new Framed(this, v, on, picture), new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(this, 62)));
            TextView name = Ui.oneLine(Ui.text(this, labels[i], 13, on, on ? t.text : t.muted));
            name.setGravity(Gravity.CENTER);
            Ui.add(one, name, 5);
            one.setOnClickListener(x -> {
                if (on) return;
                set.to(v);
                if (own != null) {
                    changed(own);
                    return;
                }
                Look.keep(this, look);
                recreate();
            });
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
            if (i > 0) lp.leftMargin = Ui.dp(this, 6);
            row.addView(Ui.springy(one), lp);
        }
        return row;
    }

    /** The picture of a choice in its frame: a thin line around it, a strong one a little away from it when it is the one that is on. */
    private static final class Framed extends View {
        private final String value;
        private final boolean on;
        private final Picture picture;
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);

        Framed(Context c, String value, boolean on, Picture picture) {
            super(c);
            this.value = value;
            this.on = on;
            this.picture = picture;
        }

        @Override
        protected void onDraw(Canvas g) {
            Theme t = Theme.get(getContext());
            float d = Ui.px(getContext(), 1), e = 4 * d, w = getWidth() - 2 * e, h = getHeight() - 2 * e, r = Math.min(12, t.buttonRadius) * d;
            g.save();
            g.translate(e, e);
            Path box = new Path();
            box.addRoundRect(0, 0, w, h, r, r, Path.Direction.CW);
            g.save();
            g.clipPath(box);
            paint.setStyle(Paint.Style.FILL);
            picture.draw(g, paint, w, h, value);
            g.restore();
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth((on ? 2.5f : 1f) * d);
            paint.setColor(on ? t.text : Ui.mix(t.text, t.bg, 0.15f));
            float o = on ? 2.7f * d : 0;
            g.drawRoundRect(-o, -o, w + o, h + o, r + o, r + o, paint);
            g.restore();
        }
    }

    private TextView emoji(String s, int size) {
        TextView e = new TextView(this);
        e.setText(s);
        e.setTextSize(size);
        e.setIncludeFontPadding(false);
        e.setTextColor(Theme.get(this).text);
        return e;
    }

    /** One part of Home: its name, an arrow that moves it up, and whether it is shown. */
    private View part(final String key) {
        final Theme t = Theme.get(this);
        final String[] w = "most".equals(key) ? new String[]{"Most used apps", "The three used most today"}
                : "next".equals(key) ? new String[]{"Coming up", "School, bedtime, limits"}
                : "ask".equals(key) ? new String[]{"Ask your parent", "More time, an app, a website"}
                : new String[]{"Your requests", "With your parent's answers"};
        final boolean on = look.home.contains(key);
        LinearLayout end = new LinearLayout(this);
        end.setGravity(Gravity.CENTER_VERTICAL);
        if (on && look.home.indexOf(key) > 0) {
            ImageView up = Ui.icon(this, R.drawable.ic_send, t.muted);
            int p = Ui.dp(this, 12);
            up.setPadding(p, p, p, p);
            up.setContentDescription("Move " + w[0] + " up");
            up.setBackground(Ui.press(this, 0, 24));
            up.setOnClickListener(v -> {
                int i = look.home.indexOf(key);
                look.home.remove(i);
                look.home.add(i - 1, key);
                changed(false);
            });
            end.addView(up, new LinearLayout.LayoutParams(Ui.dp(this, 48), Ui.dp(this, 48)));
        }
        android.widget.Switch s = Ui.toggle(this);
        s.setChecked(on);
        s.setContentDescription(w[0]);
        s.setOnCheckedChangeListener((b, yes) -> {
            look.home.remove(key);
            if (yes) look.home.add(key);
            s.postDelayed(() -> changed(false), 180); // the switch gets there first
        });
        LinearLayout.LayoutParams sl = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        sl.leftMargin = Ui.dp(this, 4);
        end.addView(s, sl);
        return Ui.item(this, null, w[0], w[1], end, v -> s.setChecked(!s.isChecked()));
    }

    /** The shield, or an emoji. */
    private void pickSign() {
        final Sheet[] sheet = new Sheet[1];
        final Theme t = Theme.get(this);
        List<View> all = new ArrayList<>();
        for (final String s : new String[]{"", "😀", "😎", "🦁", "🐶", "🐱", "🦄", "🐼", "⭐", "🌈", "⚡", "🔥", "🌙", "☀️", "🌸", "🌵", "⚽", "🏀", "🎸", "🎨", "🚀", "🚗", "🎮", "📚", "🍕", "🍉", "💎", "👑", "❤️", "💙"}) {
            LinearLayout b = new LinearLayout(this);
            b.setGravity(Gravity.CENTER);
            b.setBackground(Ui.press(this, s.equals(look.sign) ? t.accentContainer : t.light ? t.surface : t.surfaceHigh, t.buttonRadius));
            if (s.isEmpty()) b.addView(Ui.icon(this, R.drawable.ic_mark, t.text), new LinearLayout.LayoutParams(Ui.dp(this, 24), Ui.dp(this, 24)));
            else b.addView(emoji(s, 22));
            b.setMinimumWidth(Ui.dp(this, 45));
            b.setMinimumHeight(Ui.dp(this, 46));
            b.setContentDescription(s.isEmpty() ? "The shield" : s);
            b.setOnClickListener(v -> {
                sheet[0].dismiss();
                look.sign = s;
                changed(false);
            });
            all.add(Ui.springy(b));
        }
        final EditText own = Ui.field(this, "Or type your own emoji");
        own.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(8)});
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        Ui.add(box, Ui.wrapRow(this, all), 0);
        Ui.add(box, own, 16);
        sheet[0] = Ui.alertDialog(this).setTitle("A sign for Home").setView(box).setKeyboard(false).setNegativeButton("Cancel", null).setPositiveButton("Use mine", (d, w) -> {
            String s = own.getText().toString().trim();
            if (s.isEmpty()) return;
            look.sign = s;
            changed(false);
        }).show();
    }

    private void anyColor() {
        final Pick pick = new Pick(this, look.color);
        final EditText hex = Ui.field(this, "#1A4796");
        hex.setText(Look.hex(look.color));
        final boolean[] mine = {false};
        pick.told = c -> {
            mine[0] = true;
            hex.setText(Look.hex(c));
            mine[0] = false;
        };
        hex.addTextChangedListener(new android.text.TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) {}
            @Override public void onTextChanged(CharSequence s, int a, int b, int c) {}
            @Override public void afterTextChanged(android.text.Editable s) {
                if (mine[0] || !s.toString().trim().matches("#?[0-9a-fA-F]{6}")) return;
                pick.set(Color.parseColor("#" + s.toString().trim().replace("#", "")));
            }
        });
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.addView(pick, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(this, 250)));
        Ui.add(box, hex, 16);
        Ui.alertDialog(this).setTitle("Any color").setView(box).setKeyboard(false).setNegativeButton("Cancel", null).setPositiveButton("Use it", (d, w) -> {
            look.color = pick.color();
            changed(true);
        }).show();
    }

    /** A color to press; the chosen one has a ring. */
    private static final class Dot extends View {
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final int color;
        private final boolean on;

        Dot(Context c, int color, boolean on, OnClickListener l) {
            super(c);
            this.color = color;
            this.on = on;
            setOnClickListener(l);
            setContentDescription(Look.hex(color) + (on ? ", chosen" : ""));
            Ui.springy(this);
        }

        @Override
        protected void onMeasure(int w, int h) {
            int s = Ui.dp(getContext(), 46);
            setMeasuredDimension(s, s);
        }

        @Override
        protected void onDraw(Canvas g) {
            Theme t = Theme.get(getContext());
            float d = Ui.px(getContext(), 1), c = getWidth() / 2f, r = on ? c - 6 * d : c - 1.5f * d;
            paint.setStyle(Paint.Style.FILL);
            paint.setColor(color);
            g.drawCircle(c, c, r, paint);
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(on ? 2.5f * d : d);
            paint.setColor(on ? t.text : Ui.mix(t.text, color, 0.14f));
            g.drawCircle(c, c, on ? c - 1.5f * d : r, paint);
        }
    }

    /** Any color: how strong and how bright in the square, which one in the bar under it. */
    private static final class Pick extends View {
        interface Told {
            void color(int c);
        }

        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final float[] hsv = new float[3];
        private Told told;
        private boolean bar;

        Pick(Context c, int color) {
            super(c);
            Color.colorToHSV(color, hsv);
        }

        int color() {
            return Color.HSVToColor(hsv);
        }

        void set(int color) {
            Color.colorToHSV(color, hsv);
            invalidate();
        }

        private float d(float v) {
            return Ui.px(getContext(), v);
        }

        @Override
        protected void onDraw(Canvas g) {
            float w = getWidth(), h = getHeight() - d(46), r = d(14);
            paint.setStyle(Paint.Style.FILL);
            paint.setShader(new LinearGradient(0, 0, w, 0, Color.WHITE, Color.HSVToColor(new float[]{hsv[0], 1f, 1f}), Shader.TileMode.CLAMP));
            g.drawRoundRect(0, 0, w, h, r, r, paint);
            paint.setShader(new LinearGradient(0, 0, 0, h, 0x00000000, 0xFF000000, Shader.TileMode.CLAMP));
            g.drawRoundRect(0, 0, w, h, r, r, paint);
            int[] all = new int[13];
            for (int i = 0; i < 13; i++) all[i] = Color.HSVToColor(new float[]{i * 30f % 360, 1f, 1f});
            float y = getHeight() - d(26);
            paint.setShader(new LinearGradient(0, 0, w, 0, all, null, Shader.TileMode.CLAMP));
            g.drawRoundRect(0, y, w, y + d(20), d(10), d(10), paint);
            paint.setShader(null);
            knob(g, Math.max(d(11), Math.min(w - d(11), hsv[1] * w)), Math.max(d(11), Math.min(h - d(11), (1 - hsv[2]) * h)), color());
            knob(g, Math.max(d(11), Math.min(w - d(11), hsv[0] / 360f * w)), y + d(10), Color.HSVToColor(new float[]{hsv[0], 1f, 1f}));
        }

        private void knob(Canvas g, float x, float y, int color) {
            paint.setStyle(Paint.Style.FILL);
            paint.setColor(0x33000000);
            g.drawCircle(x, y, d(13.5f), paint);
            paint.setColor(Color.WHITE);
            g.drawCircle(x, y, d(12.5f), paint);
            paint.setColor(color);
            g.drawCircle(x, y, d(9), paint);
        }

        @Override
        public boolean onTouchEvent(MotionEvent e) {
            float w = getWidth(), h = getHeight() - d(46);
            if (e.getActionMasked() == MotionEvent.ACTION_DOWN) {
                bar = e.getY() > h + d(6);
                getParent().requestDisallowInterceptTouchEvent(true); // not a scroll of the pop-up
            }
            float x = Math.max(0, Math.min(1, e.getX() / w));
            if (bar) hsv[0] = Math.min(359.9f, x * 360f);
            else {
                hsv[1] = x;
                hsv[2] = 1 - Math.max(0, Math.min(1, e.getY() / h));
            }
            invalidate();
            if (told != null) told.color(color());
            return true;
        }
    }

    /** Home in this look, small: the strong color with the figure and the hours, rows of apps, the bar at the bottom. */
    static final class Mini extends View {
        private static final float[] HOURS = {0, 0, 0, 0.12f, 0.3f, 0.62f, 1f, 0.7f, 0.85f, 0.55f, 0, 0, 0, 0};
        private static final int[] APPS = {0xFFFF3B30, 0xFF3D8BFF, 0xFF34B56A};
        private final Theme t;
        private final boolean on;
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);

        Mini(Context c, Theme t, boolean on) {
            super(c);
            this.t = t;
            this.on = on;
        }

        private void box(Canvas g, float x, float y, float w, float h, float r, int color) {
            paint.setColor(color);
            g.drawRoundRect(x, y, x + w, y + h, r, r, paint);
        }

        @Override
        protected void onDraw(Canvas g) {
            Theme now = Theme.get(getContext());
            float dp = Ui.px(getContext(), 1), h = getHeight() - 8 * dp, w = Math.min(getWidth() - 8 * dp, h * 0.56f), u = w / 98f; // drawn for 98 wide
            float x = (getWidth() - w) / 2f, y = 4 * dp, r = 14 * u, in = 9 * u;
            Path phone = new Path();
            phone.addRoundRect(x, y, x + w, y + h, r, r, Path.Direction.CW);
            g.save();
            g.clipPath(phone);
            g.drawColor(t.bg);
            boolean clock = "clock".equals(t.look.chart), plain = "none".equals(t.look.chart);
            float top = h * (plain ? 0.36f : 0.5f);
            paint.setColor(t.hero);
            g.drawRect(x, y, x + w, y + top, paint);
            paint.setTypeface(Ui.BOLD);
            paint.setLetterSpacing(-0.04f);
            if (clock) {
                float cx = x + w / 2, cy = y + top / 2 + u, from = 24 * u;
                paint.setStrokeCap(Paint.Cap.ROUND);
                paint.setStrokeWidth(3 * u);
                for (int i = 0; i < 24; i++) {
                    double a = Math.toRadians(i * 15 - 90 + 7.5);
                    float v = i >= 8 && i < 8 + HOURS.length ? HOURS[i - 8 + 3 < HOURS.length ? i - 8 + 3 : 0] : 0, to = from + v * 9 * u;
                    paint.setColor(v == 0 ? Ui.mix(t.onHero, t.hero, 0.35f) : i == 14 ? t.heroBar : Ui.mix(t.heroBar, t.hero, 0.6f));
                    if (v == 0) g.drawCircle(cx + (float) Math.cos(a) * from, cy + (float) Math.sin(a) * from, u, paint);
                    else g.drawLine(cx + (float) Math.cos(a) * from, cy + (float) Math.sin(a) * from, cx + (float) Math.cos(a) * to, cy + (float) Math.sin(a) * to, paint);
                }
                paint.setColor(t.onHero);
                paint.setTextSize(11 * u);
                paint.setTextAlign(Paint.Align.CENTER);
                g.drawText("2h 10m", cx, cy + 4 * u, paint);
                paint.setTextAlign(Paint.Align.LEFT);
            } else {
                box(g, x + in, y + 11 * u, 30 * u, 4 * u, 2 * u, Ui.mix(t.onHero, t.hero, 0.6f));
                paint.setColor(t.onHero);
                paint.setTextSize(20 * u);
                g.drawText("2h 10m", x + in - u, y + 35 * u, paint);
                if (plain) box(g, x + in, y + 44 * u, 52 * u, 4 * u, 2 * u, Ui.mix(t.onHero, t.hero, 0.6f));
                else {
                    float slot = (w - 2 * in) / HOURS.length, base = y + top - 8 * u, tall = Math.min(26 * u, base - y - 43 * u);
                    for (int i = 0; i < HOURS.length; i++) {
                        float bx = x + in + slot * i, bw = slot * 0.62f;
                        if (HOURS[i] == 0) box(g, bx, base - 1.8f * u, 1.8f * u, 1.8f * u, u, Ui.mix(t.onHero, t.hero, 0.4f));
                        else box(g, bx, base - HOURS[i] * tall, bw, HOURS[i] * tall, bw / 2, i == 9 ? t.heroBar : Ui.mix(t.heroBar, t.hero, 0.5f));
                    }
                }
            }
            paint.setLetterSpacing(0f);
            for (int i = 0; i < 4; i++) {
                float ly = y + top + 9 * u + i * 16 * u;
                if (ly + 12 * u > y + h - 16 * u) break;
                box(g, x + in, ly, 11 * u, 11 * u, "square".equals(t.look.corners) ? u : 3.5f * u, APPS[i % 3]);
                box(g, x + in + 16 * u, ly + 3.5f * u, (34 - i * 6) * u, 4 * u, 2 * u, Ui.mix(t.text, t.bg, 0.75f));
                box(g, x + w - in - 14 * u, ly + 3.5f * u, 14 * u, 4 * u, 2 * u, Ui.mix(t.muted, t.bg, 0.6f));
            }
            for (int i = 0; i < 4; i++) box(g, x + w / 4 * (i + 0.5f) - 3.5f * u, y + h - 12 * u, 7 * u, 7 * u, 2.2f * u, i == 0 ? t.text : Ui.mix(t.muted, t.bg, 0.6f));
            g.restore();
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth((on ? 3 : 1) * dp);
            paint.setColor(on ? now.text : Ui.mix(now.text, now.bg, 0.16f));
            float o = on ? 1.5f * dp : 0;
            g.drawRoundRect(x - o, y - o, x + w + o, y + h + o, r + o, r + o, paint);
            paint.setStyle(Paint.Style.FILL);
        }
    }
}
