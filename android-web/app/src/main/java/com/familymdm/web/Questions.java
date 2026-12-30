package com.familymdm.web;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.DatePickerDialog;
import android.app.TimePickerDialog;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.text.InputType;
import android.widget.EditText;
import android.widget.LinearLayout;

import org.mozilla.geckoview.AllowOrDeny;
import org.mozilla.geckoview.GeckoResult;
import org.mozilla.geckoview.GeckoSession;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.function.Consumer;

/** What a page asks for: messages, lists to choose from, dates, a name and password, files. The engine leaves showing them to the app. */
final class Questions implements GeckoSession.PromptDelegate {
    static final int PICK = 41;
    private final Activity a;
    private FilePrompt files;
    private GeckoResult<PromptResponse> filesOut;

    Questions(Activity a) {
        this.a = a;
    }

    private AlertDialog.Builder box(BasePrompt p, String message, GeckoResult<PromptResponse> out) {
        AlertDialog.Builder b = new AlertDialog.Builder(a);
        if (p.title != null && !p.title.isEmpty()) b.setTitle(p.title);
        if (message != null && !message.isEmpty()) b.setMessage(message);
        // Whatever way it closes, the page gets one answer: without it the page hangs.
        return b.setOnDismissListener(d -> {
            if (!p.isComplete()) out.complete(p.dismiss());
        });
    }

    private LinearLayout fields(EditText... all) {
        LinearLayout l = new LinearLayout(a);
        l.setOrientation(LinearLayout.VERTICAL);
        int pad = Math.round(20 * a.getResources().getDisplayMetrics().density);
        l.setPadding(pad, 0, pad, 0);
        for (EditText e : all) l.addView(e);
        return l;
    }

    @Override
    public GeckoResult<PromptResponse> onAlertPrompt(GeckoSession s, AlertPrompt p) {
        GeckoResult<PromptResponse> out = new GeckoResult<>();
        box(p, p.message, out).setPositiveButton("OK", null).show();
        return out;
    }

    @Override
    public GeckoResult<PromptResponse> onButtonPrompt(GeckoSession s, ButtonPrompt p) {
        GeckoResult<PromptResponse> out = new GeckoResult<>();
        box(p, p.message, out).setPositiveButton("OK", (d, w) -> out.complete(p.confirm(ButtonPrompt.Type.POSITIVE)))
                .setNegativeButton("Cancel", (d, w) -> out.complete(p.confirm(ButtonPrompt.Type.NEGATIVE))).show();
        return out;
    }

    @Override
    public GeckoResult<PromptResponse> onTextPrompt(GeckoSession s, TextPrompt p) {
        return text(p, p.message, p.defaultValue, p::confirm);
    }

    private interface Said {
        PromptResponse with(String words);
    }

    private GeckoResult<PromptResponse> text(BasePrompt p, String message, String before, Said said) {
        GeckoResult<PromptResponse> out = new GeckoResult<>();
        EditText e = new EditText(a);
        e.setText(before);
        box(p, message, out).setView(fields(e)).setPositiveButton("OK", (d, w) -> out.complete(said.with(e.getText().toString()))).setNegativeButton("Cancel", null).show();
        return out;
    }

    @Override
    public GeckoResult<PromptResponse> onAuthPrompt(GeckoSession s, AuthPrompt p) {
        GeckoResult<PromptResponse> out = new GeckoResult<>();
        boolean only = (p.authOptions.flags & AuthPrompt.AuthOptions.Flags.ONLY_PASSWORD) != 0;
        EditText name = new EditText(a), pass = new EditText(a);
        name.setHint("Name");
        name.setSingleLine(true);
        pass.setHint("Password");
        pass.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        box(p, p.message, out).setView(only ? fields(pass) : fields(name, pass))
                .setPositiveButton("Sign in", (d, w) -> out.complete(only ? p.confirm(pass.getText().toString()) : p.confirm(name.getText().toString(), pass.getText().toString())))
                .setNegativeButton("Cancel", null).show();
        return out;
    }

    @Override
    public GeckoResult<PromptResponse> onBeforeUnloadPrompt(GeckoSession s, BeforeUnloadPrompt p) {
        GeckoResult<PromptResponse> out = new GeckoResult<>();
        box(p, "Leave this page? What you typed may be lost.", out).setPositiveButton("Leave", (d, w) -> out.complete(p.confirm(AllowOrDeny.ALLOW)))
                .setNegativeButton("Stay", (d, w) -> out.complete(p.confirm(AllowOrDeny.DENY))).show();
        return out;
    }

    @Override
    public GeckoResult<PromptResponse> onRepostConfirmPrompt(GeckoSession s, RepostConfirmPrompt p) {
        GeckoResult<PromptResponse> out = new GeckoResult<>();
        box(p, "Send the form again?", out).setPositiveButton("Send", (d, w) -> out.complete(p.confirm(AllowOrDeny.ALLOW)))
                .setNegativeButton("Cancel", (d, w) -> out.complete(p.confirm(AllowOrDeny.DENY))).show();
        return out;
    }

    private static void flat(ChoicePrompt.Choice[] from, List<ChoicePrompt.Choice> to) {
        for (ChoicePrompt.Choice c : from) {
            if (c.items != null) flat(c.items, to); // a named part of the list
            else if (!c.separator && !c.disabled) to.add(c);
        }
    }

    @Override
    public GeckoResult<PromptResponse> onChoicePrompt(GeckoSession s, ChoicePrompt p) {
        GeckoResult<PromptResponse> out = new GeckoResult<>();
        List<ChoicePrompt.Choice> all = new ArrayList<>();
        flat(p.choices, all);
        String[] names = new String[all.size()];
        boolean[] on = new boolean[all.size()];
        int now = -1;
        for (int i = 0; i < names.length; i++) {
            names[i] = all.get(i).label;
            on[i] = all.get(i).selected;
            if (on[i]) now = i;
        }
        AlertDialog.Builder b = box(p, null, out);
        if (p.type == ChoicePrompt.Type.MULTIPLE) {
            b.setMultiChoiceItems(names, on, (d, i, yes) -> on[i] = yes).setPositiveButton("OK", (d, w) -> {
                List<String> ids = new ArrayList<>();
                for (int i = 0; i < on.length; i++) if (on[i]) ids.add(all.get(i).id);
                out.complete(p.confirm(ids.toArray(new String[0])));
            }).setNegativeButton("Cancel", null);
        } else {
            b.setSingleChoiceItems(names, now, (d, i) -> {
                out.complete(p.confirm(all.get(i).id));
                d.dismiss();
            });
        }
        b.show();
        return out;
    }

    private static int[] numbers(String s, int... none) {
        String[] parts = s == null ? new String[0] : s.split("\\D+");
        for (int i = 0; i < none.length && i < parts.length; i++) if (!parts[i].isEmpty()) none[i] = Integer.parseInt(parts[i]);
        return none;
    }

    private void day(String before, Consumer<String> then, Runnable no) {
        java.util.Calendar c = java.util.Calendar.getInstance();
        int[] n = numbers(before, c.get(java.util.Calendar.YEAR), c.get(java.util.Calendar.MONTH) + 1, c.get(java.util.Calendar.DAY_OF_MONTH));
        DatePickerDialog d = new DatePickerDialog(a, (v, y, m, dd) -> then.accept(String.format(Locale.ROOT, "%04d-%02d-%02d", y, m + 1, dd)), n[0], n[1] - 1, n[2]);
        d.setOnDismissListener(x -> no.run());
        d.show();
    }

    private void time(String before, Consumer<String> then, Runnable no) {
        int[] n = numbers(before, 12, 0);
        TimePickerDialog d = new TimePickerDialog(a, (v, h, m) -> then.accept(String.format(Locale.ROOT, "%02d:%02d", h, m)), n[0] % 24, n[1] % 60, android.text.format.DateFormat.is24HourFormat(a));
        d.setOnDismissListener(x -> no.run());
        d.show();
    }

    @Override
    public GeckoResult<PromptResponse> onDateTimePrompt(GeckoSession s, DateTimePrompt p) {
        GeckoResult<PromptResponse> out = new GeckoResult<>();
        Consumer<String> yes = v -> {
            if (!p.isComplete()) out.complete(p.confirm(v));
        };
        Runnable no = () -> {
            if (!p.isComplete()) out.complete(p.dismiss());
        };
        String was = p.defaultValue == null ? "" : p.defaultValue;
        if (p.type == DateTimePrompt.Type.DATE) day(was, yes, no);
        else if (p.type == DateTimePrompt.Type.MONTH) day(was, v -> yes.accept(v.substring(0, 7)), no);
        else if (p.type == DateTimePrompt.Type.TIME) time(was, yes, no);
        else if (p.type == DateTimePrompt.Type.DATETIME_LOCAL) {
            boolean[] picked = {false};
            day(was, d -> {
                picked[0] = true;
                time(was.contains("T") ? was.substring(was.indexOf('T') + 1) : "", t -> yes.accept(d + "T" + t), no);
            }, () -> {
                if (!picked[0]) no.run();
            });
        } else return text(p, "Year and week, like 2027-W05", was, p::confirm);
        return out;
    }

    @Override
    public GeckoResult<PromptResponse> onColorPrompt(GeckoSession s, ColorPrompt p) {
        return text(p, "Color, like #2563eb", p.defaultValue, v -> v.matches("#[0-9a-fA-F]{6}") ? p.confirm(v) : p.dismiss());
    }

    @Override
    public GeckoResult<PromptResponse> onFilePrompt(GeckoSession s, FilePrompt p) {
        if (files != null) {
            filesOut.complete(files.dismiss());
            files = null;
        }
        List<String> types = new ArrayList<>();
        if (p.mimeTypes != null) for (String t : p.mimeTypes) {
            String m = t.startsWith(".") ? android.webkit.MimeTypeMap.getSingleton().getMimeTypeFromExtension(t.substring(1).toLowerCase(Locale.ROOT)) : t;
            if (m != null && m.contains("/")) types.add(m);
        }
        Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType(types.size() == 1 ? types.get(0) : "*/*")
                .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.type == FilePrompt.Type.MULTIPLE);
        if (types.size() > 1) i.putExtra(Intent.EXTRA_MIME_TYPES, types.toArray(new String[0]));
        GeckoResult<PromptResponse> out = new GeckoResult<>();
        try {
            a.startActivityForResult(i, PICK);
        } catch (RuntimeException e) {
            return GeckoResult.fromValue(p.dismiss());
        }
        files = p;
        filesOut = out;
        return out;
    }

    void picked(int result, Intent data) {
        FilePrompt p = files;
        files = null;
        if (p == null) return;
        List<Uri> got = new ArrayList<>();
        ClipData many = data == null ? null : data.getClipData();
        if (many != null) for (int i = 0; i < many.getItemCount(); i++) got.add(many.getItemAt(i).getUri());
        else if (data != null && data.getData() != null) got.add(data.getData());
        filesOut.complete(result != Activity.RESULT_OK || got.isEmpty() ? p.dismiss() : got.size() == 1 ? p.confirm(a, got.get(0)) : p.confirm(a, got.toArray(new Uri[0])));
    }
}
