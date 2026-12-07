// The window of the phone-setup program: three cards (1 the enrollment code, 2 the phone, 3 set it up), drawn in plain WinForms
// so the compiler that ships with Windows can build it. All the work is done by Setup (FamilyMdmSetup.cs); this only shows it.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Threading;
using System.Windows.Forms;

namespace FamilyMdmSetup
{
    static class Look
    {
        public static readonly Color Page = Color.FromArgb(243, 245, 250);
        public static readonly Color CardBg = Color.White;
        public static readonly Color Line = Color.FromArgb(222, 227, 236);
        public static readonly Color Ink = Color.FromArgb(17, 24, 39);
        public static readonly Color Muted = Color.FromArgb(100, 112, 133);
        public static readonly Color Blue = Color.FromArgb(37, 99, 235);
        public static readonly Color BlueDark = Color.FromArgb(30, 64, 175);
        public static readonly Color Green = Color.FromArgb(22, 163, 74);
        public static readonly Color GreenBg = Color.FromArgb(232, 248, 238);
        public static readonly Color Red = Color.FromArgb(220, 38, 38);
        public static readonly Color RedBg = Color.FromArgb(254, 238, 238);
        public static readonly Color Amber = Color.FromArgb(202, 120, 6);
        public static readonly Color AmberBg = Color.FromArgb(255, 246, 225);
        public static readonly Font Body = new Font("Segoe UI", 10f);
        public static readonly Font Small = new Font("Segoe UI", 9f);
        public static readonly Font Bold = new Font("Segoe UI Semibold", 10f);
        public static readonly Font Title = new Font("Segoe UI Semibold", 12.5f);
        public static readonly Font Icon = new Font("Segoe UI Symbol", 12f);

        public static GraphicsPath Round(Rectangle r, int radius)
        {
            var p = new GraphicsPath();
            int d = radius * 2;
            p.AddArc(r.X, r.Y, d, d, 180, 90);
            p.AddArc(r.Right - d, r.Y, d, d, 270, 90);
            p.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
            p.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
            p.CloseFigure();
            return p;
        }

        public static Label Text(string text, Font font, Color color, int x, int y, int width)
        {
            var l = new Label();
            l.Text = text;
            l.Font = font;
            l.ForeColor = color;
            l.BackColor = Color.Transparent;
            l.AutoSize = true;
            l.MaximumSize = new Size(width, 0);
            l.Location = new Point(x, y);
            return l;
        }
    }

    /// <summary>A flat button: blue (main), red (deleting) or white with a border.</summary>
    class FlatButton : Button
    {
        public const int Main = 0, Danger = 1, Plain = 2;
        readonly int kind;
        public FlatButton(string text, int kind)
        {
            this.kind = kind;
            Text = text;
            FlatStyle = FlatStyle.Flat;
            Font = Look.Bold;
            Cursor = Cursors.Hand;
            Height = 38;
            UseVisualStyleBackColor = false;
            Paint2();
            EnabledChanged += (s, e) => Paint2();
        }
        void Paint2()
        {
            FlatAppearance.BorderSize = kind == Plain ? 1 : 0;
            FlatAppearance.BorderColor = Look.Line;
            if (!Enabled) { BackColor = Color.FromArgb(226, 230, 238); ForeColor = Color.FromArgb(150, 158, 172); return; }
            if (kind == Main) { BackColor = Look.Blue; ForeColor = Color.White; FlatAppearance.MouseOverBackColor = Look.BlueDark; }
            else if (kind == Danger) { BackColor = Look.Red; ForeColor = Color.White; FlatAppearance.MouseOverBackColor = Color.FromArgb(185, 28, 28); }
            else { BackColor = Color.White; ForeColor = Look.Ink; FlatAppearance.MouseOverBackColor = Look.Page; }
        }
    }

    /// <summary>A white card with rounded corners, a numbered circle and a title.</summary>
    class Card : Panel
    {
        public int Number;
        public string Heading = "";
        public bool Complete;
        public Card(int number, string heading)
        {
            Number = number;
            Heading = heading;
            DoubleBuffered = true;
            BackColor = Look.Page;
            ResizeRedraw = true;
        }
        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.ClearTypeGridFit;
            var r = new Rectangle(0, 0, Width - 1, Height - 1);
            using (GraphicsPath p = Look.Round(r, 12))
            {
                using (var b = new SolidBrush(Look.CardBg)) g.FillPath(b, p);
                using (var pen = new Pen(Look.Line)) g.DrawPath(pen, p);
            }
            var circle = new Rectangle(20, 18, 28, 28);
            using (var b = new SolidBrush(Complete ? Look.Green : Look.Blue)) g.FillEllipse(b, circle);
            string mark = Complete ? "✓" : Number.ToString();
            using (var f = new Font("Segoe UI Semibold", 11f))
            {
                var sf = new StringFormat(); sf.Alignment = StringAlignment.Center; sf.LineAlignment = StringAlignment.Center;
                g.DrawString(mark, f, Brushes.White, new RectangleF(circle.X, circle.Y + 1, circle.Width, circle.Height), sf);
            }
            TextRenderer.DrawText(g, Heading, Look.Title, new Point(58, 20), Look.Ink);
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
            IconLabel.Font = Look.Icon; IconLabel.AutoSize = false; IconLabel.SetBounds(0, 0, 26, 26); IconLabel.TextAlign = ContentAlignment.MiddleCenter;
            Main.Font = Look.Body; Main.ForeColor = Look.Ink; Main.AutoSize = true; Main.Location = new Point(32, 3);
            Sub.Font = Look.Small; Sub.ForeColor = Look.Muted; Sub.AutoSize = true; Sub.Location = new Point(32, 25);
            Controls.Add(IconLabel); Controls.Add(Main); Controls.Add(Sub);
        }
        public void Set(string icon, Color iconColor, string main, string sub, int textWidth)
        {
            IconLabel.Text = icon; IconLabel.ForeColor = iconColor;
            // Sized by measuring, not AutoSize: AutoSize labels report their size late, which cut the second line off.
            Fit(Main, main, textWidth);
            Fit(Sub, sub ?? "", textWidth);
            bool hasSub = !string.IsNullOrEmpty(sub); // not Sub.Visible: that reads false until the window is on screen
            Sub.Visible = hasSub;
            Sub.Top = Main.Bottom + 1;
            Height = Math.Max(30, (hasSub ? Sub.Bottom : Main.Bottom) + 6);
        }
        static void Fit(Label l, string text, int width)
        {
            l.AutoSize = false;
            l.Text = text;
            Size s = TextRenderer.MeasureText(text.Length == 0 ? " " : text, l.Font, new Size(width, 0), TextFormatFlags.WordBreak | TextFormatFlags.TextBoxControl);
            l.Size = new Size(width, s.Height + 2);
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
            AutoScaleMode = AutoScaleMode.Dpi;
            int w = 470;
            var warn = Look.Text("⚠", new Font("Segoe UI Symbol", 26f), Look.Red, 22, 18, 60);
            var head = Look.Text("Delete " + s.Title() + " for good?", new Font("Segoe UI Semibold", 13f), Look.Ink, 80, 24, w - 100);
            Controls.Add(warn); Controls.Add(head);
            int y = Math.Max(head.Bottom, warn.Bottom) + 14;
            var what = Look.Text(s.Apps.Count > 0 ? "This deletes the whole space and everything inside it:" : "This deletes the space. No apps were found in it.", Look.Body, Look.Ink, 24, y, w);
            Controls.Add(what); y = what.Bottom + 8;
            foreach (string pkg in s.Apps)
            {
                string name = Parse.AppName(pkg);
                var l = Look.Text("•  " + name + (name == pkg ? "" : "   (" + pkg + ")"), Look.Body, Look.Ink, 36, y, w - 20);
                Controls.Add(l); y = l.Bottom + 4;
            }
            y += 8;
            var box = new Panel(); box.BackColor = Look.RedBg; box.SetBounds(24, y, w, 10);
            var why = Look.Text("Logins, chats, photos and files that are only in these copies are deleted permanently. It cannot be undone. Your normal apps and their data are not touched.",
                Look.Body, Color.FromArgb(127, 29, 29), 12, 10, w - 24);
            box.Controls.Add(why); box.Height = why.Bottom + 10;
            Controls.Add(box); y = box.Bottom + 14;
            var sure = new CheckBox(); sure.Text = "I understand this is permanent"; sure.AutoSize = true; sure.Location = new Point(24, y); sure.Font = Look.Bold;
            Controls.Add(sure); y = sure.Bottom + 16;
            var cancel = new FlatButton("Cancel", FlatButton.Plain); cancel.SetBounds(24 + w - 120, y, 120, 40); cancel.DialogResult = DialogResult.Cancel;
            var del = new FlatButton("Delete permanently", FlatButton.Danger); del.SetBounds(cancel.Left - 190, y, 180, 40); del.Enabled = false; del.DialogResult = DialogResult.OK;
            sure.CheckedChanged += (o, e) => del.Enabled = sure.Checked;
            Controls.Add(del); Controls.Add(cancel);
            AcceptButton = cancel; CancelButton = cancel; // Enter and Esc both cancel: deleting always takes the tick and a click
            ClientSize = new Size(w + 48, y + 40 + 20);
        }
    }

    public class MainForm : Form
    {
        const int CardW = 680, Inner = 600, Left0 = 58;
        readonly Panel scroll = new Panel();
        readonly Panel header = new Panel();
        readonly Card codeCard = new Card(1, "Enrollment code"), phoneCard = new Card(2, "The phone"), runCard = new Card(3, "Set it up");
        readonly TextBox codeBox = new TextBox();
        readonly FlatButton checkCode = new FlatButton("Check code", FlatButton.Plain);
        readonly Row codeState = new Row(Inner);
        readonly ComboBox phones = new ComboBox();
        readonly FlatButton lookAgain = new FlatButton("Look again", FlatButton.Plain);
        readonly Panel findings = new Panel();
        readonly Row[] steps = new Row[5];
        readonly string[] stepNames = { "Check the code on the dashboard", "Check the phone", "Install LockGuard", "Make LockGuard the phone's manager", "Join the dashboard (the code is typed in for you)" };
        readonly int[] stepState = new int[5];
        readonly Label now = new Label();
        readonly Panel banner = new Panel();
        readonly Label bannerText = new Label();
        readonly FlatButton go = new FlatButton("Set up the phone", FlatButton.Main);
        readonly LinkLabel details = new LinkLabel(), putBack = new LinkLabel(), openLog = new LinkLabel();
        readonly TextBox log = new TextBox();
        readonly System.Windows.Forms.Timer spin = new System.Windows.Forms.Timer();
        int spinFrame;
        Setup setup;
        Thread worker;
        CodeResult code;
        PhoneReport report;
        string lastProblem = "";
        bool inspecting;

        public MainForm() : this("") { }

        /// <summary>startCode: a code given on the command line (FamilyMdmSetup.exe --code 3F9A12C7) is filled in and checked at once.</summary>
        public MainForm(string startCode)
        {
            Text = "LockGuard phone setup";
            AutoScaleMode = AutoScaleMode.Dpi;
            Font = Look.Body;
            BackColor = Look.Page;
            FormBorderStyle = FormBorderStyle.FixedSingle;
            MaximizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;
            int screenH = Screen.PrimaryScreen.WorkingArea.Height;
            ClientSize = new Size(CardW + 48 + SystemInformation.VerticalScrollBarWidth, Math.Min(900, screenH - 60));
            try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch (Exception) { }

            scroll.Dock = DockStyle.Fill; scroll.AutoScroll = true; scroll.BackColor = Look.Page;
            Controls.Add(scroll);

            // ---- header ----
            header.SetBounds(0, 0, CardW + 48, 96);
            header.Paint += (s, e) =>
            {
                using (var b = new LinearGradientBrush(header.ClientRectangle, Look.Blue, Color.FromArgb(79, 70, 229), LinearGradientMode.Horizontal)) e.Graphics.FillRectangle(b, header.ClientRectangle);
                e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
                using (var shield = new Font("Segoe UI Symbol", 26f)) TextRenderer.DrawText(e.Graphics, "⛨", shield, new Point(22, 20), Color.White);
                TextRenderer.DrawText(e.Graphics, "LockGuard phone setup", new Font("Segoe UI Semibold", 17f), new Point(78, 18), Color.White);
                TextRenderer.DrawText(e.Graphics, "Puts LockGuard on a phone over a USB cable and connects it to your dashboard.", Look.Body, new Point(80, 56), Color.FromArgb(224, 231, 255));
            };
            scroll.Controls.Add(header);

            // ---- 1: the code ----
            codeCard.Controls.Add(Look.Text("Make a code on your dashboard (Add device → Enrollment code) and type it here. Setup does not start without a code the dashboard knows.", Look.Body, Look.Muted, Left0, 54, Inner));
            codeBox.Font = new Font("Consolas", 20f, FontStyle.Bold);
            codeBox.CharacterCasing = CharacterCasing.Upper;
            codeBox.MaxLength = 8;
            codeBox.BorderStyle = BorderStyle.FixedSingle;
            codeBox.SetBounds(Left0, 104, 210, 40);
            codeBox.TextChanged += (s, e) => { code = null; ShowCode(null, false); if (Parse.LooksLikeCode(codeBox.Text)) StartCodeCheck(); };
            checkCode.SetBounds(Left0 + 224, 106, 130, 38);
            checkCode.Click += (s, e) => StartCodeCheck();
            codeState.Location = new Point(Left0, 156);
            codeCard.Controls.Add(codeBox); codeCard.Controls.Add(checkCode); codeCard.Controls.Add(codeState);
            scroll.Controls.Add(codeCard);

            // ---- 2: the phone ----
            phoneCard.Controls.Add(Look.Text("Plug the phone in with its USB cable and switch on Developer options → USB debugging. If the phone asks \"Allow USB debugging?\", tap Allow.", Look.Body, Look.Muted, Left0, 54, Inner));
            phones.DropDownStyle = ComboBoxStyle.DropDownList;
            phones.Font = Look.Body;
            phones.SetBounds(Left0, 106, 440, 30);
            phones.SelectedIndexChanged += (s, e) => InspectChosen();
            lookAgain.SetBounds(Left0 + 452, 103, 148, 36);
            lookAgain.Click += (s, e) => RefreshPhones();
            findings.Location = new Point(Left0, 150);
            findings.Width = Inner;
            findings.BackColor = Color.Transparent;
            phoneCard.Controls.Add(phones); phoneCard.Controls.Add(lookAgain); phoneCard.Controls.Add(findings);
            scroll.Controls.Add(phoneCard);

            // ---- 3: set it up ----
            for (int i = 0; i < steps.Length; i++)
            {
                steps[i] = new Row(Inner);
                steps[i].Location = new Point(Left0, 58 + i * 36);
                runCard.Controls.Add(steps[i]);
            }
            now.Font = Look.Small; now.ForeColor = Look.Muted; now.AutoSize = true; now.MaximumSize = new Size(Inner, 0);
            runCard.Controls.Add(now);
            banner.BackColor = Look.RedBg; banner.Visible = false;
            bannerText.AutoSize = true; bannerText.MaximumSize = new Size(Inner - 24, 0); bannerText.Location = new Point(12, 10); bannerText.Font = Look.Body;
            banner.Controls.Add(bannerText);
            runCard.Controls.Add(banner);
            go.Width = 230; go.Height = 46; go.Font = new Font("Segoe UI Semibold", 11f);
            go.Click += (s, e) => StartSetup();
            runCard.Controls.Add(go);
            SetupLink(details, "Show details", (s, e) => { log.Visible = !log.Visible; details.Text = log.Visible ? "Hide details" : "Show details"; Relayout(); });
            SetupLink(putBack, "Put things back", (s, e) => StartPutBack());
            SetupLink(openLog, "Open the log file", (s, e) => { try { Process.Start("notepad.exe", Setup.LogFile); } catch (Exception) { } });
            runCard.Controls.Add(details); runCard.Controls.Add(putBack); runCard.Controls.Add(openLog);
            scroll.Controls.Add(runCard);

            log.Multiline = true; log.ReadOnly = true; log.ScrollBars = ScrollBars.Vertical; log.Visible = false;
            log.Font = new Font("Consolas", 9f); log.BackColor = Color.White; log.BorderStyle = BorderStyle.FixedSingle;
            scroll.Controls.Add(log);

            spin.Interval = 150;
            spin.Tick += (s, e) => { spinFrame++; for (int i = 0; i < steps.Length; i++) if (stepState[i] == Setup.Working) steps[i].IconLabel.Text = "◐◓◑◒".Substring(spinFrame % 4, 1); };
            spin.Start();

            setup = new Setup(Append);
            setup.Step = (i, st, text) => { try { BeginInvoke(new Action(() => SetStep(i, st, text))); } catch (InvalidOperationException) { } };
            for (int i = 0; i < steps.Length; i++) SetStep(i, Setup.Waiting, "");
            ShowCode(null, false);
            UpdateGo();
            Relayout();
            Shown += (s, e) => { RefreshPhones(); codeBox.Focus(); if (!string.IsNullOrEmpty(startCode)) codeBox.Text = startCode.Trim(); };
            FormClosing += (s, e) =>
            {
                if (worker != null && worker.IsAlive)
                {
                    if (MessageBox.Show("The setup is still running. Closing now could leave the phone's account services switched off (they are put back the next time you run this).\r\n\r\nClose anyway?", Text, MessageBoxButtons.YesNo, MessageBoxIcon.Warning) == DialogResult.No) e.Cancel = true;
                    else setup.Cancel = true;
                }
            };
        }

        static void SetupLink(LinkLabel l, string text, LinkLabelLinkClickedEventHandler click)
        {
            l.Text = text; l.AutoSize = true; l.Font = Look.Body; l.LinkColor = Look.Blue; l.ActiveLinkColor = Look.BlueDark; l.LinkBehavior = LinkBehavior.HoverUnderline;
            l.LinkClicked += click;
        }

        /// <summary>Places the cards under each other (their heights change with what they show).</summary>
        void Relayout()
        {
            scroll.SuspendLayout();
            int x = 24, y = header.Bottom + 18;
            codeCard.SetBounds(x, y, CardW, codeState.Bottom + 18);
            y = codeCard.Bottom + 16;
            int fh = 0;
            foreach (Control c in findings.Controls) fh = Math.Max(fh, c.Bottom);
            findings.Height = fh;
            phoneCard.SetBounds(x, y, CardW, findings.Top + fh + 18);
            y = phoneCard.Bottom + 16;
            int sy = 58;
            for (int i = 0; i < steps.Length; i++) { steps[i].Top = sy; sy = steps[i].Bottom + 4; }
            now.Location = new Point(Left0 + 32, sy + 2);
            sy = now.Visible && now.Text.Length > 0 ? now.Bottom + 10 : sy + 6;
            if (banner.Visible) { banner.SetBounds(Left0, sy, Inner, bannerText.Bottom + 10); sy = banner.Bottom + 12; }
            go.Location = new Point(Left0, sy);
            details.Location = new Point(Left0 + go.Width + 22, sy + 13);
            putBack.Location = new Point(details.Right + 18, sy + 13);
            openLog.Location = new Point(putBack.Right + 18, sy + 13);
            runCard.SetBounds(x, y, CardW, go.Bottom + 22);
            y = runCard.Bottom + 16;
            if (log.Visible) { log.SetBounds(x, y, CardW, 240); y = log.Bottom + 16; }
            scroll.AutoScrollMinSize = new Size(0, y);
            scroll.ResumeLayout();
            codeCard.Invalidate(); phoneCard.Invalidate(); runCard.Invalidate();
        }

        // ---------------- 1: the code ----------------

        void StartCodeCheck()
        {
            string typed = codeBox.Text.Trim();
            if (!Parse.LooksLikeCode(typed)) { var m = new CodeResult(); m.Kind = CodeResult.Malformed; ShowCode(m, false); return; }
            ShowCode(null, true);
            var t = new Thread(() =>
            {
                CodeResult r;
                try { r = Setup.CheckCode(typed); } catch (Exception) { r = new CodeResult(); r.Kind = CodeResult.Offline; }
                try { BeginInvoke(new Action(() => { if (codeBox.Text.Trim() == typed) ShowCode(r, false); })); } catch (InvalidOperationException) { }
            });
            t.IsBackground = true;
            t.Start();
        }

        void ShowCode(CodeResult r, bool checking)
        {
            code = r;
            if (checking) codeState.Set("◔", Look.Blue, "Checking the code on your dashboard...", null, Inner - 40);
            else if (r == null) codeState.Set("○", Look.Muted, "Waiting for the code.", "8 letters and numbers, like 3F9A12C7. It works once, for 1 hour.", Inner - 40);
            else if (r.Kind == CodeResult.Good) codeState.Set("✔", Look.Green, r.Text(), null, Inner - 40);
            else codeState.Set("✖", Look.Red, r.Text(), null, Inner - 40);
            codeCard.Complete = r != null && r.Kind == CodeResult.Good;
            UpdateGo();
            Relayout();
        }

        // ---------------- 2: the phone ----------------

        sealed class PhoneItem
        {
            public string Serial, Text;
            public bool Ready;
            public override string ToString() { return Text; }
        }

        void RefreshPhones()
        {
            phones.Items.Clear();
            phones.Items.Add(new PhoneItem { Serial = "", Text = "Looking for phones...", Ready = false });
            phones.SelectedIndex = 0;
            report = null;
            ShowFindings();
            var t = new Thread(() =>
            {
                List<string[]> found;
                try { found = setup.ListPhones(); } catch (Exception) { found = new List<string[]>(); }
                try { BeginInvoke(new Action(() => ShowPhones(found))); } catch (InvalidOperationException) { }
            });
            t.IsBackground = true;
            t.Start();
        }

        void ShowPhones(List<string[]> found)
        {
            phones.Items.Clear();
            int ready = 0;
            foreach (string[] d in found)
            {
                bool ok = d[1] == "device";
                if (ok) ready++;
                string text = ok ? (string.IsNullOrEmpty(d[2]) ? "Phone" : d[2]) + "   (" + d[0] + ")" : d[0] + "   (tap Allow on the phone's 'Allow USB debugging?')";
                phones.Items.Add(new PhoneItem { Serial = d[0], Text = text, Ready = ok });
            }
            if (phones.Items.Count == 0) { phones.Items.Add(new PhoneItem { Serial = "", Text = "No phone found. Plug it in, then press Look again.", Ready = false }); phones.SelectedIndex = 0; return; }
            if (ready > 1) phones.Items.Insert(0, new PhoneItem { Serial = "", Text = "Choose the phone...", Ready = false });
            for (int i = 0; i < phones.Items.Count; i++) { if (((PhoneItem)phones.Items[i]).Ready && ready == 1) { phones.SelectedIndex = i; return; } }
            phones.SelectedIndex = 0;
        }

        PhoneItem Chosen() { var p = phones.SelectedItem as PhoneItem; return p != null && p.Ready ? p : null; }

        /// <summary>Looks at the chosen phone (nothing is changed) and lists what is fine and what is in the way.</summary>
        void InspectChosen()
        {
            report = null;
            PhoneItem p = Chosen();
            if (p == null) { ShowFindings(); return; }
            inspecting = true;
            ShowFindings();
            string serial = p.Serial;
            var t = new Thread(() =>
            {
                PhoneReport r;
                try { r = setup.Inspect(serial); } catch (Exception e) { setup.Log("PROBLEM: could not read the phone: " + e.Message); r = null; }
                try
                {
                    BeginInvoke(new Action(() =>
                    {
                        PhoneItem still = Chosen();
                        if (still == null || still.Serial != serial) return;
                        inspecting = false; report = r; ShowFindings();
                    }));
                }
                catch (InvalidOperationException) { }
            });
            t.IsBackground = true;
            t.Start();
        }

        void AddFinding(ref int y, string icon, Color color, string main, string sub, Control button)
        {
            var row = new Row(Inner);
            int textW = button == null ? Inner - 40 : Inner - 40 - button.Width - 12;
            row.Set(icon, color, main, sub, textW);
            row.Location = new Point(0, y);
            if (button != null) { button.Location = new Point(Inner - button.Width, 0); row.Controls.Add(button); row.Height = Math.Max(row.Height, button.Height + 4); }
            findings.Controls.Add(row);
            y = row.Bottom + 8;
        }

        void ShowFindings()
        {
            findings.SuspendLayout();
            foreach (Control c in findings.Controls) c.Dispose();
            findings.Controls.Clear();
            int y = 0;
            if (Chosen() == null) { /* nothing chosen yet: the box says why */ }
            else if (inspecting || report == null) AddFinding(ref y, "◔", Look.Blue, "Looking at the phone... (nothing is changed)", null, null);
            else
            {
                PhoneReport r = report;
                AddFinding(ref y, "✔", Look.Green, r.Model + ", Android " + r.Android, null, null);
                if (r.OtherOwner)
                    AddFinding(ref y, "✖", Look.Red, "Another app already manages this phone: " + r.Owner, "Only one app can manage a phone. Remove that app's management (or factory reset the phone), then press Look again.", null);
                else if (r.OwnerIsUs)
                    AddFinding(ref y, "✔", Look.Green, "LockGuard already manages this phone", "Setup updates it and connects it with the code.", null);
                if (!r.OwnerIsUs)
                {
                    if (r.Spaces.Count == 0) AddFinding(ref y, "✔", Look.Green, "No cloned apps or extra spaces", null, null);
                    foreach (Space s in r.Spaces)
                    {
                        var apps = new List<string>();
                        foreach (string pkg in s.Apps) apps.Add(Parse.AppName(pkg));
                        var remove = new FlatButton("Remove…", FlatButton.Danger);
                        remove.Width = 110;
                        Space space = s;
                        remove.Click += (o, e) => AskRemove(space);
                        AddFinding(ref y, "⚠", Look.Amber, s.Title() + " is in the way",
                            (apps.Count > 0 ? "Inside: " + string.Join(", ", apps.ToArray()) + ". " : "No apps inside. ")
                            + "Android will not let LockGuard manage a phone that has extra spaces like this.", remove);
                    }
                }
                if (!r.OwnerIsUs && r.SamsungAccount)
                {
                    var open = new FlatButton("Open on phone", FlatButton.Plain);
                    open.Width = 140;
                    string serial = r.Serial;
                    open.Click += (o, e) => { var t = new Thread(() => setup.OpenAccounts(serial)); t.IsBackground = true; t.Start(); };
                    AddFinding(ref y, "ⓘ", Look.Blue, "A Samsung account is signed in",
                        "During setup you will be asked to remove it on the phone (Settings → Accounts and backup → Manage accounts). You sign back in at the end.", open);
                }
                else if (!r.OwnerIsUs && r.Accounts > 0)
                    AddFinding(ref y, "✔", Look.Green, r.Accounts + " account(s) on the phone: that is fine", "Nothing is removed from the phone.", null);
            }
            findings.ResumeLayout();
            phoneCard.Complete = report != null && !report.Blocked;
            UpdateGo();
            Relayout();
        }

        void AskRemove(Space s)
        {
            if (report == null || (worker != null && worker.IsAlive)) return;
            using (var dlg = new ConfirmDelete(s))
                if (dlg.ShowDialog(this) != DialogResult.OK) return;
            string serial = report.Serial;
            inspecting = true;
            ShowFindings();
            var t = new Thread(() =>
            {
                string message;
                bool ok = setup.RemoveSpace(serial, s.Id, out message);
                try
                {
                    BeginInvoke(new Action(() =>
                    {
                        if (!ok) MessageBox.Show(this, message + "\r\n\r\n" + Parse.UsersAdvice(new List<string[]> { new[] { s.Id, s.Name } }), "Could not remove " + s.Title(), MessageBoxButtons.OK, MessageBoxIcon.Warning);
                        InspectChosen();
                    }));
                }
                catch (InvalidOperationException) { }
            });
            t.IsBackground = true;
            t.Start();
        }

        // ---------------- 3: set it up ----------------

        void UpdateGo()
        {
            bool running = worker != null && worker.IsAlive;
            go.Enabled = !running && code != null && code.Kind == CodeResult.Good && report != null && !report.Blocked && Chosen() != null;
            go.Text = running ? "Setting up..." : "Set up the phone";
            codeBox.Enabled = !running; checkCode.Enabled = !running; phones.Enabled = !running; lookAgain.Enabled = !running;
            putBack.Enabled = !running;
        }

        void SetStep(int i, int state, string text)
        {
            if (i < 0 || i >= steps.Length) return;
            stepState[i] = state;
            string icon = state == Setup.Done ? "✔" : state == Setup.Failed ? "✖" : state == Setup.Working ? "◐" : "○";
            Color color = state == Setup.Done ? Look.Green : state == Setup.Failed ? Look.Red : state == Setup.Working ? Look.Blue : Color.FromArgb(170, 178, 192);
            steps[i].Set(icon, color, stepNames[i], text, Inner - 40);
            steps[i].Main.ForeColor = state == Setup.Waiting ? Look.Muted : Look.Ink;
            Relayout();
        }

        void Append(string text)
        {
            if (InvokeRequired) { try { BeginInvoke(new Action<string>(Append), text); } catch (InvalidOperationException) { } return; }
            log.AppendText(text + "\r\n");
            if (worker == null || !worker.IsAlive) return;
            string first = text.Split('\n')[0].Trim();
            if (first.StartsWith("PROBLEM:")) lastProblem = first.Substring(8).Trim();
            else if (!first.StartsWith("----")) { now.Text = first.StartsWith("OK  ") ? first.Substring(4) : first; Relayout(); }
        }

        void ShowBanner(bool ok, string text)
        {
            banner.Visible = text.Length > 0;
            banner.BackColor = ok ? Look.GreenBg : Look.RedBg;
            bannerText.ForeColor = ok ? Color.FromArgb(20, 83, 45) : Color.FromArgb(127, 29, 29);
            bannerText.Text = text;
            Relayout();
        }

        void StartSetup()
        {
            if (worker != null && worker.IsAlive) return;
            PhoneItem p = Chosen();
            if (p == null || code == null || code.Kind != CodeResult.Good) return;
            var o = new Options();
            o.Serial = p.Serial;
            o.Code = codeBox.Text.Trim();
            for (int i = 0; i < steps.Length; i++) SetStep(i, Setup.Waiting, "");
            lastProblem = "";
            ShowBanner(true, "");
            now.Text = "";
            worker = new Thread(() =>
            {
                bool ok = false;
                try { ok = setup.Run(o); }
                finally
                {
                    try { BeginInvoke(new Action(() => Finished(ok))); } catch (InvalidOperationException) { }
                }
            });
            worker.IsBackground = false;
            worker.Start();
            UpdateGo();
        }

        void Finished(bool ok)
        {
            for (int i = 0; i < steps.Length; i++) if (stepState[i] == Setup.Working) SetStep(i, ok ? Setup.Done : Setup.Failed, ok ? "" : "Stopped here");
            now.Text = "";
            runCard.Complete = ok;
            if (ok) ShowBanner(true, "✔  Done. The phone is managed by LockGuard and is on your dashboard. You can unplug it.");
            else ShowBanner(false, "✖  " + (lastProblem.Length > 0 ? lastProblem : "Setup stopped.") + "\r\n\r\nWhatever setup switched off on the phone was switched back on.");
            worker = null;
            UpdateGo();
            InspectChosen();
        }

        void StartPutBack()
        {
            if (worker != null && worker.IsAlive) return;
            worker = new Thread(() =>
            {
                setup.Log("---- Putting things back ----");
                bool ok = setup.RestoreFlow();
                try { BeginInvoke(new Action(() => { worker = null; UpdateGo(); MessageBox.Show(this, ok ? "Everything setup ever switched off on this phone is on again." : "Some things could not be switched back on. Press Show details to see which.", Text); })); } catch (InvalidOperationException) { }
            });
            worker.Start();
            UpdateGo();
        }
    }
}
