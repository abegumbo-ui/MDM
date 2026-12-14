package com.familymdm.agent

import android.content.Context
import android.content.pm.PackageInfo
import android.os.Build
import com.aurora.gplayapi.data.models.AuthData
// gplayapi's own download-file model -- aliased since java.io.File is also used throughout this file.
import com.aurora.gplayapi.data.models.File as PlayFile
import com.aurora.gplayapi.helpers.AppDetailsHelper
import com.aurora.gplayapi.helpers.AuthHelper
import com.aurora.gplayapi.helpers.PurchaseHelper
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL

/**
 * Checks and silently installs updates for a small, explicit allow-list of packages through the
 * real Play Store protocol -- the same open-source library (gplayapi) Aurora Store itself is
 * built on -- using a short-lived token the dashboard mints on request from one dedicated Google
 * account (see /agent/play-token in src/index.js, and SETUP.md). No Play Store app or Google
 * account is ever on the phone itself; every other install/update stays blocked exactly as before.
 */
object PlayUpdates {
    /** Always checked regardless of the apps grid's own allow/block state -- these usually aren't
     * in it at all (no launcher icon), but Waze/Maps/Android Auto quietly depend on them staying
     * current. */
    @JvmField
    val CANDIDATE_PACKAGES: List<String> = listOf(
        "com.waze",
        "com.google.android.apps.maps",
        "com.google.android.projection.gearhead",
        "com.google.android.gms",
        "com.google.android.gsf",
        "com.android.vending",
    )

    data class UpdateInfo(
        val pkg: String,
        val label: String,
        val installedVersion: Long,
        val availableVersion: Long,
    )

    interface Callback<T> {
        fun onResult(value: T?, error: String?)
    }

    @JvmStatic
    fun checkForUpdates(context: Context, eligiblePackages: List<String>, callback: Callback<List<UpdateInfo>>) {
        Thread {
            try {
                val authData = fetchAuthData(context)
                val pm = context.packageManager
                val installed = LinkedHashMap<String, Long>()
                for (pkg in eligiblePackages) {
                    try {
                        installed[pkg] = longVersion(pm.getPackageInfo(pkg, 0))
                    } catch (ignored: Exception) {
                        // not installed on this phone -- nothing to update
                    }
                }
                if (installed.isEmpty()) {
                    callback.onResult(emptyList(), null)
                    return@Thread
                }
                val apps = AppDetailsHelper(authData).getAppByPackageName(installed.keys.toList())
                val updates = apps.mapNotNull { app ->
                    val mine = installed[app.packageName] ?: return@mapNotNull null
                    if (app.versionCode <= mine) return@mapNotNull null
                    UpdateInfo(app.packageName, app.displayName.ifBlank { app.packageName }, mine, app.versionCode)
                }
                callback.onResult(updates, null)
            } catch (e: Exception) {
                callback.onResult(null, e.message ?: e.toString())
            }
        }.start()
    }

    @JvmStatic
    fun updateOne(context: Context, pkg: String, callback: Callback<String>) {
        Thread {
            try {
                val authData = fetchAuthData(context)
                val app = AppDetailsHelper(authData).getAppByPackageName(pkg)
                val installedVersion = try {
                    longVersion(context.packageManager.getPackageInfo(pkg, 0))
                } catch (ignored: Exception) {
                    null
                }
                val files = PurchaseHelper(authData).purchase(
                    app.packageName, app.versionCode.toInt(), app.offerType,
                    installedVersionCode = installedVersion?.toInt(),
                )
                val apkFiles = files.filter { it.type == PlayFile.FileType.BASE || it.type == PlayFile.FileType.SPLIT }
                if (apkFiles.isEmpty()) throw Exception("Google did not return an APK for $pkg")
                val dir = File(context.cacheDir, "play-update-$pkg")
                dir.deleteRecursively()
                dir.mkdirs()
                val downloaded = apkFiles.map { downloadTo(it, dir) }
                Installer.installMultiple(context, downloaded)
                callback.onResult("Updating " + app.displayName + " to build " + app.versionCode + ".", null)
            } catch (e: Exception) {
                callback.onResult(null, e.message ?: e.toString())
            }
        }.start()
    }

    private fun longVersion(info: PackageInfo): Long =
        if (Build.VERSION.SDK_INT >= 28) info.longVersionCode else info.versionCode.toLong()

    private fun downloadTo(f: PlayFile, dir: File): File {
        val out = File(dir, f.name)
        val conn = URL(f.url).openConnection(java.net.Proxy.NO_PROXY) as HttpURLConnection
        conn.connectTimeout = 20000
        conn.readTimeout = 60000
        try {
            if (conn.responseCode >= 400) throw Exception("download failed for ${f.name} (HTTP ${conn.responseCode})")
            conn.inputStream.use { input -> FileOutputStream(out).use { output -> input.copyTo(output) } }
        } finally {
            conn.disconnect()
        }
        return out
    }

    /** Asks the dashboard's /agent/play-token for a fresh ~50-minute token (it holds the one
     * long-lived credential; the phone never does) and wraps it the same way Aurora Store's own
     * "anonymous" mode wraps a dispenser-issued token. */
    private fun fetchAuthData(context: Context): AuthData {
        // 1. The Google account signed in on this phone (PlaySignInActivity), if any.
        if (hasAccount(context)) return accountAuth(context)
        // 2. The dashboard's own account (tools/get-play-token.py), if it was set up there.
        val server = Agent.prefs(context).getString("server", null) ?: throw Exception(NOT_SET_UP)
        val token = Agent.prefs(context).getString("token", null) ?: throw Exception(NOT_SET_UP)
        val response = Api.post("$server/agent/play-token", JSONObject(), token)
        if (response.has("error")) {
            val e = response.getString("error")
            throw Exception(if (e.contains("not set up")) NOT_SET_UP else e)
        }
        return AuthHelper.build(
            email = response.getString("email"),
            token = response.getString("auth"),
            tokenType = AuthHelper.Token.AUTH,
            isAnonymous = true,
        )
    }

    /** Shown when neither the phone nor the dashboard has a Google account for updates. */
    const val NOT_SET_UP = "app updates aren't switched on yet (Parent → Updates → Sign in to Google, once)"

    @Volatile private var cached: AuthData? = null
    @Volatile private var cachedAt = 0L

    /** The phone's own Google account: the long-lived token from the one-time sign-in, turned into a fresh Play session
     * (kept for 40 minutes so a check followed by several updates signs in once). */
    @Synchronized
    private fun accountAuth(context: Context): AuthData {
        val now = System.currentTimeMillis()
        cached?.let { if (now - cachedAt < 40 * 60_000L) return it }
        val p = Agent.prefs(context)
        val auth = AuthHelper.build(
            email = p.getString("playEmail", "")!!,
            token = p.getString("playAas", "")!!,
            tokenType = AuthHelper.Token.AAS,
            isAnonymous = false,
        )
        cached = auth
        cachedAt = now
        return auth
    }

    @JvmStatic
    fun hasAccount(context: Context): Boolean {
        val p = Agent.prefs(context)
        return !p.getString("playEmail", null).isNullOrEmpty() && !p.getString("playAas", null).isNullOrEmpty()
    }

    @JvmStatic
    fun accountEmail(context: Context): String? = Agent.prefs(context).getString("playEmail", null)

    @JvmStatic
    fun saveAccount(context: Context, email: String, aasToken: String) {
        Agent.prefs(context).edit().putString("playEmail", email).putString("playAas", aasToken).apply()
        cached = null
    }

    /** Signs in once right away so a bad token shows up during setup, not at the first update. Throws on failure. */
    @JvmStatic
    fun testAccount(context: Context) {
        cached = null
        accountAuth(context)
    }

    @JvmStatic
    fun signOut(context: Context) {
        Agent.prefs(context).edit().remove("playEmail").remove("playAas").apply()
        cached = null
    }
}
