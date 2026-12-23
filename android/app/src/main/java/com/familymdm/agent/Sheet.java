package com.familymdm.agent;

import android.app.Dialog;
import android.content.Context;
import android.content.DialogInterface;
import android.content.res.ColorStateList;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ListAdapter;
import android.widget.ScrollView;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;

/**
 * LockGuard's pop-up: a sheet that slides up from the bottom, drawn in the chosen look (Theme), instead of the phone maker's
 * dialog. Every pop-up in the app comes from Ui.alertDialog(), which returns this Builder; its methods match
 * AlertDialog.Builder's so the screens didn't need rewriting.
 *
 * Layout: a grab handle, an optional icon, a big title, the message, then the content (a custom view, a list of choices),
 * then the buttons: the main one filled, the others beside it or under it, anything that removes or deletes in red.
 */
final class Sheet extends Dialog {
    private Sheet(Context c) {
        super(c, styleFor(c));
    }

    private static int styleFor(Context c) {
        Theme t = Theme.get(c);
        if (t == Theme.DAYLIGHT) return R.style.AppSheet_Daylight;
        if (t == Theme.MIDNIGHT) return R.style.AppSheet_Midnight;
        if (t == Theme.GARDEN) return R.style.AppSheet_Garden;
        return R.style.AppSheet;
    }

    static final class Builder {
        private final Context c;
        private CharSequence title, message;
        private Drawable icon;
        private boolean tintIcon;
        private View view;
        private CharSequence[] items;
        private int choiceMode; // 0 = plain list, 1 = single choice, 2 = multi choice
        private int checkedItem = -1;
        private boolean[] checkedItems;
        private DialogInterface.OnClickListener itemsListener;
        private DialogInterface.OnMultiChoiceClickListener multiListener;
        private ListAdapter adapter;
        private CharSequence posText, negText, neuText;
        private DialogInterface.OnClickListener posL, negL, neuL;
        private boolean cancelable = true;
        private boolean autoDismiss = true;
        private DialogInterface.OnDismissListener onDismiss;
        private DialogInterface.OnCancelListener onCancel;
        private DialogInterface.OnKeyListener onKey;

        Builder(Context c) {
            this.c = c;
        }

        Context getContext() { return c; }

        Builder setTitle(CharSequence t) { title = t; return this; }
        Builder setTitle(int res) { title = c.getText(res); return this; }
        Builder setMessage(CharSequence m) { message = m; return this; }
        Builder setMessage(int res) { message = c.getText(res); return this; }
        Builder setIcon(Drawable d) { icon = d; tintIcon = false; return this; }
        Builder setIcon(int res) { icon = res == 0 ? null : c.getDrawable(res).mutate(); tintIcon = true; return this; }
        Builder setView(View v) { view = v; return this; }
        Builder setCancelable(boolean b) { cancelable = b; return this; }
        /** false: the buttons don't close the sheet by themselves (the listener calls dismiss() once the input is good). */
        Builder setAutoDismiss(boolean b) { autoDismiss = b; return this; }
        Builder setOnDismissListener(DialogInterface.OnDismissListener l) { onDismiss = l; return this; }
        Builder setOnCancelListener(DialogInterface.OnCancelListener l) { onCancel = l; return this; }
        Builder setOnKeyListener(DialogInterface.OnKeyListener l) { onKey = l; return this; }

        Builder setPositiveButton(CharSequence t, DialogInterface.OnClickListener l) { posText = t; posL = l; return this; }
        Builder setPositiveButton(int res, DialogInterface.OnClickListener l) { return setPositiveButton(c.getText(res), l); }
        Builder setNegativeButton(CharSequence t, DialogInterface.OnClickListener l) { negText = t; negL = l; return this; }
        Builder setNegativeButton(int res, DialogInterface.OnClickListener l) { return setNegativeButton(c.getText(res), l); }
        Builder setNeutralButton(CharSequence t, DialogInterface.OnClickListener l) { neuText = t; neuL = l; return this; }
        Builder setNeutralButton(int res, DialogInterface.OnClickListener l) { return setNeutralButton(c.getText(res), l); }

        Builder setItems(CharSequence[] list, DialogInterface.OnClickListener l) { items = list; choiceMode = 0; itemsListener = l; return this; }
        Builder setSingleChoiceItems(CharSequence[] list, int checked, DialogInterface.OnClickListener l) {
            items = list; choiceMode = 1; checkedItem = checked; itemsListener = l; return this;
        }
        Builder setMultiChoiceItems(CharSequence[] list, boolean[] checked, DialogInterface.OnMultiChoiceClickListener l) {
            items = list; choiceMode = 2; checkedItems = checked != null ? checked : new boolean[list.length]; multiListener = l; return this;
        }
        Builder setAdapter(ListAdapter a, DialogInterface.OnClickListener l) { adapter = a; itemsListener = l; return this; }

        Sheet create() {
            Sheet s = new Sheet(c);
            s.build(this);
            return s;
        }

        Sheet show() {
            Sheet s = create();
            s.show();
            return s;
        }
    }

    private Builder b;
    private final List<Button> buttons = new ArrayList<>();
    private Button posButton, negButton, neuButton;

    /** Same as AlertDialog.getButton(DialogInterface.BUTTON_POSITIVE etc.); null if there is no such button. */
    Button getButton(int which) {
        return which == BUTTON_POSITIVE ? posButton : which == BUTTON_NEGATIVE ? negButton : which == BUTTON_NEUTRAL ? neuButton : null;
    }

    private void build(Builder b) {
        this.b = b;
        Context c = getContext();
        Theme t = Theme.get(c);
        setCancelable(b.cancelable);
        setCanceledOnTouchOutside(b.cancelable);
        if (b.onDismiss != null) setOnDismissListener(b.onDismiss);
        if (b.onCancel != null) setOnCancelListener(b.onCancel);
        if (b.onKey != null) setOnKeyListener(b.onKey);

        LinearLayout sheet = new LinearLayout(c);
        sheet.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(t.light ? t.surface : t.surface);
        float r = Ui.dp(c, Math.max(24, t.radius + 6));
        bg.setCornerRadii(new float[]{r, r, r, r, 0, 0, 0, 0});
        sheet.setBackground(bg);
        int side = Ui.dp(c, 24);
        sheet.setPadding(side, Ui.dp(c, 10), side, Ui.dp(c, 20));

        View handle = new View(c);
        GradientDrawable hb = new GradientDrawable();
        hb.setColor(t.outline);
        hb.setCornerRadius(Ui.dp(c, 3));
        handle.setBackground(hb);
        LinearLayout.LayoutParams hlp = new LinearLayout.LayoutParams(Ui.dp(c, 40), Ui.dp(c, 5));
        hlp.gravity = Gravity.CENTER_HORIZONTAL;
        hlp.bottomMargin = Ui.dp(c, 14);
        sheet.addView(handle, hlp);

        // Everything above the buttons scrolls when it is taller than the screen allows.
        LinearLayout body = new LinearLayout(c);
        body.setOrientation(LinearLayout.VERTICAL);
        ScrollView scroll = new ScrollView(c) {
            @Override
            protected void onMeasure(int w, int h) {
                int max = (int) (getResources().getDisplayMetrics().heightPixels * 0.62f);
                super.onMeasure(w, MeasureSpec.makeMeasureSpec(max, MeasureSpec.AT_MOST));
            }
        };
        scroll.setFillViewport(false);
        scroll.setVerticalScrollBarEnabled(false);
        // When the list is taller than the sheet, fade its bottom edge so it reads as "scroll for more"
        // instead of a card that looks cut off.
        scroll.setVerticalFadingEdgeEnabled(true);
        scroll.setFadingEdgeLength(Ui.dp(c, 36));
        scroll.addView(body);
        sheet.addView(scroll, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        if (b.icon != null) {
            LinearLayout box = new LinearLayout(c);
            box.setGravity(Gravity.CENTER);
            GradientDrawable ib = new GradientDrawable();
            ib.setColor(b.tintIcon ? t.accentContainer : t.surfaceHigh);
            ib.setCornerRadius(Ui.dp(c, 16));
            box.setBackground(ib);
            ImageView iv = new ImageView(c);
            iv.setImageDrawable(b.icon);
            if (b.tintIcon) iv.setColorFilter(t.onAccentContainer);
            int s = Ui.dp(c, b.tintIcon ? 28 : 40);
            box.addView(iv, new LinearLayout.LayoutParams(s, s));
            LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(Ui.dp(c, 56), Ui.dp(c, 56));
            blp.bottomMargin = Ui.dp(c, 14);
            body.addView(box, blp);
        }
        if (!TextUtils.isEmpty(b.title)) {
            TextView tv = new TextView(c);
            tv.setText(b.title);
            tv.setTextSize(22);
            tv.setTypeface(t.heading);
            tv.setTextColor(t.text);
            body.addView(tv);
        }
        if (!TextUtils.isEmpty(b.message)) {
            TextView mv = new TextView(c);
            mv.setText(b.message);
            mv.setTextSize(15);
            mv.setLineSpacing(0f, 1.2f);
            mv.setTextColor(t.muted);
            mv.setTextIsSelectable(false);
            LinearLayout.LayoutParams mlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            mlp.topMargin = Ui.dp(c, TextUtils.isEmpty(b.title) ? 0 : 8);
            body.addView(mv, mlp);
        }
        if (b.items != null) addItems(body, b);
        if (b.adapter != null) addAdapter(body, b);
        if (b.view != null) {
            if (b.view.getParent() instanceof ViewGroup) ((ViewGroup) b.view.getParent()).removeView(b.view);
            if (b.view instanceof EditText) styleField((EditText) b.view);
            LinearLayout.LayoutParams vlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            vlp.topMargin = Ui.dp(c, 16);
            body.addView(b.view, vlp);
        }

        View actions = buttonsArea(c, t, b);
        if (actions != null) {
            LinearLayout.LayoutParams alp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            alp.topMargin = Ui.dp(c, 22);
            sheet.addView(actions, alp);
        }

        requestWindowFeature(Window.FEATURE_NO_TITLE);
        setContentView(sheet);
        Window w = getWindow();
        if (w != null) {
            w.setBackgroundDrawable(new ColorDrawable(0));
            w.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            w.setGravity(Gravity.BOTTOM);
            w.setDimAmount(0.55f);
            w.addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
            w.setWindowAnimations(android.R.style.Animation_InputMethod);
            w.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
                    | (hasField(b.view) ? WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE : 0));
            w.setNavigationBarColor(t.surface);
        }
    }

    private static boolean hasField(View v) {
        if (v == null) return false;
        if (v instanceof EditText) return true;
        if (v instanceof ViewGroup) {
            ViewGroup g = (ViewGroup) v;
            for (int i = 0; i < g.getChildCount(); i++) if (hasField(g.getChildAt(i))) return true;
        }
        return false;
    }

    /** A plain EditText handed straight to setView() gets the app's field look. */
    private void styleField(EditText e) {
        Context c = getContext();
        Theme t = Theme.get(c);
        if (!(e.getBackground() instanceof GradientDrawable)) {
            GradientDrawable g = new GradientDrawable();
            g.setColor(t.bg);
            g.setCornerRadius(Ui.dp(c, 14));
            g.setStroke(Ui.dp(c, 1), t.outline);
            e.setBackground(g);
            e.setPadding(Ui.dp(c, 16), Ui.dp(c, 14), Ui.dp(c, 16), Ui.dp(c, 14));
        }
        e.setTextColor(t.text);
        e.setHintTextColor(t.muted);
        if (e.getTextSize() > Ui.dp(c, 18)) e.setTextSize(16);
    }

    /** setItems / setSingleChoiceItems / setMultiChoiceItems as big tappable rows. */
    private void addItems(LinearLayout body, Builder b) {
        Context c = getContext();
        Theme t = Theme.get(c);
        LinearLayout list = new LinearLayout(c);
        list.setOrientation(LinearLayout.VERTICAL);
        List<ImageView> marks = new ArrayList<>();
        for (int i = 0; i < b.items.length; i++) {
            final int index = i;
            LinearLayout row = new LinearLayout(c);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setGravity(Gravity.CENTER_VERTICAL);
            row.setMinimumHeight(Ui.dp(c, 54));
            row.setPadding(0, Ui.dp(c, 6), 0, Ui.dp(c, 6));
            row.setBackground(rowBackground(c, t, i > 0));
            row.setClickable(true);
            row.setFocusable(true);
            ImageView mark = null;
            if (b.choiceMode != 0) {
                mark = new ImageView(c);
                LinearLayout.LayoutParams mlp = new LinearLayout.LayoutParams(Ui.dp(c, 22), Ui.dp(c, 22));
                mlp.rightMargin = Ui.dp(c, 14);
                row.addView(mark, mlp);
                marks.add(mark);
            }
            TextView tv = new TextView(c);
            tv.setText(b.items[i]);
            tv.setTextSize(16);
            tv.setTextColor(t.text);
            row.addView(tv, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            if (b.choiceMode == 0) {
                TextView arrow = new TextView(c);
                arrow.setText("›");
                arrow.setTextSize(22);
                arrow.setTextColor(t.muted);
                row.addView(arrow);
            }
            row.setOnClickListener(v -> {
                if (b.choiceMode == 2) {
                    b.checkedItems[index] = !b.checkedItems[index];
                    paintMarks(marks, b);
                    if (b.multiListener != null) b.multiListener.onClick(this, index, b.checkedItems[index]);
                } else if (b.choiceMode == 1) {
                    b.checkedItem = index;
                    paintMarks(marks, b);
                    if (b.itemsListener != null) b.itemsListener.onClick(this, index);
                } else {
                    if (b.itemsListener != null) b.itemsListener.onClick(this, index);
                    dismiss();
                }
            });
            LinearLayout.LayoutParams rlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            list.addView(row, rlp);
        }
        paintMarks(marks, b);
        LinearLayout.LayoutParams llp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        llp.topMargin = Ui.dp(c, 12);
        body.addView(list, llp);
    }

    private void paintMarks(List<ImageView> marks, Builder b) {
        Context c = getContext();
        Theme t = Theme.get(c);
        for (int i = 0; i < marks.size(); i++) {
            boolean on = b.choiceMode == 2 ? b.checkedItems[i] : i == b.checkedItem;
            GradientDrawable g = new GradientDrawable();
            if (b.choiceMode == 1) g.setShape(GradientDrawable.OVAL);
            else g.setCornerRadius(Ui.dp(c, 6));
            if (on) g.setColor(t.accent);
            else g.setColor(0);
            g.setStroke(Ui.dp(c, 2), on ? t.accent : t.muted);
            marks.get(i).setBackground(g);
            marks.get(i).setImageDrawable(on ? checkDrawable(c, t.onAccent) : null);
            int p = Ui.dp(c, 3);
            marks.get(i).setPadding(p, p, p, p);
        }
    }

    private static Drawable checkDrawable(Context c, int color) {
        Drawable d = c.getDrawable(R.drawable.ic_check_small);
        if (d != null) {
            d = d.mutate();
            d.setTint(color);
        }
        return d;
    }

    /** setAdapter: each row from the adapter, tappable (lists are short: apps, choices). */
    private void addAdapter(LinearLayout body, Builder b) {
        Context c = getContext();
        Theme t = Theme.get(c);
        LinearLayout list = new LinearLayout(c);
        list.setOrientation(LinearLayout.VERTICAL);
        for (int i = 0; i < b.adapter.getCount(); i++) {
            final int index = i;
            View v = b.adapter.getView(i, null, list);
            if (v instanceof TextView) {
                ((TextView) v).setTextColor(t.text);
                ((TextView) v).setTextSize(16);
            }
            v.setBackground(rowBackground(c, t, i > 0));
            v.setMinimumHeight(Ui.dp(c, 54));
            v.setPadding(0, Ui.dp(c, 8), 0, Ui.dp(c, 8));
            v.setClickable(true);
            v.setOnClickListener(x -> {
                if (b.itemsListener != null) b.itemsListener.onClick(this, index);
                dismiss();
            });
            LinearLayout.LayoutParams rlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            list.addView(v, rlp);
        }
        LinearLayout.LayoutParams llp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        llp.topMargin = Ui.dp(c, 12);
        body.addView(list, llp);
    }

    /** A plain row with a thin line above it (not above the first one). */
    private static Drawable rowBackground(Context c, Theme t, boolean line) {
        android.graphics.drawable.LayerDrawable g = null;
        if (line) {
            g = new android.graphics.drawable.LayerDrawable(new Drawable[] {new android.graphics.drawable.ColorDrawable(t.outline)});
            g.setLayerGravity(0, Gravity.TOP | Gravity.FILL_HORIZONTAL);
            g.setLayerHeight(0, Math.max(1, Ui.dp(c, 1) / 2));
        }
        return new RippleDrawable(ColorStateList.valueOf(Ui.ripple(c)), g, new android.graphics.drawable.ColorDrawable(0xFFFFFFFF));
    }

    /** Words on a button that remove, delete or end something: drawn in red so they are never tapped by mistake. */
    private static boolean isDanger(CharSequence label) {
        String s = label == null ? "" : label.toString().toLowerCase(java.util.Locale.ROOT);
        return s.startsWith("remove") || s.startsWith("delete") || s.startsWith("uninstall") || s.startsWith("wipe")
                || s.startsWith("erase") || s.startsWith("reset") || s.startsWith("block") || s.startsWith("turn off");
    }

    /**
     * The buttons. One: full width. Two: side by side (Cancel on the left, the main one filled on the right). Three: the main
     * one full width on top, the other two side by side under it.
     */
    private View buttonsArea(Context c, Theme t, Builder b) {
        Button pos = b.posText != null ? makeButton(c, b.posText, true, BUTTON_POSITIVE, b.posL) : null;
        Button neu = b.neuText != null ? makeButton(c, b.neuText, pos == null && b.negText == null, BUTTON_NEUTRAL, b.neuL) : null;
        Button neg = b.negText != null ? makeButton(c, b.negText, false, BUTTON_NEGATIVE, b.negL) : null;
        posButton = pos;
        neuButton = neu;
        negButton = neg;
        List<Button> secondary = new ArrayList<>();
        if (neu != null) secondary.add(neu);
        if (neg != null) secondary.add(neg);
        if (pos == null && secondary.isEmpty()) return null;
        LinearLayout col = new LinearLayout(c);
        col.setOrientation(LinearLayout.VERTICAL);
        if (pos != null && secondary.size() == 1) {
            col.addView(pair(c, secondary.get(0), pos));
        } else {
            if (pos != null) col.addView(pos, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
            if (secondary.size() == 2) {
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                lp.topMargin = pos != null ? Ui.dp(c, 10) : 0;
                col.addView(pair(c, secondary.get(1), secondary.get(0)), lp);
            } else if (secondary.size() == 1) {
                col.addView(secondary.get(0), new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
            }
        }
        return col;
    }

    private static LinearLayout pair(Context c, View left, View right) {
        LinearLayout row = new LinearLayout(c);
        row.setOrientation(LinearLayout.HORIZONTAL);
        LinearLayout.LayoutParams l = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        LinearLayout.LayoutParams r = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        r.leftMargin = Ui.dp(c, 10);
        row.addView(left, l);
        row.addView(right, r);
        return row;
    }

    private Button makeButton(Context c, CharSequence label, boolean main, int which, DialogInterface.OnClickListener l) {
        int style = isDanger(label) ? Ui.DANGER : main ? Ui.FILLED : Ui.TONAL;
        Button btn = Ui.button(c, label.toString(), style, v -> {
            if (l != null) l.onClick(this, which);
            if (b.autoDismiss || l == null) dismiss();
        });
        btn.setMinHeight(Ui.dp(c, 54));
        btn.setMinimumHeight(Ui.dp(c, 54));
        btn.setTextSize(15);
        btn.setSingleLine(true);
        btn.setEllipsize(TextUtils.TruncateAt.END);
        buttons.add(btn);
        return btn;
    }
}
