$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$csc = Join-Path $env:WINDIR "Microsoft.NET\Framework64\v4.0.30319\csc.exe"
$icon = Join-Path $root "icon.ico"
$src = Join-Path $root "Launcher.cs"
$out = Join-Path $root "Launch.exe"

$args = @("/nologo", "/target:winexe", "/optimize+", "/out:$out")
if (Test-Path $icon) { $args += "/win32icon:$icon" }
$args += $src

& $csc @args
if ($LASTEXITCODE -ne 0) { throw "csc failed with exit code $LASTEXITCODE" }
Write-Host "Built $out"
