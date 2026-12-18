package com.familymdm.abeai;

import android.app.ActivityManager;
import android.content.Context;
import android.content.SharedPreferences;

import java.io.File;

/** The three sizes the parent can pick from. All free (Apache-2.0), downloaded from Hugging Face without an account. */
final class Models {
    private Models() {}

    static final class Model {
        final String id, name, sizeLabel, url, file, blurb;
        final long bytes;
        final double minRamGb, goodRamGb;
        /** Qwen3 0.6B/1.7B think out loud unless told not to (an empty <think></think> block); the 4B Instruct never does. */
        final boolean thinks;

        Model(String id, String name, String sizeLabel, long bytes, String url, String file, double minRamGb, double goodRamGb, String blurb) {
            this.id = id; this.name = name; this.sizeLabel = sizeLabel; this.bytes = bytes; this.url = url; this.file = file;
            this.minRamGb = minRamGb; this.goodRamGb = goodRamGb; this.blurb = blurb;
            this.thinks = !"big".equals(id);
        }
    }

    static final Model[] ALL = {
            new Model("small", "Small", "330 MB", 343_490_560L,
                    "https://huggingface.co/litert-community/Qwen3-0.6B/resolve/main/Qwen3-0.6B_dynamic_wi4b32_afp32.litertlm",
                    "small.litertlm", 3, 4,
                    "Qwen3 0.6B. Quick and small. Understands most everyday requests; sometimes guesses wrong, so Abe always asks before doing what it suggests."),
            new Model("medium", "Medium", "930 MB", 977_184_032L,
                    "https://huggingface.co/litert-community/Qwen3-1.7B/resolve/main/Qwen3-1.7B_dynamic_wi4b32_afp32.litertlm",
                    "medium.litertlm", 4, 6,
                    "Qwen3 1.7B. Noticeably smarter with long or messy sentences. A good fit for most phones from the last few years."),
            new Model("big", "Big", "2.5 GB", 2_659_057_664L,
                    "https://huggingface.co/litert-community/Qwen3-4B-Instruct-2507/resolve/main/qwen3_4b_instruct_2507_mixed_int4.litertlm",
                    "big.litertlm", 6, 8,
                    "Qwen3 4B. The smartest: follows long, complicated requests best. Needs a strong phone (8 GB of memory or more)."),
    };

    static Model byId(String id) {
        for (Model m : ALL) if (m.id.equals(id)) return m;
        return null;
    }

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("abeai", Context.MODE_PRIVATE);
    }

    static File dir(Context c) {
        File d = new File(c.getExternalFilesDir(null), "models");
        //noinspection ResultOfMethodCallIgnored
        d.mkdirs();
        return d;
    }

    static File fileOf(Context c, Model m) {
        return new File(dir(c), m.file);
    }

    static boolean have(Context c, Model m) {
        File f = fileOf(c, m);
        return f.isFile() && f.length() == m.bytes;
    }

    /** The model in use: the one picked, if it is fully downloaded; otherwise any that is. */
    static Model active(Context c) {
        Model picked = byId(prefs(c).getString("picked", ""));
        if (picked != null && have(c, picked)) return picked;
        for (int i = ALL.length - 1; i >= 0; i--) if (have(c, ALL[i])) return ALL[i];
        return null;
    }

    static double ramGb(Context c) {
        ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
        ((ActivityManager) c.getSystemService(Context.ACTIVITY_SERVICE)).getMemoryInfo(mi);
        return mi.totalMem / 1e9;
    }

    static Model recommended(Context c) {
        double ram = ramGb(c);
        Model best = ALL[0];
        for (Model m : ALL) if (ram >= m.goodRamGb) best = m;
        return best;
    }
}
