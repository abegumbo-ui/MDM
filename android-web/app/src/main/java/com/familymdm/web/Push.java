package com.familymdm.web;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.util.Base64;

import org.json.JSONObject;
import org.mozilla.geckoview.GeckoResult;
import org.mozilla.geckoview.WebPushDelegate;
import org.mozilla.geckoview.WebPushSubscription;

import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.spec.PKCS8EncodedKeySpec;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** A website asks to send notifications: LockGuard gets it an address on the family's own server. The keys stay in here. */
final class Push implements WebPushDelegate {
    private static final ExecutorService work = Executors.newSingleThreadExecutor();
    private final Context c;

    Push(Context c) {
        this.c = c;
    }

    private static SharedPreferences kept(Context c) {
        return c.getSharedPreferences("push", Context.MODE_PRIVATE);
    }

    private static String b64(byte[] b) {
        return b == null ? "" : Base64.encodeToString(b, Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING);
    }

    private static byte[] bytes(String s) {
        return s.isEmpty() ? null : Base64.decode(s, Base64.URL_SAFE);
    }

    private static WebPushSubscription read(String scope, JSONObject o) {
        return new WebPushSubscription(scope, o.optString("endpoint"), bytes(o.optString("site")), bytes(o.optString("public")), bytes(o.optString("auth")));
    }

    private static JSONObject find(Context c, String scope) {
        try {
            String s = kept(c).getString("scope:" + scope, null);
            return s == null ? null : new JSONObject(s);
        } catch (Exception e) {
            return null;
        }
    }

    @Override
    public GeckoResult<WebPushSubscription> onGetSubscription(String scope) {
        JSONObject o = find(c, scope);
        return GeckoResult.fromValue(o == null ? null : read(scope, o));
    }

    @Override
    public GeckoResult<WebPushSubscription> onSubscribe(String scope, byte[] site) {
        GeckoResult<WebPushSubscription> out = new GeckoResult<>();
        work.execute(() -> {
            try {
                JSONObject before = find(c, scope);
                if (before != null) forget(scope, before);
                Bundle ask = new Bundle();
                ask.putString("scope", scope);
                ask.putString("key", b64(site));
                Bundle got = c.getContentResolver().call(Rules.DOOR, "webPushNew", null, ask);
                if (got == null || got.getString("endpoint") == null) throw new IllegalStateException(got == null ? "no answer" : got.getString("error", "no address"));
                KeyPair k = PushLock.newKeys();
                byte[] auth = new byte[16];
                new java.security.SecureRandom().nextBytes(auth);
                JSONObject o = new JSONObject().put("id", got.getString("id")).put("endpoint", got.getString("endpoint")).put("site", b64(site))
                        .put("public", b64(PushLock.raw(k.getPublic()))).put("private", b64(k.getPrivate().getEncoded())).put("auth", b64(auth));
                kept(c).edit().putString("scope:" + scope, o.toString()).putString("id:" + o.getString("id"), scope).commit();
                out.complete(read(scope, o));
            } catch (Exception e) {
                android.util.Log.w("LockGuardWeb", "notifications: " + e);
                out.completeExceptionally(e);
            }
        });
        return out;
    }

    @Override
    public GeckoResult<Void> onUnsubscribe(String scope) {
        GeckoResult<Void> out = new GeckoResult<>();
        work.execute(() -> {
            JSONObject o = find(c, scope);
            if (o != null) forget(scope, o);
            out.complete(null);
        });
        return out;
    }

    private void forget(String scope, JSONObject o) {
        kept(c).edit().remove("scope:" + scope).remove("id:" + o.optString("id")).commit();
        try {
            c.getContentResolver().call(Rules.DOOR, "webPushEnd", o.optString("id"), null);
        } catch (RuntimeException ignored) { // its messages find no keys here any more
        }
    }

    static final class Message {
        final String scope;
        final byte[] words;

        Message(String scope, byte[] words) {
            this.scope = scope;
            this.words = words;
        }
    }

    /** The message in words, or null when it is not for a website that is still signed up. */
    static Message open(Context c, String id, byte[] data) {
        try {
            String scope = kept(c).getString("id:" + id, null);
            JSONObject o = scope == null ? null : find(c, scope);
            if (o == null) return null;
            if (data == null || data.length == 0) return new Message(scope, null);
            java.security.PrivateKey mine = KeyFactory.getInstance("EC").generatePrivate(new PKCS8EncodedKeySpec(bytes(o.getString("private"))));
            return new Message(scope, PushLock.open(data, mine, bytes(o.getString("public")), bytes(o.getString("auth"))));
        } catch (Exception e) {
            android.util.Log.w("LockGuardWeb", "a notification could not be opened: " + e);
            return null;
        }
    }
}
