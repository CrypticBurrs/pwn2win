$ErrorActionPreference = 'Stop'
$out = Join-Path $PSScriptRoot 'bin'
New-Item -ItemType Directory -Force $out | Out-Null
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
& $csc /nologo /optimize+ /platform:x64 /target:exe "/out:$out\process-audio.exe" (Join-Path $PSScriptRoot 'ProcessAudio.cs')
if ($LASTEXITCODE -ne 0) { throw 'Audio capture build failed' }
Write-Output "Built $out\process-audio.exe"
