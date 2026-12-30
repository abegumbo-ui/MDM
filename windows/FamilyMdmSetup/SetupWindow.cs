// The window of the phone-setup program: one step at a time (the code, Developer options, the phone, set it up), with the steps listed on the left. Drawn in
// plain WinForms so the compiler that ships with Windows can build it. All the work is done by Setup (FamilyMdmSetup.cs); this only shows it.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Text;
using System.Threading;
using System.Windows.Forms;

namespace FamilyMdmSetup
{
    static class Look
    {
        // Near-black and amber, like the phone app's icon.
        public static readonly Color Rail = Logo.Black;
        public static readonly Color RailText = Color.FromArgb(168, 168, 164);
        public static readonly Color Page = Color.White;
        public static readonly Color Soft = Color.FromArgb(247, 247, 245);
        public static readonly Color Line = Color.FromArgb(222, 222, 217);
        public static readonly Color Ink = Color.FromArgb(24, 24, 27);
        public static readonly Color Muted = Color.FromArgb(98, 98, 104);
        public static readonly Color Amber = Logo.Amber;
        public static readonly Color AmberDark = Color.FromArgb(226, 146, 18);
        public static readonly Color AmberText = Color.FromArgb(154, 91, 0);
        public static readonly Color Green = Color.FromArgb(21, 128, 61);
        public static readonly Color GreenBg = Color.FromArgb(235, 247, 239);
        public static readonly Color Red = Color.FromArgb(200, 30, 30);
        public static readonly Color RedBg = Color.FromArgb(253, 238, 238);
        public static readonly Font Body = new Font("Segoe UI", 10.5f);
        public static readonly Font Small = new Font("Segoe UI", 9.5f);
        public static readonly Font Bold = new Font("Segoe UI Semibold", 10.5f);
        public static readonly Font Title = new Font("Segoe UI Semibold", 19f);
        public static readonly Font Icon = new Font("Segoe UI Symbol", 12f);

        static float scale;
        /// <summary>A size in pixels for this screen (150% = one and a half times as many).</summary>
        public static int S(int px)
        {
            if (scale == 0) using (Graphics g = Graphics.FromHwnd(IntPtr.Zero)) scale = g.DpiX / 96f;
            return (int)Math.Round(px * scale);
        }

        public static Label Text(string text, Font font, Color color, int x, int y, int width)
        {
            var l = new Label();
            l.UseMnemonic = false;
            l.Font = font;
            l.ForeColor = color;
            l.BackColor = Color.Transparent;
            l.Location = new Point(x, y);
            Fit(l, text, width);
            return l;
        }

        /// <summary>Sized by measuring, not AutoSize: AutoSize labels report their size late, which cut the second line off.</summary>
        public static void Fit(Label l, string text, int width)
        {
            l.AutoSize = false;
            l.UseMnemonic = false;
            l.Text = text;
            Size s = TextRenderer.MeasureText(text.Length == 0 ? " " : text, l.Font, new Size(width - S(8), 0), TextFormatFlags.WordBreak | TextFormatFlags.TextBoxControl | TextFormatFlags.NoPrefix);
            l.Size = new Size(width, s.Height + S(2));
        }
    }

    /// <summary>A button with round corners: amber (the next thing to do), red (deleting) or white with a border.</summary>
    class RoundButton : Button
    {
        public const int Main = 0, Danger = 1, Plain = 2;
        readonly int kind;
        bool over, down, on;
        /// <summary>The chosen one of a few buttons.</summary>
        public bool On { get { return on; } set { on = value; Invalidate(); } }
        public RoundButton(string text, int kind)
        {
            this.kind = kind;
            Text = text;
            UseMnemonic = false;
            Font = Look.Bold;
            Cursor = Cursors.Hand;
            Height = Look.S(40);
            SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
        }
        protected override void OnMouseEnter(EventArgs e) { over = true; Invalidate(); base.OnMouseEnter(e); }
        protected override void OnMouseLeave(EventArgs e) { over = false; down = false; Invalidate(); base.OnMouseLeave(e); }
        protected override void OnMouseDown(MouseEventArgs e) { down = true; Invalidate(); base.OnMouseDown(e); }
        protected override void OnMouseUp(MouseEventArgs e) { down = false; Invalidate(); base.OnMouseUp(e); }
        protected override void OnPaint(PaintEventArgs e)
        {
            Color fill, ink, line = Color.Empty;
            if (!Enabled) { fill = Color.FromArgb(236, 236, 232); ink = Color.FromArgb(140, 140, 140); }
            else if (kind == Main) { fill = over ? Look.AmberDark : Look.Amber; ink = Look.Ink; }
            else if (kind == Danger) { fill = over ? Color.FromArgb(165, 22, 22) : Look.Red; ink = Color.White; }
            else { fill = on ? Color.FromArgb(255, 249, 238) : over ? Look.Soft : Color.White; ink = Look.Ink; line = on ? Look.Amber : Look.Line; }
            Graphics g = e.Graphics;
            Control back = Parent;
            while (back != null && back.BackColor == Color.Transparent) back = back.Parent; // a see-through row: the color behind it
            g.Clear(back == null ? Color.White : back.BackColor);
            g.SmoothingMode = SmoothingMode.AntiAlias;
            var r = new RectangleF(0.5f, 0.5f, Width - 1.5f, Height - 1.5f);
            using (GraphicsPath p = Logo.Rounded(r, Look.S(8)))
            {
                using (var b = new SolidBrush(fill)) g.FillPath(b, p);
                if (line != Color.Empty) using (var pen = new Pen(line, on ? Look.S(2) : 1)) g.DrawPath(pen, p);
                if (Focused && ShowFocusCues) using (var pen = new Pen(Look.Ink, Look.S(2))) g.DrawPath(pen, p);
            }
            var tr = new Rectangle(0, down ? 1 : 0, Width, Height);
            TextRenderer.DrawText(g, Text, Font, tr, ink, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine | TextFormatFlags.NoPrefix);
        }
    }

    /// <summary>A box with round corners and a border.</summary>
    class Box : Panel
    {
        public Color Fill = Color.White, Border = Look.Line;
        public int Thick = 1;
        public Box()
        {
            DoubleBuffered = true;
            ResizeRedraw = true;
        }
        public void Paint2(Color fill, Color border, int thick)
        {
            Fill = fill; Border = border; Thick = thick;
            BackColor = fill; // what the labels and buttons inside stand on; the corners are painted over below
            Invalidate();
        }
        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.Clear(Parent == null ? Color.White : Parent.BackColor);
            g.SmoothingMode = SmoothingMode.AntiAlias;
            float t = Look.S(Thick);
            using (GraphicsPath p = Logo.Rounded(new RectangleF(t / 2f, t / 2f, Width - t - 1, Height - t - 1), Look.S(10)))
            {
                using (var b = new SolidBrush(Fill)) g.FillPath(b, p);
                using (var pen = new Pen(Border, t)) g.DrawPath(pen, p);
            }
        }
    }

    /// <summary>One line with an icon in front: a finding about the phone, or a step of the setup.</summary>
    class Row : Panel
    {
        public readonly Label IconLabel = new Label(), Main = new Label(), Sub = new Label();
        public Row(int width)
        {
            Width = width;
            BackColor = Color.Transparent;
            IconLabel.Font = Look.Icon; IconLabel.AutoSize = false; IconLabel.SetBounds(0, 0, Look.S(26), Look.S(26)); IconLabel.TextAlign = ContentAlignment.MiddleCenter;
            Main.Font = Look.Body; Main.ForeColor = Look.Ink; Main.Location = new Point(Look.S(34), Look.S(2));
            Sub.Font = Look.Small; Sub.ForeColor = Look.Muted;
            Controls.Add(IconLabel); Controls.Add(Main); Controls.Add(Sub);
        }
        public void Set(string icon, Color iconColor, string main, string sub, int textWidth)
        {
            IconLabel.Text = icon; IconLabel.ForeColor = iconColor;
            Look.Fit(Main, main, textWidth);
            Look.Fit(Sub, sub ?? "", textWidth);
            bool hasSub = !string.IsNullOrEmpty(sub); // not Sub.Visible: that reads false until the window is on screen
            Sub.Visible = hasSub;
            Sub.Location = new Point(Main.Left, Main.Bottom);
            Height = Math.Max(Look.S(28), (hasSub ? Sub.Bottom : Main.Bottom) + Look.S(2));
        }
    }

    /// <summary>The black strip on the left: the logo and the four steps.</summary>
    class Rail : Panel
    {
        public int Current;
        public readonly bool[] Complete = new bool[4];
        static readonly string[] Names = { "Enter the code", "Prepare the phone", "Connect the phone", "Set it up" };
        public Rail()
        {
            DoubleBuffered = true;
            BackColor = Look.Rail;
        }
        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            int x = Look.S(28);
            Logo.Shield(g, new RectangleF(x, Look.S(34), Look.S(45), Look.S(55)), Look.Amber, Look.Rail);
            using (var name = new Font("Segoe UI Semibold", 17f)) TextRenderer.DrawText(g, "LockGuard", name, new Point(x - Look.S(5), Look.S(100)), Color.White);
            TextRenderer.DrawText(g, "Phone setup", Look.Body, new Point(x - Look.S(3), Look.S(133)), Look.RailText);
            int y = Look.S(196), d = Look.S(28), gap = Look.S(54);
            using (var pen = new Pen(Color.FromArgb(62, 62, 62), Look.S(2))) g.DrawLine(pen, x + d / 2, y + d / 2, x + d / 2, y + (Names.Length - 1) * gap + d / 2);
            for (int i = 0; i < Names.Length; i++, y += gap)
            {
                bool here = i == Current, done = Complete[i];
                var circle = new Rectangle(x, y, d, d);
                using (var b = new SolidBrush(here ? Look.Amber : Color.FromArgb(46, 46, 46))) g.FillEllipse(b, circle);
                Color ink = here ? Look.Ink : done ? Look.Amber : Look.RailText;
                if (done) using (var pen = new Pen(ink, Look.S(2)))
                    g.DrawLines(pen, new[] { new PointF(x + d * 0.29f, y + d * 0.52f), new PointF(x + d * 0.44f, y + d * 0.67f), new PointF(x + d * 0.72f, y + d * 0.36f) });
                else TextRenderer.DrawText(g, (i + 1).ToString(), Look.Bold, circle, ink, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter);
                TextRenderer.DrawText(g, Names[i], here ? Look.Bold : Look.Body, new Rectangle(x + d + Look.S(10), y, Width - x - d - Look.S(12), d), here ? Color.White : Look.RailText, TextFormatFlags.VerticalCenter | TextFormatFlags.Left);
            }
        }
    }

    /// <summary>"Delete permanently?": nothing is removed unless the box is ticked and the red button pressed.</summary>
    class ConfirmDelete : Form
    {
        public ConfirmDelete(Space s)
        {
            Text = "Delete permanently?";
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false; MinimizeBox = false; ShowInTaskbar = false;
            StartPosition = FormStartPosition.CenterParent;
            BackColor = Color.White;
            Font = Look.Body;
            AutoScaleMode = AutoScaleMode.None;
            int w = Look.S(480), x = Look.S(24);
            var head = Look.Text("Delete " + s.Title() + " for good?", new Font("Segoe UI Semibold", 14f), Look.Ink, x, Look.S(20), w);
            Controls.Add(head);
            int y = head.Bottom + Look.S(10);
            var what = Look.Text(s.Apps.Count > 0 ? "This deletes the whole space and everything inside it:" : "This deletes the space. No apps were found in it.", Look.Body, Look.Ink, x, y, w);
            Controls.Add(what); y = what.Bottom + Look.S(6);
            var names = new StringBuilder();
            foreach (string pkg in s.Apps)
            {
                string name = Parse.AppName(pkg);
                names.Append("•  " + name + (name == pkg ? "" : "   (" + pkg + ")") + "\r\n");
            }
            if (names.Length > 0)
            {
                var l = Look.Text(names.ToString().TrimEnd(), Look.Body, Look.Ink, 0, 0, w - Look.S(40));
                var list = new Panel(); list.AutoScroll = true; list.SetBounds(x + Look.S(10), y, w - Look.S(10), Math.Min(l.Height + Look.S(4), Look.S(200))); // a long list scrolls: the buttons stay on the screen
                list.Controls.Add(l); Controls.Add(list); y = list.Bottom + Look.S(8);
            }
            var box = new Box(); box.Paint2(Look.RedBg, Color.FromArgb(243, 200, 200), 1);
            var why = Look.Text("Logins, chats, photos and files that are only in these copies are deleted permanently. It cannot be undone. Your normal apps and their data are not touched.",
                Look.Body, Color.FromArgb(127, 29, 29), Look.S(14), Look.S(12), w - Look.S(28));
            box.Controls.Add(why); box.SetBounds(x, y, w, why.Bottom + Look.S(12));
            Controls.Add(box); y = box.Bottom + Look.S(14);
            var sure = new CheckBox(); sure.Text = "I understand this is permanent"; sure.AutoSize = false; sure.SetBounds(x, y, w, Look.S(28)); sure.Font = Look.Bold;
            Controls.Add(sure); y = sure.Bottom + Look.S(14);
            var cancel = new RoundButton("Cancel", RoundButton.Plain); cancel.SetBounds(x + w - Look.S(120), y, Look.S(120), Look.S(40)); cancel.DialogResult = DialogResult.Cancel;
            var del = new RoundButton("Delete permanently", RoundButton.Danger); del.SetBounds(cancel.Left - Look.S(190), y, Look.S(180), Look.S(40)); del.Enabled = false; del.DialogResult = DialogResult.OK;
            sure.CheckedChanged += (o, e) => del.Enabled = sure.Checked;
            Controls.Add(del); Controls.Add(cancel);
            AcceptButton = cancel; CancelButton = cancel; // Enter and Esc both cancel: deleting always takes the tick and a click
            ClientSize = new Size(w + 2 * x, y + Look.S(40) + Look.S(20));
        }
    }

    public class MainForm : Form
    {
        const int CodePage = 0, PrepPage = 1, PhonePage = 2, RunPage = 3;
        static readonly int W = Look.S(600), ArtW = Look.S(200), Beside = W - ArtW - Look.S(24); // Beside: what is left next to a picture
         // the width of what is on a page
        readonly Rail rail = new Rail();
        readonly Panel[] pages = new Panel[4];
        readonly Panel footer = new Panel();
        readonly RoundButton back = new RoundButton("Back", RoundButton.Plain), next = new RoundButton("Next", RoundButton.Main);
        int page;

        // 1: the code
        readonly Box codeFrame = new Box();
        readonly TextBox codeBox = new TextBox();
        readonly Row codeState = new Row(W);
        readonly RoundButton checkAgain = new RoundButton("Check again", RoundButton.Plain);
        CodeResult code;

        // 2: Developer options
        readonly Label prepIntro;
        readonly RoundButton byCable = new RoundButton("USB cable", RoundButton.Plain), byWifi = new RoundButton("Wireless", RoundButton.Plain);
        readonly RoundButton[] brands = new RoundButton[Guide.Brands.Length];
        readonly StepButton[] guide = new StepButton[5];
        readonly PhoneArt guideArt = new PhoneArt();
        List<GuideStep> guideSteps;
        int brand, guideAt;
        bool wireless;

        // 3: the phone
        readonly PhoneArt phoneArt = new PhoneArt(), runArt = new PhoneArt();
        readonly Panel wifi = new Panel(), byDigits = new Panel();
        readonly PictureBox qr = new PictureBox();
        readonly Label wifiHow;
        readonly TextBox digits = new TextBox(), address = new TextBox();
        readonly RoundButton pair = new RoundButton("Connect", RoundButton.Plain);
        readonly LinkLabel otherWay = new LinkLabel();
        bool useDigits;
        PairTry pairing;
        string wifiSays = "", wifiProblem = "";
        readonly Label phoneIntro;
        readonly Box help = new Box(), found = new Box();
        readonly Row looking = new Row(W);
        readonly ComboBox phones = new ComboBox();
        readonly Panel findings = new Panel();
        readonly RoundButton lookAgain = new RoundButton("Look again", RoundButton.Plain);
        readonly System.Windows.Forms.Timer poll = new System.Windows.Forms.Timer();
        string seen = "-"; // the phones shown now, to see when one is plugged in or out
        bool searching, inspecting, removing;
        PhoneReport report;

        // 4: set it up
        readonly Label runIntro;
        readonly Row[] steps = new Row[5];
        readonly string[] stepNames = { "Check the code", "Check the phone", "Install LockGuard", "Give LockGuard control of the phone", "Join your dashboard" };
        readonly int[] stepState = new int[5];
        readonly Box note = new Box();
        readonly Label noteText = new Label();
        readonly LinkLabel details = new LinkLabel(), putBack = new LinkLabel(), openLog = new LinkLabel();
        readonly TextBox log = new TextBox();
        readonly System.Windows.Forms.Timer spin = new System.Windows.Forms.Timer();
        int spinFrame;
        bool finished; // the last run worked
        string problem = "", advice = "", now = "", signIn = "";

        readonly Setup setup;
        Thread worker;
        bool preview = false; // a test build showing made-up values

        public MainForm() : this("") { }

        /// <summary>startCode: a code given on the command line (FamilyMdmSetup.exe --code 3F9A12C7) is filled in and checked at once.</summary>
        public MainForm(string startCode)
        {
            Text = "LockGuard phone setup";
            AutoScaleMode = AutoScaleMode.None; // Look.S sizes everything
            Font = Look.Body;
            BackColor = Look.Page;
            FormBorderStyle = FormBorderStyle.FixedSingle;
            MaximizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;
            int railW = Look.S(236), pad = Look.S(36), foot = Look.S(76);
            int h = Math.Min(Look.S(600), Screen.PrimaryScreen.WorkingArea.Height - SystemInformation.CaptionHeight - Look.S(24));
            ClientSize = new Size(railW + W + 2 * pad + SystemInformation.VerticalScrollBarWidth, h);
            try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch (Exception) { }

            rail.SetBounds(0, 0, railW, h);
            Controls.Add(rail);
            int rightW = ClientSize.Width - railW;
            string[] titles = { "Enter your setup code", "Turn on Developer options", "Connect the phone", "Set up the phone" };
            for (int i = 0; i < pages.Length; i++)
            {
                pages[i] = new Panel();
                pages[i].AutoScroll = true;
                pages[i].BackColor = Look.Page;
                pages[i].Visible = i == 0;
                pages[i].SetBounds(railW, 0, rightW, h - foot);
                pages[i].Controls.Add(Look.Text(titles[i], Look.Title, Look.Ink, pad - Look.S(4), Look.S(30), W));
                Controls.Add(pages[i]);
            }
            footer.SetBounds(railW, h - foot, rightW, foot);
            footer.BackColor = Look.Soft;
            footer.Paint += (s, e) => { using (var pen = new Pen(Look.Line)) e.Graphics.DrawLine(pen, 0, 0, footer.Width, 0); };
            next.SetBounds(pad + W - Look.S(190), Look.S(17), Look.S(190), Look.S(42));
            back.SetBounds(next.Left - Look.S(112), Look.S(17), Look.S(100), Look.S(42));
            next.Click += (s, e) => PressNext();
            back.Click += (s, e) => { if (page == RunPage && finished) Close(); else Go(page - 1); };
            next.TabIndex = 0; back.TabIndex = 1;
            footer.Controls.Add(back); footer.Controls.Add(next);
            Controls.Add(footer);
            AcceptButton = next;
            int top = Look.S(78);

            // ---- 1: the code ----
            Label codeIntro = Look.Text("On your dashboard, press Add device and make an enrollment code. To bring back a phone you had before, open its page and get a reconnect code instead.", Look.Body, Look.Muted, pad, top, W);
            pages[CodePage].Controls.Add(codeIntro);
            codeFrame.SetBounds(pad, codeIntro.Bottom + Look.S(24), Look.S(300), Look.S(68));
            codeBox.Font = new Font("Consolas", 25f, FontStyle.Bold);
            codeBox.CharacterCasing = CharacterCasing.Upper;
            codeBox.BorderStyle = BorderStyle.None;
            codeBox.TextAlign = HorizontalAlignment.Center;
            codeBox.ForeColor = Look.Ink;
            codeBox.AccessibleName = "Setup code";
            codeBox.SetBounds(Look.S(14), (codeFrame.Height - codeBox.PreferredHeight) / 2, codeFrame.Width - Look.S(28), codeBox.PreferredHeight);
            codeBox.TextChanged += (s, e) => CodeTyped();
            codeFrame.Cursor = Cursors.IBeam;
            codeFrame.Click += (s, e) => codeBox.Focus();
            codeFrame.Controls.Add(codeBox);
            pages[CodePage].Controls.Add(codeFrame);
            checkAgain.SetBounds(codeFrame.Right + Look.S(14), codeFrame.Top + Look.S(14), Look.S(130), Look.S(40));
            checkAgain.Click += (s, e) => StartCodeCheck();
            pages[CodePage].Controls.Add(checkAgain);
            codeState.Location = new Point(pad, codeFrame.Bottom + Look.S(18));
            pages[CodePage].Controls.Add(codeState);

            // ---- 2: Developer options ----
            Panel prep = pages[PrepPage];
            prepIntro = Look.Text("Choose how to connect and the brand of the phone. Press a step to see it.", Look.Body, Look.Muted, pad, top, W);
            prep.Controls.Add(prepIntro);
            int by = top + Look.S(32), bh = Look.S(36);
            byCable.SetBounds(pad, by, Look.S(120), bh); byWifi.SetBounds(pad + Look.S(128), by, Look.S(120), bh);
            byCable.Click += (s, e) => SetWireless(false); byWifi.Click += (s, e) => SetWireless(true);
            prep.Controls.Add(byCable); prep.Controls.Add(byWifi);
            by += bh + Look.S(10);
            int bx = pad;
            for (int i = 0; i < brands.Length; i++)
            {
                int which = i;
                brands[i] = new RoundButton(Guide.Brands[i], RoundButton.Plain);
                brands[i].Font = Look.Small;
                int bw = TextRenderer.MeasureText(Guide.Brands[i], Look.Small).Width + Look.S(16);
                brands[i].SetBounds(bx, by, bw, Look.S(34));
                bx += bw + Look.S(6);
                brands[i].Click += (s, e) => { brand = which; guideAt = 0; ShowGuide(); };
                prep.Controls.Add(brands[i]);
            }
            for (int i = 0; i < guide.Length; i++)
            {
                int which = i;
                guide[i] = new StepButton();
                guide[i].Click += (s, e) => { guideAt = which; ShowGuide(); };
                prep.Controls.Add(guide[i]);
            }
            guideArt.SetBounds(pad + W - ArtW, top + Look.S(30), ArtW, Look.S(390));
            prep.Controls.Add(guideArt);

            // ---- 3: the phone ----
            phoneIntro = Look.Text("Use a USB cable that can carry data. Some cables only charge.", Look.Body, Look.Muted, pad, top, W);
            pages[PhonePage].Controls.Add(phoneIntro);
            phoneArt.SetBounds(pad + W - ArtW, top + Look.S(30), ArtW, Look.S(390));
            pages[PhonePage].Controls.Add(phoneArt);
            wifi.BackColor = Color.White; wifi.Width = Beside;
            wifiHow = Look.Text("", Look.Body, Look.Ink, 0, 0, Beside);
            wifi.Controls.Add(wifiHow);
            qr.SizeMode = PictureBoxSizeMode.AutoSize; qr.AccessibleName = "QR code to scan with the phone";
            wifi.Controls.Add(qr);
            byDigits.BackColor = Color.White; byDigits.Size = new Size(Beside, Look.S(128));
            byDigits.Controls.Add(Look.Text("6-digit code", Look.Small, Look.Muted, 0, 0, Look.S(130)));
            digits.Font = new Font("Consolas", 16f); digits.MaxLength = 6; digits.SetBounds(0, Look.S(22), Look.S(120), Look.S(32)); digits.AccessibleName = "6-digit pairing code";
            byDigits.Controls.Add(digits);
            pair.SetBounds(Look.S(134), Look.S(20), Look.S(110), Look.S(36));
            pair.Click += (s, e) => PairDigits();
            byDigits.Controls.Add(pair);
            byDigits.Controls.Add(Look.Text("Address (only if the phone is not found)", Look.Small, Look.Muted, 0, Look.S(68), Beside));
            address.Font = Look.Body; address.SetBounds(0, Look.S(90), Look.S(244), Look.S(28)); address.AccessibleName = "Address of the phone";
            byDigits.Controls.Add(address);
            wifi.Controls.Add(byDigits);
            SetupLink(otherWay, "Use a 6-digit code instead", (s, e) => { useDigits = !useDigits; wifiProblem = ""; StopPairing(); ShowPhones(new List<string[]>()); StartPairing(); });
            wifi.Controls.Add(otherWay);
            pages[PhonePage].Controls.Add(wifi);
            help.Paint2(Look.Soft, Look.Line, 1);
            string[] how = {
                "Plug the phone into this computer and unlock it.",
                "When the phone asks “Allow USB debugging?”, tick Always allow and tap Allow." };
            int hy = Look.S(18), inBox = Beside - Look.S(36);
            for (int i = 0; i < how.Length; i++)
            {
                help.Controls.Add(Look.Text((i + 1) + ".", Look.Bold, Look.AmberText, Look.S(16), hy, Look.S(28)));
                Label l = Look.Text(how[i], Look.Body, Look.Ink, Look.S(44), hy, inBox - Look.S(26));
                help.Controls.Add(l);
                hy = l.Bottom + Look.S(9);
            }
            help.SetBounds(pad, phoneIntro.Bottom + Look.S(18), Beside, hy + Look.S(8));
            pages[PhonePage].Controls.Add(help);
            pages[PhonePage].Controls.Add(looking);
            phones.DropDownStyle = ComboBoxStyle.DropDownList;
            phones.Font = Look.Body;
            phones.AccessibleName = "Phone";
            phones.SelectedIndexChanged += (s, e) => InspectChosen();
            pages[PhonePage].Controls.Add(phones);
            found.Paint2(Color.White, Look.Line, 1);
            findings.BackColor = Color.White;
            found.Controls.Add(findings);
            pages[PhonePage].Controls.Add(found);
            lookAgain.Width = Look.S(130);
            lookAgain.Click += (s, e) => { if (Chosen() != null) InspectChosen(); else FindPhones(false); };
            pages[PhonePage].Controls.Add(lookAgain);
            poll.Interval = 2500;
            poll.Tick += (s, e) => { if ((page == PhonePage || page == PrepPage) && !Running && !inspecting && !removing) FindPhones(true); };

            // ---- 4: set it up ----
            runArt.SetBounds(pad + W - ArtW, top + Look.S(30), ArtW, Look.S(390));
            runArt.Shown = new Screen2 { Title = "Google Play Protect asks about LockGuard", Dialog = Screen2.PlayProtect };
            pages[RunPage].Controls.Add(runArt);
            runIntro = Look.Text("Keep the phone unlocked and near you. If Google Play Protect asks about LockGuard, tap More details, then Install anyway.", Look.Body, Look.Muted, pad, top, Beside);
            pages[RunPage].Controls.Add(runIntro);
            for (int i = 0; i < steps.Length; i++) { steps[i] = new Row(Beside); steps[i].Left = pad; pages[RunPage].Controls.Add(steps[i]); }
            noteText.Font = Look.Body; noteText.BackColor = Color.Transparent; noteText.Location = new Point(Look.S(16), Look.S(12));
            note.Controls.Add(noteText); note.Show2(false);
            pages[RunPage].Controls.Add(note);
            SetupLink(details, "Show details", (s, e) => { log.Show2(!log.Visible2()); details.Text = log.Visible2() ? "Hide details" : "Show details"; Relayout(); if (log.Visible2()) pages[RunPage].ScrollControlIntoView(log); });
            SetupLink(openLog, "Open the log file", (s, e) => { try { Process.Start("notepad.exe", Setup.LogFile); } catch (Exception) { } });
            SetupLink(putBack, "Repair a stopped setup", (s, e) => StartPutBack());
            pages[RunPage].Controls.Add(details); pages[RunPage].Controls.Add(openLog); pages[RunPage].Controls.Add(putBack);
            log.Multiline = true; log.ReadOnly = true; log.ScrollBars = ScrollBars.Vertical; log.Show2(false);
            log.Font = new Font("Consolas", 9f); log.BackColor = Look.Soft; log.BorderStyle = BorderStyle.FixedSingle; log.AccessibleName = "Details";
            pages[RunPage].Controls.Add(log);

            spin.Interval = 150;
            spin.Tick += (s, e) =>
            {
                string mark = "◐◓◑◒".Substring(++spinFrame % 4, 1);
                for (int i = 0; i < steps.Length; i++) if (stepState[i] == Setup.Working) steps[i].IconLabel.Text = mark;
            };
            spin.Start();

            setup = new Setup(Append);
            setup.Step = (i, st, text) => Ui(() => SetStep(i, st, text));
            ClearSteps();
            ShowCode(null, false);
            ShowGuide();
            ShowPhones(null);
            Go(CodePage);
            Shown += (s, e) => { FindPhones(false); poll.Start(); codeBox.Focus(); if (!string.IsNullOrEmpty(startCode)) codeBox.Text = startCode.Trim(); };
            FormClosing += (s, e) =>
            {
                if (!Running) return;
                if (MessageBox.Show("The setup is still running. Closing now could leave the phone's account services switched off (they are put back the next time you run this).\r\n\r\nClose anyway?", Text, MessageBoxButtons.YesNo, MessageBoxIcon.Warning) == DialogResult.No) e.Cancel = true;
                else setup.Cancel = true;
            };
            FormClosed += (s, e) => StopPairing();
        }

        bool Running { get { return worker != null; } }

        /// <summary>On the window's own thread; nothing when the window is already gone.</summary>
        void Ui(Action a) { try { BeginInvoke(a); } catch (InvalidOperationException) { } }

        static void Background(ThreadStart work)
        {
            var t = new Thread(work);
            t.IsBackground = true;
            t.Start();
        }

        static void SetupLink(LinkLabel l, string text, LinkLabelLinkClickedEventHandler click)
        {
            l.Text = text; l.AutoSize = true; l.Font = Look.Small; l.LinkColor = Look.Muted; l.ActiveLinkColor = Look.Ink; l.DisabledLinkColor = Look.Line; l.LinkBehavior = LinkBehavior.AlwaysUnderline;
            l.LinkClicked += click;
        }

        // ---------------- moving between the steps ----------------

        void Go(int to)
        {
            page = Math.Max(CodePage, Math.Min(RunPage, to));
            for (int i = 0; i < pages.Length; i++) pages[i].Visible = i == page;
            StopPairing();
            if (page == PhonePage && Chosen() == null) { wifiProblem = ""; ShowPhones(new List<string[]>()); StartPairing(); }
            Refresh2();
            if (page == CodePage) codeBox.Focus(); else if (next.Enabled) next.Focus();
        }

        void PressNext()
        {
            if (page == CodePage && CodeGood) Go(PrepPage);
            else if (page == PrepPage) Go(PhonePage);
            else if (page == PhonePage && PhoneGood) Go(RunPage);
            else if (page == RunPage && finished) StartOver();
            else if (page == RunPage && NeedsCode) Go(CodePage);
            else if (page == RunPage && NeedsPhone) Go(PhonePage);
            else if (page == RunPage) StartSetup();
        }

        bool CodeGood { get { return code != null && code.Kind == CodeResult.Good; } }
        /// <summary>On the last page after a run that stopped: what has to be put right first.</summary>
        bool NeedsCode { get { return code != null && !CodeGood; } }
        bool NeedsPhone { get { return !inspecting && !removing && !PhoneGood; } }
        bool PhoneGood { get { return Chosen() != null && !inspecting && !removing && report != null && !report.Blocked; } }

        /// <summary>The buttons and the list on the left, for how things stand now.</summary>
        void Refresh2()
        {
            next.Text = page != RunPage ? "Next" : Running ? "Setting up..." : finished ? "Set up another phone" : NeedsCode ? "Enter a new code" : NeedsPhone ? "Check the phone" : problem.Length > 0 ? "Try again" : "Set up the phone";
            next.Enabled = page == CodePage ? CodeGood : page == PrepPage ? true : page == PhonePage ? PhoneGood : !Running && (finished || NeedsCode || NeedsPhone || (CodeGood && PhoneGood));
            back.Text = page == RunPage && finished ? "Close" : "Back";
            back.Visible = page != CodePage;
            back.Enabled = !Running;
            putBack.Enabled = !Running;
            rail.Current = page;
            rail.Complete[0] = CodeGood || finished;
            rail.Complete[1] = PhoneGood || finished;
            rail.Complete[2] = PhoneGood || finished;
            rail.Complete[3] = finished;
            rail.Invalidate();
            Relayout();
        }

        /// <summary>Places what is on the pages under each other (the heights change with what they show).</summary>
        void Relayout()
        {
            int pad = Look.S(36);
            // Placed from the top of the page's contents, also while it is scrolled down.
            int off = pages[PhonePage].AutoScrollPosition.Y;
            int y = phoneIntro.Bottom + Look.S(18);
            if (wifi.Visible2())
            {
                wifi.Location = new Point(pad, y - Look.S(4));
                int wy = wifiHow.Bottom + Look.S(10);
                if (qr.Visible2()) { qr.Location = new Point(0, wy); wy = qr.Bottom + Look.S(6); }
                if (byDigits.Visible2()) { byDigits.Location = new Point(0, wy); wy = byDigits.Bottom + Look.S(4); }
                otherWay.Location = new Point(-Look.S(3), wy);
                wifi.Height = otherWay.Bottom + Look.S(2);
                y = wifi.Bottom + Look.S(12);
            }
            if (help.Visible2()) { help.Location = new Point(pad, y); y = help.Bottom + Look.S(16); }
            if (looking.Visible2()) { looking.Location = new Point(pad, y); y = looking.Bottom + Look.S(12); }
            if (phones.Visible2()) { phones.SetBounds(pad, y, W, phones.Height); y = phones.Bottom + Look.S(14); }
            if (found.Visible2())
            {
                int fh = 0;
                foreach (Control c in findings.Controls) fh = Math.Max(fh, c.Bottom);
                findings.SetBounds(Look.S(16), Look.S(14), W - Look.S(32), fh);
                found.SetBounds(pad, y, W, fh + Look.S(26));
                y = found.Bottom + Look.S(14);
            }
            if (lookAgain.Visible2()) { lookAgain.Location = new Point(pad, y); y = lookAgain.Bottom + Look.S(16); }
            pages[PhonePage].AutoScrollMinSize = new Size(0, y - off);

            off = pages[RunPage].AutoScrollPosition.Y;
            y = runIntro.Bottom + Look.S(16);
            for (int i = 0; i < steps.Length; i++) { steps[i].Top = y; y = steps[i].Bottom + Look.S(7); }
            y += Look.S(6);
            if (note.Visible2()) { note.SetBounds(pad, y, NoteW, noteText.Bottom + Look.S(12)); y = note.Bottom + Look.S(14); }
            details.Location = new Point(pad - Look.S(3), y);
            openLog.Location = new Point(details.Right + Look.S(14), y);
            putBack.Location = new Point(openLog.Right + Look.S(14), y);
            y = details.Bottom + Look.S(12);
            if (log.Visible2()) { log.SetBounds(pad, y, W, Look.S(180)); y = log.Bottom + Look.S(12); }
            pages[RunPage].AutoScrollMinSize = new Size(0, y - off);
        }

        // ---------------- 1: the code ----------------

        void CodeTyped()
        {
            // A code pasted with spaces or a dash in it is the same code.
            var clean = new StringBuilder();
            foreach (char c in codeBox.Text) if (char.IsLetterOrDigit(c) && clean.Length < 8) clean.Append(c);
            if (clean.ToString() != codeBox.Text)
            {
                codeBox.Text = clean.ToString();
                codeBox.SelectionStart = codeBox.Text.Length;
                return; // setting the text came back here already
            }
            ShowCode(null, false);
            if (codeBox.Text.Length == 8) StartCodeCheck();
        }

        void StartCodeCheck()
        {
            string typed = codeBox.Text;
            if (!Parse.LooksLikeCode(typed)) { ShowCode(new CodeResult { Kind = CodeResult.Malformed }, false); return; }
            ShowCode(null, true);
            Background(() =>
            {
                CodeResult r;
                try { r = Setup.CheckCode(typed); } catch (Exception) { r = new CodeResult { Kind = CodeResult.Offline }; }
                Ui(() => { if (codeBox.Text == typed) ShowCode(r, false); });
            });
        }

        void ShowCode(CodeResult r, bool checking)
        {
            code = r;
            int w = W - Look.S(40);
            if (checking) codeState.Set("◔", Look.AmberText, "Checking the code on your dashboard...", null, w);
            else if (r == null) codeState.Set("", Look.Muted, "The code has 8 letters and numbers.", "It works once, for 1 hour.", w);
            else if (r.Kind == CodeResult.Good) codeState.Set("✔", Look.Green, "The code is good.", "It works for " + Math.Max(1, r.SecondsLeft / 60) + " more minutes.", w);
            else codeState.Set("✖", Look.Red, r.Text(), null, w);
            bool wrong = r != null && r.Kind != CodeResult.Good;
            codeFrame.Paint2(Color.White, CodeGood ? Look.Green : wrong ? Look.Red : Look.Ink, CodeGood || wrong ? 2 : 1);
            checkAgain.Visible = r != null && r.Kind == CodeResult.Offline;
            Refresh2();
        }

        // ---------------- 2: Developer options ----------------

        void ShowGuide()
        {
            byCable.On = !wireless; byWifi.On = wireless;
            for (int i = 0; i < brands.Length; i++) brands[i].On = i == brand;
            guideSteps = Guide.Steps(brand, wireless);
            int y = brands[0].Bottom + Look.S(14);
            for (int i = 0; i < guide.Length; i++)
            {
                guide[i].On = i == guideAt;
                guide[i].Set(i + 1, guideSteps[i].Text, Beside);
                guide[i].Location = new Point(Look.S(36), y);
                y = guide[i].Bottom + Look.S(7);
                guide[i].Invalidate();
            }
            guideArt.Shown = guideSteps[guideAt].Picture;
        }

        void SetWireless(bool on)
        {
            if (wireless == on) return;
            wireless = on;
            guideAt = 0;
            ShowGuide();
            ShowHow();
            ShowPhones(null);
            FindPhones(false);
        }

        void ShowHow()
        {
            Look.Fit(phoneIntro, wireless ? "Use the same Wi-Fi on both. On guest or public Wi-Fi, use a cable instead."
                : "Use a USB cable that can carry data. Some cables only charge.", W);
        }

        // ---------------- 3: the phone, over the Wi-Fi ----------------

        void StopPairing()
        {
            if (pairing != null) pairing.Stop = true;
            pairing = null;
        }

        /// <summary>Shows a new QR code and waits for a phone to scan it.</summary>
        void StartPairing()
        {
            if (!wireless || useDigits || page != PhonePage || pairing != null || preview) return;
            PairTry t = pairing = PairTry.New();
            ShowQr(t);
            wifiSays = "";
            ShowWifiState();
            Background(() =>
            {
                string problem, serial;
                try { serial = setup.PairByQr(t, s => Ui(() => { if (pairing == t) { wifiSays = s; ShowWifiState(); } }), out problem); }
                catch (Exception e) { serial = ""; problem = e.Message; }
                Ui(() => Paired(t, serial, problem));
            });
        }

        void ShowQr(PairTry t)
        {
            Image old = qr.Image;
            qr.Image = Qr.Picture(t.QrText, Look.S(190));
            if (old != null) old.Dispose();
        }

        void PairDigits()
        {
            if (pairing != null) return;
            PairTry t = pairing = new PairTry();
            string code6 = digits.Text.Trim(), at = address.Text.Trim();
            wifiProblem = "";
            pair.Enabled = false;
            Background(() =>
            {
                string problem, serial;
                try { serial = setup.PairByCode(code6, at, t, s => Ui(() => { if (pairing == t) { wifiSays = s; ShowWifiState(); } }), out problem); }
                catch (Exception e) { serial = ""; problem = e.Message; }
                Ui(() => { pair.Enabled = true; Paired(t, serial, problem); });
            });
        }

        void Paired(PairTry t, string serial, string problem)
        {
            if (pairing != t) return; // another page or way was chosen meanwhile
            pairing = null;
            wifiSays = "";
            wifiProblem = serial.Length > 0 ? "" : problem;
            if (serial.Length > 0) { digits.Text = ""; address.Text = ""; FindPhones(false); }
            else if (problem.Length > 0) { ShowWifiState(); if (!problem.StartsWith("Could not get")) StartPairing(); }
        }

        /// <summary>The line under the QR code: waiting, what it is doing, or what went wrong.</summary>
        void ShowWifiState()
        {
            int w = Beside - Look.S(40);
            if (wifiProblem.Length > 0 && wifiSays.Length == 0) looking.Set("⚠", Look.Red, wifiProblem, null, w);
            else if (wifiSays.Length > 0) looking.Set("◔", Look.AmberText, wifiSays, null, w);
            else looking.Set("◔", Look.AmberText, useDigits ? "Type the 6 digits and press Connect." : "Waiting for the phone to scan...", null, w);
            Relayout();
        }

        // ---------------- 3: the phone ----------------

        sealed class PhoneItem
        {
            public string Serial, Text;
            public override string ToString() { return Text; }
        }

        /// <summary>Asks adb which phones are plugged in. quiet: the look every few seconds, so a phone shows up by itself.</summary>
        void FindPhones(bool quiet)
        {
            if (searching) return;
            searching = true;
            if (!quiet) { seen = "-"; ShowPhones(null); }
            Background(() =>
            {
                List<string[]> list;
                try { list = quiet ? setup.PollPhones() : setup.ListPhones(); } catch (Exception) { list = quiet ? null : new List<string[]>(); }
                Ui(() =>
                {
                    searching = false;
                    if (list == null || Running) return;
                    list = list.FindAll(d => WifiText.IsWifi(d[0]) == wireless); // only the phones that are connected the chosen way
                    var key = new StringBuilder();
                    foreach (string[] d in list) key.Append(d[0] + " " + d[1] + "\n");
                    if (key.ToString() == seen) return; // the same phones as before: leave the page alone
                    seen = key.ToString();
                    ShowPhones(list);
                });
            });
        }

        /// <summary>null = still looking.</summary>
        void ShowPhones(List<string[]> list)
        {
            string was = Chosen() == null ? "" : Chosen().Serial;
            var ready = new List<PhoneItem>();
            bool ask = false;
            if (list != null) foreach (string[] d in list)
            {
                if (WifiText.IsWifi(d[0]) != wireless) continue;
                if (d[1] == "device") ready.Add(new PhoneItem { Serial = d[0], Text = (string.IsNullOrEmpty(d[2]) ? "Phone" : d[2]) + "   (" + d[0] + ")" });
                else if (d[1] == "unauthorized") ask = true;
            }
            bool none = ready.Count == 0;
            int w = (none ? Beside : W) - Look.S(40);
            if (list == null) looking.Set("◔", Look.AmberText, "Looking for the phone...", null, w);
            else if (ask) looking.Set("⚠", Look.AmberText, "Tap Allow on the phone.", "Its screen asks “Allow USB debugging?”. Tick “Always allow from this computer”.", w);
            else if (ready.Count > 1) looking.Set("⚠", Look.AmberText, "More than one phone is plugged in. Choose the one to set up:", null, w);
            else looking.Set("◔", Look.AmberText, "Waiting for the phone...", "It shows up here by itself once it is plugged in.", w);
            looking.Show2(ready.Count != 1);
            help.Show2(none && !wireless);
            wifi.Show2(none && wireless);
            lookAgain.Show2(!(none && wireless));
            phoneArt.Show2(none);
            if (none)
            {
                phoneArt.Shown = !wireless ? new Screen2 { Title = "Allow USB debugging?", Dialog = Screen2.AllowUsb } : useDigits ? Guide.PairCode() : Guide.PairQr();
                Look.Fit(wifiHow, useDigits ? "On the phone, open Wireless debugging (tap its name, not the switch). Tap Pair device with pairing code, and leave that box open."
                    : "On the phone, open Wireless debugging (tap its name, not the switch). Tap Pair device with QR code, and point the phone here:", Beside);
                qr.Show2(!useDigits);
                byDigits.Show2(useDigits);
                otherWay.Text = useDigits ? "Use a QR code instead" : "Use a 6-digit code instead";
                if (wireless) { ShowWifiState(); if (list != null) StartPairing(); }
            }
            else StopPairing();
            prepIntro.Text = none ? "Choose how to connect and the brand of the phone. Press a step to see it." : "The phone is already connected, so this is done. Press Next.";
            phones.Items.Clear();
            foreach (PhoneItem p in ready) phones.Items.Add(p);
            phones.Show2(ready.Count > 1);
            report = null;
            inspecting = false;
            int pick = ready.Count == 1 ? 0 : -1;
            for (int i = 0; i < ready.Count; i++) if (ready[i].Serial == was) pick = i;
            if (pick >= 0) phones.SelectedIndex = pick; // goes on to InspectChosen
            else ShowFindings();
        }

        PhoneItem Chosen() { return phones.SelectedItem as PhoneItem; }

        /// <summary>Looks at the chosen phone (nothing is changed) and lists what is fine and what is in the way.</summary>
        void InspectChosen()
        {
            report = null;
            PhoneItem p = Chosen();
            if (p == null) { ShowFindings(); return; }
            inspecting = true;
            ShowFindings();
            string serial = p.Serial;
            Background(() =>
            {
                PhoneReport r;
                try { r = setup.Inspect(serial); } catch (Exception e) { setup.Log("PROBLEM: could not read the phone: " + e.Message); r = null; }
                if (r != null && (r.Model.Length == 0 || r.Model.Contains("not found") || r.Model.Contains("error:") || r.Model.Contains("offline"))) r = null; // unplugged meanwhile: adb's error, not a phone
                Ui(() =>
                {
                    if (preview) return;
                    PhoneItem still = Chosen();
                    if (still == null || still.Serial != serial) return;
                    inspecting = false; report = r; ShowFindings();
                });
            });
        }

        void AddFinding(ref int y, string icon, Color color, string main, string sub, Control button)
        {
            int w = W - Look.S(32);
            var row = new Row(w);
            row.Set(icon, color, main, sub, w - Look.S(40) - (button == null ? 0 : button.Width + Look.S(12)));
            row.Location = new Point(0, y);
            if (button != null) { button.Location = new Point(w - button.Width, 0); row.Controls.Add(button); row.Height = Math.Max(row.Height, button.Height + Look.S(2)); }
            findings.Controls.Add(row);
            y = row.Bottom + Look.S(9);
        }

        void ShowFindings()
        {
            findings.SuspendLayout();
            while (findings.Controls.Count > 0) findings.Controls[0].Dispose();
            int y = 0;
            PhoneReport r = report;
            if (Chosen() == null) { /* nothing chosen yet: the line above says why */ }
            else if (removing) AddFinding(ref y, "◔", Look.AmberText, "Removing the extra space...", "Keep the phone plugged in.", null);
            else if (inspecting) AddFinding(ref y, "◔", Look.AmberText, "Checking the phone...", "Nothing is changed on it.", null);
            else if (r == null) AddFinding(ref y, "✖", Look.Red, "Could not read the phone.", "Unplug it, plug it in again and press Look again.", null);
            else
            {
                AddFinding(ref y, "✔", Look.Green, r.Model + ", Android " + r.Android, null, null);
                if (r.OtherOwner)
                    AddFinding(ref y, "✖", Look.Red, "Another app already manages this phone", r.Owner + ". Only one app can manage a phone. Remove that app's management (or factory reset the phone), then press Look again.", null);
                else if (r.OwnerIsUs)
                    AddFinding(ref y, "✔", Look.Green, "LockGuard is already on this phone", "Setup updates it and connects it with the code.", null);
                if (!r.OwnerIsUs)
                {
                    if (r.Spaces.Count == 0) AddFinding(ref y, "✔", Look.Green, "No cloned apps or extra spaces", null, null);
                    foreach (Space s in r.Spaces)
                    {
                        var apps = new List<string>();
                        foreach (string pkg in s.Apps) apps.Add(Parse.AppName(pkg));
                        var remove = new RoundButton("Remove…", RoundButton.Danger);
                        remove.Size = new Size(Look.S(104), Look.S(36));
                        Space space = s;
                        remove.Click += (o, e) => AskRemove(space);
                        AddFinding(ref y, "⚠", Look.AmberText, s.Title() + " is in the way",
                            (apps.Count > 0 ? "Inside: " + string.Join(", ", apps.ToArray()) + ". " : "No apps inside. ")
                            + "Android will not let LockGuard manage a phone that has extra spaces like this.", remove);
                    }
                }
                if (!r.OwnerIsUs && r.SamsungAccount)
                {
                    var open = new RoundButton("Open on phone", RoundButton.Plain);
                    open.Size = new Size(Look.S(134), Look.S(36));
                    string serial = r.Serial;
                    open.Click += (o, e) => Background(() => setup.OpenAccounts(serial));
                    AddFinding(ref y, "⚠", Look.AmberText, "A Samsung account is signed in",
                        "Remove it on the phone during setup: Settings → Accounts and backup → Manage accounts. You sign back in at the end.", open);
                }
                else if (!r.OwnerIsUs && r.Accounts > 0)
                    AddFinding(ref y, "✔", Look.Green, r.Accounts == 1 ? "1 account on the phone" : r.Accounts + " accounts on the phone", "That is fine. Nothing is removed from the phone.", null);
            }
            findings.ResumeLayout();
            found.Show2(Chosen() != null);
            lookAgain.Enabled = !inspecting && !removing;
            Refresh2();
            found.Invalidate();
        }

        void AskRemove(Space s)
        {
            if (report == null || Running || removing) return;
            using (var dlg = new ConfirmDelete(s))
                if (dlg.ShowDialog(this) != DialogResult.OK) return;
            if (report == null) return; // unplugged while the question was open
            string serial = report.Serial;
            removing = true;
            phones.Enabled = false;
            ShowFindings();
            Background(() =>
            {
                string message;
                bool ok;
                try { ok = setup.RemoveSpace(serial, s.Id, out message); } catch (Exception e) { ok = false; message = e.Message; }
                Ui(() =>
                {
                    removing = false;
                    phones.Enabled = true;
                    if (!ok) MessageBox.Show(this, message + "\r\n\r\n" + Parse.UsersAdvice(new List<string[]> { new[] { s.Id, s.Name } }), "Could not remove " + s.Title(), MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    InspectChosen();
                });
            });
        }

        // ---------------- 3: set it up ----------------

        void ClearSteps()
        {
            for (int i = 0; i < steps.Length; i++) SetStep(i, Setup.Waiting, "");
        }

        void SetStep(int i, int state, string text)
        {
            if (i < 0 || i >= steps.Length) return;
            stepState[i] = state;
            string icon = state == Setup.Done ? "✔" : state == Setup.Failed ? "✖" : state == Setup.Working ? "◐" : "○";
            Color color = state == Setup.Done ? Look.Green : state == Setup.Failed ? Look.Red : state == Setup.Working ? Look.AmberText : Color.FromArgb(170, 170, 166);
            // Only what the name does not say already: the phone's model, or what is wrong.
            string sub = state == Setup.Failed || (i == Setup.StepPhone && state == Setup.Done) ? text : null;
            steps[i].Set(icon, color, stepNames[i], sub, Beside - Look.S(40));
            steps[i].Main.ForeColor = state == Setup.Waiting ? Look.Muted : Look.Ink;
            steps[i].Main.Font = state == Setup.Working ? Look.Bold : Look.Body;
            Relayout();
        }

        void Append(string text)
        {
            if (InvokeRequired) { Ui(() => Append(text)); return; }
            log.AppendText(text + "\r\n");
            if (!Running) return;
            string first = text.Split('\n')[0].Trim();
            if (first.StartsWith("PROBLEM:")) 
            {
                problem = first.Substring(8).Trim(); advice = "";
                if (problem.Length > 0) problem = char.ToUpper(problem[0]) + problem.Substring(1);
            }
            else if (first.StartsWith("----") || first.StartsWith("OK  ")) return;
            else if (problem.Length > 0) advice = first; // what to do about it comes right after
            else
            {
                if (first.StartsWith("Sign in to your Samsung account")) signIn = first;
                now = first;
                if (now == Setup.GoogleNote) { ShowNote(Color.FromArgb(255, 246, 225), Look.Amber, Look.Ink, now); return; }
                ShowNote(Look.Soft, Look.Line, Look.Ink, now); // what it is doing, or what the person has to do on the phone
            }
        }

        /// <summary>The picture of Google's question: before and during the setup. Afterwards the note gets its room.</summary>
        int NoteW { get { return runArt.Visible2() ? Beside : W; } }

        void ShowNote(Color fill, Color border, Color ink, string text)
        {
            runArt.Show2(!finished && (problem.Length == 0 || problem.Contains("Play Protect")));
            note.Show2(text.Length > 0);
            note.Paint2(fill, border, 1);
            noteText.ForeColor = ink;
            Look.Fit(noteText, text, NoteW - Look.S(32));
            Relayout();
        }

        void StartSetup()
        {
            if (Running || !CodeGood || !PhoneGood) return;
            var o = new Options { Serial = Chosen().Serial, Code = codeBox.Text };
            ClearSteps();
            problem = advice = now = signIn = "";
            finished = false;
            ShowNote(Look.Soft, Look.Line, Look.Ink, "");
            worker = new Thread(() =>
            {
                bool ok = false;
                try { ok = setup.Run(o); }
                finally { Ui(() => Finished(ok)); }
            });
            worker.IsBackground = false;
            worker.Start();
            Refresh2();
        }

        void Finished(bool ok)
        {
            worker = null;
            finished = ok;
            for (int i = 0; i < steps.Length; i++) if (stepState[i] == Setup.Working) SetStep(i, ok ? Setup.Done : Setup.Failed, ok ? "" : "Stopped here");
            if (ok) ShowNote(Look.GreenBg, Color.FromArgb(190, 226, 202), Color.FromArgb(20, 83, 45), "All done. The phone is on your dashboard" + (signIn.Length > 0 ? ".\r\n\r\n" + signIn : " and you can unplug it."));
            else
            {
                if (problem.Length == 0) problem = "Setup stopped.";
                ShowNote(Look.RedBg, Color.FromArgb(243, 200, 200), Color.FromArgb(127, 29, 29), problem + (advice.Length > 0 ? "\r\n\r\n" + advice : ""));
                // The code may be used up or too old by now: "Try again" needs one that still works.
                StartCodeCheck();
            }
            Refresh2();
            if (!ok) InspectChosen();
        }

        void StartOver()
        {
            finished = false;
            problem = advice = now = signIn = "";
            ClearSteps();
            ShowNote(Look.Soft, Look.Line, Look.Ink, "");
            codeBox.Text = "";
            Go(CodePage);
            FindPhones(false);
        }

        void StartPutBack()
        {
            if (Running) return;
            worker = new Thread(() =>
            {
                setup.Log("---- Putting things back ----");
                bool ok = false;
                try { ok = setup.RestoreFlow(); } catch (Exception e) { setup.Log("PROBLEM: " + e.Message); }
                Ui(() =>
                {
                    worker = null;
                    problem = advice = now = "";
                    ShowNote(ok ? Look.GreenBg : Look.RedBg, ok ? Color.FromArgb(190, 226, 202) : Color.FromArgb(243, 200, 200), ok ? Color.FromArgb(20, 83, 45) : Color.FromArgb(127, 29, 29),
                        ok ? "Repaired. Everything setup ever switched off on this phone is on again." : "Some things could not be switched back on. Press Show details to see which.");
                    Refresh2();
                });
            });
            worker.Start();
            Refresh2();
        }

#if TESTHOOKS
        /// <summary>Test builds only: shows one state with made-up values, for a picture of it. No phone or dashboard is asked.</summary>
        public void Preview(string what)
        {
            poll.Interval = int.MaxValue;
            searching = preview = true;
            var phone = new PhoneReport { Serial = "TEST0001", Model = "SM-S166V", Android = "16", Accounts = 2 };
            Shown += (s, e) =>
            {
                searching = true;
                code = new CodeResult { Kind = what == "code-bad" ? CodeResult.Unknown : CodeResult.Good, SecondsLeft = 3500 };
                codeBox.Text = "3F9A12C";
                ShowCode(code = new CodeResult { Kind = what == "code-bad" ? CodeResult.Unknown : CodeResult.Good, SecondsLeft = 3500 }, false);
                if (what.StartsWith("code")) return;
                if (what.StartsWith("prep"))
                {
                    if (what == "prep-wifi") { wireless = true; guideAt = 4; }
                    if (what == "prep-pixel") { brand = 1; guideAt = 1; }
                    if (what == "prep-samsung") guideAt = 2;
                    ShowPhones(new List<string[]>()); ShowGuide(); Go(PrepPage); return;
                }
                if (what == "wifi-qr" || what == "wifi-code")
                {
                    wireless = true; useDigits = what == "wifi-code"; ShowHow();
                    ShowQr(new PairTry { Name = "lockguard-abc234", Password = "testtest23" });
                    ShowPhones(new List<string[]>()); Go(PhonePage); return;
                }
                if (what == "phone-none") { ShowPhones(new List<string[]>()); Go(PhonePage); return; }
                ShowPhones(new List<string[]> { new[] { "TEST0001", "device", "SM-S166V" } });
                inspecting = false;
                if (what == "phone-blocked")
                {
                    var dual = new Space { Id = "95", Name = "Dual Messenger" }; dual.Apps.Add("com.whatsapp"); dual.Apps.Add("com.facebook.orca");
                    phone.Spaces.Add(dual); phone.SamsungAccount = true;
                }
                report = phone;
                ShowFindings();
                Go(what.StartsWith("phone") ? PhonePage : RunPage);
                if (!what.StartsWith("run")) return;
                if (what == "run-ready") return;
                for (int i = 0; i < 2; i++) SetStep(i, Setup.Done, i == 1 ? "SM-S166V, Android 16" : "");
                SetStep(2, Setup.Working, "");
                if (what == "run-google") { ShowNote(Color.FromArgb(255, 246, 225), Look.Amber, Look.Ink, Setup.GoogleNote); return; }
                if (what == "run-busy") { worker = new Thread(() => { }); ShowNote(Look.Soft, Look.Line, Look.Ink, "Installing the app on the phone..."); Refresh2(); worker = null; return; }
                if (what == "run-done") { SetStep(2, Setup.Done, ""); SetStep(3, Setup.Done, ""); SetStep(4, Setup.Done, ""); Finished(true); return; }
                problem = "The phone refused the app: INSTALL_FAILED_USER_RESTRICTED";
                advice = "On Samsung: switch off Settings > Security and privacy > Auto Blocker, and on Xiaomi switch on 'Install via USB' in Developer options, then run this again.";
                SetStep(2, Setup.Failed, "Stopped here");
                ShowNote(Look.RedBg, Color.FromArgb(243, 200, 200), Color.FromArgb(127, 29, 29), problem + "\r\n\r\n" + advice);
                Refresh2();
            };
        }
#endif
    }

    /// <summary>Control.Visible reads false while the page it is on is hidden, so what SHOULD show is remembered in Tag.</summary>
    static class Shown2
    {
        public static void Show2(this Control c, bool on) { c.Tag = on ? null : "hidden"; c.Visible = on; }
        public static bool Visible2(this Control c) { return c.Tag as string != "hidden"; }
    }
}
