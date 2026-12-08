$ErrorActionPreference='Stop'
$compiler="$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
& $compiler /nologo /optimize+ /reference:System.Drawing.dll "/out:$PSScriptRoot\WindowFrames.exe" "$PSScriptRoot\WindowFrames.cs"
if($LASTEXITCODE) { throw 'Window capture compilation failed' }
