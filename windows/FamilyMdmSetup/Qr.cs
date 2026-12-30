// A QR code for one short text (up to 53 characters): the "Pair device with QR code" screen of Android's Wireless debugging reads it.
// Always version 3, error correction L, mask 0; that is all this program needs, and it keeps the program free of outside libraries.
using System;
using System.Drawing;
using System.Text;

namespace FamilyMdmSetup
{
    public static class Qr
    {
        const int Size = 29, DataBytes = 55, CheckBytes = 15;

        /// <summary>[column, row], true = black.</summary>
        public static bool[,] Make(string text)
        {
            byte[] t = Encoding.ASCII.GetBytes(text);
            if (t.Length > 53) throw new ArgumentException("too long for this QR code");
            // The data: "bytes" mode, the length, the text, then filling.
            var bits = new StringBuilder("0100");
            bits.Append(Convert.ToString(t.Length, 2).PadLeft(8, '0'));
            foreach (byte b in t) bits.Append(Convert.ToString(b, 2).PadLeft(8, '0'));
            bits.Append('0', Math.Min(4, DataBytes * 8 - bits.Length));
            while (bits.Length % 8 != 0) bits.Append('0');
            for (bool first = true; bits.Length < DataBytes * 8; first = !first) bits.Append(first ? "11101100" : "00010001");
            var data = new byte[DataBytes];
            for (int i = 0; i < DataBytes; i++) data[i] = Convert.ToByte(bits.ToString(i * 8, 8), 2);
            foreach (byte b in Check(data)) bits.Append(Convert.ToString(b, 2).PadLeft(8, '0'));

            var m = new bool[Size, Size];
            var used = new bool[Size, Size];
            Action<int, int, bool> set = (x, y, on) => { if (x >= 0 && y >= 0 && x < Size && y < Size) { m[x, y] = on; used[x, y] = true; } };
            for (int i = 0; i < Size; i++) { set(6, i, i % 2 == 0); set(i, 6, i % 2 == 0); }
            foreach (int[] c in new[] { new[] { 3, 3 }, new[] { Size - 4, 3 }, new[] { 3, Size - 4 } })
                for (int dx = -4; dx <= 4; dx++) for (int dy = -4; dy <= 4; dy++)
                    { int d = Math.Max(Math.Abs(dx), Math.Abs(dy)); set(c[0] + dx, c[1] + dy, d != 2 && d != 4); }
            for (int dx = -2; dx <= 2; dx++) for (int dy = -2; dy <= 2; dy++) set(22 + dx, 22 + dy, Math.Max(Math.Abs(dx), Math.Abs(dy)) != 1);
            const string format = "111011111000100"; // correction L, mask 0; the last one is bit 0
            for (int i = 0; i < 15; i++)
            {
                bool on = format[14 - i] == '1';
                if (i < 6) set(8, i, on); else if (i == 6) set(8, 7, on); else if (i == 7) set(8, 8, on); else if (i == 8) set(7, 8, on); else set(14 - i, 8, on);
                if (i < 8) set(Size - 1 - i, 8, on); else set(8, Size - 15 + i, on);
            }
            set(8, Size - 8, true);

            int at = 0;
            for (int right = Size - 1; right >= 1; right -= 2)
            {
                if (right == 6) right = 5;
                for (int v = 0; v < Size; v++) for (int j = 0; j < 2; j++)
                {
                    int x = right - j, y = ((right + 1) & 2) == 0 ? Size - 1 - v : v;
                    if (used[x, y]) continue;
                    bool on = at < bits.Length && bits[at] == '1';
                    at++;
                    m[x, y] = on ^ ((x + y) % 2 == 0);
                }
            }
            return m;
        }

        /// <summary>The Reed-Solomon bytes that let a scanner repair a smudged code.</summary>
        static byte[] Check(byte[] data)
        {
            var div = new byte[CheckBytes];
            div[CheckBytes - 1] = 1;
            byte root = 1;
            for (int i = 0; i < CheckBytes; i++)
            {
                for (int j = 0; j < CheckBytes; j++)
                {
                    div[j] = Mul(div[j], root);
                    if (j + 1 < CheckBytes) div[j] ^= div[j + 1];
                }
                root = Mul(root, 2);
            }
            var rest = new byte[CheckBytes];
            foreach (byte b in data)
            {
                byte f = (byte)(b ^ rest[0]);
                Array.Copy(rest, 1, rest, 0, CheckBytes - 1);
                rest[CheckBytes - 1] = 0;
                for (int i = 0; i < CheckBytes; i++) rest[i] ^= Mul(div[i], f);
            }
            return rest;
        }

        static byte Mul(byte a, byte b)
        {
            int z = 0;
            for (int i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >> 7) * 0x11D); z ^= ((b >> i) & 1) * a; }
            return (byte)z;
        }

        /// <summary>A picture of about this many pixels across, with the white edge scanners need.</summary>
        public static Bitmap Picture(string text, int across)
        {
            bool[,] m = Make(text);
            int k = Math.Max(2, across / (Size + 8)), side = k * (Size + 8);
            var b = new Bitmap(side, side);
            using (Graphics g = Graphics.FromImage(b))
            {
                g.Clear(Color.White);
                for (int x = 0; x < Size; x++) for (int y = 0; y < Size; y++) if (m[x, y]) g.FillRectangle(Brushes.Black, (x + 4) * k, (y + 4) * k, k, k);
            }
            return b;
        }
    }
}
