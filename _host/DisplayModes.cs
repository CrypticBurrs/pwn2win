using System;
using System.Runtime.InteropServices;
internal static class DisplayModes {
[StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)]
public struct DM {
[MarshalAs(UnmanagedType.ByValTStr,SizeConst=32)] public string device;
public ushort spec,driver,size,extra;
public uint fields;
public int x,y; public uint orientation,fixedOutput;
public short color,duplex,yResolution,ttOption,collate;
[MarshalAs(UnmanagedType.ByValTStr,SizeConst=32)] public string form;
public ushort logPixels;
public uint bits,width,height,flags,frequency,icmMethod,icmIntent,mediaType,ditherType,reserved1,reserved2,panningWidth,panningHeight;
}
[DllImport("user32.dll",CharSet=CharSet.Unicode,EntryPoint="EnumDisplaySettingsW")]
public static extern bool Enum(string name,int i,ref DM mode);
[DllImport("user32.dll",CharSet=CharSet.Unicode,EntryPoint="ChangeDisplaySettingsExW")]
public static extern int Change(string name,ref DM mode,IntPtr hwnd,uint flags,IntPtr param);
    static DM Read(int index) {
        var mode=new DM();mode.size=(ushort)Marshal.SizeOf(typeof(DM));
        if(!Enum(null,index,ref mode)) throw new InvalidOperationException("Display mode unavailable");
        return mode;
    }
    static readonly DM original=Read(-1);
    static string lastApplied="";
    static string Size(DM mode) {return mode.width+"x"+mode.height;}
    static readonly string[] choices={"1280x720","1280x800","1600x900","1920x1080","1920x1200","2560x1440","2560x1600"};
    internal static string Available() {
        var found=new System.Collections.Generic.HashSet<string>();
        DM m=Read(-1);
        for(int i=0;Enum(null,i,ref m);i++)
            if(m.bits==original.bits && m.frequency==original.frequency) found.Add(Size(m));
        return String.Join(",",Array.FindAll(choices,found.Contains));
    }
    internal static string Set(string size) {
        if(Array.IndexOf(Available().Split(','),size)<0) return "unsupported";
        var current=Read(-1);
        if(Size(current)==size) return "ok";
        string[] parts=size.Split('x');
        current.width=UInt32.Parse(parts[0]);current.height=UInt32.Parse(parts[1]);current.fields=0x180000;
        if(Change(null,ref current,IntPtr.Zero,2,IntPtr.Zero)!=0 || Change(null,ref current,IntPtr.Zero,0,IntPtr.Zero)!=0) return "unsupported";
        lastApplied=size;return "ok";
    }
    internal static void Restore() {
        if(lastApplied!="" && Size(Read(-1))==lastApplied) {
            var mode=original;mode.fields=0x180000;
            Change(null,ref mode,IntPtr.Zero,0,IntPtr.Zero);
        }
        lastApplied="";
    }
}
