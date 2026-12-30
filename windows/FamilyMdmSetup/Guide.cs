// How to turn on Developer options, for each brand of phone: the steps in words, and a drawn phone that shows where to tap. The pictures are
// drawn here (no screenshots): sharp at any size, the same everywhere, and nobody's real phone is in them. The Samsung names were read from a
// Galaxy A16 with Android 16; the others follow what those brands call the same screens.
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Windows.Forms;

namespace FamilyMdmSetup
{
    /// <summary>One picture of a phone's screen. Rows: "Name", "Name|small text", "*Name" = tap here, "Name#" = has a switch (on when it is the one to tap), "-" = a gap.</summary>
    class Screen2
    {
        public string Title = "", Badge = "";
        public string[] Rows = new string[0];
        public int Dialog; // 0 = a list, else one of these
        public const int AllowUsb = 1, PlayProtect = 2;
    }

    class GuideStep
    {
        public string Text;
        public Screen2 Picture;
        public GuideStep(string text, string title, string badge, params string[] rows)
        {
            Text = text;
            Picture = new Screen2 { Title = title, Badge = badge, Rows = rows };
        }
    }

    static class Guide
    {
        public static readonly string[] Brands = { "Samsung", "Google Pixel", "Xiaomi", "OnePlus", "Other" };

        public static List<GuideStep> Steps(int brand, bool wireless)
        {
            var l = new List<GuideStep>();
            string dev = "Developer options";
            string sw = wireless ? "Wireless debugging" : "USB debugging";
            if (brand == 0)
            {
                l.Add(new GuideStep("Open Settings, scroll to the end and tap About phone.", "Settings", "", "Accessibility", "-", "Software update", "User guide", "Remote management", "*About phone"));
                l.Add(new GuideStep("Tap Software information.", "About phone", "", "Status information", "Legal information", "*Software information", "Battery information"));
                l.Add(new GuideStep("Tap Build number 7 times. Type the phone's PIN if it asks.", "Software information", "7×", "One UI version", "Android version", "Baseband version", "Kernel version", "*Build number"));
                l.Add(new GuideStep("Go back to Settings. Developer options is now at the very end: open it.", "Settings", "", "-", "Software update", "User guide", "Remote management", "About phone", "*" + dev));
                l.Add(new GuideStep("Turn on " + sw + "." + (wireless ? "" : " If it is gray, first turn off Auto Blocker (Settings → Security and privacy)."), dev, "", Debug(wireless)));
            }
            else if (brand == 1)
            {
                l.Add(new GuideStep("Open Settings, scroll to the end and tap About phone.", "Settings", "", "Accessibility", "-", "System", "*About phone", "Tips & support"));
                l.Add(new GuideStep("Scroll to the end and tap Build number 7 times. Type the phone's PIN if it asks.", "About phone", "7×", "Android version", "IP address", "Device Wi-Fi MAC address", "Up time", "*Build number"));
                l.Add(new GuideStep("Go back to Settings and tap System.", "Settings", "", "Safety & emergency", "Accessibility", "-", "*System", "About phone"));
                l.Add(new GuideStep("Tap Developer options.", "System", "", "Languages", "Date & time", "Backup", "Software updates", "Reset options", "*" + dev));
                l.Add(new GuideStep("Turn on " + sw + ".", dev, "", Debug(wireless)));
            }
            else if (brand == 2)
            {
                l.Add(new GuideStep("Open Settings and tap About phone, at the top.", "Settings", "", "*About phone", "-", "Wi-Fi", "Bluetooth", "Connection & sharing"));
                l.Add(new GuideStep("Tap OS version (or MIUI version) 7 times. Type the phone's PIN if it asks.", "About phone", "7×", "Device name", "Storage", "*OS version", "Android version"));
                l.Add(new GuideStep("Go back to Settings and tap Additional settings.", "Settings", "", "Battery", "Apps", "*Additional settings", "-", "Mi Account"));
                l.Add(new GuideStep("Tap Developer options, near the end.", "Additional settings", "", "Date & time", "Languages & input", "Accessibility", "*" + dev));
                l.Add(new GuideStep("Turn on " + sw + ". Also turn on Install via USB.", dev, "", wireless ? new[] { "USB debugging#", "*Wireless debugging#", "*Install via USB#" } : new[] { "*USB debugging#", "Wireless debugging#", "*Install via USB#" }));
            }
            else if (brand == 3)
            {
                l.Add(new GuideStep("Open Settings and tap About device.", "Settings", "", "System & updates", "Accessibility & convenience", "-", "*About device", "Users & accounts"));
                l.Add(new GuideStep("Tap Version.", "About device", "", "Device name", "Storage", "*Version", "Legal information"));
                l.Add(new GuideStep("Tap Build number 7 times. Type the phone's PIN if it asks.", "Version", "7×", "Android version", "Baseband version", "Kernel version", "*Build number"));
                l.Add(new GuideStep("Go back to Settings, tap System & updates, then Developer options.", "System & updates", "", "Software update", "Date & time", "Languages & region", "*" + dev));
                l.Add(new GuideStep("Turn on " + sw + ".", dev, "", Debug(wireless)));
            }
            else
            {
                l.Add(new GuideStep("Open Settings and tap About phone (or About device).", "Settings", "", "System", "Accessibility", "*About phone"));
                l.Add(new GuideStep("Find Build number. It can be under Software information or Version.", "About phone", "", "Model", "Android version", "*Software information"));
                l.Add(new GuideStep("Tap Build number 7 times. Type the phone's PIN if it asks.", "Software information", "7×", "Android version", "Kernel version", "*Build number"));
                l.Add(new GuideStep("Go back to Settings and open Developer options. It can be under System.", "Settings", "", "System", "About phone", "*" + dev));
                l.Add(new GuideStep("Turn on " + sw + ".", dev, "", Debug(wireless)));
            }
            return l;
        }

        static string[] Debug(bool wireless)
        {
            return wireless ? new[] { "Debugging", "-", "USB debugging#", "Revoke USB debugging authorizations", "*Wireless debugging#" }
                : new[] { "Debugging", "-", "*USB debugging#", "Revoke USB debugging authorizations", "Wireless debugging#" };
        }

        public static Screen2 PairQr() { return new Screen2 { Title = "Wireless debugging", Rows = new[] { "Use wireless debugging#on", "-", "Device name", "IP address & Port", "-", "*Pair device with QR code", "Pair device with pairing code" } }; }
        public static Screen2 PairCode() { return new Screen2 { Title = "Wireless debugging", Rows = new[] { "Use wireless debugging#on", "-", "Device name", "IP address & Port", "-", "Pair device with QR code", "*Pair device with pairing code" } }; }
    }

    /// <summary>A phone, drawn, with one screen on it.</summary>
    class PhoneArt : Panel
    {
        Screen2 shown = new Screen2();
        public PhoneArt()
        {
            DoubleBuffered = true;
            BackColor = Color.White;
        }
        public Screen2 Shown { set { shown = value; Invalidate(); AccessibleName = "Picture of the phone: " + value.Title; } }

        static readonly Color Bg = Color.FromArgb(241, 241, 244), Ink = Color.FromArgb(28, 28, 30), Gray = Color.FromArgb(140, 140, 146), Tap = Color.FromArgb(255, 244, 222);

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            var body = new RectangleF(1, 1, Width - 3, Height - 3);
            using (GraphicsPath p = Logo.Rounded(body, Look.S(24))) g.FillPath(Brushes.Black, p);
            float b = Look.S(6);
            var scr = new RectangleF(body.X + b, body.Y + b, body.Width - 2 * b, body.Height - 2 * b);
            bool dialog = shown.Dialog != 0;
            using (GraphicsPath p = Logo.Rounded(scr, Look.S(19)))
            using (var br = new SolidBrush(dialog ? Color.FromArgb(120, 122, 128) : Bg)) g.FillPath(br, p);
            float hole = Look.S(8);
            g.FillEllipse(Brushes.Black, scr.X + scr.Width / 2 - hole / 2, scr.Y + Look.S(7), hole, hole);
            if (dialog) Ask(g, scr); else List(g, scr);
        }

        void List(Graphics g, RectangleF scr)
        {
            int x = (int)scr.X + Look.S(9), w = (int)scr.Width - Look.S(18), y = (int)scr.Y + Look.S(34);
            float size = 12.5f; // a long title gets smaller letters, so it is never cut off
            while (size > 8.5f) { using (var f = new Font("Segoe UI Semibold", size)) if (TextRenderer.MeasureText(shown.Title, f).Width <= w) break; size -= 0.5f; }
            using (var title = new Font("Segoe UI Semibold", size))
                TextRenderer.DrawText(g, shown.Title, title, new Rectangle(x, y, w, Look.S(26)), Ink, TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
            y += Look.S(36);
            using (var small = new Font("Segoe UI", 8.5f))
            using (var strong = new Font("Segoe UI Semibold", 8.5f))
            foreach (string raw in shown.Rows)
            {
                if (raw == "-") { y += Look.S(9); continue; }
                bool tap = raw[0] == '*', on = raw.EndsWith("#on"), sw = on || raw.EndsWith("#");
                string name = raw.TrimStart('*').Replace("#on", "").TrimEnd('#');
                int textW = w - Look.S(18) - (sw ? Look.S(32) : 0);
                int th = TextRenderer.MeasureText(name, strong, new Size(textW, 0), TextFormatFlags.WordBreak | TextFormatFlags.NoPrefix).Height;
                int h = Math.Max(Look.S(34), th + Look.S(16));
                var r = new RectangleF(x, y, w, h);
                using (GraphicsPath p = Logo.Rounded(r, Look.S(8)))
                {
                    using (var br = new SolidBrush(tap ? Tap : Color.White)) g.FillPath(br, p);
                    if (tap) using (var pen = new Pen(Look.Amber, Look.S(2))) g.DrawPath(pen, p);
                }
                TextRenderer.DrawText(g, name, tap ? strong : small, new Rectangle(x + Look.S(8), y + (h - th) / 2, textW, th), tap ? Ink : Gray, TextFormatFlags.WordBreak | TextFormatFlags.NoPrefix);
                if (sw) Switch(g, x + w - Look.S(34), y + h / 2 - Look.S(7), tap || on);
                if (tap && shown.Badge.Length > 0)
                {
                    var c = new Rectangle(x + w - Look.S(32), y + h / 2 - Look.S(12), Look.S(24), Look.S(24));
                    using (var br = new SolidBrush(Look.Amber)) g.FillEllipse(br, c);
                    TextRenderer.DrawText(g, shown.Badge, strong, c, Ink, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding);
                }
                y += h + Look.S(4);
            }
        }

        static void Switch(Graphics g, int x, int y, bool on)
        {
            int w = Look.S(26), h = Look.S(14);
            using (GraphicsPath p = Logo.Rounded(new RectangleF(x, y, w, h), h / 2f))
            using (var br = new SolidBrush(on ? Look.Green : Color.FromArgb(190, 190, 196))) g.FillPath(br, p);
            int d = h - Look.S(4);
            g.FillEllipse(Brushes.White, on ? x + w - d - Look.S(2) : x + Look.S(2), y + Look.S(2), d, d);
        }

        /// <summary>A question in the middle of the screen: Android's "Allow USB debugging?", or Google Play Protect's about our app.</summary>
        void Ask(Graphics g, RectangleF scr)
        {
            bool google = shown.Dialog == Screen2.PlayProtect;
            int x = (int)scr.X + Look.S(9), w = (int)scr.Width - Look.S(18), h = Look.S(google ? 236 : 190), y = (int)(scr.Y + (scr.Height - h) / 2);
            using (GraphicsPath p = Logo.Rounded(new RectangleF(x, y, w, h), Look.S(14))) g.FillPath(Brushes.White, p);
            int ix = x + Look.S(12), iw = w - Look.S(24), iy = y + Look.S(12);
            using (var small = new Font("Segoe UI", 8.5f))
            using (var strong = new Font("Segoe UI Semibold", 9.5f))
            using (var tiny = new Font("Segoe UI Semibold", 8.5f))
            {
                const TextFormatFlags wrap = TextFormatFlags.WordBreak | TextFormatFlags.NoPrefix;
                if (google)
                {
                    TextRenderer.DrawText(g, "Google Play Protect", small, new Rectangle(ix, iy, iw, Look.S(18)), Gray, wrap);
                    iy += Look.S(24);
                    Logo.Tile(g, new RectangleF(ix, iy, Look.S(34), Look.S(34)), 0.78f);
                    TextRenderer.DrawText(g, "LockGuard", strong, new Rectangle(ix + Look.S(40), iy, iw - Look.S(40), Look.S(34)), Ink, TextFormatFlags.VerticalCenter | TextFormatFlags.NoPrefix);
                    iy += Look.S(44);
                    TextRenderer.DrawText(g, "Google stops the app and asks about it.", small, new Rectangle(ix, iy, iw, Look.S(34)), Gray, wrap);
                    iy += Look.S(42);
                    Marked(g, "1.  More details", tiny, ix, iy, iw); iy += Look.S(40);
                    Marked(g, "2.  Install anyway", tiny, ix, iy, iw);
                }
                else
                {
                    TextRenderer.DrawText(g, "Allow USB debugging?", strong, new Rectangle(ix, iy, iw, Look.S(38)), Ink, wrap);
                    iy += Look.S(44);
                    TextRenderer.DrawText(g, "The computer's key:\nA1:B2:C3:...", small, new Rectangle(ix, iy, iw, Look.S(34)), Gray, wrap);
                    iy += Look.S(42);
                    TextRenderer.DrawText(g, "☑ Always allow", small, new Rectangle(ix, iy, iw, Look.S(20)), Ink, wrap);
                    iy += Look.S(30);
                    Marked(g, "Allow", tiny, ix + iw / 2, iy, iw / 2);
                }
            }
        }

        static void Marked(Graphics g, string text, Font f, int x, int y, int w)
        {
            var r = new Rectangle(x, y, w, Look.S(32));
            using (GraphicsPath p = Logo.Rounded(r, Look.S(8)))
            {
                using (var br = new SolidBrush(Tap)) g.FillPath(br, p);
                using (var pen = new Pen(Look.Amber, Look.S(2))) g.DrawPath(pen, p);
            }
            TextRenderer.DrawText(g, text, f, r, Ink, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPrefix);
        }
    }

    /// <summary>One numbered step that can be pressed to see its picture.</summary>
    class StepButton : Button
    {
        public int Number;
        public bool On;
        public StepButton()
        {
            Cursor = Cursors.Hand;
            Font = Look.Body;
            UseMnemonic = false;
            SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
        }
        const TextFormatFlags Flags = TextFormatFlags.WordBreak | TextFormatFlags.NoPrefix | TextFormatFlags.Left;
        public void Set(int number, string text, int width)
        {
            Number = number; Text = text; Width = width;
            Height = Math.Max(Look.S(42), TextRenderer.MeasureText(text, Font, new Size(width - Look.S(58), 0), Flags).Height + Look.S(16));
        }
        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.Clear(Parent == null ? Color.White : Parent.BackColor);
            g.SmoothingMode = SmoothingMode.AntiAlias;
            float t = Look.S(On ? 2 : 1);
            using (GraphicsPath p = Logo.Rounded(new RectangleF(t / 2, t / 2, Width - t - 1, Height - t - 1), Look.S(9)))
            {
                using (var b = new SolidBrush(On ? Color.FromArgb(255, 249, 238) : Color.White)) g.FillPath(b, p);
                using (var pen = new Pen(On || (Focused && ShowFocusCues) ? Look.Amber : Look.Line, t)) g.DrawPath(pen, p);
            }
            int d = Look.S(24);
            var c = new Rectangle(Look.S(10), (Height - d) / 2, d, d);
            using (var b = new SolidBrush(On ? Look.Amber : Color.FromArgb(236, 236, 232))) g.FillEllipse(b, c);
            TextRenderer.DrawText(g, Number.ToString(), Look.Bold, c, Look.Ink, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter);
            int w = Width - Look.S(58), h = TextRenderer.MeasureText(Text, Font, new Size(w, 0), Flags).Height;
            TextRenderer.DrawText(g, Text, Font, new Rectangle(Look.S(44), (Height - h) / 2, w, h + 2), Look.Ink, Flags);
        }
    }
}
