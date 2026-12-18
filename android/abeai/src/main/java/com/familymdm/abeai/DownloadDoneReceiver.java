package com.familymdm.abeai;

import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;

import java.io.File;

/** The model download finished (the app may be closed): check it's whole, then put it in place. */
public class DownloadDoneReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        finish(c);
    }

    /** Returns null when done (or nothing to do), otherwise a short reason it failed. */
    static String finish(Context c) {
        long id = Models.prefs(c).getLong("downloadId", -1);
        if (id < 0) return null;
        DownloadManager dm = (DownloadManager) c.getSystemService(Context.DOWNLOAD_SERVICE);
        int status = -1, reason = 0;
        try (Cursor q = dm.query(new DownloadManager.Query().setFilterById(id))) {
            if (q != null && q.moveToFirst()) {
                status = q.getInt(q.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                reason = q.getInt(q.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON));
            }
        }
        if (status == DownloadManager.STATUS_RUNNING || status == DownloadManager.STATUS_PENDING || status == DownloadManager.STATUS_PAUSED) return null;
        Models.Model m = Models.byId(Models.prefs(c).getString("downloading", ""));
        Models.prefs(c).edit().putLong("downloadId", -1).apply();
        if (m == null) return null;
        File part = new File(Models.dir(c), m.file + ".part"), dest = Models.fileOf(c, m);
        if (status == DownloadManager.STATUS_SUCCESSFUL && part.length() == m.bytes) {
            //noinspection ResultOfMethodCallIgnored
            dest.delete();
            if (part.renameTo(dest)) {
                Models.prefs(c).edit().putString("picked", m.id).apply();
                Brain.close(); // the new model is used from the next question
                return null;
            }
            return "couldn't save the file";
        }
        //noinspection ResultOfMethodCallIgnored
        part.delete();
        return status == DownloadManager.STATUS_FAILED ? "the download failed (" + reason + ")" : "the download stopped";
    }
}
