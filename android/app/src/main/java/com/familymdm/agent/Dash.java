package com.familymdm.agent;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.KeyPairGenerator;
import java.security.KeyStore;
import java.security.cert.Certificate;
import java.security.spec.ECGenParameterSpec;
import java.util.Iterator;

/**
 * The dashboard and its server code for the Administrator screen (PanelActivity) and the phone's own rules (LocalServer). It is not in the app: the
 * Raspberry Pi names its newest version in every check-in, and gives it out only after this phone's security chip has vouched that the app asking is
 * the LockGuard we signed (pi/attest.mjs). Until it is here, and on a phone that cannot prove itself, the phone's own screen (AdminActivity) and
 * smaller rules (LocalConfig) do the work; what the dashboard set keeps applying either way.
 */
final class Dash {
    private Dash() {}

    private static final String TAG = "Dash", KEY = "lockguard-proof", VERSION = "dashVersion";
    private static final String NAME = "[a-z0-9-]{1,40}\\.js";
    private static boolean busy;
    private static long nextTry;
    private static String triedVersion = "";

    private static File root(Context c) {
        return new File(c.getApplicationContext().getFilesDir(), "dash");
    }

    private static File current(Context c) {
        String v = Agent.prefs(c).getString(VERSION, "");
        return v.matches("[0-9a-f]{16}") ? new File(root(c), v) : null;
    }

    static boolean ready(Context c) {
        File d = current(c);
        return d != null && new File(d, "index.js").isFile();
    }

    /** One file of it, by its bare name ("index.js"). */
    static InputStream open(Context c, String name) throws IOException {
        File d = current(c);
        if (d == null || !name.matches(NAME)) throw new FileNotFoundException(name);
        return new FileInputStream(new File(d, name));
    }

    /** A check-in was answered: the Pi says which version it has ("" from Cloudflare, which has none to give). */
    static void heard(Context context, String version) {
        final Context c = context.getApplicationContext();
        if (!version.matches("[0-9a-f]{16}") || c.getResources().getBoolean(R.bool.slim_build)) return;
        if (version.equals(Agent.prefs(c).getString(VERSION, "")) && ready(c)) return;
        synchronized (Dash.class) {
            if (busy || (version.equals(triedVersion) && System.currentTimeMillis() < nextTry)) return;
            busy = true;
            triedVersion = version;
            nextTry = System.currentTimeMillis() + 3600_000L; // did not work: again in an hour
        }
        new Thread(() -> {
            try {
                fetch(c);
            } catch (Throwable t) {
                Log.w(TAG, "dashboard not fetched: " + t);
            } finally {
                synchronized (Dash.class) {
                    busy = false;
                }
            }
        }, "mdm-dash").start();
    }

    private static void fetch(Context c) throws Exception {
        String server = Agent.prefs(c).getString("server", null), token = Agent.prefs(c).getString("token", null);
        if (server == null || token == null) return;
        String challenge = Api.post(server + "/agent/dashboard-challenge", new JSONObject(), token).optString("challenge", "");
        if (!challenge.matches("[0-9a-f]{64}")) return; // the backup answered: it has none to give
        JSONObject r = Api.post(server + "/agent/dashboard", new JSONObject().put("chain", proof(challenge)), token);
        JSONObject files = r.optJSONObject("files");
        String version = r.optString("version", "");
        if (files == null || !version.matches("[0-9a-f]{16}")) {
            Log.w(TAG, "the dashboard was not given out: " + r.optString("refused", r.optString("error", "")));
            synchronized (Dash.class) {
                nextTry = System.currentTimeMillis() + 12 * 3600_000L;
            }
            return;
        }
        save(c, version, files);
    }

    private static void save(Context c, String version, JSONObject files) throws Exception {
        if (!files.has("index.js")) throw new IOException("incomplete");
        File root = root(c), fresh = new File(root, "new"), to = new File(root, version);
        delete(fresh);
        if (!fresh.mkdirs()) throw new IOException("no room");
        for (Iterator<String> it = files.keys(); it.hasNext(); ) {
            String name = it.next();
            if (!name.matches(NAME)) throw new IOException("odd name");
            Files.write(new File(fresh, name).toPath(), files.getString(name).getBytes(StandardCharsets.UTF_8));
        }
        delete(to);
        if (!fresh.renameTo(to)) throw new IOException("could not be put in place");
        Agent.prefs(c).edit().putString(VERSION, version).apply();
        File[] old = root.listFiles();
        if (old != null) for (File f : old) if (!f.getName().equals(version)) delete(f);
    }

    /** LockGuard is being removed. */
    static void clear(Context c) {
        delete(root(c));
    }

    private static void delete(File f) {
        File[] in = f.listFiles();
        if (in != null) for (File x : in) delete(x);
        f.delete();
    }

    /** What the security chip says about this app, for this one challenge: its certificates, or nothing when the phone cannot do that. */
    private static JSONArray proof(String challenge) {
        JSONArray out = new JSONArray();
        try {
            byte[] once = new byte[challenge.length() / 2];
            for (int i = 0; i < once.length; i++) once[i] = (byte) Integer.parseInt(challenge.substring(i * 2, i * 2 + 2), 16);
            KeyPairGenerator g = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, "AndroidKeyStore");
            g.initialize(new KeyGenParameterSpec.Builder(KEY, KeyProperties.PURPOSE_SIGN)
                    .setAlgorithmParameterSpec(new ECGenParameterSpec("secp256r1"))
                    .setDigests(KeyProperties.DIGEST_SHA256)
                    .setAttestationChallenge(once)
                    .build());
            g.generateKeyPair();
            KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
            ks.load(null);
            Certificate[] chain = ks.getCertificateChain(KEY);
            if (chain != null) for (Certificate x : chain) out.put(Base64.encodeToString(x.getEncoded(), Base64.NO_WRAP));
            ks.deleteEntry(KEY); // only its certificates were needed
        } catch (Exception e) {
            Log.w(TAG, "no proof from this phone: " + e);
        }
        return out;
    }
}
