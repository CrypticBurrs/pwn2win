# Windows builds are linked by https://ffmpeg.org/download.html.
# Pin the verified release archive; never execute an unverified replacement.
param([string]$Destination=(Join-Path $env:LOCALAPPDATA 'HAKC\Defuser\media'))
$ErrorActionPreference='Stop'
$sha='B9BBBB3ACECE000CBEEC994F856649354E52C773807841E78908374B24D658FD'
New-Item -ItemType Directory -Force $Destination | Out-Null
$zip=Join-Path $Destination 'ffmpeg-9.1.zip'
Invoke-WebRequest 'https://www.gyan.dev/ffmpeg/builds/packages/ffmpeg-9.1-essentials_build.zip' -OutFile $zip
if((Get-FileHash $zip -Algorithm SHA256).Hash -ne $sha) {throw 'FFmpeg archive hash mismatch'}
Expand-Archive $zip -DestinationPath $Destination -Force
foreach($name in 'ffmpeg.exe','ffprobe.exe') {
    $binary=Get-ChildItem (Join-Path $Destination 'ffmpeg-9.1-essentials_build') -Recurse -Filter $name | Select-Object -First 1
    Copy-Item $binary.FullName (Join-Path $Destination $name) -Force
}
& (Join-Path $Destination 'ffmpeg.exe') -version | Select-Object -First 1
