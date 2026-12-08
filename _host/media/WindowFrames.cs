using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

// Window pixels only. Never captures the desktop, even while the game is obscured.
class WindowFrames {
    [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr h, IntPtr dc, uint flags);
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h, out Rectangle r);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    static int Main(string[] args) {
        try {
            SetProcessDPIAware();
            var game = Process.GetProcessById(int.Parse(args[0]));
            if (!String.Equals(game.MainModule.FileName, Path.GetFullPath(args[1]), StringComparison.OrdinalIgnoreCase)) return 2;
            int width = int.Parse(args[2]), height = int.Parse(args[3]), fps = 30;
            if (width < 320 || width > 2560 || height < 240 || height > 1600 || width % 2 != 0 || height % 2 != 0) return 3;
            var black = new byte[width * height * 4];
            byte[] latest = black;
            bool running = true;
            var captureThread = new Thread(delegate() {
                try {
                    using (var scaled = new Bitmap(width, height, PixelFormat.Format32bppRgb))
                    using (var graphics = Graphics.FromImage(scaled)) {
                        graphics.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.Bilinear;
                        Bitmap source = null;
                        try {
                            while (running && !game.HasExited) {
                                game.Refresh();
                                var window = game.MainWindowHandle;
                                Rectangle bounds;
                                if (window == IntPtr.Zero || window != GetForegroundWindow() || IsIconic(window) ||
                                    !GetClientRect(window, out bounds) || bounds.Width < 1 || bounds.Height < 1 || bounds.Width > 7680 || bounds.Height > 4320) {
                                    Interlocked.Exchange(ref latest, black); Thread.Sleep(33); continue;
                                }
                                if (source == null || source.Width != bounds.Width || source.Height != bounds.Height) {
                                    if (source != null) source.Dispose();
                                    source = new Bitmap(bounds.Width, bounds.Height, PixelFormat.Format32bppRgb);
                                }
                                using (var capture = Graphics.FromImage(source)) {
                                    var dc = capture.GetHdc(); bool ok;
                                    try { ok = PrintWindow(window, dc, 3); } finally { capture.ReleaseHdc(dc); }
                                    if (!ok || window != GetForegroundWindow()) {Interlocked.Exchange(ref latest, black);continue;}
                                }
                                graphics.DrawImage(source, 0, 0, width, height);
                                var pixels = new byte[black.Length];
                                var data = scaled.LockBits(new Rectangle(0, 0, width, height), ImageLockMode.ReadOnly, PixelFormat.Format32bppRgb);
                                try { Marshal.Copy(data.Scan0, pixels, 0, pixels.Length); } finally { scaled.UnlockBits(data); }
                                Interlocked.Exchange(ref latest, pixels);
                            }
                        } finally {if (source != null) source.Dispose();}
                    }
                } catch { Interlocked.Exchange(ref latest, black); }
            });
            captureThread.IsBackground = true; captureThread.Start();
            var clock = Stopwatch.StartNew(); long frame = 0;
            try {
                using (var output = Console.OpenStandardOutput()) {
                    while (!game.HasExited) {
                        // Fixed-rate output keeps video timestamps aligned with the independent audio clock.
                        // Capture may be slower; repeat the newest complete game frame instead of accumulating work.
                        var pixels = Interlocked.CompareExchange(ref latest, null, null);
                        var window = game.MainWindowHandle;
                        if (window == IntPtr.Zero || window != GetForegroundWindow() || IsIconic(window)) pixels = black;
                        output.Write(pixels, 0, pixels.Length);
                        frame++;
                        long wait = frame * 1000 / fps - clock.ElapsedMilliseconds;
                        if (wait > 0) Thread.Sleep((int)wait);
                    }
                }
            } finally {running = false;}
            return 0;
        } catch (IOException) { return 0; }
        catch (Exception error) { Console.Error.WriteLine(error.GetType().Name); return 1; }
    }
}
