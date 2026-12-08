using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

// Only the verified game process can receive pointer input or supply pixels.
class GameWindow {
    [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr hwnd, IntPtr dc, uint flags);
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr hwnd, out Rectangle bounds);
    [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr hwnd, ref Point point);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point point);
    [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] static extern void mouse_event(uint flags, uint x, uint y, uint data, UIntPtr extra);
    static Process game;
    static uint held;
    static readonly object sync = new object();
    static DateTime lastInput;
    static void Release() {
        if ((held & 1) != 0) mouse_event(4,0,0,0,UIntPtr.Zero);
        if ((held & 2) != 0) mouse_event(16,0,0,0,UIntPtr.Zero);
        held = 0;
    }
    static string Handle(string command) {
        if (command == "release") { Release(); return "ok"; }
        if (command == "restore") {Release(); DisplayModes.Restore(); return "ok";}
        if (command == "modes") return DisplayModes.Available();
        game.Refresh();
        var win = game.MainWindowHandle;
        Rectangle rect;
        if (game.HasExited || win == IntPtr.Zero || GetForegroundWindow() != win ||
            !GetClientRect(win, out rect) || rect.Width < 1 || rect.Height < 1) {
            Release(); return "paused";
        }
        if (command.StartsWith("size ")) { Release(); return DisplayModes.Set(command.Substring(5)); }
        if (command == "frame") {
            using (var bitmap = new Bitmap(rect.Width,rect.Height))
            using (var g = Graphics.FromImage(bitmap)) {
                var dc = g.GetHdc();
                bool ok;
                try { ok = PrintWindow(win,dc,3); } finally { g.ReleaseHdc(dc); }
                if (!ok) return "paused";
                using (var bytes = new MemoryStream()) {
                    bitmap.Save(bytes, ImageFormat.Jpeg);
                    return Convert.ToBase64String(bytes.ToArray());
                }
            }
        }
        var parts = command.Split(' ');
        if (parts.Length != 4) return "invalid";
        int x = int.Parse(parts[1]), y = int.Parse(parts[2]), buttons = int.Parse(parts[3]);
        if (parts[0] != "pointer" || x < 0 || y < 0 || x > 10000 || y > 10000 || buttons < 0 || buttons > 3) return "invalid";
        var point = new Point((rect.Width-1)*x/10000,(rect.Height-1)*y/10000);
        if (!ClientToScreen(win,ref point) || WindowFromPoint(point) != win) {Release(); return "paused";}
        if (!SetCursorPos(point.X,point.Y) || GetForegroundWindow() != win) {Release();return "paused";}
        uint next=(uint)buttons, changed=next^held;
        if ((changed&1)!=0) mouse_event((next&1)!=0?2u:4u,0,0,0,UIntPtr.Zero);
        if ((changed&2)!=0) mouse_event((next&2)!=0?8u:16u,0,0,0,UIntPtr.Zero);
        held=next;lastInput=DateTime.UtcNow;return "ok";
    }
    static int Main(string[] args) {
        SetProcessDPIAware();
        game=Process.GetProcessById(int.Parse(args[0]));
        if (!String.Equals(game.MainModule.FileName,Path.GetFullPath(args[1]),StringComparison.OrdinalIgnoreCase)) return 1;
        using (var timer=new Timer(delegate { lock(sync) { if(held!=0 && (DateTime.UtcNow-lastInput).TotalSeconds>2) Release(); } },null,500,500)) {
            try {
                string line;
                while ((line=Console.ReadLine())!=null) {
                    lock(sync) { try {Console.WriteLine(Handle(line));} catch {Release();Console.WriteLine("paused");} }
                }
            } finally {lock(sync) {Release();DisplayModes.Restore();}}
        }
        return 0;
    }
}
