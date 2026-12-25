/*
 * SPDX-FileCopyrightText: The LineageOS Project
 * SPDX-License-Identifier: Apache-2.0
 */

package org.lineageos.jelly.history

import android.content.Context
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.LinearLayout
import android.widget.TextView
import androidx.recyclerview.widget.DiffUtil
import androidx.recyclerview.widget.ListAdapter
import androidx.recyclerview.widget.RecyclerView
import org.lineageos.jelly.R
import org.lineageos.jelly.model.History
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class HistoryAdapter(private val context: Context) :
    ListAdapter<History, HistoryAdapter.HistoryHolder>(diffCallback) {
    var onRowClick: ((History) -> Unit) = { }

    private val historyDateFormat = SimpleDateFormat(
        context.getString(R.string.history_date_format),
        Locale.getDefault()
    )

    override fun onCreateViewHolder(parent: ViewGroup, type: Int) = HistoryHolder(
        LayoutInflater.from(parent.context)
            .inflate(R.layout.item_history, parent, false)
    )

    override fun onBindViewHolder(holder: HistoryHolder, position: Int) {
        holder.bind(getItem(position))
    }

    override fun getItemId(position: Int) = getItem(position).id

    inner class HistoryHolder(view: View) : RecyclerView.ViewHolder(view) {
        private val layout = view.findViewById<LinearLayout>(R.id.rowHistoryLayout)
        private val summary = view.findViewById<TextView>(R.id.rowHistorySummaryTextView)
        private val title = view.findViewById<TextView>(R.id.rowHistoryTitleTextView)

        fun bind(history: History) {
            title.text = history.title.ifEmpty {
                history.url.split("/").toTypedArray()[2]
            }
            val host = android.net.Uri.parse(history.url).host?.removePrefix("www.")
            summary.text = listOfNotNull(host, whenWords(history.timestamp)).joinToString("  ·  ")
            layout.setOnClickListener {
                onRowClick(history)
            }
        }
    }

    /** "18:06" today, "Yesterday 18:06", the full date before that. */
    private fun whenWords(at: Long): String {
        val time = android.text.format.DateFormat.getTimeFormat(context).format(Date(at))
        return when {
            android.text.format.DateUtils.isToday(at) -> time
            android.text.format.DateUtils.isToday(at + android.text.format.DateUtils.DAY_IN_MILLIS) -> "Yesterday $time"
            else -> historyDateFormat.format(Date(at))
        }
    }

    companion object {
        private val diffCallback = object : DiffUtil.ItemCallback<History>() {
            override fun areItemsTheSame(oldItem: History, newItem: History) =
                oldItem.id == newItem.id

            override fun areContentsTheSame(oldItem: History, newItem: History) = oldItem == newItem
        }
    }
}
