# Run from the host's interactive Windows account. Running again rotates the private link.
param([switch]$KeepInvite)
$ErrorActionPreference='Stop'
$dir=Join-Path $env:LOCALAPPDATA 'HAKC\Defuser'
$exe='F:\Steam\steamapps\common\Keep Talking and Nobody Explodes\ktane.exe'
$process=Get-Process ktane -ErrorAction Stop | Where-Object { $_.Path -eq $exe } | Select-Object -First 1
if (!$process) { throw 'Launch Keep Talking and Nobody Explodes in Steam first.' }
[void](New-Item -ItemType Directory -Path $dir -Force)
foreach ($file in 'GameWindow.cs','DisplayModes.cs','host.cjs','scores.cjs','seat-code.cjs','seat-mail.cjs','seat-mail.py') {
    if ((Join-Path $PSScriptRoot $file) -ne (Join-Path $dir $file)) { Copy-Item (Join-Path $PSScriptRoot $file) $dir -Force }
}
if($PSScriptRoot -ne $dir) {
    Copy-Item "$PSScriptRoot\media","$PSScriptRoot\audio" $dir -Recurse -Force
    Copy-Item "$PSScriptRoot\package.json","$PSScriptRoot\package-lock.json" $dir -Force
}
if(!(Test-Path "$dir\node_modules\ws\package.json")){
    & 'C:\Program Files\nodejs\npm.cmd' ci --prefix $dir --ignore-scripts --omit=dev
    if($LASTEXITCODE){throw 'Could not install the control socket dependency'}
}
if(!(Test-Path "$dir\media\ffmpeg.exe")){& "$dir\media\install-ffmpeg.ps1" -Destination "$dir\media"}
if(!(Test-Path "$dir\audio\bin\process-audio.exe")){& "$dir\audio\build.ps1"}
if(!(Test-Path "$dir\media\WindowFrames.exe")){& "$dir\media\build.ps1"}
$server=Join-Path $dir 'host.cjs'
$old=Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like ('*"' + $server + '"*') }
foreach($item in $old) { Stop-Process -Id $item.ProcessId -ErrorAction Stop }
$compiler="$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
$binary=Join-Path $dir 'GameWindow.exe'
if (!(Test-Path $binary) -or (Get-ChildItem "$dir\*.cs" | Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1).LastWriteTimeUtc -gt (Get-Item $binary).LastWriteTimeUtc) {
    & $compiler /nologo /optimize+ /reference:System.Drawing.dll "/out:$binary" "$dir\GameWindow.cs" "$dir\DisplayModes.cs"
    if($LASTEXITCODE) {throw 'Game window helper could not compile'}
}
$privateFile=Join-Path $dir 'invite.txt'

$argsList='"'+$server+'" '+$process.Id+' "'+$exe+'" "'+$privateFile+'"'
$shell=New-Object -ComObject WScript.Shell
[void]$shell.AppActivate($process.Id)
if($KeepInvite){$argsList+=' keep'}
$started=[DateTime]::UtcNow
$node=Start-Process -PassThru 'C:\Program Files\nodejs\node.exe' -ArgumentList $argsList -WorkingDirectory $dir -WindowStyle Hidden
for($i=0;$i -lt 40;$i++){
    if($node.HasExited){throw 'Gateway exited before becoming ready.'}
    if((Test-Path $privateFile) -and (Get-Item $privateFile).LastWriteTimeUtc -ge $started){break}
    Start-Sleep -Milliseconds 200
}
if(!(Test-Path $privateFile) -or (Get-Item $privateFile).LastWriteTimeUtc -lt $started){throw 'Gateway did not create an invitation.'}
Write-Output "Private invitation saved to $privateFile"
