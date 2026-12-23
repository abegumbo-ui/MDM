package com.familymdm.agent;

import android.app.Dialog;
import android.content.Context;
import android.content.DialogInterface;
import android.content.res.ColorStateList;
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
 * dialog. Pressing beside it closes it. Every pop-up in the app comes from Ui.alertDialog(), which returns this Builder; its methods match
 * AlertDialog.Builder's so the screens didn't need rewriting.
 *
 * Layout: a grab handle, an optional icon, a big title, the message, then the content (a custom view, a list of choices),
 * then the buttons: the main one filled, the others beside it or under it, anything that removes or deletes in red.
 */
final class Sheet extends Dialog {
    private Sheet(Context c) {
        super(c, Theme.get(c).light ? R.style.AppSheet_Light : R.style.AppSheet);
        Theme.letters(getContext(), Theme.get(c));
    }

    static final class Builder {
        private final Context c;
        private CharSequence title, message;
        private Drawable icon;
        private boolean tintIcon;
        private View view;
        private CharSequence[] items;
        private List<Integer> itemIcons;
        private int choiceMode; // 0 = plain list, 1 = single choice, 2 = multi choice
        private int checkedItem = -1;
        private boolean[] checkedItems;
        private DialogInterface.OnClickListener itemsListener;
        private DialogInterface.OnMultiChoiceClickListener multiListener;
        private ListAdapter adapter;
        private CharSequence posText, negText, neuText;
        private DialogInterface.OnClickListener posL, negL, neuL;
        private boolean cancelable = true;
        private boolean autoDismiss = true, keyboard = true;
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
        /** false: a field in it is not the main thing, so the keyboard waits until it is pressed. */
        Builder setKeyboard(boolean b) { keyboard = b; return this; }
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
        /** One of our icons in front of each of setItems()'s lines. */
        Builder setItemIcons(List<Integer> icons) { itemIcons = icons; return this; }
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
        bg.setColor(fill(t));
        float r = Ui.dp(c, t.sheet);
        bg.setCornerRadii(new float[]{r, r, r, r, 0, 0, 0, 0});
        sheet.setBackground(bg);
        int side = Ui.dp(c, 24);
        sheet.setPadding(side, Ui.dp(c, 9), side, Ui.dp(c, 18));

        View handle = new View(c);
        GradientDrawable hb = new GradientDrawable();
        hb.setColor(Ui.mix(t.text, fill(t), 0.2f));
        hb.setCornerRadius(Ui.dp(c, 3));
        handle.setBackground(hb);
        LinearLayout.LayoutParams hlp = new LinearLayout.LayoutParams(Ui.dp(c, 36), Ui.dp(c, 4));
        hlp.gravity = Gravity.CENTER_HORIZONTAL;
        hlp.bottomMargin = Ui.dp(c, 18);
        sheet.addView(handle, hlp);

        // Everything above the buttons scrolls when it is taller than the screen allows.
        LinearLayout body = new LinearLayout(c);
        body.setOrientation(LinearLayout.VERTICAL);
        ScrollView scroll = new ScrollView(c) {
            @Override
            protected void onMeasure(int w, int h) {
                int max = (int) (getResources().getDisplayMetrics().heightPixels * 0.74f);
                if (MeasureSpec.getMode(h) != MeasureSpec.UNSPECIFIED) max = Math.min(max, MeasureSpec.getSize(h));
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
        // weight: when there is little room (the keyboard is up) this part gets smaller and scrolls, and the buttons stay.
        sheet.addView(scroll, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        if (b.icon != null) {
            LinearLayout box = new LinearLayout(c);
            box.setGravity(Gravity.CENTER);
            GradientDrawable ib = new GradientDrawable();
            ib.setColor(b.tintIcon ? t.accentContainer : t.surfaceHigh);
            ib.setCornerRadius(Ui.dp(c, t.radius));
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
            tv.setTypeface(Ui.BOLD);
            tv.setLetterSpacing(-0.018f);
            tv.setLineSpacing(0f, 1.02f);
            tv.setTextColor(t.text);
            body.addView(tv);
        }
        if (!TextUtils.isEmpty(b.message)) {
            TextView mv = new TextView(c);
            mv.setText(b.message);
            mv.setTextSize(15);
            mv.setTypeface(Ui.REGULAR);
            mv.setLineSpacing(0f, 1.16f);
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
            vlp.topMargin = Ui.dp(c, TextUtils.isEmpty(b.title) && TextUtils.isEmpty(b.message) ? 0 : 18);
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
            w.setWindowAnimations(R.style.SheetMotion);
            w.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
                    | (b.keyboard && hasField(b.view) ? WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE : 0));
            // Down to the edge of the screen, behind the phone's own bar or handle, with the buttons above it (and above the keyboard).
            w.setNavigationBarColor(0);
            int bars = View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
            w.getDecorView().setSystemUiVisibility(t.light ? bars | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : bars);
            if (android.os.Build.VERSION.SDK_INT >= 30) {
                WindowManager.LayoutParams lp = w.getAttributes();
                lp.setFitInsetsTypes(android.view.WindowInsets.Type.statusBars() | android.view.WindowInsets.Type.ime()); // on top of the keyboard when that is up
                w.setAttributes(lp);
            } else w.addFlags(WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN);
            if (android.os.Build.VERSION.SDK_INT >= 29) w.setNavigationBarContrastEnforced(false);
            final int own = barBelow();
            sheet.setPadding(sheet.getPaddingLeft(), sheet.getPaddingTop(), sheet.getPaddingRight(), Ui.dp(c, 16) + own);
            w.getDecorView().setOnApplyWindowInsetsListener((v, in) -> {
                boolean typing = android.os.Build.VERSION.SDK_INT >= 30 && in.isVisible(android.view.WindowInsets.Type.ime());
                int below = android.os.Build.VERSION.SDK_INT >= 30 ? in.getInsets(android.view.WindowInsets.Type.navigationBars()).bottom : in.getSystemWindowInsetBottom();
                final int room = Ui.dp(c, 16) + (typing ? 0 : Math.max(own, below));
                // A moment later: asked for right here, in the middle of a layout, the window would keep its old height.
                if (sheet.getPaddingBottom() != room) sheet.post(() -> sheet.setPadding(sheet.getPaddingLeft(), sheet.getPaddingTop(), sheet.getPaddingRight(), room));
                return v.onApplyWindowInsets(in);
            });
        }
    }

    /** How high the phone's own bar (or the handle) at the bottom is, asked of the screen this pop-up is on. */
    private int barBelow() {
        Context x = getContext();
        while (x instanceof android.content.ContextWrapper && !(x instanceof android.app.Activity)) x = ((android.content.ContextWrapper) x).getBaseContext();
        if (!(x instanceof android.app.Activity) || ((android.app.Activity) x).getWindow() == null) return 0;
        android.view.WindowInsets in = ((android.app.Activity) x).getWindow().getDecorView().getRootWindowInsets();
        return in == null ? 0 : in.getStableInsetBottom();
    }

    /** The pop-up's own color: the page's on a light look, a step lighter than the page on a dark one. */
    static int fill(Theme t) {
        return t.light ? t.bg : t.surface;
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
        if (!(e.getBackground() instanceof android.graphics.drawable.StateListDrawable)) { // not one of Ui.field()
            e.setBackground(Ui.fieldBox(c, Ui.soft(c), t.link, t.buttonRadius));
            Ui.cursor(e, t.link);
            e.setTypeface(Ui.REGULAR);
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
            row.setBackground(rowBackground(c, t, i > 0 && b.itemIcons == null));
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
            boolean danger = b.choiceMode == 0 && isDanger(b.items[i]);
            if (b.itemIcons != null && i < b.itemIcons.size()) {
                LinearLayout.LayoutParams il = new LinearLayout.LayoutParams(Ui.dp(c, 23), Ui.dp(c, 23));
                il.rightMargin = Ui.dp(c, 16);
                row.addView(Ui.icon(c, b.itemIcons.get(i), danger ? t.error : Ui.iconTint(c, String.valueOf(b.items[i]))), il);
            }
            TextView tv = Ui.text(c, b.items[i], 16, false, danger ? t.error : t.text);
            tv.setLineSpacing(0f, 1.08f);
            row.addView(tv, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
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
        llp.topMargin = Ui.dp(c, TextUtils.isEmpty(b.title) && TextUtils.isEmpty(b.message) ? 0 : 12);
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
            g.setStroke(Ui.dp(c, 2), on ? t.accent : Ui.mix(t.muted, fill(t), 0.6f));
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
                ((TextView) v).setTypeface(Ui.REGULAR);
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
            g = new android.graphics.drawable.LayerDrawable(new Drawable[] {new android.graphics.drawable.ColorDrawable(Ui.mix(t.text, fill(t), 0.09f))});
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
        if (pos != null && secondary.size() == 1 && fit(c, pos, secondary.get(0))) {
            col.addView(pair(c, secondary.get(0), pos));
        } else {
            if (pos != null) col.addView(pos, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
            if (secondary.size() == 2 && !fit(c, secondary.get(0), secondary.get(1))) {
                for (int i = 1; i >= 0; i--) {
                    LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                    lp.topMargin = col.getChildCount() > 0 ? Ui.dp(c, 10) : 0;
                    col.addView(secondary.get(i), lp);
                }
            } else if (secondary.size() == 2) {
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                lp.topMargin = pos != null ? Ui.dp(c, 10) : 0;
                col.addView(pair(c, secondary.get(1), secondary.get(0)), lp);
            } else if (secondary.size() == 1) {
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                lp.topMargin = pos != null ? Ui.dp(c, 10) : 0;
                col.addView(secondary.get(0), lp);
            }
        }
        return col;
    }

    /** Do both names fit on half the width of the pop-up? (Large letters: then one goes under the other instead of being cut off.) */
    private static boolean fit(Context c, Button a, Button b) {
        float room = (c.getResources().getDisplayMetrics().widthPixels - 2 * Ui.dp(c, 24) - Ui.dp(c, 10)) / 2f;
        for (Button x : new Button[]{a, b}) if (x.getPaint().measureText(x.getText().toString()) + x.getPaddingLeft() + x.getPaddingRight() > room) return false;
        return true;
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
        if (label.length() > 14) btn.setTextSize(15);
        btn.setSingleLine(true);
        btn.setEllipsize(TextUtils.TruncateAt.END);
        buttons.add(btn);
        return btn;
    }
}
