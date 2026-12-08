# Run from the host's interactive Windows account. Running again rotates the private link.
$ErrorActionPreference='Stop'
$dir=Join-Path $env:LOCALAPPDATA 'HAKC\Defuser'
$exe='F:\Steam\steamapps\common\Keep Talking and Nobody Explodes\ktane.exe'
$process=Get-Process ktane -ErrorAction Stop | Where-Object { $_.Path -eq $exe } | Select-Object -First 1
if (!$process) { throw 'Launch Keep Talking and Nobody Explodes in Steam first.' }
[void](New-Item -ItemType Directory -Path $dir -Force)
foreach ($file in 'GameWindow.cs','DisplayModes.cs','guest.html','host.cjs') {
    if ((Join-Path $PSScriptRoot $file) -ne (Join-Path $dir $file)) { Copy-Item (Join-Path $PSScriptRoot $file) $dir -Force }
}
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
if(Test-Path $privateFile){Remove-Item -LiteralPath $privateFile}
$argsList='"'+$server+'" '+$process.Id+' "'+$exe+'" https://hakc23dev.tail52de16.ts.net "'+$privateFile+'"'
$shell=New-Object -ComObject WScript.Shell
[void]$shell.AppActivate($process.Id)
Start-Process 'C:\Program Files\nodejs\node.exe' -ArgumentList $argsList -WorkingDirectory $dir -WindowStyle Hidden
for($i=0;$i -lt 30 -and !(Test-Path $privateFile);$i++){Start-Sleep -Milliseconds 200}
if(!(Test-Path $privateFile)){throw 'Gateway did not create an invitation. Check that port 41983 is available.'}
Write-Output "Private invitation saved to $privateFile"
