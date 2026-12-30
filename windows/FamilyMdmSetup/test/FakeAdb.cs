// A pretend "adb" for testing FamilyMdmSetup.exe without a phone. It behaves like a phone that has a Google and a Samsung account:
// "dpm set-device-owner" only succeeds when the two account services were switched off first (like Android), and everything it
// is asked is written to fake-adb.log next to it. Settings come from environment variables:
//   FAKE_SDK (default 35), FAKE_OWNER (a package that is already the device owner), FAKE_FAIL=1 (set-device-owner always fails),
//   FAKE_USERS (number of users, default 1), FAKE_STATE (the file that remembers which packages are switched off),
//   FAKE_USERS_OK=1 (Android accepts the hand-over even though there are several users),
//   FAKE_SAMSUNG_GONE_AFTER=n (the Samsung account is gone once "dumpsys account" has been asked n times: the person removed it),
//   FAKE_DEVICES=2 (a second phone is plugged in too),
//   FAKE_STALE=1 (an earlier failed hand-over left a non-test admin: set-device-owner is refused until "am start ... dropAdmin" is sent),
//   FAKE_NO_JOIN=1 (the app is started with the code but never joins the dashboard),
//   FAKE_PROTECT=ask (Google Play Protect asks during the install, then lets it through) or block (it refuses the app),
//   FAKE_SAMSUNG_BLOCKS=1 (the Samsung account stops the hand-over even for a test build), FAKE_TRICK=1 (the setup helper works around that),
//   FAKE_TESTONLY=1 (like Android 16: an app installed with "install -t" may become the device owner even with accounts present).
using System;
using System.Collections.Generic;
using System.IO;

public static class FakeAdb
{
    public static int Main(string[] args)
    {
        string dir = AppDomain.CurrentDomain.BaseDirectory;
        string state = Environment.GetEnvironmentVariable("FAKE_STATE") ?? Path.Combine(dir, "fake-state.txt");
        File.AppendAllText(Path.Combine(dir, "fake-adb.log"), string.Join(" ", args) + "\r\n");
        var list = new List<string>(args);
        if (list.Count >= 2 && list[0] == "-s") list.RemoveRange(0, 2);
        if (list.Count == 0) return 0;
        string cmd = list[0];
        string rest = string.Join(" ", list.GetRange(1, list.Count - 1).ToArray());
        var off = new List<string>();
        if (File.Exists(state)) foreach (string l in File.ReadAllLines(state)) if (l.Trim().Length > 0) off.Add(l.Trim());
        string sdk = Environment.GetEnvironmentVariable("FAKE_SDK") ?? "35";
        string owner = Environment.GetEnvironmentVariable("FAKE_OWNER") ?? "";
        int users; if (!int.TryParse(Environment.GetEnvironmentVariable("FAKE_USERS"), out users)) users = 1;

        if (cmd == "start-server" || cmd == "wait-for-device" || cmd == "reboot") return 0;
        if (cmd == "devices") { Console.WriteLine("List of devices attached\nFAKE\tdevice\n" + (Environment.GetEnvironmentVariable("FAKE_DEVICES") == "2" ? "FAKE2\tdevice\n" : "")); return 0; }
        if (cmd == "install")
        {
            string protect = Environment.GetEnvironmentVariable("FAKE_PROTECT");
            if (protect != null)
            {
                File.WriteAllText(Path.Combine(dir, "fake-asking.txt"), "a");
                System.Threading.Thread.Sleep(2500);
                File.Delete(Path.Combine(dir, "fake-asking.txt"));
                if (protect == "block") { Console.WriteLine("adb: failed to install fake.apk: Failure [INSTALL_FAILED_VERIFICATION_FAILURE: Install not allowed]"); return 1; }
            }
            if (list.Contains("-t")) File.WriteAllText(Path.Combine(dir, "fake-testonly.txt"), "t");
            Console.WriteLine("Performing Streamed Install\nSuccess");
            return 0;
        }
        if (cmd != "shell") return 0;

        if (rest == "getprop ro.product.model") Console.WriteLine("FakePhone");
        else if (rest == "getprop ro.build.version.release") Console.WriteLine("15");
        else if (rest == "getprop ro.build.version.sdk") Console.WriteLine(sdk);
        else if (rest.Contains("OwnerHelper probe")) Console.WriteLine(Environment.GetEnvironmentVariable("FAKE_TRICK") == "1" ? "OWNER_SETUP_SUPPORTED api=36" : "not here");
        else if (rest == "settings get secure user_setup_complete") Console.WriteLine(File.Exists(Path.Combine(dir, "fake-setup0.txt")) ? "0" : "1");
        else if (rest == "settings put secure user_setup_complete 0") File.WriteAllText(Path.Combine(dir, "fake-setup0.txt"), "0");
        else if (rest == "settings put secure user_setup_complete 1") File.Delete(Path.Combine(dir, "fake-setup0.txt"));
        else if (rest.StartsWith("dumpsys window")) Console.WriteLine("  mCurrentFocus=Window{1a u0 " + (File.Exists(Path.Combine(dir, "fake-asking.txt")) ? "com.android.vending/com.google.android.finsky.protect.Dialog}" : "com.android.launcher/.Home}"));
        else if (rest == "getprop sys.boot_completed") Console.WriteLine("1");
        else if (rest == "dumpsys device_policy")
        {
            Console.WriteLine("Current Device Policy Manager state:");
            if (owner.Length > 0) Console.WriteLine("  Device Owner:\n    admin=ComponentInfo{" + owner + "/" + owner + ".AdminReceiver}\n    package=" + owner);
        }
        else if (rest == "pm list users")
        {
            Console.WriteLine("Users:");
            string[] ids = { "0", "150", "95", "12" }, names = { "Owner", "Secure Folder", "Dual Messenger", "Private Space" }; // what a Samsung S25 lists
            string removed = File.Exists(Path.Combine(dir, "fake-removed.txt")) ? File.ReadAllText(Path.Combine(dir, "fake-removed.txt")) : "";
            for (int i = 0; i < users; i++) if (!removed.Contains("[" + ids[i % 4] + "]")) Console.WriteLine("\tUserInfo{" + ids[i % 4] + ":" + names[i % 4] + ":13} running");
        }
        else if (rest.StartsWith("pm list packages --user 95")) Console.WriteLine("package:com.whatsapp\npackage:com.fridayapp.employee"); // the cloned apps in Dual Messenger
        else if (rest.StartsWith("pm remove-user "))
        {
            File.AppendAllText(Path.Combine(dir, "fake-removed.txt"), "[" + list[list.Count - 1] + "]");
            Console.WriteLine("Success: removed user");
        }
        else if (rest == "dumpsys account")
        {
            int calls = 0, goneAfter;
            string callsFile = Path.Combine(dir, "fake-acc-calls.txt");
            if (File.Exists(callsFile)) int.TryParse(File.ReadAllText(callsFile), out calls);
            File.WriteAllText(callsFile, (calls + 1).ToString());
            bool gone = int.TryParse(Environment.GetEnvironmentVariable("FAKE_SAMSUNG_GONE_AFTER"), out goneAfter) && calls >= goneAfter;
            Console.WriteLine("Accounts: " + (gone ? 1 : 2) + "\n  Account {name=someone@example.com, type=com.google}" + (gone ? "" : "\n  Account {name=x, type=com.osp.app.signin}") + "\n");
            Console.WriteLine("RegisteredServicesCache: 3 services");
            Console.WriteLine("  ServiceInfo: AuthenticatorDescription {type=com.google}, ComponentInfo{com.google.android.gms/com.google.android.gms.auth.GoogleAccountAuthenticatorService}, uid 10228");
            Console.WriteLine("  ServiceInfo: AuthenticatorDescription {type=com.osp.app.signin}, ComponentInfo{com.osp.app.signin/com.samsung.android.OspAuthenticationService}, uid 10101");
            Console.WriteLine("  ServiceInfo: AuthenticatorDescription {type=com.microsoft.skydrive}, ComponentInfo{com.microsoft.skydrive/com.microsoft.authorization.AuthenticationService}, uid 10097");
        }
        else if (rest.StartsWith("pm list packages -d")) foreach (string p in off) Console.WriteLine("package:" + p);
        else if (rest.StartsWith("pm disable-user") && list[list.Count - 1] == Environment.GetEnvironmentVariable("FAKE_REFUSE"))
        {
            Console.WriteLine("Failed to change state of package: " + list[list.Count - 1]); // like the Samsung account service on a real Samsung phone
        }
        else if (rest.StartsWith("pm disable-user"))
        {
            string pkg = list[list.Count - 1];
            if (!off.Contains(pkg)) off.Add(pkg);
            File.WriteAllLines(state, off.ToArray());
            Console.WriteLine("Package " + pkg + " new state: disabled-user");
        }
        else if (rest.StartsWith("pm enable"))
        {
            string pkg = list[list.Count - 1];
            off.Remove(pkg);
            File.WriteAllLines(state, off.ToArray());
            Console.WriteLine("Package " + pkg + " new state: enabled");
        }
        else if (rest.StartsWith("dpm set-device-owner"))
        {
            bool services = off.Contains("com.google.android.gms") && off.Contains("com.osp.app.signin");
            bool testOnly = Environment.GetEnvironmentVariable("FAKE_TESTONLY") == "1" && File.Exists(Path.Combine(dir, "fake-testonly.txt"))
                && !(Environment.GetEnvironmentVariable("FAKE_STALE") == "1" && !File.Exists(Path.Combine(dir, "fake-dropped.txt")));
            int asked = 0, after;
            string askedFile = Path.Combine(dir, "fake-acc-calls.txt");
            if (File.Exists(askedFile)) int.TryParse(File.ReadAllText(askedFile), out asked);
            bool samsungGone = int.TryParse(Environment.GetEnvironmentVariable("FAKE_SAMSUNG_GONE_AFTER"), out after) && asked > after;
            if (Environment.GetEnvironmentVariable("FAKE_SAMSUNG_BLOCKS") == "1" && !samsungGone && !File.Exists(Path.Combine(dir, "fake-setup0.txt")))
                Console.WriteLine("java.lang.IllegalStateException: Not allowed to set the device owner because there are already some accounts on the device");
            else if (Environment.GetEnvironmentVariable("FAKE_STALE") == "1" && !File.Exists(Path.Combine(dir, "fake-dropped.txt")) && !services)
                Console.WriteLine("com.familymdm.agent/.AdminReceiver was already an admin for user 0. No need to set it again.\n\nException occurred while executing 'set-device-owner':\njava.lang.RuntimeException: Can't set package as device owner.");
            else if (users > 1 && Environment.GetEnvironmentVariable("FAKE_USERS_OK") != "1")
                Console.WriteLine("java.lang.IllegalStateException: Not allowed to set the device owner because there are already several users on the device");
            else if (testOnly) Console.WriteLine("Success: Device owner set to package ComponentInfo{com.familymdm.agent/com.familymdm.agent.AdminReceiver}");
            else if (Environment.GetEnvironmentVariable("FAKE_FAIL") == "1") Console.WriteLine("java.lang.IllegalStateException: Not allowed to set the device owner because there are already some accounts on the device");
            else if (!services) Console.WriteLine("java.lang.IllegalStateException: Not allowed to set the device owner because there are already some accounts on the device");
            else Console.WriteLine("Success: Device owner set to package ComponentInfo{com.familymdm.agent/com.familymdm.agent.AdminReceiver}");
        }
        else if (rest.StartsWith("am start") && rest.Contains("dropAdmin")) { File.WriteAllText(Path.Combine(dir, "fake-dropped.txt"), "d"); Console.WriteLine("Starting: Intent { cmp=com.familymdm.agent/.MainActivity }"); }
        else if (rest.StartsWith("am start"))
        {
            // The app joins the dashboard with the code it was started with (FAKE_NO_JOIN=1: it never does, like a phone with no internet).
            int at = list.IndexOf("code");
            if (at > 0 && list[at - 1] == "--es" && at + 1 < list.Count && Environment.GetEnvironmentVariable("FAKE_NO_JOIN") != "1")
                File.WriteAllText(Path.Combine(dir, "fake-enrolled.txt"), list[at + 1]);
            Console.WriteLine("Starting: Intent { cmp=com.familymdm.agent/.MainActivity }");
        }
        return 0;
    }
}
