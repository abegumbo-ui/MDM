// The LockGuard logo, drawn from the same shapes as the phone app's icon (android ic_launcher_foreground.xml): an amber shield with a
// padlock on near-black. The window draws it at any size; make-icon.ps1 uses this same file to make app.ico, so they can never differ.
using System.Drawing;
using System.Drawing.Drawing2D;

namespace FamilyMdmSetup
{
    public static class Logo
    {
        public static readonly Color Amber = Color.FromArgb(245, 165, 36);
        public static readonly Color Black = Color.FromArgb(20, 20, 20);

        /// <summary>The shield alone, as tall as the box and centered in it. It is 18 wide by 22 high and always keeps that shape.</summary>
        public static void Shield(Graphics g, RectangleF box, Color shield, Color padlock)
        {
            float k = System.Math.Min(box.Width / 18f, box.Height / 22f);
            GraphicsState was = g.Save();
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.PixelOffsetMode = PixelOffsetMode.HighQuality;
            g.TranslateTransform(box.X + box.Width / 2f, box.Y + box.Height / 2f);
            g.ScaleTransform(k, k);
            g.TranslateTransform(-12f, -12f); // the drawing's own middle
            using (var p = new GraphicsPath())
            {
                p.AddLine(12f, 1f, 3f, 5f);
                p.AddLine(3f, 5f, 3f, 11f);
                p.AddBezier(3f, 11f, 3f, 16.55f, 6.84f, 21.74f, 12f, 23f);
                p.AddBezier(12f, 23f, 17.16f, 21.74f, 21f, 16.55f, 21f, 11f);
                p.AddLine(21f, 11f, 21f, 5f);
                p.CloseFigure();
                using (var b = new SolidBrush(shield)) g.FillPath(b, p);
            }
            using (var b = new SolidBrush(padlock))
            using (GraphicsPath body = Rounded(new RectangleF(8.3f, 10.3f, 7.4f, 4.9f), 0.9f)) g.FillPath(b, body);
            using (var pen = new Pen(padlock, 1.05f))
            using (var bow = new GraphicsPath())
            {
                bow.AddLine(10.2f, 11.5f, 10.2f, 10.3f);
                bow.AddArc(10.2f, 8.5f, 3.6f, 3.6f, 180, 180);
                bow.AddLine(13.8f, 10.3f, 13.8f, 11.5f);
                g.DrawPath(pen, bow);
            }
            g.Restore(was);
        }

        /// <summary>The app icon: the shield on its black tile with rounded corners.</summary>
        public static void Tile(Graphics g, RectangleF box, float shieldShare)
        {
            GraphicsState was = g.Save();
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.PixelOffsetMode = PixelOffsetMode.HighQuality;
            using (GraphicsPath p = Rounded(box, box.Width * 0.22f))
            using (var b = new SolidBrush(Black)) g.FillPath(b, p);
            g.Restore(was);
            float h = box.Height * shieldShare, w = h * 18f / 22f;
            Shield(g, new RectangleF(box.X + (box.Width - w) / 2f, box.Y + (box.Height - h) / 2f, w, h), Amber, Black);
        }

        public static GraphicsPath Rounded(RectangleF r, float radius)
        {
            var p = new GraphicsPath();
            float d = radius * 2f;
            p.AddArc(r.X, r.Y, d, d, 180, 90);
            p.AddArc(r.Right - d, r.Y, d, d, 270, 90);
            p.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
            p.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
            p.CloseFigure();
            return p;
        }
    }
}
