package com.familymdm.agent;

import android.content.Context;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

/** What an app says it is, when Google Play's category does not tell: an AI to talk to, or a VPN. A name can be anything; these can't. */
final class AppTells {
    private AppTells() {}

    /**
     * An AI says so in its first lines on Google Play ("Muse is your personal AI"). Apps that only have some AI in them (Canva, Notion, Word) say
     * first what they are for. Tried on 70 real pages (2026-12-27): every AI chat was found, and of the ordinary apps none.
     */
    private static final Pattern AI = Pattern.compile("\\b(?:AI|artificial intelligence)[\\s-]+(?:powered\\s+)?(?:chat|chat ?bot|assistant|agent|companion|friend|girlfriend|boyfriend|character|tutor|model)s?\\b"
            + "|\\b(?:chat|talk) (?:with|to) (?:an? |our |your )?AI\\b|\\bpersonal AI\\b|\\b(?:ChatGPT|GPT-?\\d|language model|Gemini|Claude|DeepSeek|Llama)\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern BOT = Pattern.compile("\\bchat ?bots?\\b", Pattern.CASE_INSENSITIVE);

    static boolean ai(String name, String description) {
        String s = name + ". " + (description == null ? "" : description).replaceAll("<[^>]+>", " ").replace("&#39;", "'").replace("&amp;", "&");
        // "Chatbot" only counts right at the start: a phone company's app too has one, for support.
        return AI.matcher(s.substring(0, Math.min(500, s.length()))).find() || BOT.matcher(s.substring(0, Math.min(name.length() + 100, s.length()))).find();
    }

    /**
     * It tells Android that it opens every website, not only its own: a browser, whatever its name or its place on Google Play. Android does not
     * answer that for a hidden app, so what was found is kept (else closing it would make it "no browser" and open it again).
     */
    static boolean browser(Context c, String pkg) {
        android.content.SharedPreferences p = c.getSharedPreferences("appKinds", Context.MODE_PRIVATE);
        if (BrowserCategoryFilter.isBrowser(c, pkg)) {
            if (!p.getBoolean("w:" + pkg, false)) p.edit().putBoolean("w:" + pkg, true).apply();
            return true;
        }
        return p.getBoolean("w:" + pkg, false);
    }

    private static final Map<String, Boolean> VPN = new ConcurrentHashMap<>();

    static void changed(String pkg) {
        VPN.remove(pkg);
        MADE.remove(pkg);
    }

    private static final Map<String, String> MADE = new ConcurrentHashMap<>();

    /**
     * What an app was made from: how most of its own screens are called inside ("com.instagram.modal"). Somebody who rebuilds an app gives it
     * another name and another id, but these stay. The dashboard knows from it that "Chat Helper" is Instagram. "" when it says nothing.
     */
    static String madeFrom(Context c, String pkg) {
        String known = MADE.get(pkg);
        if (known != null) return known;
        String out = "";
        try {
            PackageInfo i = c.getPackageManager().getPackageInfo(pkg, PackageManager.GET_ACTIVITIES | PackageManager.MATCH_UNINSTALLED_PACKAGES | PackageManager.MATCH_DISABLED_COMPONENTS);
            java.util.List<String> names = new java.util.ArrayList<>();
            if (i.activities != null) for (android.content.pm.ActivityInfo a : i.activities) names.add(a.targetActivity != null ? a.targetActivity : a.name);
            out = com.familymdm.agent.sitepolicy.MadeFrom.of(names);
        } catch (Exception e) {
            return ""; // asked again next time
        }
        MADE.put(pkg, out);
        return out;
    }

    /** Android only lets an app be a VPN when it declares this service, whatever the app calls itself. Works for a hidden app too. */
    static boolean vpn(Context c, String pkg) {
        Boolean known = VPN.get(pkg);
        if (known != null) return known;
        boolean is = false;
        try {
            PackageInfo i = c.getPackageManager().getPackageInfo(pkg, PackageManager.GET_SERVICES | PackageManager.MATCH_UNINSTALLED_PACKAGES | PackageManager.MATCH_DISABLED_COMPONENTS);
            if (i.services != null) for (ServiceInfo s : i.services) if (android.Manifest.permission.BIND_VPN_SERVICE.equals(s.permission)) is = true;
        } catch (Exception e) {
            return false; // asked again next time
        }
        VPN.put(pkg, is);
        return is;
    }
}
