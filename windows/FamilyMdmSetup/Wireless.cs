// Reaching the phone without a cable (Android 11 and newer, "Wireless debugging"), and noticing when Google Play Protect stops the install.
//
// The phone and the computer are paired once: the phone scans a QR code this program shows, or the person types the 6 digits the phone shows.
// The phone announces its address on the Wi-Fi (adb's own "mdns services"), so nobody has to type one. After that everything works as over a cable.
using System;
using System.Collections.Generic;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

namespace FamilyMdmSetup
{
    /// <summary>One try to pair; Stop ends it (another page, another way chosen).</summary>
    public class PairTry
    {
        public volatile bool Stop;
        public string Name = "", Password = "";
        public string QrText { get { return "WIFI:T:ADB;S:" + Name + ";P:" + Password + ";;"; } }

        public static PairTry New()
        {
            const string letters = "abcdefghjkmnpqrstuvwxyz23456789";
            var b = new byte[16];
            using (var r = RandomNumberGenerator.Create()) r.GetBytes(b);
            var s = new StringBuilder();
            foreach (byte x in b) s.Append(letters[x % letters.Length]);
            return new PairTry { Name = "lockguard-" + s.ToString(0, 6), Password = s.ToString(6, 10) };
        }
    }

    public static class WifiText
    {
        public const string Pairing = "_adb-tls-pairing", Connect = "_adb-tls-connect";

        /// <summary>The {name, address} of every phone "adb mdns services" lists with this kind of service.</summary>
        public static List<string[]> Services(string output, string kind)
        {
            var list = new List<string[]>();
            foreach (string raw in (output ?? "").Split('\n'))
            {
                Match m = Regex.Match(raw.Trim(), @"^(.+?)\s+(_adb[a-z-]*)\._tcp\.?\s+(\d{1,3}(?:\.\d{1,3}){3}:\d{2,5})$");
                if (m.Success && m.Groups[2].Value == kind) list.Add(new[] { m.Groups[1].Value, m.Groups[3].Value });
            }
            return list;
        }

        /// <summary>"Successfully paired to 192.168.1.5:41234 [guid=adb-R5GL40JLNTY-abc123]" -> the name after guid=, "" when it did not pair.</summary>
        public static string Paired(string output)
        {
            Match m = Regex.Match(output ?? "", @"Successfully paired to \S+(?:\s+\[guid=([^\]]+)\])?");
            return !m.Success ? "" : m.Groups[1].Success ? m.Groups[1].Value : "?";
        }

        public static bool IsAddress(string s) { return Regex.IsMatch(s ?? "", @"^\d{1,3}(\.\d{1,3}){3}:\d{2,5}$"); }

        /// <summary>Is this phone reached over the Wi-Fi (not a cable)?</summary>
        public static bool IsWifi(string serial) { return IsAddress(serial) || (serial ?? "").Contains(Connect); }

        /// <summary>Did something of Google Play come to the front since the install began? before / now: the "mCurrentFocus" line.</summary>
        public static bool GoogleAsks(string before, string now)
        {
            return now != null && now.Contains("com.android.vending") && now.Trim() != (before ?? "").Trim();
        }
    }

    public partial class Setup
    {
        public const string GoogleNote = "Look at the phone: Google Play Protect is asking about LockGuard. Tap More details, then Install anyway. (Some phones say Install without scanning.)";

        /// <summary>Waits until a phone scans the QR code of this try, then pairs and connects. Returns the phone's serial, "" when stopped or not possible (problem says why).</summary>
        public string PairByQr(PairTry t, Action<string> tell, out string problem)
        {
            problem = "";
            if (string.IsNullOrEmpty(adb) && !EnsureAdb()) { problem = "Could not get Google's adb tool. Check this computer's internet."; return ""; }
            while (!t.Stop && !Cancel)
            {
                foreach (string[] s in WifiText.Services(Adb(null, "mdns services", 10000), WifiText.Pairing))
                    if (s[0] == t.Name) return Pair(s[1], t.Password, t, tell, out problem);
                Thread.Sleep(1000);
            }
            return "";
        }

        /// <summary>Pairs with the 6 digits the phone shows. address: only when the phone is not found by itself ("" = find it).</summary>
        public string PairByCode(string digits, string address, PairTry t, Action<string> tell, out string problem)
        {
            problem = "";
            if (string.IsNullOrEmpty(adb) && !EnsureAdb()) { problem = "Could not get Google's adb tool. Check this computer's internet."; return ""; }
            if (!Regex.IsMatch(digits ?? "", @"^\d{6}$")) { problem = "The pairing code is 6 digits."; return ""; }
            if (address.Length > 0)
            {
                if (!WifiText.IsAddress(address)) { problem = "The address looks like 192.168.1.23:37123. The phone shows it under the 6 digits."; return ""; }
                return Pair(address, digits, t, tell, out problem);
            }
            tell("Looking for the phone on the Wi-Fi...");
            for (int i = 0; i < 12 && !t.Stop && !Cancel; i++)
            {
                List<string[]> found = WifiText.Services(Adb(null, "mdns services", 10000), WifiText.Pairing);
                if (found.Count == 1) return Pair(found[0][1], digits, t, tell, out problem);
                if (found.Count > 1) { problem = "More than one phone is showing a pairing code. Type the address of the right one too."; return ""; }
                Thread.Sleep(1000);
            }
            if (!t.Stop) problem = "The phone was not found. Leave its pairing code open and type the address the phone shows under the code. If that does not work either, use a USB cable.";
            return "";
        }

        public const string NoReach = "This Wi-Fi does not let the computer and the phone reach each other. Use a USB cable, or put both on another Wi-Fi (a phone's hotspot works too).";

        string Pair(string address, string secret, PairTry t, Action<string> tell, out string problem)
        {
            problem = "";
            tell("Phone found. Pairing...");
            string answer = Adb(null, "pair " + address + " " + secret, 30000);
            string name = WifiText.Paired(answer);
            // A phone that has just joined the Wi-Fi sometimes does not answer the first time. (A wrong code is not tried again: the phone closes its box.)
            if (name.Length == 0 && answer.IndexOf("password", StringComparison.OrdinalIgnoreCase) < 0 && !t.Stop && !Cancel)
            {
                tell("The phone does not answer yet. Trying again...");
                answer = Adb(null, "pair " + address + " " + secret, 30000);
                name = WifiText.Paired(answer);
            }
            if (name.Length == 0)
            {
                Log("Pairing over Wi-Fi did not work: " + answer.Trim().Replace(secret, "(code)"));
                // Only a wrong code is a wrong code; anything else means the two did not reach each other.
                problem = answer.IndexOf("password", StringComparison.OrdinalIgnoreCase) >= 0 || answer.IndexOf("pairing code", StringComparison.OrdinalIgnoreCase) >= 0
                    ? "The phone did not accept the code. Close the pairing box on the phone, open it again and use the new code." : NoReach;
                return "";
            }
            tell("Paired. Connecting...");
            string ip = address.Split(':')[0];
            for (int i = 0; i < 20 && !t.Stop && !Cancel; i++)
            {
                // Its connection port is not its pairing port, so it is looked up. By name, or by address when the phone gave no name.
                foreach (string[] s in WifiText.Services(Adb(null, "mdns services", 10000), WifiText.Connect))
                {
                    if (name != "?" ? s[0] != name : !s[1].StartsWith(ip + ":")) continue;
                    string at = ip + s[1].Substring(s[1].IndexOf(':')); // with a second phone on the Wi-Fi, adb can list one's address for the other
                    if (!Adb(null, "connect " + at, 15000).Contains("connected to")) continue; // also "already connected to"
                    if (Adb(at, "get-state", 10000).Trim() != "device") continue;
                    Log("OK  Connected to the phone over Wi-Fi.");
                    return at;
                }
                Thread.Sleep(1000);
            }
            if (!t.Stop) problem = "The phone is paired but does not answer. Turn Wireless debugging off and on again on the phone, then try again.";
            return "";
        }

        string Focus(string serial) { return Adb(serial, "shell \"dumpsys window | grep mCurrentFocus\"", 10000).Trim(); }

        /// <summary>Installs the app and meanwhile watches the phone's screen: Google Play Protect may stop and ask, and then somebody has to tap there.</summary>
        string InstallWatched(string serial, string apk, out int exit)
        {
            Adb(serial, "shell input keyevent KEYCODE_WAKEUP", 10000); // its question must be seen
            string before = Focus(serial);
            var done = new ManualResetEvent(false);
            int every = WaitMs("FMS_FOCUS_MS", 1500);
            var watch = new Thread(() =>
            {
                bool told = false;
                while (!done.WaitOne(every))
                {
                    bool asks = WifiText.GoogleAsks(before, Focus(serial));
                    if (done.WaitOne(0)) return;
                    if (asks && !told) Log(GoogleNote);
                    else if (!asks && told) Log("Installing the app on the phone...");
                    told = asks;
                }
            });
            watch.IsBackground = true;
            watch.Start();
            try { return Adb(serial, "install -t -r \"" + apk + "\"", 420000, out exit); } // long: somebody may have to find the phone first
            finally { done.Set(); watch.Join(12000); }
        }

        static int WaitMs(string name, int normal)
        {
            int ms;
            return int.TryParse(Environment.GetEnvironmentVariable(name), out ms) && ms > 0 ? ms : normal;
        }
    }
}
