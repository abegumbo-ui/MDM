package com.familymdm.agent;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.math.BigInteger;
import java.net.HttpURLConnection;
import java.net.Proxy;
import java.net.URL;
import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.zip.GZIPOutputStream;

/**
 * Asks Google Play, with no Google account, which version of an app is current and where to
 * download it. Google Play lets a phone register itself anonymously (a "check-in" plus its
 * hardware description) and then look up and download free apps for that phone.
 *
 * Written for LockGuard from how the Play protocol works; it uses no outside library and only
 * ever talks to Google's own servers. Plain Java so it can be tested off the phone.
 */
final class PlayAnon {
    private static final String BASE = "https://play.googleapis.com";
    /** Registering goes to Google's older front door; looking up and downloading go to BASE. */
    private static final String REGISTER = "https://android.clients.google.com";

    /** Everything Google needs to know about the phone. Filled from the real phone by {@link PlayUpdates}. */
    static final class Device {
        String fingerprint = "", hardware = "", brand = "", radio = "", bootloader = "", device = "";
        String model = "", manufacturer = "", product = "", buildId = "", release = "";
        int sdk = 34;
        int gsfVersion = 203615037;
        int vendingVersion = 82201710;
        String vendingVersionString = "22.0.17-21 [0] [PR] 332555730";
        String cellOperator = "310", simOperator = "310", roaming = "mobile-notroaming";
        String timeZone = "America/New_York";
        int touchScreen = 3, keyboard = 1, navigation = 1, screenLayout = 2;
        boolean hasHardKeyboard = false, hasFiveWayNavigation = false;
        int density = 420, width = 1080, height = 2340;
        int glEsVersion = 196610;
        boolean lowRam = false;
        int cores = 8;
        long totalMemory = 8L * 1024 * 1024 * 1024;
        List<String> abis = new ArrayList<>();
        List<String> sharedLibraries = new ArrayList<>();
        List<String> features = new ArrayList<>();
        List<String> locales = new ArrayList<>();
        List<String> glExtensions = new ArrayList<>();
    }

    /** One anonymous registration. Google keeps it usable for hours; {@link PlayUpdates} keeps it for 8. */
    static final class Session {
        final String gsfId;
        final String deviceConfigToken;
        final String checkinToken;

        Session(String gsfId, String deviceConfigToken, String checkinToken) {
            this.gsfId = gsfId;
            this.deviceConfigToken = deviceConfigToken;
            this.checkinToken = checkinToken;
        }
    }

    /** What Google Play has for one app. */
    static final class AppInfo {
        String pkg = "", name = "", versionName = "";
        long versionCode;
        int offerType = 1;
        /** Download size Google reports (0 = unknown). */
        long size;
    }

    /** One file of an app (the main APK or a split). */
    static final class AppFile {
        String name = "", url = "";
        long size;
    }

    static final class Delivery {
        final List<AppFile> files = new ArrayList<>();
        final Map<String, String> cookies = new LinkedHashMap<>();
    }

    /** Thrown when Google answers but refuses; {@code status} is its HTTP or delivery code. */
    static final class PlayError extends IOException {
        final int status;

        PlayError(int status, String message) {
            super(message);
            this.status = status;
        }
    }

    private final Device dev;
    private final Locale locale;

    PlayAnon(Device dev, Locale locale) {
        this.dev = dev;
        this.locale = locale;
    }

    // ----- registering -----

    Session register() throws IOException {
        byte[] checkin = new PlayProto.Out()
                .varint(2, 0)
                .message(4, new PlayProto.Out()
                        .message(1, new PlayProto.Out()
                                .string(1, dev.fingerprint)
                                .string(2, dev.hardware)
                                .string(3, dev.brand)
                                .string(4, dev.radio)
                                .string(5, dev.bootloader)
                                .string(6, "android-google")
                                .varint(7, System.currentTimeMillis() / 1000)
                                .varint(8, dev.gsfVersion)
                                .string(9, dev.device)
                                .varint(10, dev.sdk)
                                .string(11, dev.model)
                                .string(12, dev.manufacturer)
                                .string(13, dev.product)
                                .bool(14, false))
                        .varint(2, 0)
                        .string(6, dev.cellOperator)
                        .string(7, dev.simOperator)
                        .string(8, dev.roaming)
                        .varint(9, 0))
                .string(6, locale.toString())
                .string(12, dev.timeZone)
                .varint(14, 3)
                .message(18, deviceConfig())
                .varint(20, 0)
                .toBytes();
        Map<String, String> h = new LinkedHashMap<>();
        h.put("app", "com.google.android.gms");
        h.put("User-Agent", playUserAgent());
        h.put("Content-Type", "application/x-protobuffer");
        PlayProto.In resp = PlayProto.In.parse(send("POST", REGISTER + "/checkin", h, checkin));
        long androidId = resp.number(7);
        if (androidId == 0) throw new PlayError(-1, "Google Play did not register this phone");
        String gsfId = Long.toHexString(androidId);
        String checkinToken = resp.string(12);

        byte[] upload = new PlayProto.Out().message(1, deviceConfig()).toBytes();
        Map<String, String> u = new LinkedHashMap<>();
        u.put("Authorization", "Bearer ");
        u.put("User-Agent", playUserAgent());
        u.put("X-DFE-Device-Id", gsfId);
        u.put("Accept-Language", locale.toLanguageTag());
        u.put("X-DFE-Client-Id", "am-android-google");
        u.put("X-DFE-Network-Type", "4");
        u.put("X-DFE-Content-Filters", "");
        u.put("X-Limit-Ad-Tracking-Enabled", "false");
        u.put("X-Ad-Id", "");
        u.put("X-DFE-UserLanguages", locale.toString());
        u.put("X-DFE-Request-Params", "timeoutMs=4000");
        if (!checkinToken.isEmpty()) u.put("X-DFE-Device-Checkin-Consistency-Token", checkinToken);
        if (!dev.simOperator.isEmpty()) u.put("X-DFE-MCCMNC", dev.simOperator);
        u.put("Content-Type", "application/x-protobuf");
        PlayProto.In wrapper = PlayProto.In.parse(send("POST", REGISTER + "/fdfe/uploadDeviceConfig", u, upload));
        // ResponseWrapper.payload(1) → uploadDeviceConfigResponse(28) → token(1)
        String token = wrapper.path(1, 28).string(1);
        if (token.isEmpty()) throw new PlayError(-1, "Google Play did not accept this phone's description");
        return new Session(gsfId, token, checkinToken);
    }

    private PlayProto.Out deviceConfig() {
        PlayProto.Out c = new PlayProto.Out()
                .varint(1, dev.touchScreen)
                .varint(2, dev.keyboard)
                .varint(3, dev.navigation)
                .varint(4, dev.screenLayout)
                .bool(5, dev.hasHardKeyboard)
                .bool(6, dev.hasFiveWayNavigation)
                .varint(7, dev.density)
                .varint(8, dev.glEsVersion)
                .strings(9, dev.sharedLibraries)
                .strings(10, dev.features)
                .strings(11, dev.abis)
                .varint(12, dev.width)
                .varint(13, dev.height)
                .strings(14, dev.locales)
                .strings(15, dev.glExtensions)
                .varint(16, 0)
                .varint(19, dev.lowRam ? 1 : 0)
                .varint(20, dev.totalMemory)
                .varint(21, dev.cores);
        for (String f : dev.features) c.message(26, new PlayProto.Out().string(1, f).varint(2, 0));
        return c;
    }

    // ----- looking up apps -----

    /** Current Play version of each package; packages Play doesn't have are left out. */
    Map<String, AppInfo> details(Session s, List<String> packages) throws IOException {
        Map<String, AppInfo> out = new LinkedHashMap<>();
        if (packages.isEmpty()) return out;
        PlayProto.Out req = new PlayProto.Out();
        for (String pkg : packages) {
            req.message(2, new PlayProto.Out()
                    .message(1, new PlayProto.Out()
                            .message(1, new PlayProto.Out().string(1, pkg))));
        }
        Map<String, String> h = anonHeaders(s);
        // Ask only for the name (regional field 1), the version (generic 2) and the files' sizes (generic 27).
        h.put("x-dfe-item-field-mask", fieldMask(new int[] {1}, new int[] {2, 27}));
        h.put("Content-Type", "application/x-protobuf");
        PlayProto.In resp = PlayProto.In.parse(send("POST", BASE + "/fdfe/getItems", h, req.toBytes()));
        for (PlayProto.In item : resp.messages(11)) {
            PlayProto.In meta = item.message(2);
            AppInfo a = new AppInfo();
            a.pkg = meta.message(1).string(1);
            if (a.pkg.isEmpty()) continue;
            a.name = meta.path(2, 1).string(1);
            PlayProto.In version = meta.path(3, 2);
            a.versionCode = version.number(1);
            a.versionName = version.string(2);
            int ot = (int) version.number(3);
            a.offerType = ot == 0 ? 1 : ot;
            // generic 27 (APK files) → total size (4)
            a.size = meta.path(3, 27).number(4);
            if (a.versionCode > 0) out.put(a.pkg, a);
        }
        return out;
    }

    /** Download links for one app version. */
    Delivery delivery(Session s, AppInfo app) throws IOException {
        String url = BASE + "/fdfe/delivery?doc=" + URLEncoder.encode(app.pkg, "UTF-8")
                + "&vc=" + app.versionCode + "&ot=" + app.offerType;
        PlayProto.In resp = PlayProto.In.parse(send("GET", url, anonHeaders(s), null));
        // PlayResponse.payload(1) → deliveryResponse(21)
        PlayProto.In dr = resp.path(1, 21);
        int status = (int) dr.number(1);
        if (status != 1) {
            String why;
            switch (status) {
                case 2:
                case 9: why = "Google Play says this app doesn't work on this phone"; break;
                case 3: why = "this app has to be bought on Google Play"; break;
                case 7: why = "this app was taken off Google Play"; break;
                default: why = "Google Play refused the download (code " + status + ")";
            }
            throw new PlayError(status, why);
        }
        PlayProto.In ad = dr.message(2);
        Delivery d = new Delivery();
        String base = ad.string(3);
        if (!base.isEmpty()) {
            AppFile f = new AppFile();
            f.name = "base.apk";
            f.url = base;
            f.size = ad.number(1);
            d.files.add(f);
        }
        for (PlayProto.In split : ad.messages(15)) {
            AppFile f = new AppFile();
            f.name = split.string(1) + ".apk";
            f.url = split.string(5);
            f.size = split.number(2);
            if (!f.url.isEmpty()) d.files.add(f);
        }
        for (PlayProto.In c : ad.messages(5)) d.cookies.put(c.string(1), c.string(2));
        if (d.files.isEmpty()) throw new PlayError(-1, "Google Play sent no files for " + app.pkg);
        return d;
    }

    /** Everything the store shows about one app. */
    static final class StoreApp {
        String pkg = "", name = "", developer = "", iconUrl = "", description = "";
        String category = "", categoryId = "", rating = "", downloads = "", ageRating = "";
        long versionCode, size;
        int offerType = 1;
        boolean free = true;
        final List<String> screenshots = new ArrayList<>();
    }

    /** Store details of each package (name, icon, category, age rating, ...); ones Play doesn't have are left out. */
    Map<String, StoreApp> storeDetails(Session s, List<String> packages) throws IOException {
        Map<String, StoreApp> out = new LinkedHashMap<>();
        if (packages.isEmpty()) return out;
        // regional: 1 name, 2 icon, 7 rating, 8 description, 10 price, 21 age rating, 30 category;
        // generic: 2 version, 8 downloads, 10 screenshots, 27 size, 30 category, 45 developer
        PlayProto.In resp = PlayProto.In.parse(itemsRaw(s, packages, new int[] {1, 2, 7, 8, 10, 21, 30}, new int[] {2, 8, 10, 27, 30, 45}));
        for (PlayProto.In item : resp.messages(11)) {
            PlayProto.In meta = item.message(2);
            StoreApp a = new StoreApp();
            a.pkg = meta.message(1).string(1);
            if (a.pkg.isEmpty()) continue;
            PlayProto.In reg = meta.message(2), gen = meta.message(3);
            a.name = reg.message(1).string(1);
            a.iconUrl = reg.path(2, 1, 6).string(1);
            a.rating = reg.message(7).string(8);
            a.description = reg.message(8).string(1);
            a.ageRating = reg.message(21).string(1);
            PlayProto.In cat = reg.message(30);
            if (cat.string(3).isEmpty()) cat = gen.message(30);
            a.category = cat.string(1);
            a.categoryId = cat.string(3);
            PlayProto.In version = gen.message(2);
            a.versionCode = version.number(1);
            int ot = (int) version.number(3);
            a.offerType = ot == 0 ? 1 : ot;
            a.size = gen.message(27).number(4);
            a.downloads = gen.message(8).string(1);
            a.developer = gen.message(45).string(1);
            for (PlayProto.In img : gen.message(10).messages(1)) {
                String u = img.message(6).string(1);
                if (!u.isEmpty() && a.screenshots.size() < 8) a.screenshots.add(u);
            }
            // regional 10 = price: an amount above zero means it has to be bought
            a.free = reg.path(10, 1, 1, 2, 1).number(1) == 0;
            if (!a.name.isEmpty()) out.put(a.pkg, a);
        }
        return out;
    }

    /** A raw GET to Google Play (path + query after /fdfe/), for search and store pages. */
    byte[] getRaw(Session s, String pathAndQuery) throws IOException {
        return send("GET", BASE + "/fdfe/" + pathAndQuery, anonHeaders(s), null);
    }

    /** getItems with any field mask; returns the raw answer. */
    byte[] itemsRaw(Session s, List<String> packages, int[] regional, int[] generic) throws IOException {
        PlayProto.Out req = new PlayProto.Out();
        for (String pkg : packages) {
            req.message(2, new PlayProto.Out()
                    .message(1, new PlayProto.Out()
                            .message(1, new PlayProto.Out().string(1, pkg))));
        }
        Map<String, String> h = anonHeaders(s);
        h.put("x-dfe-item-field-mask", fieldMask(regional, generic));
        h.put("Content-Type", "application/x-protobuf");
        return send("POST", BASE + "/fdfe/getItems", h, req.toBytes());
    }

    // ----- request helpers -----

    private Map<String, String> anonHeaders(Session s) throws IOException {
        Map<String, String> h = new LinkedHashMap<>();
        h.put("User-Agent", "Dalvik/2.1.0 (Linux; U; Android " + dev.sdk + "; " + dev.brand + " " + dev.model
                + " Build/" + dev.buildId + ")");
        h.put("accept-language", locale.toLanguageTag());
        h.put("x-dfe-userlanguages", locale.toLanguageTag());
        h.put("x-ps-rh", requestHeader(s));
        return h;
    }

    /** The signed-in-free "x-ps-rh" header: the phone's identity, packed and gzipped. */
    private String requestHeader(Session s) throws IOException {
        long now = System.currentTimeMillis();
        PlayProto.Out ts = timestamp(now);
        byte[] timestamps = new PlayProto.Out()
                .message(6, new PlayProto.Out()
                        .message(1, new PlayProto.Out().message(1, timestamp(now)))
                        .message(2, ts))
                .toBytes();
        PlayProto.Out entry = new PlayProto.Out().string(1, locale.getCountry()).message(2, timestamp(now));
        byte[] locality = new PlayProto.Out()
                .varint(2, 1)
                .varint(3, 2)
                .string(4, "")
                .message(8, entry)
                .message(9, new PlayProto.Out().string(1, locale.getCountry()).message(2, timestamp(now)))
                .varint(11, 0)
                .toBytes();
        byte[] header = new PlayProto.Out()
                .message(1, new PlayProto.Out().string(1, gzipBase64(timestamps, true)))
                .message(11, new PlayProto.Out().string(1, gzipBase64(locality, true)))
                .message(12, new PlayProto.Out().varint(1, 5))
                .string(14, "")
                .message(20, new PlayProto.Out()
                        .message(1, new PlayProto.Out()
                                .varint(1, dev.sdk)
                                .string(2, dev.buildId)
                                .string(3, dev.release)
                                .varint(4, dev.vendingVersion))
                        .message(2, new PlayProto.Out())
                        .varint(3, 1))
                .message(21, new PlayProto.Out()
                        .string(1, dev.device)
                        .string(2, dev.hardware)
                        .string(3, dev.model)
                        .string(4, "Finsky/" + dev.vendingVersionString)
                        .string(5, dev.product)
                        .varint(6, new BigInteger(s.gsfId, 16).longValue())
                        .string(7, dev.fingerprint))
                .message(27, new PlayProto.Out().string(1, UUID.randomUUID().toString()).varint(2, 2))
                .toBytes();
        return gzipBase64(header, true);
    }

    private static PlayProto.Out timestamp(long millis) {
        PlayProto.Out t = new PlayProto.Out().varint(1, millis / 1000);
        int nanos = (int) (millis % 1000) * 1_000_000;
        if (nanos != 0) t.varint(2, nanos);
        return t;
    }

    private static String fieldMask(int[] regional, int[] generic) throws IOException {
        byte[] mask = new PlayProto.Out().bytes(3, bitset(regional)).bytes(4, bitset(generic)).toBytes();
        return Base64.getEncoder().withoutPadding().encodeToString(mask);
    }

    /** Same layout as java.util.BitSet.toByteArray(): bit n is bit (n % 8) of byte (n / 8). */
    private static byte[] bitset(int[] bits) {
        int max = 0;
        for (int b : bits) max = Math.max(max, b);
        byte[] out = new byte[max / 8 + 1];
        for (int b : bits) out[b / 8] |= (byte) (1 << (b % 8));
        return out;
    }

    private static String gzipBase64(byte[] data, boolean urlSafe) throws IOException {
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        try (GZIPOutputStream gz = new GZIPOutputStream(bos)) {
            gz.write(data);
        }
        Base64.Encoder enc = urlSafe ? Base64.getUrlEncoder() : Base64.getEncoder();
        return enc.withoutPadding().encodeToString(bos.toByteArray());
    }

    private String playUserAgent() {
        String abis = String.join(";", dev.abis);
        return "Android-Finsky/" + dev.vendingVersionString + " (api=3,versionCode=" + dev.vendingVersion
                + ",sdk=" + dev.sdk + ",device=" + dev.device + ",hardware=" + dev.hardware
                + ",product=" + dev.product + ",platformVersionRelease=" + dev.release
                + ",model=" + dev.model + ",buildId=" + dev.buildId + ",isWideScreen=0,supportedAbis=" + abis + ")";
    }

    private static byte[] send(String method, String url, Map<String, String> headers, byte[] body) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection(Proxy.NO_PROXY);
        c.setConnectTimeout(20000);
        c.setReadTimeout(30000);
        c.setRequestMethod(method);
        c.setRequestProperty("Accept", "*/*");
        c.setRequestProperty("Accept-Encoding", "identity");
        for (Map.Entry<String, String> e : headers.entrySet()) c.setRequestProperty(e.getKey(), e.getValue());
        try {
            if (body != null) {
                c.setDoOutput(true);
                c.setFixedLengthStreamingMode(body.length);
                try (OutputStream os = c.getOutputStream()) {
                    os.write(body);
                }
            }
            int code = c.getResponseCode();
            InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
            byte[] data = readAll(in);
            if (code >= 400) {
                String why = code == 401 || code == 403
                        ? "Google Play turned the request down (" + code + ")"
                        : code == 429 ? "Google Play says too many requests; try again later"
                        : "Google Play answered with an error (" + code + ")";
                throw new PlayError(code, why);
            }
            return data;
        } finally {
            c.disconnect();
        }
    }

    private static byte[] readAll(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        if (in == null) return out.toByteArray();
        try (InputStream is = in) {
            byte[] buf = new byte[16384];
            int n;
            while ((n = is.read(buf)) != -1) out.write(buf, 0, n);
        }
        return out.toByteArray();
    }
}
