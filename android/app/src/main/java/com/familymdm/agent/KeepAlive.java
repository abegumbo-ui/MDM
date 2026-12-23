package com.familymdm.agent;

/**
 * On a phone that LockGuard manages, Android itself stays connected to this service: LockGuard counts as being in front all the time, so it is not
 * ended to save memory or battery, and when it does stop (a crash) Android starts it again. It has nothing of its own to do: with the process
 * comes StartGuard, and that sees to it that the check-in and the filter run.
 */
public class KeepAlive extends android.app.admin.DeviceAdminService {
    @Override
    public void onCreate() {
        super.onCreate();
        try {
            Agent.startServiceIfEnrolled(this);
        } catch (Exception ignored) { // StartGuard's timer tries again within half a minute
        }
    }
}
