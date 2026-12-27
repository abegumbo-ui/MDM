package com.familymdm.agent;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Base64;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

final class ProtonApi {
    private static final String TAG = "MdmAgent";
    private static final String API = "https://vpn-api.proton.me";
    private static final String APP_VERSION = "android-vpn@4.11.76.0";

    static boolean hasSession(Context c) {
        SharedPreferences p = Agent.prefs(c);
        return !p.getString("protonUid", "").isEmpty()
            && !p.getString("protonAccess", "").isEmpty();
    }

    /** Create a guest session (no credentials). */
    static String guestLogin(Context c) {
        try {
            JSONObject body = new JSONObject();
            body.put("DeviceName", "android");
            body.put("Payload", new JSONObject());
            JSONObject resp = post(c, "/auth/v4/credentialless", body, null, null);
            String uid = resp.getString("UID");
            String accessToken = resp.getString("AccessToken");
            String refreshToken = resp.getString("RefreshToken");

            SharedPreferences.Editor ed = Agent.prefs(c).edit();
            ed.putString("protonUid", uid);
            ed.putString("protonAccess", accessToken);
            ed.putString("protonRefresh", refreshToken);
            ed.apply();

            setupVpn(c);
            return null;
        } catch (Exception e) {
            Log.w(TAG, "Guest login failed: " + e);
            return e.getMessage();
        }
    }

    /** Refresh an expired access token. */
    static boolean refreshSession(Context c) {
        try {
            SharedPreferences p = Agent.prefs(c);
            String uid = p.getString("protonUid", "");
            String refresh = p.getString("protonRefresh", "");
            if (uid.isEmpty() || refresh.isEmpty()) return false;

            JSONObject body = new JSONObject();
            body.put("UID", uid);
            body.put("RefreshToken", refresh);
            body.put("GrantType", "refresh_token");
            body.put("ResponseType", "token");
            body.put("RedirectURI", "https://protonvpn.com");
            JSONObject resp = post(c, "/auth/v4/refresh", body, uid, null);

            SharedPreferences.Editor ed = p.edit();
            ed.putString("protonAccess", resp.getString("AccessToken"));
            ed.putString("protonRefresh", resp.getString("RefreshToken"));
            ed.apply();
            return true;
        } catch (Exception e) {
            Log.w(TAG, "Token refresh failed: " + e);
            return false;
        }
    }

    /** Register our WG key and pick the best server for the configured country. */
    static void setupVpn(Context c) throws Exception {
        SharedPreferences p = Agent.prefs(c);
        String uid = p.getString("protonUid", "");
        String token = p.getString("protonAccess", "");
        if (uid.isEmpty() || token.isEmpty()) throw new Exception("No session");

        AbesVpn.ensurePrivateKey(c);
        String pubB64 = AbesVpn.publicKeyB64(c);

        // Register WG public key
        try {
            JSONObject certReq = new JSONObject();
            certReq.put("ClientPublicKey", pubB64);
            certReq.put("Mode", "session");
            certReq.put("Duration", "86400");
            post(c, "/vpn/v1/certificate", certReq, uid, token);
        } catch (Exception e) {
            if (!e.getMessage().contains("409") && !e.getMessage().contains("422")) {
                // Maybe token expired — try refresh and retry once
                if (refreshSession(c)) {
                    token = p.getString("protonAccess", "");
                    JSONObject certReq = new JSONObject();
                    certReq.put("ClientPublicKey", pubB64);
                    certReq.put("Mode", "session");
                    certReq.put("Duration", "86400");
                    post(c, "/vpn/v1/certificate", certReq, uid, token);
                } else throw e;
            }
        }

        // Fetch server list
        JSONObject logicals;
        try {
            logicals = get(c, "/vpn/v2/logicals", uid, token);
        } catch (Exception e) {
            if (refreshSession(c)) {
                token = p.getString("protonAccess", "");
                logicals = get(c, "/vpn/v2/logicals", uid, token);
            } else throw e;
        }

        JSONArray servers = logicals.getJSONArray("LogicalServers");
        String wantCountry = p.getString("vpnCountry", "US").toUpperCase();
        JSONObject best = null;
        int bestLoad = Integer.MAX_VALUE;

        for (int i = 0; i < servers.length(); i++) {
            JSONObject srv = servers.getJSONObject(i);
            int tier = srv.optInt("Tier", 99);
            if (tier > 0) continue;
            int status = srv.optInt("Status", 0);
            if (status != 1) continue;
            JSONArray physical = srv.optJSONArray("Servers");
            if (physical == null || physical.length() == 0) continue;
            // Check that at least one physical has a WG key
            boolean hasWg = false;
            for (int j = 0; j < physical.length(); j++) {
                if (!physical.getJSONObject(j).optString("X25519PublicKey", "").isEmpty()) {
                    hasWg = true;
                    break;
                }
            }
            if (!hasWg) continue;

            String cc = srv.optString("ExitCountry", "");
            int load = srv.optInt("Load", 100);
            if (cc.equalsIgnoreCase(wantCountry) && load < bestLoad) {
                bestLoad = load;
                best = srv;
            }
        }

        // Fallback: any free server with a WG key
        if (best == null) {
            for (int i = 0; i < servers.length(); i++) {
                JSONObject srv = servers.getJSONObject(i);
                if (srv.optInt("Tier", 99) > 0 || srv.optInt("Status", 0) != 1) continue;
                JSONArray physical = srv.optJSONArray("Servers");
                if (physical == null || physical.length() == 0) continue;
                for (int j = 0; j < physical.length(); j++) {
                    if (!physical.getJSONObject(j).optString("X25519PublicKey", "").isEmpty()) {
                        int load = srv.optInt("Load", 100);
                        if (load < bestLoad) { bestLoad = load; best = srv; }
                        break;
                    }
                }
            }
        }

        if (best == null) throw new Exception("No server for " + wantCountry);

        // Pick the physical server with a WG key and lowest load
        JSONArray physical = best.getJSONArray("Servers");
        JSONObject chosen = null;
        for (int j = 0; j < physical.length(); j++) {
            JSONObject ps = physical.getJSONObject(j);
            if (!ps.optString("X25519PublicKey", "").isEmpty()) {
                chosen = ps;
                break;
            }
        }
        if (chosen == null) throw new Exception("No WG key on server");

        String entryIp = chosen.getString("EntryIP");
        String wgPeerKey = chosen.getString("X25519PublicKey");
        String wgEndpoint = entryIp + ":51820";

        SharedPreferences.Editor ed = p.edit();
        ed.putString("vpnPeerKey", wgPeerKey);
        ed.putString("vpnEndpoint", wgEndpoint);
        ed.putString("vpnAddress", "10.2.0.2");
        ed.putString("vpnDns", "10.2.0.1");
        ed.putString("vpnEnabled", "true");
        ed.putString("vpnServerName", best.optString("Name", ""));
        ed.putString("vpnServerCountry", best.optString("ExitCountry", ""));
        ed.apply();

        Log.i(TAG, "VPN configured: " + best.optString("Name") + " @ " + wgEndpoint);
    }

    /** Get available countries (free tier only). Returns ["US","NL","JP",...] */
    static JSONArray getCountries(Context c) throws Exception {
        SharedPreferences p = Agent.prefs(c);
        String uid = p.getString("protonUid", "");
        String token = p.getString("protonAccess", "");

        JSONObject logicals = get(c, "/vpn/v2/logicals", uid, token);
        JSONArray servers = logicals.getJSONArray("LogicalServers");
        java.util.TreeSet<String> countries = new java.util.TreeSet<>();
        for (int i = 0; i < servers.length(); i++) {
            JSONObject srv = servers.getJSONObject(i);
            if (srv.optInt("Tier", 99) > 0 || srv.optInt("Status", 0) != 1) continue;
            countries.add(srv.optString("ExitCountry", ""));
        }
        JSONArray result = new JSONArray();
        for (String cc : countries) if (!cc.isEmpty()) result.put(cc);
        return result;
    }

    // --- HTTP ---

    private static JSONObject post(Context c, String path, JSONObject body,
            String uid, String token) throws Exception {
        return request("POST", path, body, uid, token);
    }

    private static JSONObject get(Context c, String path,
            String uid, String token) throws Exception {
        return request("GET", path, null, uid, token);
    }

    private static JSONObject request(String method, String path, JSONObject body,
            String uid, String token) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(API + path).openConnection();
        conn.setRequestMethod(method);
        conn.setRequestProperty("x-pm-appversion", APP_VERSION);
        conn.setRequestProperty("x-pm-apiversion", "3");
        conn.setRequestProperty("Content-Type", "application/json");
        conn.setRequestProperty("Accept", "application/vnd.protonmail.v1+json");
        if (uid != null) conn.setRequestProperty("x-pm-uid", uid);
        if (token != null) conn.setRequestProperty("Authorization", "Bearer " + token);
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(30000);

        if (body != null) {
            conn.setDoOutput(true);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(body.toString().getBytes(StandardCharsets.UTF_8));
            }
        }

        int code = conn.getResponseCode();
        InputStream is = code >= 400 ? conn.getErrorStream() : conn.getInputStream();
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        int n;
        while (is != null && (n = is.read(buf)) > 0) bos.write(buf, 0, n);
        String resp = bos.toString("UTF-8");

        if (code >= 400) {
            String msg = "HTTP " + code;
            try { msg = new JSONObject(resp).optString("Error", msg); } catch (Exception ignored) {}
            throw new Exception(msg + " (" + code + ")");
        }
        return new JSONObject(resp);
    }
}
