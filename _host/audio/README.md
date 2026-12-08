# Game process audio

Build on 64-bit Windows with the installed .NET Framework compiler:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\build.ps1
.\bin\process-audio.exe --pid 27100
```

Spawn `bin/process-audio.exe` directly from the Windows Node host. Its stdout is
headerless signed 16-bit little-endian PCM, 48,000 frames/second, two interleaved
channels (left then right), four bytes/frame. Diagnostics go only to stderr.
`--seconds N` limits capture for verification. Otherwise capture ends on target
exit, Ctrl+C, parent termination of the child, or a broken output pipe. Consume
stdout continuously; blocking it also blocks capture. Do not use PowerShell text
redirection for PCM; Node's pipe or `Start-Process -RedirectStandardOutput` keeps
bytes intact.

Run in the same interactive Windows session as the game. Windows build 20348 or
later is required. No SDK, NuGet package, audio driver, or microphone permission
is needed. `verify.ps1` captures the game and a separate silent process
simultaneously, checks nonzero game audio and an unrelated stream within one PCM LSB of silence, and prints a
PASS line. Run it while the game's menu or mission is producing sound.

The privacy boundary is the supplied positive process ID plus its child process
tree. The host must select its own `ktane` PID, never a remotely supplied PID.
WASAPI `PROCESS_LOOPBACK_MODE_INCLUDE_TARGET_PROCESS_TREE` excludes all unrelated
processes, including voice chat. There is no default-device or microphone
fallback. Only the capture child's stdout receives audio; the CLI opens no port
and stores no audio. Verification stores temporary PCM in the current user's
Temp directory. The executable is generated locally and ignored by git.

Implementation follows Microsoft's native [process loopback API](https://learn.microsoft.com/en-us/windows/win32/api/mmdeviceapi/nf-mmdeviceapi-activateaudiointerfaceasync)
and [activation parameters](https://learn.microsoft.com/en-us/windows/win32/api/audioclientactivationparams/ns-audioclientactivationparams-audioclient_process_loopback_params),
using direct COM interop. The capture sequence and fixed PCM configuration follow
the [official ApplicationLoopback sample](https://github.com/microsoft/Windows-classic-samples/tree/main/Samples/ApplicationLoopback).
The C# implementation is original; no third-party library is redistributed.
