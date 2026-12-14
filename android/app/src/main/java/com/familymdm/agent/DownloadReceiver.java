package com.familymdm.agent;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.widget.Toast;

/**
 * The Browser (inside this app) asks for a download here ("com.familymdm.agent.DownloadReceiver" with a "url"), and the
 * Cancel button of the download notification ("cancel" with the video's "id").
 */
public class DownloadReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        if ("cancel".equals(i.getAction())) {
            DownloadService.cancel(c, i.getStringExtra("id"));
            Say.it(c, "Download cancelled.", false);
            return;
        }
        String why = Downloads.request(c, i.getStringExtra("url"));
        Say.it(c, why == null ? "Downloading…" : why, true);
    }
}
