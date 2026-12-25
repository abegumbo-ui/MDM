/*
 * SPDX-FileCopyrightText: The LineageOS Project
 * SPDX-License-Identifier: Apache-2.0
 */

package org.lineageos.jelly.webview

import android.annotation.SuppressLint
import android.app.PendingIntent
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.DialogInterface
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.PackageManager.ResolveInfoFlags
import android.content.pm.ResolveInfo
import android.graphics.Bitmap
import android.net.Uri
import android.net.http.SslError
import android.os.Build
import android.text.TextUtils
import android.view.LayoutInflater
import android.webkit.HttpAuthHandler
import android.webkit.SslErrorHandler
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import com.familymdm.browser.Guard
import android.webkit.WebViewClient
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AlertDialog
import com.google.android.material.snackbar.Snackbar
import org.lineageos.jelly.R
import org.lineageos.jelly.js.JsManifest
import org.lineageos.jelly.js.JsMediaSession
import org.lineageos.jelly.js.JsShare
import org.lineageos.jelly.js.JsSyncUrl
import org.lineageos.jelly.ui.UrlBarLayout
import org.lineageos.jelly.utils.AssetLoader
import org.lineageos.jelly.utils.IntentUtils
import org.lineageos.jelly.utils.UrlUtils
import java.net.URISyntaxException

private val WORDS = java.util.concurrent.Executors.newSingleThreadExecutor()

internal class WebClient(
    private val context: Context,
    private val urlBarLayout: UrlBarLayout,
) : WebViewClient() {
    private val scripts by lazy {
        val mediaSessionAPI = AssetLoader.loadAsset(
            context.resources,
            "MediaSessionAPI.js",
        )
        buildString {
            appendLine(mediaSessionAPI)
            appendLine(JsMediaSession.SCRIPT)
            appendLine(JsShare.SCRIPT)
        }
    }

    override fun onPageStarted(view: WebView, url: String, favicon: Bitmap?) {
        super.onPageStarted(view, url, favicon)
        val ext = view as? WebViewExt
        if (url.startsWith("http")) {
            ext?.pageHost = Uri.parse(url).host
            ext?.shownFor = null
        }
        ext?.syncAdBlock()
        ext?.syncPictures()
        // One of our pages (not allowed...): show the address that was tried.
        urlBarLayout.onPageLoadStarted(ext?.shownFor?.takeIf { url == "about:blank" } ?: url)
        if (view.settings.javaScriptEnabled) {
            view.evaluateJavascript(scripts, null)
        }
    }

    override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
        // An allowed YouTube channel or video shows as it is (no picture covering).
        val ext = view as? WebViewExt
        // A page begins: is it a site that LockGuard knows better than the lists do?
        if (request.isForMainFrame && request.method == "GET") {
            val url = request.url.toString()
            if (url.startsWith("http") && Guard.refusedOnTheWay(context, url)) {
                view.post { ext?.openChecked(url) }
                return WebResourceResponse("text/plain", "utf-8", 200, "OK", emptyMap(), java.io.ByteArrayInputStream(ByteArray(0)))
            }
        }
        if (ext?.trustedPage == true) return Guard.interceptFilterOnly(context, request) ?: super.shouldInterceptRequest(view, request)
        return Guard.intercept(context, request, ext?.pageHost) ?: super.shouldInterceptRequest(view, request)
    }

    override fun doUpdateVisitedHistory(view: WebView, url: String, isReload: Boolean) {
        super.doUpdateVisitedHistory(view, url, isReload)
        // Pages that change their address without loading (YouTube) are checked here.
        if (url.startsWith("http")) {
            val d = Guard.check(context, url, null)
            if (!d.allow) {
                view.stopLoading()
                (view as WebViewExt).openChecked(url)
            } else {
                // YouTube moves between videos without loading a page: tell the covering which kind this one is.
                (view as WebViewExt).trustedPage = d.trusted
                view.pageHost = Uri.parse(url).host
                view.evaluateJavascript("window.__mdmTrusted=" + d.trusted + ";", null)
            }
        }
    }

    /** The words on the page say what it is, also when no list knows the site. */
    private fun readWords(view: WebView, url: String) {
        if (!url.startsWith("http") || !view.settings.javaScriptEnabled) return
        view.evaluateJavascript(Guard.WORDS_SCRIPT) { raw ->
            WORDS.execute {
                if (raw != null && Guard.wordsRefused(context, url, raw)) view.post { if (view.url == url) (view as? WebViewExt)?.openChecked(url) }
            }
        }
    }

    override fun onPageCommitVisible(view: WebView, url: String) {
        super.onPageCommitVisible(view, url)
        readWords(view, url)
        // Also here, for phones that cannot run it before the page's own scripts (it only runs once per page).
        if (Uri.parse(url).host?.endsWith("youtube.com") == true) Guard.adBlockScript(context)?.let { view.evaluateJavascript(it, null) }
        // Pictures inside the page: also here, for phones that cannot run it before the page's own scripts (it only runs once per page).
        Guard.inlineScript(context, Uri.parse(url).host)?.let { view.evaluateJavascript(it, null) }
        // As early as possible, so YouTube's feed never shows before it is emptied.
        Guard.afterLoadScript(context, url)?.let { view.evaluateJavascript(it, null) }
    }

    override fun onPageFinished(view: WebView, url: String) {
        super.onPageFinished(view, url)
        readWords(view, url) // once more, with what its scripts wrote
        Guard.afterLoadScript(context, url)?.let { view.evaluateJavascript(it, null) }
        val trusted = (view as? WebViewExt)?.trustedPage == true
        view.evaluateJavascript("window.__mdmTrusted=$trusted;", null)
        Guard.videoScriptForUrl(context, url)?.let { view.evaluateJavascript(it, null) }
        if (Uri.parse(url).host?.endsWith("youtube.com") == true) Guard.downloadScript(context)?.let { view.evaluateJavascript(it, null) }
        Guard.adsPageScript(context, (view as? WebViewExt)?.pageHost)?.let { view.evaluateJavascript(it, null) }
        urlBarLayout.onPageLoadFinished(view.certificate)
        if (view.settings.javaScriptEnabled && url != "about:blank") {
            view.evaluateJavascript(JsSyncUrl.SCRIPT, null)
            view.evaluateJavascript(JsManifest.SCRIPT, null)
        }
    }

    /** No internet, or a site that does not answer: a page of ours instead of the web view's own. */
    override fun onReceivedError(view: WebView, request: WebResourceRequest, error: android.webkit.WebResourceError) {
        super.onReceivedError(view, request, error)
        if (!request.isForMainFrame) return
        val url = request.url.toString()
        if (!url.startsWith("http")) return
        val net = context.getSystemService(android.net.ConnectivityManager::class.java)
        val online = net?.getNetworkCapabilities(net.activeNetwork)?.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_VALIDATED) == true
        view.post { Guard.showPage(view, url, Guard.notReached(url, online)) }
    }

    override fun onReceivedSslError(view: WebView, handler: SslErrorHandler, error: SslError) {
        super.onReceivedSslError(view, handler, error) // refuses it: a bad certificate never loads
        // Only the page itself makes the address bar say "not trusted" (like Chrome). An ad or
        // other piece of the page with a bad certificate is simply left out.
        val pageHost = Uri.parse(view.url ?: "").host
        val errorHost = Uri.parse(error.url ?: "").host
        if (pageHost == null || pageHost == errorHost) urlBarLayout.onSslError(error)
    }

    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
        if (request.isForMainFrame) {
            val webViewExt = view as WebViewExt
            val url = request.url.toString()
            // The family dashboard's rules: our own buttons, SafeSearch, and may this page open at all.
            if (Guard.handleAction(context, view, url)) return true
            if (url.startsWith("http")) {
                val safe = Guard.safeUrl(context, url)
                val decision = Guard.check(context, safe) { view.post { webViewExt.openChecked(safe) } }
                if (safe != url || !decision.allow) {
                    webViewExt.openChecked(safe)
                    return true
                }
                view.settings.blockNetworkImage = decision.blockImages
                view.settings.loadsImagesAutomatically = !decision.blockImages
                webViewExt.trustedPage = decision.trusted
            }
            val needsLookup = (request.hasGesture()
                    || !TextUtils.equals(url, webViewExt.lastLoadedUrl))
            if (!webViewExt.isIncognito
                && needsLookup
                && startActivityForUrl(view, url)
                && !request.isRedirect
            ) {
                return true
            } else if (webViewExt.requestHeaders.isNotEmpty()) {
                webViewExt.followUrl(url)
                return true
            }
        }
        return false
    }

    override fun onReceivedHttpAuthRequest(
        view: WebView,
        handler: HttpAuthHandler, host: String, realm: String
    ) {
        val context = view.context
        val builder = AlertDialog.Builder(context)
        val layoutInflater = LayoutInflater.from(context)
        val dialogView = layoutInflater.inflate(R.layout.auth_dialog, LinearLayout(context))
        val usernameEditText = dialogView.findViewById<EditText>(R.id.usernameEditText)
        val passwordEditText = dialogView.findViewById<EditText>(R.id.passwordEditText)
        val authDetailTextView = dialogView.findViewById<TextView>(R.id.authDetailTextView)
        val text = context.getString(R.string.auth_dialog_detail, view.url)
        authDetailTextView.text = text
        builder.setView(dialogView)
            .setTitle(R.string.auth_dialog_title)
            .setPositiveButton(R.string.auth_dialog_login)
            { _: DialogInterface?, _: Int ->
                handler.proceed(
                    usernameEditText.text.toString(), passwordEditText.text.toString()
                )
            }
            .setNegativeButton(android.R.string.cancel)
            { _: DialogInterface?, _: Int ->
                handler.cancel()
            }
            .setOnDismissListener { handler.cancel() }
            .show()
    }

    private fun startActivityForUrl(view: WebView, url: String): Boolean {
        val context = view.context
        var intent = try {
            Intent.parseUri(url, Intent.URI_INTENT_SCHEME)
        } catch (ex: URISyntaxException) {
            return false
        }
        intent.addCategory(Intent.CATEGORY_BROWSABLE)
        intent.component = null
        intent.selector = null
        val m = UrlUtils.ACCEPTED_URI_SCHEMA.matcher(url)
        if (m.matches()) {
            // If there only are browsers for this URL, handle it ourselves
            intent = makeHandlerChooserIntent(context, intent, url) ?: return false
        } else {
            val packageName = intent.getPackage()
            val resolveInfo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                context.packageManager.resolveActivity(intent, ResolveInfoFlags.of(0))
            } else {
                context.packageManager.resolveActivity(intent, 0)
            }
            if (packageName != null && resolveInfo == null) {
                // Explicit intent, but app is not installed - try to redirect to Play Store
                val storeUri = Uri.parse("market://search?q=pname:$packageName")
                intent = Intent(Intent.ACTION_VIEW, storeUri)
                    .addCategory(Intent.CATEGORY_BROWSABLE)
            }
        }
        try {
            context.startActivity(intent)
            return true
        } catch (e: ActivityNotFoundException) {
            Snackbar.make(
                view, context.getString(R.string.error_no_activity_found),
                Snackbar.LENGTH_LONG
            ).show()
        }
        return false
    }

    @SuppressLint("QueryPermissionsNeeded")
    private fun makeHandlerChooserIntent(context: Context, intent: Intent, url: String): Intent? {
        val pm = context.packageManager
        val flags = PackageManager.MATCH_DEFAULT_ONLY or PackageManager.GET_RESOLVED_FILTER
        val activities = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            pm.queryIntentActivities(intent, ResolveInfoFlags.of(flags.toLong()))
        } else {
            pm.queryIntentActivities(intent, flags)
        }
        if (activities.isEmpty()) {
            return null
        }
        val chooserIntents = ArrayList<Intent>()
        val ourPackageName = context.packageName
        activities.sortWith(ResolveInfo.DisplayNameComparator(pm))
        for (resolveInfo in activities) {
            val filter = resolveInfo.filter ?: continue
            val info = resolveInfo.activityInfo
            if (!info.enabled || !info.exported) {
                continue
            }
            if (filter.countDataAuthorities() == 0
                && !TextUtils.equals(info.packageName, ourPackageName)
            ) {
                continue
            }
            val targetIntent = Intent(intent)
            targetIntent.setPackage(info.packageName)
            chooserIntents.add(targetIntent)
        }
        if (chooserIntents.isEmpty()) {
            return null
        }
        val lastIntent = chooserIntents.removeAt(chooserIntents.size - 1)
        if (chooserIntents.isEmpty()) {
            // there was only one, no need to show the chooser
            return if (ourPackageName.equals(lastIntent.getPackage())) null else lastIntent
        }
        val changeIntent = Intent(IntentUtils.EVENT_URL_RESOLVED)
            .addFlags(Intent.FLAG_RECEIVER_REGISTERED_ONLY)
            .putExtra(IntentUtils.EXTRA_URL, url)
        val pi = PendingIntent.getBroadcast(
            context, 0, changeIntent,
            PendingIntent.FLAG_IMMUTABLE
                    or PendingIntent.FLAG_UPDATE_CURRENT
                    or PendingIntent.FLAG_ONE_SHOT
        )
        val chooserIntent = Intent.createChooser(lastIntent, null)
        chooserIntent.putExtra(
            Intent.EXTRA_INITIAL_INTENTS,
            chooserIntents.toTypedArray()
        )
        chooserIntent.putExtra(Intent.EXTRA_CHOOSER_REFINEMENT_INTENT_SENDER, pi.intentSender)
        return chooserIntent
    }
}
