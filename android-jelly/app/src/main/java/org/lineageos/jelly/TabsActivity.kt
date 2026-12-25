package org.lineageos.jelly

import android.app.Activity
import android.app.ActivityManager
import android.app.ActivityManager.AppTask
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Outline
import android.os.Build
import android.os.Bundle
import android.text.TextUtils
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.ViewOutlineProvider
import android.webkit.WebView
import android.widget.FrameLayout
import android.widget.GridLayout
import android.widget.ImageButton
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.core.content.ContextCompat
import org.lineageos.jelly.utils.TabUtils
import java.io.File
import java.util.concurrent.Executors

/**
 * The open tabs, side by side: a picture of each page, its title and an X. A tab here is a window of its own (a task), so this page asks Android for
 * them, brings the pressed one to the front, and closes the others when their X is pressed.
 */
class TabsActivity : Activity() {
    private lateinit var grid: GridLayout
    private lateinit var title: TextView
    private var from = -1

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        from = intent.getIntExtra(FROM, taskId)
        window.statusBarColor = color(R.color.lg_tabs)
        window.navigationBarColor = color(R.color.lg_tabs)
        val page = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(color(R.color.lg_tabs))
            fitsSystemWindows = true
        }
        val top = LinearLayout(this).apply { gravity = Gravity.CENTER_VERTICAL }
        top.addView(button(R.drawable.ic_lg_plus, "New tab") {
            TabUtils.openInNewTab(this)
            finish()
        })
        title = TextView(this).apply {
            textSize = 17f
            gravity = Gravity.CENTER
            setTextColor(color(R.color.lg_text))
        }
        top.addView(title, LinearLayout.LayoutParams(0, -2, 1f))
        top.addView(button(R.drawable.ic_clear, "Close all tabs") { closeAll() })
        page.addView(top, LinearLayout.LayoutParams(-1, dp(56)))
        grid = GridLayout(this).apply {
            columnCount = maxOf(2, resources.displayMetrics.widthPixels / dp(220))
            setPadding(dp(6), 0, dp(6), dp(24))
        }
        page.addView(ScrollView(this).apply {
            isVerticalScrollBarEnabled = false
            addView(grid)
        }, LinearLayout.LayoutParams(-1, 0, 1f))
        setContentView(page)
    }

    override fun onResume() {
        super.onResume()
        fill()
    }

    private fun fill() {
        val all = tabs(this)
        title.text = if (all.size == 1) "1 tab" else "${all.size} tabs"
        grid.removeAllViews()
        val width = (resources.displayMetrics.widthPixels - dp(12)) / grid.columnCount
        for (t in all) grid.addView(card(t, width))
    }

    private fun card(tab: AppTask, width: Int): View {
        val info = tab.taskInfo
        val id = idOf(tab)
        val here = id == from
        @Suppress("DEPRECATION")
        val name = info.taskDescription?.label?.takeIf { it.isNotBlank() } ?: "New tab"
        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(color(if (here) R.color.lg_blue else R.color.lg_page))
            round(this, 14)
            setPadding(dp(2), 0, dp(2), dp(2))
            contentDescription = name
            setOnClickListener { if (here) finish() else open(tab) }
        }
        val head = LinearLayout(this).apply {
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(10), 0, 0, 0)
        }
        val ink = color(if (here) R.color.lg_on_blue else R.color.lg_text)
        head.addView(TextView(this).apply {
            text = name
            textSize = 13f
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
            setTextColor(ink)
        }, LinearLayout.LayoutParams(0, -2, 1f))
        head.addView(ImageButton(this).apply {
            setImageResource(R.drawable.ic_clear)
            setColorFilter(ink)
            scaleType = ImageView.ScaleType.FIT_CENTER
            setPadding(dp(11), dp(11), dp(11), dp(11))
            setBackgroundColor(0)
            contentDescription = "Close this tab"
            setOnClickListener { close(tab) }
        }, LinearLayout.LayoutParams(dp(40), dp(40)))
        card.addView(head)
        val picture = ImageView(this).apply {
            setBackgroundColor(color(R.color.lg_field))
            scaleType = ImageView.ScaleType.MATRIX
            round(this, 12)
        }
        card.addView(picture, LinearLayout.LayoutParams(-1, width * 6 / 5))
        READ.execute {
            val b = runCatching { BitmapFactory.decodeFile(file(this, id).absolutePath) }.getOrNull() ?: return@execute
            runOnUiThread {
                val k = (width - dp(16)) / b.width.toFloat()
                picture.imageMatrix = android.graphics.Matrix().apply { setScale(k, k) } // the top of the page
                picture.setImageBitmap(b)
            }
        }
        return FrameLayout(this).apply {
            setPadding(dp(6), dp(6), dp(6), dp(6))
            addView(card)
            layoutParams = GridLayout.LayoutParams().apply { this.width = width }
        }
    }

    private fun open(tab: AppTask) {
        runCatching { tab.moveToFront() }.onFailure { TabUtils.openInNewTab(this) }
        finish()
    }

    private fun close(tab: AppTask) {
        val id = idOf(tab)
        file(this, id).delete()
        if (id != taskId && id != from) {
            tab.finishAndRemoveTask()
            grid.postDelayed({ if (!isFinishing) fill() }, 120)
            return
        }
        // The tab this page is shown over: another one comes to the front first.
        val next = tabs(this).firstOrNull { idOf(it) != id }
        if (next != null) runCatching { next.moveToFront() } else TabUtils.openInNewTab(this)
        tab.finishAndRemoveTask()
    }

    private fun closeAll() {
        val all = tabs(this)
        TabUtils.openInNewTab(this)
        for (t in all) {
            file(this, idOf(t)).delete()
            t.finishAndRemoveTask()
        }
    }

    private fun button(icon: Int, says: String, press: () -> Unit) = ImageButton(this).apply {
        setImageResource(icon)
        setColorFilter(color(R.color.lg_text))
        setPadding(dp(12), dp(12), dp(12), dp(12))
        scaleType = ImageView.ScaleType.FIT_CENTER
        val ripple = android.util.TypedValue()
        theme.resolveAttribute(android.R.attr.selectableItemBackgroundBorderless, ripple, true)
        setBackgroundResource(ripple.resourceId)
        contentDescription = says
        layoutParams = LinearLayout.LayoutParams(dp(48), dp(48)).apply { setMargins(dp(4), 0, dp(4), 0) }
        setOnClickListener { press() }
    }

    private fun round(v: View, radius: Int) {
        v.outlineProvider = object : ViewOutlineProvider() {
            override fun getOutline(w: View, o: Outline) = o.setRoundRect(0, 0, w.width, w.height, dp(radius).toFloat())
        }
        v.clipToOutline = true
    }

    private fun color(id: Int) = ContextCompat.getColor(this, id)
    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()

    companion object {
        const val FROM = "from"
        private val READ = Executors.newSingleThreadExecutor()

        /** The windows of the Browser that hold a page, newest first. */
        fun tabs(c: Context): List<AppTask> = runCatching {
            c.getSystemService(ActivityManager::class.java).appTasks.filter {
                val i = it.taskInfo
                val names = listOf(i.baseActivity?.className, i.topActivity?.className, i.baseIntent.component?.className)
                MainActivity::class.java.name in names || names.any { n -> n?.endsWith(".BrowserAddon") == true }
            }
        }.getOrDefault(emptyList())

        fun count(c: Context) = maxOf(1, tabs(c).size)

        private fun idOf(t: AppTask): Int {
            @Suppress("DEPRECATION")
            return if (Build.VERSION.SDK_INT >= 29) t.taskInfo.taskId else t.taskInfo.persistentId
        }

        private fun file(c: Context, id: Int) = File(File(c.cacheDir, "tabs").apply { mkdirs() }, "$id.jpg")

        /** A small picture of the page as it is now, for its card. */
        fun keepPicture(a: Activity, web: WebView) {
            if (web.width <= 0 || web.height <= 0) return
            val picture = runCatching {
                val k = 360f / web.width
                val b = Bitmap.createBitmap(360, maxOf(1, minOf(520, (web.height * k).toInt())), Bitmap.Config.RGB_565)
                Canvas(b).apply {
                    drawColor(android.graphics.Color.WHITE)
                    scale(k, k)
                    translate(-web.scrollX.toFloat(), -web.scrollY.toFloat())
                    web.draw(this)
                }
                b
            }.getOrNull() ?: return
            val to = file(a, a.taskId)
            READ.execute { runCatching { to.outputStream().use { picture.compress(Bitmap.CompressFormat.JPEG, 70, it) } } }
        }
    }
}
