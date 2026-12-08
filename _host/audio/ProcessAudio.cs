// Direct Windows WASAPI process-loopback interop. No endpoint/microphone fallback.
using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

[ComImport, Guid("72A22D78-CDE4-431D-B8CC-843A71199B6D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IActivation {
    void GetActivateResult(out int result, [MarshalAs(UnmanagedType.IUnknown)] out object instance);
}
[ComImport, Guid("41D949AB-9862-444A-80F6-C261334DA5EB"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface ICompletion { void ActivateCompleted(IActivation operation); }
[ComImport, Guid("94EA2B94-E9CC-49E0-C0FF-EE64CA8F5B90"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IAgileObject { }
[ComVisible(true), ClassInterface(ClassInterfaceType.None)]
public sealed class Completion : ICompletion, IAgileObject {
    public readonly ManualResetEvent Done = new ManualResetEvent(false);
    public object Client;
    public Exception Error;
    public void ActivateCompleted(IActivation operation) {
        try { int result; operation.GetActivateResult(out result, out Client); Marshal.ThrowExceptionForHR(result); }
        catch (Exception e) { Error = e; }
        finally { Done.Set(); }
    }
}
[StructLayout(LayoutKind.Sequential, Pack=2)]
public struct WaveFormat {
    public ushort Tag, Channels;
    public uint Rate, BytesPerSecond;
    public ushort BlockAlign, Bits, Extra;
}
[ComImport, Guid("1CB9AD4C-DBFA-4c32-B178-C2F568A703B2"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IAudioClient {
    void Initialize(int mode, uint flags, long duration, long period, ref WaveFormat format, IntPtr session);
    void GetBufferSize(out uint frames);
    void GetStreamLatency(out long latency);
    void GetCurrentPadding(out uint frames);
    void IsFormatSupported(int mode, IntPtr format, out IntPtr closest);
    void GetMixFormat(out IntPtr format);
    void GetDevicePeriod(out long normal, out long minimum);
    void Start();
    void Stop();
    void Reset();
    void SetEventHandle(IntPtr handle);
    void GetService(ref Guid id, [MarshalAs(UnmanagedType.IUnknown)] out object service);
}
[ComImport, Guid("C8ADBD64-E71E-48a0-A4DE-185C395CD317"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IAudioCaptureClient {
    void GetBuffer(out IntPtr data, out uint frames, out uint flags, out ulong position, out ulong counter);
    void ReleaseBuffer(uint frames);
    void GetNextPacketSize(out uint frames);
}
public static class ProcessAudio {
    [DllImport("Mmdevapi.dll", CharSet=CharSet.Unicode, PreserveSig=false)]
    static extern void ActivateAudioInterfaceAsync(string path, ref Guid iid, IntPtr parameters, ICompletion completion, out IActivation operation);
    static volatile bool stopping;
    [MTAThread]
    public static int Main(string[] args) {
        try {
            int pid, seconds = 0;
            if ((args.Length != 2 && args.Length != 4) || args[0] != "--pid" || !int.TryParse(args[1], out pid) || pid <= 0 ||
                (args.Length == 4 && (args[2] != "--seconds" || !int.TryParse(args[3], out seconds) || seconds <= 0)))
                throw new ArgumentException("usage: process-audio.exe --pid PID [--seconds N]");
            using (Process target = Process.GetProcessById(pid)) {
                if (target.SessionId != Process.GetCurrentProcess().SessionId) throw new InvalidOperationException("Run in the target process's interactive Windows session.");
                Capture(target, seconds);
            }
            return 0;
        } catch (Exception e) { Console.Error.WriteLine("process-audio: " + e.Message + " (0x" + e.HResult.ToString("X8") + ")"); return 1; }
    }
    static void Capture(Process target, int seconds) {
        // VT_BLOB PROPVARIANT: x64 union offset 8, BLOB pointer offset 16.
        IntPtr activation = Marshal.AllocHGlobal(12), variant = Marshal.AllocHGlobal(24);
        IActivation operation = null;
        var completion = new Completion();
        IAudioClient client = null;
        object service = null;
        try {
            Marshal.Copy(new byte[24], 0, variant, 24);
            Marshal.WriteInt32(activation, 0, 1); // AUDIOCLIENT_ACTIVATION_TYPE_PROCESS_LOOPBACK
            Marshal.WriteInt32(activation, 4, target.Id);
            Marshal.WriteInt32(activation, 8, 0); // INCLUDE_TARGET_PROCESS_TREE
            Marshal.WriteInt16(variant, 65); // VT_BLOB
            Marshal.WriteInt32(variant, 8, 12);
            Marshal.WriteIntPtr(variant, 16, activation);
            Guid iid = typeof(IAudioClient).GUID;
            ActivateAudioInterfaceAsync("VAD\\Process_Loopback", ref iid, variant, completion, out operation);
            if (!completion.Done.WaitOne(15000)) throw new TimeoutException("WASAPI process activation timed out");
            if (completion.Error != null) throw completion.Error;
            client = (IAudioClient)completion.Client;
            var format = new WaveFormat { Tag=1, Channels=2, Rate=48000, BytesPerSecond=192000, BlockAlign=4, Bits=16 };
            using (var ready = new AutoResetEvent(false)) {
                // Shared mode, process loopback, event callback, automatic PCM conversion.
                client.Initialize(0, 0x80060000, 0, 0, ref format, IntPtr.Zero);
                client.SetEventHandle(ready.SafeWaitHandle.DangerousGetHandle());
                Guid captureId = typeof(IAudioCaptureClient).GUID;
                client.GetService(ref captureId, out service);
                var capture = (IAudioCaptureClient)service;
                Console.CancelKeyPress += delegate(object sender, ConsoleCancelEventArgs e) { e.Cancel=true; stopping=true; };
                Stream output = Console.OpenStandardOutput();
                byte[] bytes = new byte[192000];
                client.Start();
                Console.Error.WriteLine("process-audio: pid=" + target.Id + " format=s16le rate=48000 channels=2 include=process-tree");
                var elapsed = Stopwatch.StartNew();
                while (!stopping && !target.HasExited && (seconds == 0 || elapsed.Elapsed.TotalSeconds < seconds)) {
                    ready.WaitOne(100);
                    uint packet;
                    capture.GetNextPacketSize(out packet);
                    while (packet != 0) {
                        IntPtr data; uint frames, flags; ulong position, counter;
                        capture.GetBuffer(out data, out frames, out flags, out position, out counter);
                        try {
                            int count = checked((int)frames * 4);
                            if (bytes.Length < count) bytes = new byte[count];
                            if ((flags & 2) != 0) Array.Clear(bytes, 0, count);
                            else Marshal.Copy(data, bytes, 0, count);
                            output.Write(bytes, 0, count);
                        } finally { capture.ReleaseBuffer(frames); }
                        capture.GetNextPacketSize(out packet);
                    }
                }
                client.Stop();
                output.Flush();
            }
        } finally {
            if (service != null) Marshal.ReleaseComObject(service);
            if (client != null) Marshal.ReleaseComObject(client);
            if (operation != null) Marshal.ReleaseComObject(operation);
            // On activation timeout the callback may still be using the parameter buffers.
            // The process exits on that error; let Windows reclaim those two allocations.
            if (completion.Done.WaitOne(0)) { Marshal.FreeHGlobal(variant); Marshal.FreeHGlobal(activation); completion.Done.Dispose(); }
            GC.KeepAlive(completion);
        }
    }
}
