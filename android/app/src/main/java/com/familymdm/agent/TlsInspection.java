package com.familymdm.agent;

import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.net.ProxyInfo;
import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import com.familymdm.agent.inspect.CertAuthority;
import com.familymdm.agent.inspect.InspectProxy;
import com.familymdm.agent.inspect.YoutubeInspector;

import org.json.JSONArray;
import org.json.JSONObject;

import java.security.KeyPairGenerator;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.PublicKey;
import java.security.Signature;
import java.security.spec.ECGenParameterSpec;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/**
 * Optional browser inspection (off unless the dashboard turns it on for this phone).
 *
 * What it does, in order: this phone makes its own certificate authority (its key lives in the
 * Android Keystore and cannot be copied off the phone); the Agent, as device owner, installs that
 * CA's certificate so browsers trust it; a small proxy inside the Agent (InspectProxy) is started on
 * 127.0.0.1; and the phone's system-wide proxy setting is pointed at it. Browsers such as Chrome
 * honour that setting, so their secure connections pass through the proxy, which can then apply
 * page-level rules (today: restricted YouTube).
 *
 * Safety, in the order things happen:
 *  - Turning on: CA installed, proxy confirmed listening, and only then is the phone pointed at it.
 *    If any step fails, nothing is left pointing at a proxy that is not there.
 *  - Turning off (or emergency unlock, or release): the system proxy is cleared FIRST so browsing
 *    never goes to a dead address, then the proxy stops, then the CA certificate is removed.
 *  - Hosts on the bypass list (banks and the like) are never looked inside.
 *  - Apps that do not use the system proxy, or do not trust added certificates, are simply not
 *    affected: this only ever reaches browsers (and apps that opt in).
 */
final class TlsInspection {
    private TlsInspection() {}

    private static final String ALIAS = "mdm_inspect_ca";
    private static final int PREFERRED_PORT = 38417;
    // Sites that insist on their own certificate or hold the most sensitive sessions: never decrypted.
    private static final String[] DEFAULT_BYPASS = {
            "bankofamerica.com", "chase.com", "wellsfargo.com", "citi.com", "capitalone.com", "usbank.com",
            "paypal.com", "venmo.com", "zellepay.com", "americanexpress.com", "discover.com", "irs.gov", "ssa.gov"};

    /**
     * An app's own downloader (Android's built-in "Dalvik" client, OkHttp), not a browser: such apps do not trust LockGuard's
     * certificate, so looking inside only breaks them (an app's update download failed with "Trust anchor not found"). Their
     * connections go straight through; the website rules still reach them through the name filter (DnsFilterVpnService).
     */
    static boolean appDownloader(String ua) {
        return com.familymdm.agent.sitepolicy.ProxyRoute.appDownloader(ua);
    }

    private static volatile UidResolver owners;

    /** Which app opened a connection to the proxy (Android tells the phone's VPN app; -1 / null when it cannot be told). */
    private static UidResolver owners(Context c) {
        UidResolver r = owners;
        if (r == null) owners = r = new UidResolver(c);
        return r;
    }

    private static InspectProxy proxy;
    private static int runningPort = -1;

    /** For the dashboard's Network card: is the page-checking proxy running now? */
    static boolean running() {
        return runningPort != -1;
    }
    private static volatile YoutubeInspector rules = new YoutubeInspector(false, new HashSet<String>());
    private static volatile Context appContext; // for the category rule (BrowserCategoryFilter.blocksViaProxy)

    /** Our end of a connection (its port) and the browser it was made for: see TcpRelay, which passes on what a browser sends past the proxy. */
    static final class Hand {
        final int port;
        final String pkg;

        Hand(int port, String pkg) {
            this.port = port;
            this.pkg = pkg;
        }
    }

    private static final java.util.concurrent.ConcurrentHashMap<Integer, Hand> HANDED = new java.util.concurrent.ConcurrentHashMap<>();
    /** The browser's end of a connection that is being opened, until it takes or refuses the certificate. */
    private static final java.util.concurrent.ConcurrentHashMap<Integer, String> ASKING = new java.util.concurrent.ConcurrentHashMap<>();

    static int port() {
        return runningPort;
    }

    static Hand hand(int ourPort, String pkg) {
        Hand h = new Hand(ourPort, pkg);
        HANDED.put(ourPort, h);
        return h;
    }

    /** That connection is over. Only its own note goes: the port may already serve the next one. */
    static void done(Hand h) {
        HANDED.remove(h.port, h);
    }

    /**
     * Must this app's connections go through the inspection? Every browser's: the well-known ones do it by themselves, because the phone tells
     * them to. One that does not listen to the phone would go straight out, so the filter sends its connections here (TcpRelay).
     */
    static boolean takes(Context c, String pkg) {
        return pkg != null && running() && !c.getPackageName().equals(pkg)
                && com.familymdm.agent.sitepolicy.ProxyRoute.decide(pkg, BrowserCategoryFilter.isBrowser(c, pkg), Protection.skips(c, pkg), false, null, true) == com.familymdm.agent.sitepolicy.ProxyRoute.INSPECT;
    }

    /** Forwards to whichever rules are current, so a policy change never needs a restart. */
    private static final InspectProxy.Inspector LIVE = new InspectProxy.Inspector() {
        public boolean bypass(String host, int port) { return rules.bypass(host, port); }
        public int tunnel(String host, int port, InspectProxy.Headers connect, java.net.InetSocketAddress client, java.net.InetSocketAddress proxyEnd) {
            Context ctx = appContext;
            String ua = connect == null ? null : connect.get("User-Agent");
            if (ctx == null) return appDownloader(ua) ? InspectProxy.TUNNEL_PASS : InspectProxy.TUNNEL_INSPECT;
            // The phone's own dashboard and Android's internet check always go straight through, never looked inside and never refused.
            if (DashboardHost.isDashboardHost(ctx, host) || com.familymdm.agent.sitepolicy.ConnectivityProbe.isProbeTunnel(host, ua)) return InspectProxy.TUNNEL_PASS;
            Hand hand = HANDED.get(client.getPort()); // the filter itself, passing on what a browser sent past the proxy
            String pkg = hand == null ? null : hand.pkg;
            int uid = -1;
            if (pkg == null) {
                uid = owners(ctx).uidFor(NetUtil.IPPROTO_TCP, client, proxyEnd);
                pkg = owners(ctx).packageFor(uid);
            }
            // No internet for this app: a browser too (its connections come here, past the phone's name filter).
            if (pkg != null && !ctx.getPackageName().equals(pkg) && (NetworkBlocklist.isBlocked(ctx, pkg) || !Protection.internetAllowed(ctx, pkg))) {
                if (DnsFilterVpnService.blockedForApp(ctx, pkg, host)) {
                    TrafficLog.add(ctx, TrafficLog.KIND_TLS, host, uid, owners(ctx).labelFor(uid), true);
                    return InspectProxy.TUNNEL_REFUSE;
                } // a site this app may use all the same: like any other from here on, so a browser is still looked inside
            }
            // What a connection calls itself only counts for apps from a store: a home-made browser can call itself anything ("Dalvik" passed unopened).
            int route = com.familymdm.agent.sitepolicy.ProxyRoute.decide(pkg, BrowserCategoryFilter.isBrowser(ctx, pkg),
                    Protection.skips(ctx, pkg), ctx.getPackageName().equals(pkg), AppOrigin.watched(ctx, pkg) ? null : ua, DnsFilterVpnService.filterRunning);
            android.util.Log.d("MdmInspect", host + " from " + pkg + ": " + (route == 0 ? "inspected" : route == 1 ? "name only" : "not filtered"));
            if (route == com.familymdm.agent.sitepolicy.ProxyRoute.INSPECT) {
                // Whether this browser takes the certificate is judged by its engine, not by what else is in the app (its own statistics, a news feed).
                if (pkg != null && (hand != null || com.familymdm.agent.sitepolicy.ProxyRoute.browserEngine(ua))) ASKING.put(client.getPort(), pkg);
                else ASKING.remove(client.getPort());
                // A site closed in this very browser gets our page when the browser can be told by the name it gives itself (see askingApp). Otherwise here.
                if (AppSiteBlocks.blocks(ctx, pkg, host) && !pkg.equals(PictureLevel.packageForUserAgent(ua))) return InspectProxy.TUNNEL_REFUSE;
                return InspectProxy.TUNNEL_INSPECT;
            }
            // Every other app: never opened up. Its site is checked by name with the same rule as the name filter
            // ("Not filtered" apps only by their own per-app rules, such as No internet). An app that could not be named
            // while the tunnel runs is a Not filtered one: only the core kinds of site (adult, gambling...) are refused for it.
            boolean refused = pkg == null && route == com.familymdm.agent.sitepolicy.ProxyRoute.FREE
                    ? coreRefusal(ctx, host)
                    : DnsFilterVpnService.blockedForApp(ctx, pkg, host);
            if (refused) TrafficLog.add(ctx, TrafficLog.KIND_TLS, host, uid, owners(ctx).labelFor(uid), true);
            return refused ? InspectProxy.TUNNEL_REFUSE : InspectProxy.TUNNEL_PASS;
        }

        public void certificate(String host, java.net.InetSocketAddress client, boolean took) {
            Context c = appContext;
            String pkg = ASKING.remove(client.getPort());
            if (c == null || pkg == null) return;
            android.util.Log.d("MdmInspect", host + ": certificate " + (took ? "taken" : "refused") + " by " + pkg);
            BrowserCheck.shake(c, pkg, host, took);
        }

        public boolean refuses(String host) {
            Context c = appContext;
            if (c != null && hostRuleRefusal(c, host, null) != null) return true; // hours, the block list, blocked words
            // With an approved page or site on this phone a closed host is not refused here, before anything is seen: it is inspected and every
            // request to it is decided in onRequest (an approved page opens, its own files load, everything else is still refused).
            return c != null && BrowserCategoryFilter.blocksViaProxy(c, host) && !BrowserCategoryFilter.anyApprovedSite(c);
        }
        public InspectProxy.Response onRequest(InspectProxy.Request r) {
            // Android's internet check (a 204 from www.google.com and friends) goes straight through: no category, word or YouTube rule applies to it.
            if (com.familymdm.agent.sitepolicy.ConnectivityProbe.isProbe(r.host, r.path)) return null;
            if (ASK_HOST.equals(r.host)) return askAnswer(r);
            Context c = appContext;
            String hostRule = c == null ? null : hostRuleRefusal(c, r.host, askingApp(r));
            if (hostRule != null) {
                String d0 = r.headers.get("Sec-Fetch-Dest"), a0 = r.headers.get("Accept");
                boolean page0 = d0 != null ? d0.equals("document") : a0 != null && a0.startsWith("text/html");
                if (page0) return InspectProxy.Response.html(403, blocked(c, r.url(), hostRule));
                return new InspectProxy.Response(403, "text/plain", "Closed on this phone.".getBytes(java.nio.charset.StandardCharsets.UTF_8));
            }
            String why = c == null ? null : BrowserCategoryFilter.refusalViaProxy(c, r.host);
            String dest = r.headers.get("Sec-Fetch-Dest");
            String accept = r.headers.get("Accept");
            boolean page = dest != null ? dest.equals("document") : accept != null && accept.startsWith("text/html");
            if (why != null && c != null) {
                // The page that was approved opens, and so do the files it loads (its own style and script hosts); a different page does not.
                if (BrowserCategoryFilter.approvedUrl(c, r.url())) why = null;
                else if (!page && BrowserCategoryFilter.approvedReferer(c, r.headers.get("Referer"))) why = null;
            }
            if (why != null) {
                if (page) return InspectProxy.Response.html(403, blocked(c, r.url(), why));
                return new InspectProxy.Response(403, "text/plain", "Closed on this phone.".getBytes(java.nio.charset.StandardCharsets.UTF_8));
            }
            return rules.onRequest(r);
        }
        public InspectProxy.Response unreachable(InspectProxy.Request r) { return closedByWifi(r); }
        public boolean rewrites(InspectProxy.Request r, String ct) { return rules.rewrites(r, ct); }
        public String pictureSettings(InspectProxy.Request r) { return rules.pictureSettings(r); }
        public boolean wantsIdentity(InspectProxy.Request r) { return rules.wantsIdentity(r); }
        public byte[] rewrite(InspectProxy.Request r, byte[] body) { return rules.rewrite(r, body); }
    };

    /**
     * A page that would not open: was it the filter of the Wi-Fi itself? It sends the browser to its own page with a certificate that is not the
     * site's, so nothing opens. Told by that certificate, or by the name of the block page when the network is asked where the site is (it does not
     * always give one); only those known to be a filter's count (WifiBlock). Null: not that.
     */
    private static InspectProxy.Response closedByWifi(InspectProxy.Request r) {
        Context c = appContext;
        String dest = r.headers.get("Sec-Fetch-Dest"), accept = r.headers.get("Accept");
        boolean page = dest != null ? dest.equals("document") : accept != null && accept.startsWith("text/html");
        if (c == null || !page || android.os.Build.VERSION.SDK_INT < 29) return null;
        try {
            boolean wifi = filterCertificate(r.host);
            java.util.concurrent.CompletableFuture<byte[]> said = new java.util.concurrent.CompletableFuture<>();
            if (!wifi) android.net.DnsResolver.getInstance().rawQuery(null, r.host, android.net.DnsResolver.CLASS_IN, android.net.DnsResolver.TYPE_A,
                    android.net.DnsResolver.FLAG_EMPTY, Runnable::run, null, new android.net.DnsResolver.Callback<byte[]>() {
                        @Override
                        public void onAnswer(byte[] answer, int code) {
                            said.complete(answer);
                        }

                        @Override
                        public void onError(android.net.DnsResolver.DnsException e) {
                            said.completeExceptionally(e);
                        }
                    });
            if (!wifi && !com.familymdm.agent.sitepolicy.WifiBlock.in(said.get(4, java.util.concurrent.TimeUnit.SECONDS))) return null;
            String pkg = askingApp(r);
            int uid = -1;
            try {
                if (pkg != null) uid = c.getPackageManager().getPackageUid(pkg, 0);
            } catch (android.content.pm.PackageManager.NameNotFoundException gone) {
                // listed without the app
            }
            TrafficLog.byWifi(c, r.host, uid, uid < 0 ? "" : owners(c).labelFor(uid));
            return InspectProxy.Response.html(502, com.familymdm.agent.sitepolicy.BlockedPage.html("The Wi-Fi blocked this site",
                    new String[]{r.host, "This was the Wi-Fi's own filter, not LockGuard."}, "<a class='b o' href='javascript:history.back()'>Back</a>"));
        } catch (Exception e) {
            return null;
        }
    }

    /** Looks at the certificate shown for this site. It is only read: the connection is always given up, nothing is ever sent over it. */
    private static boolean filterCertificate(String host) {
        final boolean[] filter = new boolean[1];
        javax.net.ssl.X509TrustManager look = new javax.net.ssl.X509TrustManager() {
            @Override
            public void checkClientTrusted(java.security.cert.X509Certificate[] chain, String type) throws java.security.cert.CertificateException {
                throw new java.security.cert.CertificateException("only looking");
            }

            @Override
            public void checkServerTrusted(java.security.cert.X509Certificate[] chain, String type) throws java.security.cert.CertificateException {
                for (java.security.cert.X509Certificate x : chain) {
                    String names = x.getSubjectX500Principal().getName() + " / " + x.getIssuerX500Principal().getName();
                    android.util.Log.d("MdmInspect", host + " shows " + names);
                    if (com.familymdm.agent.sitepolicy.WifiBlock.cert(names)) filter[0] = true;
                }
                throw new java.security.cert.CertificateException("only looking");
            }

            @Override
            public java.security.cert.X509Certificate[] getAcceptedIssuers() {
                return new java.security.cert.X509Certificate[0];
            }
        };
        try (java.net.Socket raw = new java.net.Socket()) {
            raw.connect(new java.net.InetSocketAddress(host, 443), 4000);
            raw.setSoTimeout(4000);
            javax.net.ssl.SSLContext ctx = javax.net.ssl.SSLContext.getInstance("TLS");
            ctx.init(null, new javax.net.ssl.TrustManager[]{look}, null);
            ((javax.net.ssl.SSLSocket) ctx.getSocketFactory().createSocket(raw, host, 443, false)).startHandshake();
        } catch (Exception always) {
            // refused by the look above, or the site is really down
        }
        return filter[0];
    }

    /**
     * The site rules the phone's VPN filter checks by name, checked here too: browsers that go through Inspection connect via this proxy, which
     * runs inside LockGuard (left out of its own VPN), so the VPN never sees their sites. Found on the A16: Chrome opened a site closed by
     * website hours and by a per-app block. Website hours, the block list (unless always allowed), blocked words in the site's name, and
     * sites blocked in this browser (told apart by the name it sends). Null when none of them closes it.
     */
    /**
     * Which app a request through the proxy came from: a page inside an app (its built-in browser) usually says so in X-Requested-With; a
     * browser is told apart by the name it gives itself. Null when it cannot be told.
     */
    static String askingApp(InspectProxy.Request r) {
        String xrw = r.headers == null ? null : r.headers.get("X-Requested-With");
        if (xrw != null && xrw.matches("^[A-Za-z0-9_]+(\\.[A-Za-z0-9_]+)+$") && !"XMLHttpRequest".equals(xrw)) return xrw;
        return PictureLevel.packageForUserAgent(r.headers == null ? null : r.headers.get("User-Agent"));
    }

    /** The core kinds of site (adult, gambling, drugs, scams, piracy) that no ordinary app needs; ad servers are let through. */
    static boolean coreRefusal(Context c, String host) {
        if (host == null || Protection.paused(c) || DashboardHost.isDashboardHost(c, host)) return false;
        String h = host.toLowerCase(Locale.ROOT);
        return WebFilter.blocksCore(c, h) && !WebFilter.blockedOnlyAsAd(c, h) && !DnsAllowlist.allows(c, h);
    }

    static String hostRuleRefusal(Context c, String host, String askingPkg) {
        if (host == null || Protection.paused(c) || DashboardHost.isDashboardHost(c, host)) return null;
        String h = host.toLowerCase(Locale.ROOT);
        if (com.familymdm.agent.sitepolicy.ConnectivityProbe.isProbeHost(h)) return null;
        String closed = SiteSchedules.closedNow(c, h);
        if (closed != null) return "Closed right now. " + closed;
        if (askingPkg != null && AppSiteBlocks.blocks(c, askingPkg, h)) return "This site is closed in this app.";
        if (DnsBlocklist.blocks(c, h) && !DnsAllowlist.allows(c, h)) return "This site is blocked on this phone.";
        if (BlockedWords.blocksHost(c, h)) return "This site is closed on this phone.";
        return null;
    }

    /** A made-up web address the blocked page's buttons point at (https): the filter answers it itself, nothing leaves the phone. */
    private static final String ASK_HOST = "ask.mdm.invalid";

    /** The page for a site that does not open, in LockGuard's look, with asking for it (never for YouTube, which is asked for one channel or video at a time) and a code when they may use one. */
    private static String blocked(Context c, String url, String why) {
        SitePages.look(c);
        String host = com.familymdm.agent.sitepolicy.SitePolicy.hostOf(url);
        boolean web = host != null && url.startsWith("http");
        boolean ask = web && !com.familymdm.agent.sitepolicy.SitePolicy.isYoutubeHost(host) && AskRules.site(c, url);
        // The user code (not the administrator's) opens the whole site for a while, if the parent allows it and the site may be opened with it.
        boolean code = web && UnlockCode.siteCodesPossible(c) && UnlockCode.adultRefusal(c, url) == null;
        // https, not http: the browser engine inside apps refuses plain http links (seen on the A16); the filter inspects https and answers this
        // made-up address itself. Both go with POST, so neither a reason nor a code shows in the address or the browser's history.
        return com.familymdm.agent.sitepolicy.BlockedPage.notAllowed(url, why, web
                ? com.familymdm.agent.sitepolicy.BlockedPage.ask(ask ? "https://" + ASK_HOST + "/ask" : null, code ? "https://" + ASK_HOST + "/unlock" : null, code ? codeTimes(c) : null, url, ask && AskBox.siteWaiting(c, url) != null)
                : null);
    }

    /** The page for a site whose own words closed it (PageLook). */
    static String closedPage(Context c, String url, String why) {
        return blocked(c, url, why);
    }

    /** How long a code may open a site for. */
    private static String codeTimes(Context c) {
        int max = UnlockCode.isSet(c) ? UnlockCode.maxMinutes(c) : 240;
        StringBuilder opts = new StringBuilder();
        for (int m : new int[]{15, 30, 60, 120, 240, 1440}) {
            if (m > max) break;
            opts.append("<option value='").append(m).append("'").append(m == Math.min(60, max) ? " selected" : "").append(">").append(m == 1440 ? "A whole day" : Requests.words(m)).append("</option>");
        }
        return opts.toString();
    }

    /** What a form on one of these pages sent: in the body (POST), or in the address. */
    private static java.util.Map<String, String> sent(InspectProxy.Request r) {
        java.util.Map<String, String> f = new java.util.HashMap<>();
        int q = r.path.indexOf('?');
        String all = (q < 0 ? "" : r.path.substring(q + 1)) + "&" + (r.body == null ? "" : new String(r.body, java.nio.charset.StandardCharsets.UTF_8));
        for (String pair : all.split("&")) {
            int eq = pair.indexOf('=');
            if (eq <= 0) continue;
            try {
                f.put(java.net.URLDecoder.decode(pair.substring(0, eq), "UTF-8"), java.net.URLDecoder.decode(pair.substring(eq + 1), "UTF-8"));
            } catch (Exception ignored) {
            }
        }
        return f;
    }

    /** The answer to "I have a code": opened (with a link to go on), or why not. */
    private static InspectProxy.Response unlockAnswer(Context c, InspectProxy.Request r) {
        java.util.Map<String, String> f = sent(r);
        String target = f.get("u");
        String host = com.familymdm.agent.sitepolicy.SitePolicy.hostOf(target);
        if (c == null || host == null || !(target.startsWith("http://") || target.startsWith("https://")) || !"POST".equals(r.method))
            return InspectProxy.Response.html(400, com.familymdm.agent.sitepolicy.BlockedPage.html("Not opened", new String[]{"That did not work. Go back and try again."}, null));
        int minutes = 60;
        try {
            minutes = Integer.parseInt(f.getOrDefault("m", "60"));
        } catch (NumberFormatException ignored) {
        }
        String type = com.familymdm.agent.sitepolicy.SitePolicy.isYoutubeHost(host) ? "exact" : "domain";
        String err = UnlockCode.openSite(c, f.get("code"), target, type, minutes);
        if (err != null) return InspectProxy.Response.html(403, com.familymdm.agent.sitepolicy.BlockedPage.html("Not opened", new String[]{err}, "<a class='b o' href='javascript:history.back()'>Back</a>"));
        int m = UnlockCode.lastMinutes > 0 ? UnlockCode.lastMinutes : minutes;
        return InspectProxy.Response.html(200, com.familymdm.agent.sitepolicy.BlockedPage.html("Open for " + Requests.words(m),
                new String[]{host + " is open until " + new java.text.SimpleDateFormat("h:mm a", java.util.Locale.US).format(new java.util.Date(System.currentTimeMillis() + m * 60_000L)) + ". Then it closes again by itself."},
                "<a class='b' href='" + com.familymdm.agent.sitepolicy.BlockedPage.esc(target) + "'>Go to " + com.familymdm.agent.sitepolicy.BlockedPage.esc(host) + "</a>"));
    }

    /** The page after a button on a blocked page was pressed: the request goes to the dashboard like any other. */
    private static InspectProxy.Response askAnswer(InspectProxy.Request r) {
        Context c = appContext;
        if (c != null) SitePages.look(c);
        if (r.path.startsWith("/nudity")) return nudityAnswer(c, r);
        if (r.path.startsWith("/picture")) return pictureAnswer(r);
        if (r.path.startsWith("/skin")) return "OPTIONS".equals(r.method) || c == null ? InspectProxy.Response.json(200, "{}")
                : InspectProxy.Response.json(200, VideoSkin.look(c, new String(r.body, java.nio.charset.StandardCharsets.ISO_8859_1)));
        if (r.path.startsWith("/unlock")) return unlockAnswer(c, r);
        try {
            java.util.Map<String, String> f = sent(r);
            String target = f.get("u");
            String host = com.familymdm.agent.sitepolicy.SitePolicy.hostOf(target);
            if (c == null || host == null || !(target.startsWith("http://") || target.startsWith("https://")))
                return InspectProxy.Response.html(400, com.familymdm.agent.sitepolicy.BlockedPage.html("Not sent", new String[]{"That did not work. Go back and try again."}, null));
            if (!com.familymdm.agent.sitepolicy.SitePolicy.isYoutubeHost(host) && !AskRules.site(c, target) || !AskRules.any(c)) return InspectProxy.Response.html(403, blocked(c, target, null)); // an old page still had the button
            String note = f.getOrDefault("n", "").trim(), page = target;
            if ("site".equals(f.get("s"))) {
                target = "https://" + host + "/";
                if (!page.replaceFirst("^https?://[^/?#]+/?", "").isEmpty()) note = ("Wants the whole site. " + note).trim();
            }
            String m = f.get("m");
            int minutes = 0;
            if ("today".equals(m)) minutes = Requests.restOfToday();
            else if (m != null && m.matches("\\d{1,5}")) minutes = Math.min(Integer.parseInt(m), 43200);
            Agent.addSiteRequest(c, target, note, minutes);
            AgentService.requestSync();
            return InspectProxy.Response.html(200, com.familymdm.agent.sitepolicy.BlockedPage.asked(page));
        } catch (RuntimeException e) {
            return InspectProxy.Response.html(400, com.familymdm.agent.sitepolicy.BlockedPage.html("Not sent", new String[]{"That did not work. Go back and try again."}, null));
        }
    }

    /**
     * A video frame a page sent to be checked ("Filter nudity only" on a site's videos, video_nudity.js): a small picture as plain text (base64), checked
     * here with the same on-phone checker as pictures, and answered {"nude":true|false}. The frame goes nowhere else.
     */
    private static InspectProxy.Response nudityAnswer(Context c, InspectProxy.Request r) {
        if ("OPTIONS".equals(r.method)) return InspectProxy.Response.json(200, "{}");
        try {
            if (c == null || r.body.length == 0) return InspectProxy.Response.json(400, "{\"error\":\"no frame\"}");
            String text = new String(r.body, java.nio.charset.StandardCharsets.UTF_8).trim();
            int comma = text.indexOf(',');
            if (text.startsWith("data:") && comma > 0) text = text.substring(comma + 1);
            byte[] jpg = android.util.Base64.decode(text, android.util.Base64.DEFAULT);
            android.graphics.Bitmap b = android.graphics.BitmapFactory.decodeByteArray(jpg, 0, jpg.length);
            if (b == null) return InspectProxy.Response.json(400, "{\"error\":\"not a picture\"}");
            float score = NudityCheck.score(c, b);
            b.recycle();
            if (score < 0) return InspectProxy.Response.json(200, "{\"nude\":false,\"checked\":false}"); // no checker in this build
            float cutOff = PictureLevel.threshold(c, PictureLevel.packageForUserAgent(r.headers == null ? null : r.headers.get("User-Agent")));
            return InspectProxy.Response.json(200, "{\"nude\":" + (score >= cutOff) + ",\"checked\":true}");
        } catch (RuntimeException e) {
            return InspectProxy.Response.json(500, "{\"error\":\"could not check\"}");
        }
    }

    /**
     * A picture that was written into a page (inline_pictures.js): checked like any other, and answered {"src":""} (show it as it is) or {"src":"data:..."}
     * (show this instead). It goes nowhere else.
     */
    private static InspectProxy.Response pictureAnswer(InspectProxy.Request r) {
        if ("OPTIONS".equals(r.method)) return InspectProxy.Response.json(200, "{}");
        try {
            if (r.body.length == 0) return InspectProxy.Response.json(400, "{\"error\":\"no picture\"}");
            byte[] out = rules.inlinePicture(r, InlinePicture.bytes(new String(r.body, java.nio.charset.StandardCharsets.ISO_8859_1)));
            return InspectProxy.Response.json(200, "{\"src\":\"" + (out == null ? "" : InlinePicture.dataUri(out)) + "\"}");
        } catch (RuntimeException e) {
            return InspectProxy.Response.json(500, "{\"error\":\"could not check\"}");
        }
    }

    /** Brings the phone in line with the policy. Never throws: a problem here must not stop other policy applying. */
    static synchronized void apply(Context c, DevicePolicyManager dpm, ComponentName admin, JSONObject policy) {
        try {
            boolean want = policy.optBoolean("tlsInspection", false); // its own switch on the Network card (separate from the VPN)
            boolean applied = Agent.prefs(c).getBoolean("tlsInspectionApplied", false);
            if (want) {
                updateRules(c, policy);
                enable(c, dpm, admin, applied);
            } else if (applied || runningPort != -1) {
                disable(c, dpm, admin, "turned off");
            }
        } catch (Throwable t) {
            Agent.addEvent(c, "error", "Browser inspection problem: " + t.getMessage());
            try {
                disable(c, dpm, admin, "stopped after a problem");
            } catch (Throwable ignored) {
            }
        }
    }

    /** Emergency unlock / release: leave nothing behind. */
    static synchronized void release(Context c, DevicePolicyManager dpm, ComponentName admin) {
        try {
            if (Agent.prefs(c).getBoolean("tlsInspectionApplied", false) || runningPort != -1) disable(c, dpm, admin, "released");
        } catch (Throwable ignored) {
        }
    }

    /** "Only what I allow" on YouTube, for Chrome and the other browsers: the allowed channels and videos, and the scripts for its pages. */
    private static void youtubeChannels(JSONObject policy) {
        if (!"channels".equals(policy.optString("youtubeMode", "channels"))) {
            rules.setYoutubeChannels(null, null, null);
            return;
        }
        try {
            Set<String> handles = new HashSet<>(), videos = new HashSet<>(), songs = new HashSet<>();
            JSONArray ch = new JSONArray(), vids = new JSONArray(), songList = new JSONArray();
            JSONArray raw = policy.optJSONArray("sites");
            for (int i = 0; raw != null && i < raw.length(); i++) {
                JSONObject s = raw.optJSONObject(i);
                if (s == null || com.familymdm.agent.sitepolicy.SitePolicy.isExpired(s)) continue;
                String thumb = s.optString("thumb", "");
                if (!thumb.startsWith("https://")) thumb = "";
                if ("youtube".equals(s.optString("type"))) {
                    String h = s.optString("id", "").toLowerCase(Locale.ROOT);
                    if (!h.matches("@[a-z0-9._-]{3,30}")) continue;
                    handles.add(h);
                    ch.put(new JSONObject().put("h", h).put("t", s.optString("label", h).replaceFirst("^YouTube channel ", "")).put("i", thumb));
                } else {
                    String u = s.optString("url", ""), host = com.familymdm.agent.sitepolicy.SitePolicy.hostOf(u);
                    boolean yt = host != null && (com.familymdm.agent.sitepolicy.SitePolicy.isYoutubeHost(host) || "youtu.be".equals(host));
                    String id = yt ? com.familymdm.agent.sitepolicy.SitePolicy.youtubeVideoId(u) : null;
                    if (id == null) continue;
                    String t = s.optString("label", "");
                    JSONObject item = new JSONObject().put("v", id).put("t", "YouTube video".equals(t) ? "" : t).put("i", thumb);
                    // Songs (music.youtube.com) and videos are kept apart: each page lists and opens only its own.
                    if (com.familymdm.agent.sitepolicy.SitePolicy.isMusicHost(host)) { songs.add(id); songList.put(item); }
                    else { videos.add(id); vids.put(item); }
                }
            }
            String shelf = com.familymdm.agent.sitepolicy.YoutubeScripts.shelf(new JSONObject().put("channels", ch).put("videos", vids).put("ask", false).toString());
            String cover = com.familymdm.agent.sitepolicy.YoutubeScripts.cover(new JSONObject().put("channels", ch).put("videos", vids).put("cover", "channels").put("guard", true).toString());
            // YouTube Music's own pair: only the songs, no channels.
            String mShelf = com.familymdm.agent.sitepolicy.YoutubeScripts.shelf(new JSONObject().put("channels", new JSONArray()).put("videos", songList).put("ask", false).put("music", true).toString());
            String mCover = com.familymdm.agent.sitepolicy.YoutubeScripts.cover(new JSONObject().put("channels", new JSONArray()).put("videos", songList).put("cover", "channels").put("guard", true).toString());
            rules.setYoutubeChannels(handles, videos, songs,
                    (shelf != null ? "<script>" + shelf + "</script>" : "") + (cover != null ? "<script>" + cover + "</script>" : ""),
                    (mShelf != null ? "<script>" + mShelf + "</script>" : "") + (mCover != null ? "<script>" + mCover + "</script>" : ""));
        } catch (Exception e) {
            rules.setYoutubeChannels(java.util.Collections.<String>emptySet(), java.util.Collections.<String>emptySet(), "");
        }
    }

    private static Set<String> hostSet(JSONArray a) {
        Set<String> out = new HashSet<>();
        for (int i = 0; a != null && i < a.length(); i++) {
            String h = a.optString(i, "").trim().toLowerCase(Locale.ROOT);
            if (!h.isEmpty()) out.add(h.startsWith("www.") ? h.substring(4) : h);
        }
        return out;
    }

    private static void updateRules(Context c, JSONObject policy) {
        Set<String> bypass = new HashSet<>();
        for (String d : DEFAULT_BYPASS) bypass.add(d);
        JSONArray extra = policy.optJSONArray("inspectBypass");
        if (extra != null) {
            for (int i = 0; i < extra.length(); i++) {
                String h = extra.optString(i, "").trim().toLowerCase(Locale.ROOT);
                if (!h.isEmpty()) bypass.add(h);
            }
        }
        Set<String> imagesAllow = new HashSet<>();
        JSONArray ia = policy.optJSONArray("imagesAllow");
        if (ia != null) {
            for (int i = 0; i < ia.length(); i++) {
                String h = ia.optString(i, "").trim().toLowerCase(Locale.ROOT);
                if (!h.isEmpty()) imagesAllow.add(h.startsWith("www.") ? h.substring(4) : h);
            }
        }
        java.util.List<String> words = new java.util.ArrayList<>();
        JSONArray bw = policy.optJSONArray("blockedWords");
        for (int i = 0; bw != null && i < bw.length(); i++) {
            String w = com.familymdm.agent.sitepolicy.WordFilter.clean(bw.optString(i));
            if (w != null) words.add(w);
        }
        rules = new YoutubeInspector("restricted".equals(policy.optString("youtubeMode", "channels")), bypass,
                policy.optBoolean("blockImages", false), imagesAllow, words);
        rules.setPageCheck(policy.optBoolean("pageLook", true) ? new PageLook(c) : null);
        rules.setBlockImageSearch(policy.optBoolean("blockImageSearch", false));
        JSONArray shut = policy.optJSONArray("filterExtras");
        boolean noAi = false;
        for (int i = 0; shut != null && i < shut.length(); i++) noAi |= "ai".equals(shut.optString(i));
        rules.setBlockAi(noAi);
        rules.setMusicPictures(!"hide".equals(policy.optString("musicPictures", "allowed")));
        String restrictDns = policy.optString("youtubeDns", "off"); // YouTube's Restricted Mode, forced from the dashboard: also for YouTube Music
        rules.setRestrictLevel("strict".equals(restrictDns) ? "Strict" : "moderate".equals(restrictDns) ? "Moderate" : null);
        rules.setYoutubeOff("blocked".equals(policy.optString("youtubeMode", "")));
        youtubeChannels(policy);
        rules.setStrictSearch("strict".equals(policy.optString("browserFilter", "off")));
        rules.setYoutubeAdBlock(Protection.youtubeAdsOff(policy) ? com.familymdm.agent.sitepolicy.YoutubeScripts.adBlock() : null);
        // Kinds of videos the parent closed (Music, Sports...): they do not play. The page asks for one through this filter's own address (askAnswer).
        SitePages.look(c);
        boolean asks = AskRules.sites(c);
        rules.setYoutubeKinds(com.familymdm.agent.sitepolicy.YoutubeKinds.script(policy.optJSONArray("youtubeKinds"), policy.optString("youtubeMode", "channels"), policy.optJSONArray("sites"), asks ? "form" : ""));
        Set<String> noPics = new HashSet<>();
        JSONArray np = policy.optJSONArray("noPictureSites");
        for (int i = 0; np != null && i < np.length(); i++) {
            String h = np.optString(i, "").trim().toLowerCase(Locale.ROOT);
            if (!h.isEmpty()) noPics.add(h.startsWith("www.") ? h.substring(4) : h);
        }
        rules.setNoPictureSites(noPics);
        rules.setVideoRules(policy.optBoolean("blockVideos", false), hostSet(policy.optJSONArray("videoAllow")), hostSet(policy.optJSONArray("noVideoSites")));
        String guard = policy.optString("pictureGuard", "off");
        SkinModel.useChip(!policy.optBoolean("pictureChipOff"));
        SkinModel.coverWhole(policy.optBoolean("coverWhole"));
        rules.setPictureFilter("nudity".equals(guard) || "skin".equals(guard) ? new ProxyPictureFilter(c.getApplicationContext(), guard, policy.optString("skinWho", "all"), policy.optString("pictureRemove", "nudity")) : null);
        // "Cover skin" also covers skin in videos, in Chrome and the other browsers that go through Inspection.
        rules.setPageScript("skin".equals(guard) ? com.familymdm.agent.inspect.YoutubeInspector.videoSkinScript() : null);
        // Filter chosen on one site (pictures and videos each on their own): checked there even when no filter is on everywhere.
        Set<String> filterPics = hostSet(policy.optJSONArray("pictureFilterSites")), filterVids = hostSet(policy.optJSONArray("videoFilterSites"));
        // "Filter nudity and skin" on a site always covers skin too, whatever the general setting is (nudity only has its own choice below).
        rules.setSiteFilters(filterPics, filterVids,
                filterPics.isEmpty() ? null : new ProxyPictureFilter(c.getApplicationContext(), "skin", policy.optString("skinWho", "all"), policy.optString("pictureRemove", "nudity")),
                filterVids.isEmpty() ? null : com.familymdm.agent.inspect.YoutubeInspector.videoSkinScript());
        // "Filter nudity only": only what may show nudity is covered (pictures by the on-phone checker, videos frame by frame through the same checker).
        rules.setShowPictureSites(hostSet(policy.optJSONArray("pictureShowSites")));
        Set<String> nudePics = hostSet(policy.optJSONArray("pictureNudityFilterSites")), nudeVids = hostSet(policy.optJSONArray("videoNudityFilterSites"));
        rules.setSiteNudityFilters(nudePics, nudeVids,
                nudePics.isEmpty() ? null : new ProxyPictureFilter(c.getApplicationContext(), "nudity", policy.optString("skinWho", "all"), "nudity"),
                nudeVids.isEmpty() ? null : com.familymdm.agent.inspect.YoutubeInspector.videoNudityScript());
    }

    private static void enable(Context c, DevicePolicyManager dpm, ComponentName admin, boolean applied) throws Exception {
        CertAuthority ca = authority(c);
        byte[] der = ca.caCertificate().getEncoded();
        if (!applied) {
            if (!dpm.installCaCert(admin, der)) throw new IllegalStateException("could not install the certificate");
        }
        boolean fresh = proxy == null;
        final Context app = c.getApplicationContext();
        appContext = app;
        // Forced SafeSearch / YouTube Restricted Mode for browsers that go through this proxy (same rule as the DNS filter).
        InspectProxy.setHostMap(host -> {
            String safe = com.familymdm.agent.sitepolicy.SafeSearchDns.target(host, !Protection.paused(app) && Agent.prefs(app).getBoolean("safeSearch", false),
                    Protection.paused(app) ? "off" : Agent.prefs(app).getString("youtubeDns", "off"));
            return safe != null ? safe : RealYoutube.address(app, host); // the network's own Restricted Mode, when the parent does not want it
        });
        if (fresh) {
            InspectProxy p = new InspectProxy(ca, LIVE, InspectProxy.verifyingUpstream());
            int port;
            try {
                port = p.start(PREFERRED_PORT);
            } catch (java.io.IOException busy) {
                port = p.start(0);
            }
            proxy = p;
            runningPort = port;
        }
        // Only now that the proxy is really listening is the phone pointed at it.
        if (fresh || !applied) dpm.setRecommendedGlobalProxy(admin, ProxyInfo.buildDirectProxy("127.0.0.1", runningPort));
        if (!applied) {
            Agent.prefs(c).edit().putBoolean("tlsInspectionApplied", true).apply();
            Agent.addEvent(c, "restriction", "Browser inspection turned on (certificate installed; browsers use the Agent's filter)");
        }
    }

    private static void disable(Context c, DevicePolicyManager dpm, ComponentName admin, String why) throws Exception {
        // Order matters: stop pointing at the proxy first, so browsing never goes to a dead address.
        try {
            dpm.setRecommendedGlobalProxy(admin, null);
        } catch (Exception ignored) {
        }
        if (proxy != null) {
            proxy.close();
            proxy = null;
            runningPort = -1;
        }
        try {
            KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
            ks.load(null);
            String stored = Agent.prefs(c).getString("inspectCaDer", null);
            if (stored != null) dpm.uninstallCaCert(admin, Base64.decode(stored, Base64.NO_WRAP));
        } catch (Exception ignored) {
        }
        if (Agent.prefs(c).getBoolean("tlsInspectionApplied", false)) {
            Agent.prefs(c).edit().putBoolean("tlsInspectionApplied", false).apply();
            Agent.addEvent(c, "restriction", "Browser inspection " + why + " (certificate removed)");
        }
    }

    /** This phone's CA: created once, its private key held by the Keystore (it can sign but cannot be exported). */
    private static CertAuthority authority(Context c) throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        boolean newKey = !ks.containsAlias(ALIAS);
        if (newKey) {
            KeyPairGenerator g = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, "AndroidKeyStore");
            g.initialize(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_SIGN)
                    .setAlgorithmParameterSpec(new ECGenParameterSpec("secp256r1"))
                    .setDigests(KeyProperties.DIGEST_SHA256)
                    .build());
            g.generateKeyPair();
            Agent.prefs(c).edit().remove("inspectCaDer").apply(); // a new key needs a new certificate
        }
        final PrivateKey key = (PrivateKey) ks.getKey(ALIAS, null);
        PublicKey pub = ks.getCertificate(ALIAS).getPublicKey();
        CertAuthority.Signer signer = data -> {
            Signature s = Signature.getInstance("SHA256withECDSA");
            s.initSign(key);
            s.update(data);
            return s.sign();
        };
        String stored = Agent.prefs(c).getString("inspectCaDer", null);
        byte[] der;
        if (stored == null) {
            der = CertAuthority.newCaCertificate(signer, pub, "LockGuard Inspection CA (" + Build.MODEL + ")", System.currentTimeMillis());
            Agent.prefs(c).edit().putString("inspectCaDer", Base64.encodeToString(der, Base64.NO_WRAP)).apply();
        } else {
            der = Base64.decode(stored, Base64.NO_WRAP);
        }
        return new CertAuthority(signer, der);
    }
}
