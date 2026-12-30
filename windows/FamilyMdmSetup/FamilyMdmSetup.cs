// Family MDM phone setup (Windows).
//
// Makes a phone managed by the Family MDM app in one go: installs the app over a USB cable, makes it the device owner,
// and starts it. The app is installed as a TEST-ONLY build ("adb install -t", the enrollTest flavor): Android lets a test-only
// app become the manager of a phone that already has accounts (a normal app is refused: "Non test-only owner can't be installed
// with existing accounts"), so nothing has to be removed from the phone. Only if Android still refuses does it fall back to the
// older way: switch the phone's account services off for a moment and back on. What it switched off is written to a file BEFORE
// it is touched, and put back in every case (success, failure, window closed): "Put things back" does it again by hand.
//
// Plain C# 5 so the compiler that ships with Windows can build it (see build.ps1). Needs nothing installed.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;

namespace FamilyMdmSetup
{
    /// <summary>Reading what the phone prints. Kept apart from everything else so it can be tested without a phone.</summary>
    public static class Parse
    {
        /// <summary>The account types that have at least one account ("Account {name=..., type=com.google}").</summary>
        public static List<string> AccountTypes(string dumpsysAccount)
        {
            var types = new List<string>();
            if (dumpsysAccount == null) return types;
            int stop = dumpsysAccount.IndexOf("RegisteredServicesCache", StringComparison.Ordinal);
            string head = stop > 0 ? dumpsysAccount.Substring(0, stop) : dumpsysAccount;
            foreach (Match m in Regex.Matches(head, @"Account \{name=[^\r\n]*?, type=([^}\r\n]+)\}"))
                if (!types.Contains(m.Groups[1].Value.Trim())) types.Add(m.Groups[1].Value.Trim());
            return types;
        }

        /// <summary>How many accounts the phone says it has ("Accounts: 3"); -1 when it does not say.</summary>
        public static int AccountCount(string dumpsysAccount)
        {
            if (dumpsysAccount == null) return -1;
            Match m = Regex.Match(dumpsysAccount, @"^\s*Accounts:\s*(\d+)", RegexOptions.Multiline);
            return m.Success ? int.Parse(m.Groups[1].Value) : -1;
        }

        /// <summary>account type -> the package whose service handles it, from the "RegisteredServicesCache" part.</summary>
        public static Dictionary<string, string> Authenticators(string dumpsysAccount)
        {
            var map = new Dictionary<string, string>();
            if (dumpsysAccount == null) return map;
            foreach (Match m in Regex.Matches(dumpsysAccount, @"AuthenticatorDescription \{type=([^}]+)\}, ComponentInfo\{([^/}]+)/"))
                map[m.Groups[1].Value.Trim()] = m.Groups[2].Value.Trim();
            return map;
        }

        /// <summary>The package that is the device owner, or "" when the phone has none.</summary>
        public static string DeviceOwner(string dumpsysDevicePolicy)
        {
            if (dumpsysDevicePolicy == null) return "";
            Match m = Regex.Match(dumpsysDevicePolicy, @"Device Owner:\s*\r?\n\s*admin=ComponentInfo\{([^/}]+)/");
            return m.Success ? m.Groups[1].Value.Trim() : "";
        }

        /// <summary>How many users the phone has (the owner, a guest, a work profile...).</summary>
        public static int UserCount(string pmListUsers)
        {
            if (pmListUsers == null) return 0;
            return Regex.Matches(pmListUsers, @"UserInfo\{").Count;
        }

        /// <summary>The users of the phone as {id, name}: "UserInfo{150:Secure Folder:4c13}" gives {"150", "Secure Folder"}.</summary>
        public static List<string[]> UserList(string pmListUsers)
        {
            var list = new List<string[]>();
            if (pmListUsers == null) return list;
            foreach (Match m in Regex.Matches(pmListUsers, @"UserInfo\{(\d+):([^:}]*):"))
                list.Add(new string[] { m.Groups[1].Value, m.Groups[2].Value });
            return list;
        }

        /// <summary>
        /// What the extra "users" of a phone usually are, and how to remove them. On a Samsung phone they are not people: Secure Folder, Dual Messenger and
        /// Private Space are hidden profiles that Android counts as users. Never removed by this program (removing one deletes what is inside it).
        /// </summary>
        public static string UsersAdvice(List<string[]> users)
        {
            var names = new List<string>();
            var how = new List<string>();
            foreach (string[] u in users)
            {
                if (u[0] == "0") continue;
                string n = (u[1] ?? "").ToLowerInvariant();
                string label = string.IsNullOrEmpty(u[1]) ? "user " + u[0] : "'" + u[1] + "' (user " + u[0] + ")";
                names.Add(label);
                if (n.Contains("secure folder")) how.Add("Secure Folder: Settings > Security and privacy > More security settings > Secure Folder > More (the three dots) > Settings > Uninstall");
                else if (n.Contains("dual")) how.Add("Dual Messenger: Settings > Advanced features > Dual Messenger, and switch every app off");
                else if (n.Contains("private")) how.Add("Private Space: Settings > Security and privacy > Private Space > Delete");
                else if (n.Contains("work")) how.Add("a work profile: Settings > Accounts and backup > Manage accounts, or remove it with the app that made it");
                else how.Add(label + ": Settings > Accounts and backup > Users (or Settings > General management), on a phone that has that menu");
            }
            if (names.Count == 0) return "";
            return "These are not people. On a Samsung phone they are the hidden spaces Samsung adds (Secure Folder, Dual Messenger, Private Space) or a work profile, and Android counts each one as a user. Found: "
                + string.Join(", ", names.ToArray()) + ". To remove them: " + string.Join("; ", how.ToArray())
                + ". Removing one deletes what is inside it, so back it up first. This program removes one only when you press its Remove button and confirm.";
        }

        /// <summary>"package:com.x" lines to package names.</summary>
        public static List<string> Packages(string pmList)
        {
            var list = new List<string>();
            if (pmList == null) return list;
            foreach (Match m in Regex.Matches(pmList, @"^\s*package:([A-Za-z0-9_.]+)", RegexOptions.Multiline)) list.Add(m.Groups[1].Value);
            return list;
        }

        /// <summary>A readable name for the apps people usually clone; anything else shows its package name.</summary>
        public static string AppName(string pkg)
        {
            switch (pkg)
            {
                case "com.whatsapp": return "WhatsApp";
                case "com.whatsapp.w4b": return "WhatsApp Business";
                case "com.facebook.katana": return "Facebook";
                case "com.facebook.orca": return "Messenger";
                case "com.instagram.android": return "Instagram";
                case "org.telegram.messenger": return "Telegram";
                case "com.snapchat.android": return "Snapchat";
                case "com.zhiliaoapp.musically": return "TikTok";
                case "com.google.android.youtube": return "YouTube";
                case "com.android.chrome": return "Chrome";
                case "com.fridayapp.employee": return "Friday";
                case "com.familymdm.agent": return "LockGuard (a copy left by an earlier setup try)";
                default: return pkg;
            }
        }

        /// <summary>True for a code the dashboards make: 8 of 0-9 / A-F.</summary>
        public static bool LooksLikeCode(string code) { return code != null && Regex.IsMatch(code, "^[0-9A-Fa-f]{8}$"); }

        /// <summary>A dashboard's answer to /agent/enroll-check.</summary>
        public static CodeResult CodeAnswer(int status, string body, string server)
        {
            var r = new CodeResult();
            r.Server = server;
            body = body ?? "";
            if (status == 200 && Regex.IsMatch(body, "\"used\"\\s*:\\s*true"))
            {
                r.Kind = CodeResult.Used;
                Match n = Regex.Match(body, "\"name\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\"");
                if (n.Success) r.Name = Regex.Unescape(n.Groups[1].Value);
            }
            else if (status == 200 && Regex.IsMatch(body, "\"ok\"\\s*:\\s*true"))
            {
                r.Kind = CodeResult.Good;
                Match s = Regex.Match(body, "\"expiresInSeconds\"\\s*:\\s*(\\d+)");
                r.SecondsLeft = s.Success ? int.Parse(s.Groups[1].Value) : 3600;
            }
            else if (status == 404 || status == 403) r.Kind = CodeResult.Unknown;
            else r.Kind = CodeResult.Offline;
            return r;
        }

        /// <summary>The (serial, state) pairs of "adb devices".</summary>
        public static List<string[]> Devices(string adbDevices)
        {
            var list = new List<string[]>();
            if (adbDevices == null) return list;
            foreach (string raw in adbDevices.Split('\n'))
            {
                string line = raw.Trim();
                if (line.Length == 0 || line.StartsWith("List of devices") || line.StartsWith("*")) continue;
                string[] parts = Regex.Split(line, @"\s+");
                if (parts.Length >= 2) list.Add(new[] { parts[0], parts[1] });
            }
            return list;
        }

        /// <summary>True when `checksum` (hex, base64 or base64url) is the SHA-256 of the data.</summary>
        public static bool ChecksumMatches(byte[] sha256, string checksum)
        {
            if (sha256 == null || string.IsNullOrEmpty(checksum)) return false;
            string want = checksum.Trim();
            string hex = BitConverter.ToString(sha256).Replace("-", "");
            if (string.Equals(hex, want, StringComparison.OrdinalIgnoreCase)) return true;
            string b64 = Convert.ToBase64String(sha256);
            string norm = want.Replace('-', '+').Replace('_', '/').TrimEnd('=');
            return string.Equals(b64.TrimEnd('='), norm, StringComparison.Ordinal);
        }
    }

    /// <summary>What a dashboard said about an enrollment code.</summary>
    public class CodeResult
    {
        public const int Good = 0, Used = 1, Unknown = 2, Offline = 3, Malformed = 4;
        public int Kind = Unknown;
        public string Server = "";     // the dashboard that knows the code
        public int SecondsLeft;        // Good: how long the code still works
        public string Name = "";       // Used: the phone that joined with it
        public string Text()
        {
            switch (Kind)
            {
                case Good: return "The code is good" + (Server.Contains("mdmpi") ? " (your Raspberry Pi dashboard)" : " (your Cloudflare dashboard)") + ". It works for " + Math.Max(1, SecondsLeft / 60) + " more minutes.";
                case Used: return "This code was already used" + (Name.Length > 0 ? " by " + Name : "") + ". Make a new one on the dashboard.";
                case Offline: return "Could not reach the dashboard to check the code. Check this computer's internet and try again.";
                case Malformed: return "An enrollment code is 8 letters and numbers (0-9, A-F), like 3F9A12C7.";
                default: return "The dashboard does not know this code, or it has expired (codes last 1 hour). Make a new one on the dashboard.";
            }
        }
    }

    /// <summary>One of the phone's extra "users": a cloned-apps space (Dual Messenger), Secure Folder, Private Space, a work profile or a guest.</summary>
    public class Space
    {
        public string Id = "", Name = "";
        public List<string> Apps = new List<string>();
        public string Title()
        {
            string n = Name.ToLowerInvariant();
            if (n.Contains("dual")) return "Dual Messenger (cloned apps)";
            if (n.Contains("secure folder")) return "Secure Folder";
            if (n.Contains("private")) return "Private Space";
            if (n.Contains("work")) return "Work profile";
            if (n.Contains("guest")) return "Guest user";
            return Name.Length > 0 ? "'" + Name + "'" : "User " + Id;
        }
    }

    /// <summary>What the phone looks like before anything is changed.</summary>
    public class PhoneReport
    {
        public string Serial = "", Model = "", Android = "", Owner = "";
        public List<Space> Spaces = new List<Space>();
        public bool SamsungAccount;
        public int Accounts = -1;
        public bool OwnerIsUs { get { return Owner == Setup.Package; } }
        public bool OtherOwner { get { return Owner.Length > 0 && !OwnerIsUs; } }
        /// <summary>Things that stop the hand-over and must be dealt with first.</summary>
        public bool Blocked { get { return OtherOwner || (!OwnerIsUs && Spaces.Count > 0); } }
    }

    public class Options
    {
        public string Code = "";
        public string ApkPath = "";
        public string Serial = "";
        public bool DryRun;
        public bool SkipSamsungWait; // --skip-samsung-wait: do not wait for the Samsung account to be removed (the older account-services way is tried instead)
    }

    /// <summary>The setup itself.</summary>
    public partial class Setup
    {
        string usersAdvice = ""; // filled when the phone has more than one "user"; shown if Android then refuses the hand-over
        public const string Package = "com.familymdm.agent";
        public const string Admin = "com.familymdm.agent/.AdminReceiver";
        const string ApkUrl = "https://github.com/abegumbo-ui/MDM/releases/download/latest/mdm-agent-enroll-test.apk";
        const string VersionUrl = "https://github.com/abegumbo-ui/MDM/releases/download/latest/version.json";
        const string ToolsUrl = "https://dl.google.com/android/repository/platform-tools-latest-windows.zip";

        public static readonly string Home = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "FamilyMDMSetup");
        public static readonly string LogFile = Path.Combine(Home, "setup.log");
        static readonly string StateFile = Path.Combine(Home, "switched-off.txt");
        static readonly object LogLock = new object();

        readonly Action<string> ui;
        string adb;
        public volatile bool Cancel;

        public Setup(Action<string> ui)
        {
            this.ui = ui;
            Directory.CreateDirectory(Home);
        }

        // ---------------- the enrollment code (checked on the dashboard before the phone is touched) ----------------

        public const string PiServer = "https://mdmpi.tail67992b.ts.net";
        public const string CloudServer = "https://mdm.abegumbo.workers.dev";
        /// <summary>The steps the window shows: code, phone, install, manager, join.</summary>
        public const int StepCode = 0, StepPhone = 1, StepInstall = 2, StepOwner = 3, StepJoin = 4;
        public const int Waiting = 0, Working = 1, Done = 2, Failed = 3;
        /// <summary>(step, state, short text) for the window; may be null.</summary>
        public Action<int, int, string> Step;
        void Mark(int step, int state, string text) { if (Step != null) Step(step, state, text); }

        static int PostJson(string url, string json, out string body)
        {
            ServicePointManager.SecurityProtocol = (SecurityProtocolType)3072; // TLS 1.2
            var req = (HttpWebRequest)WebRequest.Create(url);
            req.Method = "POST";
            req.ContentType = "application/json";
            req.UserAgent = "LockGuardPhoneSetup";
            req.Timeout = 12000;
            byte[] data = Encoding.UTF8.GetBytes(json);
            try
            {
                using (Stream s = req.GetRequestStream()) s.Write(data, 0, data.Length);
                using (var resp = (HttpWebResponse)req.GetResponse())
                using (var rd = new StreamReader(resp.GetResponseStream())) { body = rd.ReadToEnd(); return (int)resp.StatusCode; }
            }
            catch (WebException e)
            {
                var resp = e.Response as HttpWebResponse;
                if (resp == null) { body = e.Message; return 0; }
                using (resp) using (var rd = new StreamReader(resp.GetResponseStream())) { body = rd.ReadToEnd(); return (int)resp.StatusCode; }
            }
        }

        /// <summary>
        /// Asks the dashboards (the Pi first, then Cloudflare) about a code. Only these two built-in addresses are asked, so the check cannot be
        /// pointed somewhere that says yes to anything. Looking does not use the code up; the phone does that when it joins.
        /// </summary>
        public static CodeResult CheckCode(string code)
        {
            if (!Parse.LooksLikeCode(code)) { var m = new CodeResult(); m.Kind = CodeResult.Malformed; return m; }
            code = code.ToUpperInvariant();
#if TESTHOOKS
            // Test builds only (build.ps1 -TestHooks, used by test\run-flow-tests.ps1): answers from files instead of the internet.
            string fakeValid = Environment.GetEnvironmentVariable("FMS_FAKE_VALID");
            if (fakeValid != null)
            {
                var f = new CodeResult();
                f.Server = PiServer;
                string joined = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "fake-enrolled.txt");
                if (File.Exists(joined) && File.ReadAllText(joined).Trim() == code) { f.Kind = CodeResult.Used; f.Name = "FakePhone"; }
                else if (code == fakeValid.ToUpperInvariant()) { f.Kind = CodeResult.Good; f.SecondsLeft = 3000; }
                else f.Kind = CodeResult.Unknown;
                return f;
            }
#endif
            CodeResult best = null;
            foreach (string server in new[] { PiServer, CloudServer })
            {
                string body;
                int status = PostJson(server + "/agent/enroll-check", "{\"code\":\"" + code + "\"}", out body);
                CodeResult r = Parse.CodeAnswer(status, body, server);
                if (r.Kind == CodeResult.Good || r.Kind == CodeResult.Used) return r;
                if (best == null || r.Kind == CodeResult.Unknown) best = r; // "unknown" beats "could not reach" when one of them answered
            }
            return best;
        }

        /// <summary>After the app was started with the code: waits until the dashboard says a phone joined with it.</summary>
        bool WaitForJoin(string code)
        {
            int waitMs, pollMs;
            if (!int.TryParse(Environment.GetEnvironmentVariable("FMS_JOIN_WAIT_MS"), out waitMs) || waitMs < 100) waitMs = 120000;
            if (!int.TryParse(Environment.GetEnvironmentVariable("FMS_POLL_MS"), out pollMs) || pollMs < 10) pollMs = 3000;
            for (int waited = 0; waited <= waitMs && !Cancel; waited += pollMs)
            {
                CodeResult r = CheckCode(code);
                if (r.Kind == CodeResult.Used)
                {
                    Log("OK  The phone joined the dashboard" + (r.Name.Length > 0 ? " as " + r.Name : "") + ".");
                    Mark(StepJoin, Done, r.Name.Length > 0 ? "On the dashboard as " + r.Name : "On the dashboard");
                    return true;
                }
                Thread.Sleep(pollMs);
            }
            return false;
        }

        // ---------------- looking at the phone before anything is changed ----------------

        public PhoneReport Inspect(string serial)
        {
            var r = new PhoneReport();
            r.Serial = serial;
            if (adb == null && !EnsureAdb()) return r;
            r.Model = Prop(serial, "ro.product.model");
            r.Android = Prop(serial, "ro.build.version.release");
            r.Owner = Parse.DeviceOwner(Adb(serial, "shell dumpsys device_policy", 30000));
            foreach (string[] u in Parse.UserList(Adb(serial, "shell pm list users", 20000)))
            {
                if (u[0] == "0") continue;
                var s = new Space();
                s.Id = u[0];
                s.Name = u[1] ?? "";
                s.Apps = Parse.Packages(Adb(serial, "shell pm list packages --user " + u[0] + " -3", 20000));
                r.Spaces.Add(s);
            }
            string acc = Adb(serial, "shell dumpsys account", 30000);
            r.Accounts = Parse.AccountCount(acc);
            r.SamsungAccount = Parse.AccountTypes(acc).Contains("com.osp.app.signin");
            return r;
        }

        /// <summary>Deletes one extra space and everything in it. Only ever called after the person confirmed it in the window.</summary>
        public bool RemoveSpace(string serial, string id, out string message)
        {
            message = "";
            if (!Regex.IsMatch(id ?? "", @"^[1-9]\d{0,5}$")) { message = "Not a space this program can remove."; return false; }
            Log("Removing space " + id + " from the phone (the person confirmed it is deleted for good)...");
            string answer = Adb(serial, "shell pm remove-user " + id, 60000).Trim();
            bool gone = true;
            foreach (string[] u in Parse.UserList(Adb(serial, "shell pm list users", 20000))) if (u[0] == id) gone = false;
            if (gone) { Log("OK  Space " + id + " is gone."); return true; }
            message = "The phone would not remove it" + (answer.Length > 0 ? " (it said: " + answer + ")" : "") + ". Remove it on the phone instead.";
            Log("PROBLEM: " + message);
            return false;
        }

        public void Log(string s)
        {
            string line = DateTime.Now.ToString("HH:mm:ss") + "  " + s;
            lock (LogLock) { try { File.AppendAllText(LogFile, line + "\r\n"); } catch (IOException) { } }
            if (ui != null) ui(s);
        }

        // ---------------- running adb ----------------

        string Run(string file, string args, int timeoutMs, out int exit)
        {
            var psi = new ProcessStartInfo(file, args);
            psi.UseShellExecute = false;
            psi.CreateNoWindow = true;
            psi.RedirectStandardOutput = true;
            psi.RedirectStandardError = true;
            psi.StandardOutputEncoding = Encoding.UTF8;
            var sb = new StringBuilder();
            using (var p = new Process())
            {
                p.StartInfo = psi;
                p.OutputDataReceived += (s, e) => { if (e.Data != null) lock (sb) sb.AppendLine(e.Data); };
                p.ErrorDataReceived += (s, e) => { if (e.Data != null) lock (sb) sb.AppendLine(e.Data); };
                p.Start();
                p.BeginOutputReadLine();
                p.BeginErrorReadLine();
                if (!p.WaitForExit(timeoutMs))
                {
                    try { p.Kill(); } catch (InvalidOperationException) { }
                    exit = -1;
                    lock (sb) return sb.ToString() + "(timed out)";
                }
                p.WaitForExit();
                exit = p.ExitCode;
            }
            lock (sb) return sb.ToString();
        }

        string Adb(string serial, string args, int timeoutMs)
        {
            int exit;
            return Adb(serial, args, timeoutMs, out exit);
        }

        string Adb(string serial, string args, int timeoutMs, out int exit)
        {
            string full = (string.IsNullOrEmpty(serial) ? "" : "-s " + serial + " ") + args;
            return Run(adb, full, timeoutMs, out exit);
        }

        // ---------------- step 1: adb ----------------

        string FindAdb()
        {
            string here = AppDomain.CurrentDomain.BaseDirectory;
            string[] candidates =
            {
                Path.Combine(here, "platform-tools", "adb.exe"),
                Path.Combine(here, "adb.exe"),
                Path.Combine(Home, "platform-tools", "adb.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Android", "Sdk", "platform-tools", "adb.exe"),
            };
            foreach (string c in candidates) if (File.Exists(c)) return c;
            foreach (string dir in (Environment.GetEnvironmentVariable("PATH") ?? "").Split(';'))
            {
                try { string c = Path.Combine(dir.Trim().Trim('"'), "adb.exe"); if (dir.Trim().Length > 0 && File.Exists(c)) return c; } catch (ArgumentException) { }
            }
            return null;
        }

        void Download(string url, string file)
        {
            ServicePointManager.SecurityProtocol = (SecurityProtocolType)3072; // TLS 1.2
            using (var wc = new WebClient()) wc.DownloadFile(url, file);
        }

        bool EnsureAdb()
        {
            adb = FindAdb();
            if (adb == null)
            {
                Log("Google's small adb tool is not on this computer. Downloading it from Google (about 10 MB)...");
                string zip = Path.Combine(Home, "platform-tools.zip");
                Download(ToolsUrl, zip);
                string target = Path.Combine(Home, "platform-tools");
                if (Directory.Exists(target)) Directory.Delete(target, true);
                ZipFile.ExtractToDirectory(zip, Home);
                File.Delete(zip);
                adb = FindAdb();
            }
            if (adb == null || !File.Exists(adb)) { Log("PROBLEM: could not get adb. Put the folder 'platform-tools' next to this program and try again."); return false; }
            int exit;
            Run(adb, "start-server", 20000, out exit);
            Log("OK  adb is ready (" + adb + ")");
            return true;
        }

        // ---------------- step 2: the phone ----------------

        string WaitForPhone(string want)
        {
            bool toldAllow = false;
            for (int i = 0; i < 60 && !Cancel; i++)
            {
                List<string[]> devs = Parse.Devices(Adb(null, "devices", 15000));
                var ready = new List<string>();
                foreach (string[] d in devs)
                {
                    if (!string.IsNullOrEmpty(want) && d[0] != want) continue;
                    if (d[1] == "device") ready.Add(d[0]);
                    else if (d[1] == "unauthorized" && !toldAllow)
                    {
                        toldAllow = true;
                        Log("Look at the phone's screen and tap Allow on 'Allow USB debugging?' (tick 'Always allow from this computer').");
                    }
                }
                if (ready.Count == 1) return ready[0];
                if (ready.Count > 1)
                {
                    var named = new List<string>();
                    foreach (string serialNo in ready) named.Add(Prop(serialNo, "ro.product.model") + " (" + serialNo + ")");
                    Log("PROBLEM: more than one phone is plugged in: " + string.Join(", ", named.ToArray()) + ". Nothing was changed, so the wrong phone is never touched. Choose the one you mean in the 'Phone' box of the window (or add --serial <number> on the command line), or unplug the others.");
                    return null;
                }
                if (i == 0) Log("Waiting for the phone... Plug it in with its USB cable, and switch on Developer options > USB debugging.");
                Thread.Sleep(3000);
            }
            Log("PROBLEM: no phone showed up. Check the cable (it must carry data, not only charge), USB debugging, and the Allow question on the phone.");
            return null;
        }

        string Prop(string serial, string name) { return Adb(serial, "shell getprop " + name, 15000).Trim(); }

        /// <summary>Every phone adb can see, as {serial, state, model}: for the window's "Phone" box, so the right one can be picked when more than one is plugged in.</summary>
        public List<string[]> ListPhones()
        {
            if (!EnsureAdb()) return new List<string[]>();
            return Seen();
        }

        List<string[]> Seen()
        {
            var list = new List<string[]>();
            var wifi = new List<string>(); // one phone on the Wi-Fi can be listed twice: by its address and by its name
            foreach (string[] d in Parse.Devices(Adb(null, "devices", 15000)))
            {
                bool ready = d[1] == "device";
                if (WifiText.IsWifi(d[0]))
                {
                    if (!ready) continue; // a Wi-Fi phone that went away stays listed as "offline"
                    string id = Prop(d[0], "ro.serialno");
                    if (wifi.Contains(id)) continue;
                    wifi.Add(id);
                }
                list.Add(new string[] { d[0], d[1], ready ? Prop(d[0], "ro.product.model") : "" });
            }
            return list;
        }

        /// <summary>The same, for the look every few seconds: writes nothing in the log and never downloads adb. null = adb is not there yet.</summary>
        public List<string[]> PollPhones()
        {
            return string.IsNullOrEmpty(adb) || !File.Exists(adb) ? null : Seen();
        }

        // ---------------- the "switched off" list (written first, read back to put things right) ----------------

        List<string> ReadState(string serial)
        {
            var list = new List<string>();
            if (!File.Exists(StateFile)) return list;
            foreach (string line in File.ReadAllLines(StateFile))
            {
                string[] p = line.Split('\t');
                if (p.Length == 2 && p[0] == serial && Regex.IsMatch(p[1], @"^[A-Za-z0-9_.]+$")) list.Add(p[1]);
            }
            return list;
        }

        void WriteState(string serial, List<string> pkgs)
        {
            var keep = new List<string>();
            if (File.Exists(StateFile)) foreach (string line in File.ReadAllLines(StateFile)) if (!line.StartsWith(serial + "\t")) keep.Add(line);
            foreach (string p in pkgs) keep.Add(serial + "\t" + p);
            if (keep.Count == 0) { if (File.Exists(StateFile)) File.Delete(StateFile); }
            else File.WriteAllLines(StateFile, keep.ToArray());
        }

        /// <summary>Switches back on everything this program switched off on that phone. True when nothing is left switched off.</summary>
        public bool PutBack(string serial)
        {
            List<string> pkgs = ReadState(serial);
            if (pkgs.Count == 0) return true;
            Log("Putting the phone's account services back on (" + pkgs.Count + ")...");
            var left = new List<string>();
            foreach (string pkg in pkgs)
            {
                Adb(serial, "shell pm enable --user 0 " + pkg, 20000);
                Adb(serial, "shell pm enable " + pkg, 20000);
            }
            List<string> stillOff = Parse.Packages(Adb(serial, "shell pm list packages -d --user 0", 20000));
            foreach (string pkg in pkgs) if (stillOff.Contains(pkg)) left.Add(pkg);
            WriteState(serial, left);
            if (left.Count == 0) { Log("OK  Everything is back on."); return true; }
            Log("PROBLEM: these are still switched off: " + string.Join(", ", left.ToArray()) + ". Run 'Put things back' again with the phone plugged in.");
            return false;
        }

        /// <summary>"Put things back" by hand: finds the plugged-in phone and switches on whatever an earlier run left off.</summary>
        public bool RestoreFlow()
        {
            try
            {
                if (!EnsureAdb()) return false;
                string serial = WaitForPhone("");
                if (serial == null) return false;
                if (ReadState(serial).Count == 0) { Log("OK  Nothing is switched off on this phone."); return true; }
                return PutBack(serial);
            }
            catch (Exception e)
            {
                Log("PROBLEM: " + e.Message);
                return false;
            }
        }

        // ---------------- step 4: the app ----------------

        string GetApk(Options o)
        {
            if (!string.IsNullOrEmpty(o.ApkPath) && File.Exists(o.ApkPath)) return o.ApkPath;
            string beside = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "mdm-agent-enroll-test.apk");
            if (File.Exists(beside)) { Log("Using the app file beside this program."); return beside; }
            Log("Downloading the newest Family MDM app...");
            string file = Path.Combine(Home, "mdm-agent-enroll-test.apk");
            Download(ApkUrl, file);
            string want = null;
            try
            {
                string vf = Path.Combine(Home, "version.json");
                Download(VersionUrl, vf);
                Match m = Regex.Match(File.ReadAllText(vf), "\"enrollTestSha256\"\\s*:\\s*\"([^\"]+)\"");
                if (m.Success) want = m.Groups[1].Value;
            }
            catch (WebException) { }
            if (want != null)
            {
                byte[] sha;
                using (var s = File.OpenRead(file)) sha = SHA256.Create().ComputeHash(s);
                if (!Parse.ChecksumMatches(sha, want)) { Log("PROBLEM: the downloaded app does not match its published checksum. Nothing was installed."); File.Delete(file); return null; }
                Log("OK  The app matches its published checksum.");
            }
            return file;
        }

        // ---------------- the whole thing ----------------

        public bool Run(Options o)
        {
            Log("---- Family MDM phone setup " + (o.DryRun ? "(only checking, nothing will be changed)" : "") + " ----");
            string serial = null;
            CodeResult code = null;
            try
            {
                // The enrollment code comes first, and it must be one the dashboard knows: no code, no setup. Nothing on the phone is touched before this.
                if (!o.DryRun)
                {
                    Mark(StepCode, Working, "Checking the code on the dashboard...");
                    if (string.IsNullOrEmpty(o.Code))
                    {
                        Log("PROBLEM: an enrollment code is needed. Make one on the dashboard (Add device), and give it here. Nothing was changed.");
                        Mark(StepCode, Failed, "No code");
                        return false;
                    }
                    code = CheckCode(o.Code.Trim());
                    if (code.Kind != CodeResult.Good)
                    {
                        Log("PROBLEM: " + code.Text() + " Nothing was changed.");
                        Mark(StepCode, Failed, code.Text());
                        return false;
                    }
                    o.Code = o.Code.Trim().ToUpperInvariant();
                    Log("OK  " + code.Text());
                    Mark(StepCode, Done, "Code is good");
                }
                Mark(StepPhone, Working, "Looking at the phone...");
                if (!EnsureAdb()) return false;
                serial = WaitForPhone(o.Serial);
                if (serial == null) return false;
                string model = Prop(serial, "ro.product.model"), release = Prop(serial, "ro.build.version.release");
                int sdk; int.TryParse(Prop(serial, "ro.build.version.sdk"), out sdk);
                Log("OK  Phone found: " + model + ", Android " + release);

                // Anything left switched off by an earlier run goes back first.
                if (ReadState(serial).Count > 0 && !o.DryRun) PutBack(serial);

                string owner = Parse.DeviceOwner(Adb(serial, "shell dumpsys device_policy", 30000));
                bool ownerIsUs = owner == Package;
                if (owner.Length > 0 && !ownerIsUs)
                {
                    Log("PROBLEM: this phone is already managed by '" + owner + "'. Only one app can manage a phone. Remove that first (or factory reset the phone), then run this again. Nothing was changed.");
                    return false;
                }
                if (ownerIsUs) Log("OK  Family MDM is already the manager of this phone.");

                if (!ownerIsUs)
                {
                    string usersOut = Adb(serial, "shell pm list users", 20000);
                    int users = Parse.UserCount(usersOut);
                    if (users > 1)
                    {
                        // A stop: Android refuses the hand-over while they exist ("several users on the device", seen on a Galaxy S25 with only Dual Messenger),
                        // and trying anyway cost three restarts. The window lists them with a Remove button (after a "deleted for good" warning).
                        usersAdvice = Parse.UsersAdvice(Parse.UserList(usersOut));
                        Log("PROBLEM: the phone has extra spaces (cloned apps or similar), and Android will not hand the phone over while they exist. " + usersAdvice
                            + " In the setup window each one has a Remove button. Nothing was changed.");
                        Mark(StepPhone, Failed, "Remove the extra spaces first");
                        return false;
                    }
                    Log("OK  The phone has a single user.");
                }

                string accountDump = Adb(serial, "shell dumpsys account", 30000);
                int accounts = Parse.AccountCount(accountDump);
                List<string> toSwitchOff = ownerIsUs ? new List<string>() : ServicesToSwitchOff(serial, accountDump, accounts);
                bool samsung = !ownerIsUs && Parse.AccountTypes(accountDump).Contains(Samsung);
                samsungRemoved = false;
                if (samsung) Log("NOTE: a Samsung account is on this phone. It can stay there for now: the setup first tries to work around it, and only asks to remove it if this phone insists.");
                else Log(accounts == 0 ? "OK  The phone has no accounts." : "The phone has " + (accounts < 0 ? "some" : accounts.ToString()) + " account(s). That is fine: Google and the other kinds do not stop the hand-over, and nothing is removed from the phone. The app goes on as a test build.");

                if (o.DryRun)
                {
                    Log("Only checking: the app would be installed" + (ownerIsUs ? " (already there)" : "") + ", " + (ownerIsUs ? "" : "made the manager, ") + "and started with the code.");
                    Log("Nothing was changed on the phone.");
                    return true;
                }
                Mark(StepPhone, Done, model + ", Android " + release);

                Mark(StepInstall, Working, "Installing LockGuard...");
                string apk = GetApk(o);
                if (apk == null) return false;
                Log("Installing the app on the phone...");
                int exit;
                string inst = InstallWatched(serial, apk, out exit);
                if (inst.IndexOf("Success", StringComparison.OrdinalIgnoreCase) < 0)
                {
                    if (inst.IndexOf("VERIFICATION_FAILURE", StringComparison.OrdinalIgnoreCase) >= 0)
                    {
                        Log("PROBLEM: Google Play Protect stopped the install.");
                        Log("Press Try again. When Google's box comes up on the phone, tap More details, then Install anyway.");
                        return false;
                    }
                    Log("PROBLEM: the phone refused the app: " + inst.Trim());
                    if (inst.IndexOf("USER_RESTRICTED", StringComparison.OrdinalIgnoreCase) >= 0)
                        Log("On Samsung: switch off Settings > Security and privacy > Auto Blocker, and on Xiaomi switch on 'Install via USB' in Developer options, then run this again.");
                    if (inst.IndexOf("UPDATE_INCOMPATIBLE", StringComparison.OrdinalIgnoreCase) >= 0)
                        Log("A copy of the app signed differently is already on the phone. Uninstall it from the phone first.");
                    return false;
                }
                Log("OK  App installed.");
                Mark(StepInstall, Done, "Installed");

                Mark(StepOwner, Working, ownerIsUs ? "Already the manager" : "Making LockGuard the manager...");
                if (!ownerIsUs && !MakeOwner(serial, sdk, toSwitchOff, !o.SkipSamsungWait)) return false;
                Mark(StepOwner, Done, "LockGuard manages the phone");

                // Keep the app out of battery optimisation: the one thing Android otherwise asks the person on the phone about. Over the cable it can be done without asking.
                Adb(serial, "shell dumpsys deviceidle whitelist +" + Package, 20000);
                Adb(serial, "shell cmd appops set " + Package + " RUN_ANY_IN_BACKGROUND allow", 20000);
                GrantAccess(serial);

                // The code goes in by itself: the app is started with it and with the dashboard that knows it, and joins on its own.
                Mark(StepJoin, Working, "Joining the dashboard with the code...");
                StartApp(serial, o, code.Server);
                if (samsungRemoved)
                {
                    Adb(serial, "shell am start -a android.settings.ADD_ACCOUNT_SETTINGS --esa account_types com.osp.app.signin", 15000);
                    Log("Sign in to your Samsung account again now: its sign-in screen is open on the phone. (If it says the security policy does not allow it, switch off 'Block adding accounts' on the dashboard, under the phone's Security > Restrictions.)");
                }
                if (!WaitForJoin(o.Code))
                {
                    Log("PROBLEM: LockGuard is installed and manages the phone, but the phone has not joined the dashboard yet. Check that the phone is on the internet; LockGuard is open on the phone with the code typed in, so pressing its Connect button tries again.");
                    Mark(StepJoin, Failed, "Not on the dashboard yet");
                    return false;
                }
                Log("DONE. The phone is set up and on the dashboard.");
                return true;
            }
            catch (Exception e)
            {
                Log("PROBLEM: " + e.Message);
                return false;
            }
            finally
            {
                if (serial != null && !o.DryRun) PutBack(serial);
            }
        }

        /// <summary>The window's "Open on phone" button: shows the phone's accounts screen.</summary>
        public void OpenAccounts(string serial)
        {
            if (adb == null && !EnsureAdb()) return;
            Adb(serial, "shell am start -a android.settings.SYNC_SETTINGS", 15000);
        }

        /// <summary>Opens the phone's accounts screen and waits until the Samsung account is gone (the person removes it there). False when it is still there after the time is up.</summary>
        bool WaitForSamsungAccountGone(string serial)
        {
            int pollMs, waitMs;
            if (!int.TryParse(Environment.GetEnvironmentVariable("FMS_POLL_MS"), out pollMs) || pollMs < 10) pollMs = 3000;
            if (!int.TryParse(Environment.GetEnvironmentVariable("FMS_WAIT_MS"), out waitMs) || waitMs < pollMs) waitMs = 10 * 60 * 1000;
            Log("This phone does not let LockGuard manage it while the Samsung account is on it. Samsung does not let a computer remove it, so it needs one tap on the phone:");
            Log("  On the phone: Settings > Accounts and backup > Manage accounts > Samsung account > Remove account. Samsung will ask for your verification. Nothing else is touched, and you sign back in at the end.");
            Adb(serial, "shell am start -a android.settings.SYNC_SETTINGS", 15000);
            Log("The accounts screen is open on the phone now. Waiting here until the Samsung account is gone (up to " + (waitMs / 60000 > 0 ? (waitMs / 60000) + " minutes" : (waitMs / 1000) + " seconds") + ")...");
            int waited = 0;
            while (waited < waitMs && !Cancel)
            {
                Thread.Sleep(pollMs);
                waited += pollMs;
                string dump = Adb(serial, "shell dumpsys account", 30000);
                if (!Parse.AccountTypes(dump).Contains("com.osp.app.signin"))
                {
                    Log("OK  The Samsung account is off the phone. Continuing.");
                    return true;
                }
            }
            Log("PROBLEM: the Samsung account is still on the phone, so LockGuard is installed but does not manage the phone yet. Remove it (Settings > Accounts and backup > Manage accounts > Samsung account) and run this again.");
            return false;
        }

        List<string> ServicesToSwitchOff(string serial, string dump, int accounts)
        {
            var result = new List<string>();
            if (accounts == 0) return result;
            Dictionary<string, string> map = Parse.Authenticators(dump);
            var wanted = new List<string>();
            foreach (string type in Parse.AccountTypes(dump)) { string pkg; if (map.TryGetValue(type, out pkg) && !wanted.Contains(pkg)) wanted.Add(pkg); }
            if (wanted.Count == 0) foreach (string pkg in map.Values) if (!wanted.Contains(pkg)) wanted.Add(pkg); // could not tell which: all of them
            List<string> alreadyOff = Parse.Packages(Adb(serial, "shell pm list packages -d --user 0", 20000));
            foreach (string pkg in wanted) if (pkg != Package && !alreadyOff.Contains(pkg)) result.Add(pkg);
            return result;
        }

        const string Samsung = "com.osp.app.signin";
        bool samsungRemoved; // the person was asked to remove the Samsung account and did: its sign-in screen opens again at the end

        bool MakeOwner(string serial, int sdk, List<string> toSwitchOff, bool askSamsung)
        {
            // First the direct way: the app was just installed as a test build, which Android lets manage a phone that has accounts.
            Log("Making Family MDM the manager of the phone...");
            string direct = Adb(serial, "shell dpm set-device-owner " + Admin, 60000);
            if (direct.IndexOf("Success", StringComparison.OrdinalIgnoreCase) >= 0)
            {
                Log("OK  Family MDM is now the manager of this phone. Nothing was removed or switched off.");
                return true;
            }
            Log("The phone said: " + direct.Trim());
            if (direct.IndexOf("already an admin", StringComparison.OrdinalIgnoreCase) >= 0)
            {
                // An earlier failed hand-over (an older version of this program, or the app opened as a plain admin) left the app registered as an
                // ordinary device admin. Android decided then that it is not a test app and never looks again; only the app itself can drop that.
                Log("An earlier try left the app registered as an ordinary admin, which Android keeps treating as a normal app. Asking the app to drop that, then trying again...");
                Adb(serial, "shell am start -n " + Package + "/.MainActivity --ez dropAdmin true", 20000);
                Thread.Sleep(4000);
                direct = Adb(serial, "shell dpm set-device-owner " + Admin, 60000);
                if (direct.IndexOf("Success", StringComparison.OrdinalIgnoreCase) >= 0)
                {
                    Log("OK  Family MDM is now the manager of this phone. Nothing was removed or switched off.");
                    return true;
                }
                Log("The phone said: " + direct.Trim());
            }
            // 2. The setup helper (user_setup_complete method, Android 12+)
            if (sdk >= 31 && SetOwnerViaSetupTrick(serial, sdk)) return true;

            // 3. A Samsung account can stop the hand-over even for the test build (seen on a Galaxy Tab S9 FE with Android 16), and Samsung lets no
            // computer remove it or switch it off. So only now, when everything else was refused, the person is asked to remove it.
            if (askSamsung && Parse.AccountTypes(Adb(serial, "shell dumpsys account", 30000)).Contains(Samsung))
            {
                if (!WaitForSamsungAccountGone(serial)) return false;
                samsungRemoved = true;
                direct = Adb(serial, "shell dpm set-device-owner " + Admin, 60000);
                if (direct.IndexOf("Success", StringComparison.OrdinalIgnoreCase) >= 0)
                {
                    Log("OK  Family MDM is now the manager of this phone.");
                    return true;
                }
                Log("The phone said: " + direct.Trim());
                string dump = Adb(serial, "shell dumpsys account", 30000);
                toSwitchOff = ServicesToSwitchOff(serial, dump, Parse.AccountCount(dump));
            }

            if (toSwitchOff.Count > 0)
            {
                Log("Trying the older way: " + (toSwitchOff.Contains("com.osp.app.signin") ? "the Samsung account service usually cannot be switched off from a computer; if Android refuses it, this stops with a message before anything is restarted, and the Samsung account would have to be removed on the phone first." : "the account services are switched off for a moment and back on."));
            }
            if (toSwitchOff.Count > 0)
            {
                WriteState(serial, toSwitchOff); // written BEFORE anything is touched
                Log("Switching off the account services for a moment. Do not unplug the phone.");
                // Check each answer: Android refuses some (the Samsung account service cannot be switched off from a computer), and then the
                // hand-over cannot work. Say so now, before the phone is restarted for nothing; the caller puts back what was switched off.
                var refused = new List<string>();
                foreach (string pkg in toSwitchOff)
                {
                    string answer = Adb(serial, "shell pm disable-user --user 0 " + pkg, 20000);
                    if (answer.IndexOf("disabled-user", StringComparison.OrdinalIgnoreCase) < 0) refused.Add(pkg);
                }
                if (refused.Count > 0)
                {
                    Log("PROBLEM: Android would not let this computer switch off: " + string.Join(", ", refused.ToArray()) + ". While an account like that exists, Android refuses to hand the phone over. "
                        + (refused.Contains("com.osp.app.signin") ? "That one is the Samsung account: remove it on the phone (Settings > Accounts), run this again, and sign in to it again afterwards. " : "Remove that account on the phone (Settings > Accounts), run this again, and add it back afterwards. ")
                        + "Nothing else was changed and the other account services are being put back.");
                    return false;
                }
            }
            for (int attempt = 1; attempt <= 3 && !Cancel; attempt++)
            {
                Log("Making Family MDM the manager of the phone" + (attempt > 1 ? " (try " + attempt + ")" : "") + "...");
                string r = Adb(serial, "shell dpm set-device-owner " + Admin, 60000);
                if (r.IndexOf("Success", StringComparison.OrdinalIgnoreCase) >= 0)
                {
                    Log("OK  Family MDM is now the manager of this phone.");
                    PutBack(serial); // straight away: the account services come back on before anything else happens
                    return true;
                }
                Log("The phone said: " + r.Trim());
                if (attempt == 3 || sdk < 34) break;
                if (WifiText.IsWifi(serial))
                {
                    Log("PROBLEM: this phone has to restart during the setup, and a restart turns Wireless debugging off.");
                    Log("Connect the phone with a USB cable and run the setup again.");
                    return false;
                }
                // Android 14 and newer sometimes need a restart before they notice the accounts are gone.
                Log("Restarting the phone and trying again (Android 14 and newer need this). Unlock it with its PIN when it asks.");
                Thread.Sleep(15000);
                Adb(serial, "reboot", 20000);
                Thread.Sleep(15000);
                Adb(serial, "wait-for-device", 240000);
                for (int i = 0; i < 40 && Prop(serial, "sys.boot_completed") != "1"; i++) Thread.Sleep(5000);
                Adb(serial, "shell input keyevent KEYCODE_WAKEUP", 10000);
                Adb(serial, "shell wm dismiss-keyguard", 10000);
                Thread.Sleep(25000);
            }
            Log("PROBLEM: the phone would not make Family MDM its manager. Nothing else was changed, and the account services are being put back. If the message above mentions accounts, remove them in Settings > Accounts and run this again; if it mentions 'already provisioned' or 'users', follow what it says.");
            if (usersAdvice.Length > 0) Log("PROBLEM: the extra users are probably the reason. " + usersAdvice + " Then run this again.");
            return false;
        }

        // The helper DEX (owner-helper.dex) that calls forceUpdateUserSetupComplete via reflection on the phone.
        // Built from android/otgsetup/src/main/java/com/familymdm/otgsetup/OwnerHelper.java, compiled to DEX with d8.
        static readonly byte[] OwnerHelperDex = Convert.FromBase64String(
            "ZGV4CjAzNQAdo2D8L5PP1+1Yek1bRmSJ6qwBTH4kP6tkDgAAcAAAAHhWNBIAAAAAAAAAAKANAABUAAAAcAAAABkAAADAAQAAEAAAACQCAAAGAAAA5AIAABYAAAAUAwAAAQAAAMQDAACACgAA5AMAAL4HAADABwAAxQcAAMkHAADRBwAA6gcAAAcIAAAKCAAAIAgAACMIAAAmCAAAKggAAC4IAAAzCAAATwgAAGUIAAB7CAAAoQgAAMAIAADXCAAA7ggAAAEJAAAUCQAAKQkAAEwJAABgCQAAdAkAAI8JAACjCQAAtwkAAM4JAAD9CQAAGQoAAC8KAABLCgAAXQoAAHMKAAB8CgAAkwoAAJkKAACsCgAArwoAALMKAAC3CgAAuwoAAL4KAADCCgAA1goAAOsKAAAACwAAKAsAAFULAABwCwAAeAsAAIULAACnCwAAtgsAAMULAADNCwAA0gsAANgLAADhCwAA/wsAAAkMAAATDAAAHwwAACoMAAA2DAAARQwAAE8MAABXDAAAXQwAAGQMAABpDAAAcQwAAH4MAACHDAAAkAwAAJcMAACgDAAApwwAALEMAAC4DAAAwQwAAAYAAAAIAAAADQAAAA4AAAAPAAAAEAAAABEAAAASAAAAEwAAABQAAAAWAAAAFwAAABgAAAAZAAAAGgAAABsAAAAcAAAAHQAAAB4AAAAfAAAAKAAAACwAAAAuAAAALwAAADAAAAAGAAAAAAAAAAAAAAAJAAAACQAAAAAAAAALAAAACQAAAIgHAAAKAAAACgAAAJAHAAAMAAAADAAAAJgHAAAJAAAADQAAAAAAAAAKAAAADgAAAJAHAAALAAAADgAAAIgHAAAJAAAAEQAAAAAAAAAMAAAAEwAAAKAHAAAoAAAAFAAAAAAAAAApAAAAFAAAAJAHAAAqAAAAFAAAAKgHAAArAAAAFAAAAIgHAAArAAAAFAAAALAHAAAtAAAAFQAAALgHAAACAAAAJAAAAAUADABJAAAABQAJAEoAAAAKAAkAJgAAAA8ACAA6AAAADwAIAEgAAAAEAAAARwAAAAUACgADAAAABQAOAEYAAAAHAA0AAwAAAAgADQBMAAAACQACADwAAAAJAAkAQQAAAAkABQBDAAAACgADAFIAAAAMAAoAAwAAAAwAAQA/AAAADQAPADkAAAANAAAARAAAAA4ACgADAAAADgAGADQAAAAOAAcANAAAAA4ABQBQAAAADwALADsAAAAQAAwATwAAABEACAA+AAAAEQAFAEAAAAATAAQARQAAAAUAAAARAAAADAAAAAAAAAAiAAAAiA0AAGkNAAAAAAAAAQABAAEAAABCBwAABAAAAHAQCQAAAA4ACQABAAMABABGBwAAhgEAAAAAEhBxAAAAAAAKARMC0AczIRUBYAEAABMCHwA0IQcBGgEzAHEQBQABAAwBGgJCACMDFgAcBA0AEgVNBAMFbjAGACEDDAEjAhcAGgM4AE0DAgUSA24wFQAxAgwBHwEDABoCMQBxEAUAAgAMAmkCAgAaAjIAcRAFAAIADAIaBDUAIwYWABwHAwBNBwYFbjAGAEIGDAIjBBcATQEEBW4wFQAyBAwBaQEBACGBPQEFAEYICAUoAxoIAABuEAwACAAKARoCSwAsAQYBAAAoJxoBNwBuIAsAGAAKATgB+f8SMSgeGgFOAG4gCwAYAAoBOAHv/xIhKBQaAU0AbiALABgACgE4AeX/EgEoCm4gCwAoAAoBOAHd/xIRKAIS8SsB7QAAACIBBwAobGIIAgAaATYAI1IWAG4wBgAYAgwIYgEBACNSFwBuMBUAGAIWAcQJcSASACEAKAINCAAAYggFABoBBABuIAQAGAAoSGIBAgAaAz0AIwQWAGIGAwBNBgQFbjAGADEEDAFiAwEAcRAIAAUADAQjBhcATQQGBW4wFQAxBmIBBQBuIAsAKAAKCDgIBQAaCAcAKAMaCCUAbiAEAIEAKBxiCAUAIgEOAHAQDQABABoCIQBuIA8AIQAMAWACAABuIA4AIQAMAW4QEAABAAwBbiAEABgAAAAAABIAKGYiAg4AcBANAAIAGgMnAG4gDwAyAAwCbiAPAIIADAhuEBAACAAMCHAgAwCBACcBIggHABoBIwBwIAMAGAAnCCIIBwAaAQUAcCADABgAJwgNCCCBEgA4AQ0AbhATAAgADAE4AQcAbhATAAgADAgo8mIBBAAiAg4AcBANAAIAGgMgAG4gDwAyAAwCbhAKAAgADANuEAcAAwAMA24gDwAyAAwCGgMCAG4gDwAyAAwCbhAUAAgADAhuIA8AggAMCG4QEAAIAAwIbiAEAIEAcRARAAAADgAAAAACBAAHDQbtsMdfBtuSskBwxc13IgAAABgAAAAOAAAABAAAAAABBAAAAAAAUwAAACcAAAAnAAAABgAAAAIAAABeAAEAZgAAACwAAQCTAAAAFgAEAKwAAAB5AAEAAgClAn8LqgGlAg0ADgASAQAOH5Zq8AERD4fh4ocCEQE0DgJ6OwERD2kteAJ3HQEbD/8Ceh0BGg8CEB0hAnosAmYBFw6FAh6GHvABLhA8AAABAAAADQAAAAEAAAAAAAAAAgAAAAwAFwACAAAADQAWAAEAAAABAAAAAQAAABgAAAABAAAADAAAAAMqPjsAAjogAAY8aW5pdD4AF0FDQ09VTlRfQ0FDSEVfUkVGUkVTSEVEABtBREIgc2hlbGwgdWlkIDIwMDAgcmVxdWlyZWQAAUkAFElOVEVSTkFMX09XTkVSX1JFQURZAAFKAAFMAAJMSQACTEwAA0xMTAAaTGFuZHJvaWQvb3MvQnVpbGQkVkVSU0lPTjsAFExhbmRyb2lkL29zL0lCaW5kZXI7ABRMYW5kcm9pZC9vcy9Qcm9jZXNzOwAkTGNvbS9mYW1pbHltZG0vb3Rnc2V0dXAvT3duZXJIZWxwZXI7AB1MZGFsdmlrL2Fubm90YXRpb24vU2lnbmF0dXJlOwAVTGphdmEvaW8vSU9FeGNlcHRpb247ABVMamF2YS9pby9QcmludFN0cmVhbTsAEUxqYXZhL2xhbmcvQ2xhc3M7ABFMamF2YS9sYW5nL0NsYXNzPAATTGphdmEvbGFuZy9JbnRlZ2VyOwAhTGphdmEvbGFuZy9Ob1N1Y2hNZXRob2RFeGNlcHRpb247ABJMamF2YS9sYW5nL09iamVjdDsAEkxqYXZhL2xhbmcvU3RyaW5nOwAZTGphdmEvbGFuZy9TdHJpbmdCdWlsZGVyOwASTGphdmEvbGFuZy9TeXN0ZW07ABJMamF2YS9sYW5nL1RocmVhZDsAFUxqYXZhL2xhbmcvVGhyb3dhYmxlOwAtTGphdmEvbGFuZy9yZWZsZWN0L0ludm9jYXRpb25UYXJnZXRFeGNlcHRpb247ABpMamF2YS9sYW5nL3JlZmxlY3QvTWV0aG9kOwAUT1dORVJfU0VUVVBfRkFJTEVEOiAAGk9XTkVSX1NFVFVQX1NVUFBPUlRFRCBhcGk9ABBPd25lckhlbHBlci5qYXZhABRSZXF1aXJlcyBBbmRyb2lkIDEyKwAHU0RLX0lOVAAVU0VUVVBfQ0FDSEVfUkVGUkVTSEVEAARUWVBFABFVbmtub3duIGNvbW1hbmQ6IAABVgACVkkAAlZKAAJWTAABWgACWkwAEltMamF2YS9sYW5nL0NsYXNzOwATW0xqYXZhL2xhbmcvT2JqZWN0OwATW0xqYXZhL2xhbmcvU3RyaW5nOwAmYW5kcm9pZC5hcHAuYWRtaW4uSURldmljZVBvbGljeU1hbmFnZXIAK2FuZHJvaWQuYXBwLmFkbWluLklEZXZpY2VQb2xpY3lNYW5hZ2VyJFN0dWIAGWFuZHJvaWQub3MuU2VydmljZU1hbmFnZXIABmFwcGVuZAALYXNJbnRlcmZhY2UAIGNhbGN1bGF0ZUhhc0luY29tcGF0aWJsZUFjY291bnRzAA1jb21wYXRpYmlsaXR5AA1kZXZpY2VfcG9saWN5AAZlcXVhbHMAA2VycgAEZXhpdAAHZm9yTmFtZQAcZm9yY2VVcGRhdGVVc2VyU2V0dXBDb21wbGV0ZQAIZ2V0Q2F1c2UACGdldENsYXNzAApnZXRNZXNzYWdlAAlnZXRNZXRob2QACmdldFNlcnZpY2UADWdldFNpbXBsZU5hbWUACGhhc2hDb2RlAAZpbnZva2UABG1haW4ABW15VWlkAANvdXQABnBvbGljeQALcG9saWN5Q2xhc3MAB3ByZXBhcmUAB3ByaW50bG4ABXByb2JlAAdyZWZyZXNoAAVzbGVlcAAIdG9TdHJpbmcABXZhbHVlAAd2YWx1ZU9mAJsBfn5EOHsiYmFja2VuZCI6ImRleCIsImNvbXBpbGF0aW9uLW1vZGUiOiJkZWJ1ZyIsImhhcy1jaGVja3N1bXMiOmZhbHNlLCJtaW4tYXBpIjoxLCJzaGEtMSI6ImFiYWFiNDY5YjVlYmQ0ZGQyYmI5MWJhMGVkNmY0NTI3N2ZhYWU0Y2EiLCJ2ZXJzaW9uIjoiOC42LjItZGV2In0AAgYBURwCFxUXAQIAAgABCgEKAYGABOQHAQn8BwAAAAAAAQAAAF8NAAB8DQAAAQAAAAAAAAAAAAAAAgAAAIANAAAQAAAAAAAAAAEAAAAAAAAAAQAAAFQAAABwAAAAAgAAABkAAADAAQAAAwAAABAAAAAkAgAABAAAAAYAAADkAgAABQAAABYAAAAUAwAABgAAAAEAAADEAwAAASAAAAIAAADkAwAAAyAAAAIAAABCBwAAARAAAAcAAACIBwAAAiAAAFQAAAC+BwAABCAAAAEAAABfDQAAACAAAAEAAABpDQAAAxAAAAIAAAB8DQAABiAAAAEAAACIDQAAABAAAAEAAACgDQAA");

        bool SetOwnerViaSetupTrick(string serial, int sdk)
        {
            Log("Trying the setup helper (Android 12+)...");
            string setupBefore = Adb(serial, "shell settings get secure user_setup_complete", 10000).Trim();
            if (setupBefore != "1") { Log("Setup helper: phone not in a normal state (user_setup_complete=" + setupBefore + "), skipping."); return false; }
            // Push helper DEX
            string tmp = Path.Combine(Path.GetTempPath(), "owner-helper.dex");
            try
            {
                File.WriteAllBytes(tmp, OwnerHelperDex);
                Adb(serial, "push \"" + tmp + "\" /data/local/tmp/owner-helper.dex", 30000);
            }
            finally { try { File.Delete(tmp); } catch (Exception) { } }
            try
            {
                string probe = Adb(serial, "shell CLASSPATH=/data/local/tmp/owner-helper.dex app_process /system/bin com.familymdm.otgsetup.OwnerHelper probe", 30000).Trim();
                if (probe.IndexOf("OWNER_SETUP_SUPPORTED", StringComparison.Ordinal) < 0)
                {
                    Log("Setup helper not supported on this phone (" + probe + ").");
                    return false;
                }
                Adb(serial, "shell CLASSPATH=/data/local/tmp/owner-helper.dex app_process /system/bin com.familymdm.otgsetup.OwnerHelper prepare", 30000);
                Adb(serial, "shell settings put secure user_setup_complete 0", 10000);
                Thread.Sleep(500);
                Adb(serial, "shell CLASSPATH=/data/local/tmp/owner-helper.dex app_process /system/bin com.familymdm.otgsetup.OwnerHelper refresh", 30000);
                Adb(serial, "shell CLASSPATH=/data/local/tmp/owner-helper.dex app_process /system/bin com.familymdm.otgsetup.OwnerHelper compatibility", 30000);
                string r = Adb(serial, "shell dpm set-device-owner " + Admin, 60000);
                if (r.IndexOf("Success", StringComparison.OrdinalIgnoreCase) >= 0)
                {
                    Log("OK  Family MDM is now the manager of this phone (setup helper).");
                    return true;
                }
                Log("Setup helper: dpm said: " + r.Trim());
            }
            finally
            {
                Adb(serial, "shell settings put secure user_setup_complete 1", 10000);
                try
                {
                    string check = Adb(serial, "shell settings get secure user_setup_complete", 10000).Trim();
                    if (check != "1") Adb(serial, "shell settings put secure user_setup_complete 1", 10000);
                }
                catch (Exception) { }
                try { Adb(serial, "shell rm /data/local/tmp/owner-helper.dex", 10000); } catch (Exception) { }
            }
            return false;
        }

        /// <summary>
        /// What only a computer can give LockGuard, done over the cable while it is here: the right to change secure settings
        /// (with it LockGuard switches its own accessibility on and keeps it on for good; Android lets no app grant itself
        /// this), usage access and drawing over other apps (no app can switch these on by itself), and the accessibility
        /// switch itself. Found on the S25: none of this was done, accessibility stayed off and usage access could never be fixed.
        /// </summary>
        void GrantAccess(string serial)
        {
            string r = Adb(serial, "shell pm grant " + Package + " android.permission.WRITE_SECURE_SETTINGS", 20000);
            Log(r.Trim().Length == 0 ? "OK  LockGuard may keep its own settings switched on." : "Note: could not give LockGuard the right to change settings: " + r.Trim());
            // The app gives itself these too, but on a Galaxy A16 that did not take; over the cable it does. In this order: rough, exact, background.
            foreach (string where in new[] { "COARSE", "FINE", "BACKGROUND" }) Adb(serial, "shell pm grant " + Package + " android.permission.ACCESS_" + where + "_LOCATION", 20000);
            Adb(serial, "shell cmd appops set " + Package + " GET_USAGE_STATS allow", 20000);
            Adb(serial, "shell cmd appops set " + Package + " SYSTEM_ALERT_WINDOW allow", 20000);
            string me = Package + "/.BlockAccessibilityService";
            string cur = Adb(serial, "shell settings get secure enabled_accessibility_services", 20000).Trim();
            if (cur.IndexOf(me, StringComparison.Ordinal) < 0)
            {
                string next = (cur.Length == 0 || cur == "null") ? me : cur + ":" + me;
                if (Regex.IsMatch(next, @"^[A-Za-z0-9._/:$]+$"))
                {
                    Adb(serial, "shell settings put secure enabled_accessibility_services " + next, 20000);
                    Adb(serial, "shell settings put secure accessibility_enabled 1", 20000);
                }
            }
            string now = Adb(serial, "shell settings get secure enabled_accessibility_services", 20000);
            Log(now.IndexOf(me, StringComparison.Ordinal) >= 0 ? "OK  LockGuard's accessibility is on (it keeps itself on from now on)." : "Note: LockGuard's accessibility did not switch on yet; LockGuard will ask for it on the phone.");
        }

        void StartApp(string serial, Options o, string server)
        {
            string extras = "";
            if (Parse.LooksLikeCode(o.Code)) extras += " --es code " + o.Code;
            if (Regex.IsMatch(server ?? "", @"^https://[A-Za-z0-9.\-]+$")) extras += " --es server " + server;
            Adb(serial, "shell am start -n " + Package + "/.MainActivity" + extras, 20000);
            Log("OK  The app was started on the phone.");
        }
    }

    public static class Program
    {
        [STAThread]
        public static int Main(string[] args)
        {
            var o = new Options();
            bool cli = false, restore = false, selftest = false;
            for (int i = 0; i < args.Length; i++)
            {
                string a = args[i];
                string next = i + 1 < args.Length ? args[i + 1] : "";
                if (a == "--cli") cli = true;
                else if (a == "--dry-run") o.DryRun = true;
                else if (a == "--skip-samsung-wait") o.SkipSamsungWait = true;
                else if (a == "--restore") { cli = true; restore = true; }
                else if (a == "--selftest") { cli = true; selftest = true; }
                else if (a == "--code") { o.Code = next; i++; }
                else if (a == "--apk") { o.ApkPath = next; i++; }
                else if (a == "--serial") { o.Serial = next; i++; }
            }
            if (selftest) return SelfTest.Run();
            if (cli)
            {
                var setup = new Setup(null);
                if (restore) return setup.RestoreFlow() ? 0 : 1;
                return setup.Run(o) ? 0 : 1;
            }
            Application.EnableVisualStyles();
#if TESTHOOKS
            if (args.Length >= 2 && args[0] == "--pair-code")
            {
                var ps = new Setup(Console.WriteLine);
                string why, got = ps.PairByCode(args[1], args.Length > 2 ? args[2] : "", new PairTry(), m => ps.Log(m), out why);
                ps.Log("PAIR RESULT: " + (got.Length > 0 ? got : "none, " + why));
                return got.Length > 0 ? 0 : 1;
            }
            if (args.Length == 2 && args[0] == "--qr") { using (Bitmap b = Qr.Picture(PairTry.New().QrText, 190)) b.Save(args[1]); return 0; }
            if (args.Length == 2 && args[0] == "--preview") { var shown = new MainForm(); shown.Preview(args[1]); Application.Run(shown); return 0; }
#endif
            Application.Run(new MainForm(o.Code));
            return 0;
        }
    }

    /// <summary>`FamilyMdmSetup.exe --selftest`: checks the parsing against output copied from a real phone. Writes the verdict to the log.</summary>
    public static class SelfTest
    {
        public static int Run()
        {
            var s = new Setup(null);
            int bad = 0;
            Action<string, bool> check = (name, ok) => { s.Log((ok ? "PASS  " : "FAIL  ") + name); if (!ok) bad++; };
            string dump = "Accounts: 2\n  Account {name=someone@example.com, type=com.google}\n  Account {name=x, type=com.osp.app.signin}\n\nRegisteredServicesCache: 3 services\n" +
                "  ServiceInfo: AuthenticatorDescription {type=com.google}, ComponentInfo{com.google.android.gms/com.google.android.gms.auth.account.authenticator.GoogleAccountAuthenticatorService}, uid 10228, lastUpdateTime 1\n" +
                "  ServiceInfo: AuthenticatorDescription {type=com.osp.app.signin}, ComponentInfo{com.osp.app.signin/com.samsung.android.samsungaccount.authentication.service.OspAuthenticationService}, uid 10101\n" +
                "  ServiceInfo: AuthenticatorDescription {type=com.microsoft.skydrive}, ComponentInfo{com.microsoft.skydrive/com.microsoft.authorization.AuthenticationService}, uid 10097\n";
            check("account count", Parse.AccountCount(dump) == 2);
            check("account types", string.Join(",", Parse.AccountTypes(dump).ToArray()) == "com.google,com.osp.app.signin");
            Dictionary<string, string> map = Parse.Authenticators(dump);
            check("authenticator packages", map.Count == 3 && map["com.google"] == "com.google.android.gms" && map["com.osp.app.signin"] == "com.osp.app.signin");
            check("no accounts", Parse.AccountCount("Accounts: 0\nRegisteredServicesCache: 7 services\n") == 0 && Parse.AccountTypes("Accounts: 0\n").Count == 0);
            check("device owner", Parse.DeviceOwner("  Device Owner:\r\n    admin=ComponentInfo{com.familymdm.agent/com.familymdm.agent.AdminReceiver}\r\n    package=com.familymdm.agent\r\n") == "com.familymdm.agent");
            check("no device owner", Parse.DeviceOwner("Current Device Policy Manager state:\n  Immutable state:\n") == "");
            check("one user", Parse.UserCount("Users:\n\tUserInfo{0:null:4c13} running\n") == 1);
            check("two users", Parse.UserCount("Users:\n\tUserInfo{0:Owner:13} running\n\tUserInfo{10:Guest:4} running\n") == 2);
            List<string[]> ul = Parse.UserList("Users:\n\tUserInfo{0:Owner:c13} running\n\tUserInfo{150:Secure Folder:4c13} running\n\tUserInfo{95:Dual Messenger:4c13} running\n");
            check("user list", ul.Count == 3 && ul[1][0] == "150" && ul[1][1] == "Secure Folder" && ul[2][1] == "Dual Messenger");
            string adv = Parse.UsersAdvice(ul);
            check("users advice names the spaces and where to remove them", adv.Contains("'Secure Folder' (user 150)") && adv.Contains("Dual Messenger") && adv.Contains("Settings > Security and privacy") && adv.Contains("only when you press"));
            check("code shape", Parse.LooksLikeCode("3f9a12c7") && !Parse.LooksLikeCode("3F9A12C") && !Parse.LooksLikeCode("3F9A12CZ") && !Parse.LooksLikeCode(""));
            CodeResult good = Parse.CodeAnswer(200, "{\"ok\":true,\"expiresInSeconds\":1800}", Setup.PiServer);
            CodeResult used = Parse.CodeAnswer(200, "{\"used\":true,\"name\":\"samsung SM-S931U\"}", Setup.PiServer);
            check("dashboard answers: good / used / unknown / unreachable", good.Kind == CodeResult.Good && good.SecondsLeft == 1800 && used.Kind == CodeResult.Used && used.Name == "samsung SM-S931U"
                && Parse.CodeAnswer(404, "{\"error\":\"x\"}", "").Kind == CodeResult.Unknown && Parse.CodeAnswer(0, "timed out", "").Kind == CodeResult.Offline);
            check("app names", Parse.AppName("com.whatsapp") == "WhatsApp" && Parse.AppName("com.x.y") == "com.x.y");
            check("no advice for one user", Parse.UsersAdvice(Parse.UserList("Users:\n\tUserInfo{0:Owner:c13} running\n")) == "");
            check("package list", string.Join(",", Parse.Packages("package:com.a.b\r\npackage:com.c\r\n").ToArray()) == "com.a.b,com.c");
            List<string[]> devs = Parse.Devices("List of devices attached\nR5GL40JLNTY\tdevice\nABC123\tunauthorized\n\n");
            check("adb devices", devs.Count == 2 && devs[0][0] == "R5GL40JLNTY" && devs[1][1] == "unauthorized");
            byte[] sha = SHA256.Create().ComputeHash(Encoding.ASCII.GetBytes("abc"));
            string hex = BitConverter.ToString(sha).Replace("-", "").ToLowerInvariant();
            string b64url = Convert.ToBase64String(sha).Replace('+', '-').Replace('/', '_').TrimEnd('=');
            check("checksum hex / base64url / wrong", Parse.ChecksumMatches(sha, hex) && Parse.ChecksumMatches(sha, b64url) && !Parse.ChecksumMatches(sha, "00" + hex.Substring(2)));
            string mdns = "List of discovered mdns services\nlockguard-abc234\t_adb-tls-pairing._tcp\t192.168.0.246:41235\nadb-R5G L-x1 (2)\t_adb-tls-connect._tcp.\t192.168.0.246:37747\nadb-PUSA\t_adb._tcp\t192.168.0.102:5555\n";
            List<string[]> pairs = WifiText.Services(mdns, WifiText.Pairing), conns = WifiText.Services(mdns, WifiText.Connect);
            check("wireless: finds the phone's two addresses", pairs.Count == 1 && pairs[0][0] == "lockguard-abc234" && pairs[0][1] == "192.168.0.246:41235" && conns.Count == 1 && conns[0][1] == "192.168.0.246:37747");
            check("wireless: paired / not paired", WifiText.Paired("Successfully paired to 192.168.0.246:41235 [guid=adb-R5G-x1]\n") == "adb-R5G-x1" && WifiText.Paired("Failed: Wrong password or connection was dropped.") == "");
            check("wireless: cable and Wi-Fi are told apart", WifiText.IsWifi("192.168.0.246:37747") && WifiText.IsWifi("adb-R5G-x1._adb-tls-connect._tcp") && !WifiText.IsWifi("R5GL40JLNTY"));
            string play = "mCurrentFocus=Window{1 u0 com.android.vending/com.google.android.finsky.X}", home = "mCurrentFocus=Window{2 u0 com.sec.android.app.launcher/x}";
            check("Play Protect: noticed when it comes up, not when the Play Store was open already", WifiText.GoogleAsks(home, play) && !WifiText.GoogleAsks(play, play) && !WifiText.GoogleAsks(home, home));
            PairTry pt = PairTry.New();
            check("QR code: fits, and every one is different", Qr.Make(pt.QrText).GetLength(0) == 29 && pt.QrText != PairTry.New().QrText);
            bool steps = true;
            for (int b = 0; b < Guide.Brands.Length; b++) foreach (bool w in new[] { false, true })
            {
                List<GuideStep> gs = Guide.Steps(b, w);
                steps &= gs.Count == 5;
                foreach (GuideStep one in gs) steps &= Array.Exists(one.Picture.Rows, x => x.StartsWith("*"));
            }
            check("every brand has its 5 steps, each with a place to tap", steps);
            s.Log(bad == 0 ? "SELFTEST OK" : "SELFTEST FAILED (" + bad + ")");
            return bad == 0 ? 0 : 1;
        }
    }
}
