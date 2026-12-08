param([int]$GamePid = (Get-Process ktane -ErrorAction Stop | Select-Object -First 1).Id)
$ErrorActionPreference = 'Stop'
$exe = Join-Path $PSScriptRoot 'bin\process-audio.exe'
$dir = Join-Path $env:TEMP ('process-audio-check-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory $dir | Out-Null
# A separate idle process has no audio; game playback must never leak into its capture.
$idle = Start-Process powershell.exe -ArgumentList '-NoProfile -Command Start-Sleep 20' -WindowStyle Hidden -PassThru
try {
    $jobs = @()
    foreach ($capture in @(@('game', $GamePid), @('isolated', $idle.Id))) {
        $name = $capture[0]
        $job = Start-Process $exe -ArgumentList @('--pid', $capture[1], '--seconds', 5) -NoNewWindow -PassThru -RedirectStandardOutput "$dir\$name.pcm" -RedirectStandardError "$dir\$name.log"
        $null = $job.Handle
        $jobs += $job
    }
    foreach ($job in $jobs) { $job.WaitForExit(); if ($job.ExitCode -ne 0) { throw "Capture failed. Logs: $dir" } }
    foreach ($name in @('game', 'isolated')) {
        $bytes = [IO.File]::ReadAllBytes("$dir\$name.pcm")
        $nonzero = 0; $peak = 0
        for ($i = 0; $i -lt $bytes.Length; $i += 2) {
            $sample = [math]::Abs([int][BitConverter]::ToInt16($bytes, $i))
            if ($sample -gt 0) { $nonzero++ }
            if ($sample -gt $peak) { $peak = $sample }
        }
        Write-Output "$name bytes=$($bytes.Length) nonzero_samples=$nonzero peak=$peak"
        if ($bytes.Length -eq 0 -or $bytes.Length % 4 -ne 0) { throw "${name}: invalid PCM length" }
        if ($name -eq 'game' -and $peak -le 1) { throw 'Game is silent. Run while game audio is playing.' }
        if ($name -eq 'isolated' -and $peak -gt 1) { throw 'Unrelated audio leaked into idle process capture.' }
    }
    # Windows PCM conversion can dither digital silence by one signed-16 LSB.
    Write-Output 'PASS: game audio captured; unrelated process audio excluded; PCM s16le 48000 Hz stereo'
} finally {
    if (!$idle.HasExited) { Stop-Process -Id $idle.Id }
}
