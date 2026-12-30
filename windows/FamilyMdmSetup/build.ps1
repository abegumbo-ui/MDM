# Builds FamilyMdmSetup.exe with the C# compiler that ships with Windows (no Visual Studio, no downloads).
#   powershell -ExecutionPolicy Bypass -File windows\FamilyMdmSetup\build.ps1
# -TestHooks builds the copy test\run-flow-tests.ps1 uses: it answers code checks from files instead of the dashboards. Never published.
param([string]$Out = "", [switch]$TestHooks)
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not $Out) { $Out = Join-Path $here 'FamilyMdmSetup.exe' }
$csc = Get-ChildItem 'C:\Windows\Microsoft.NET\Framework64\v4*\csc.exe' | Select-Object -First 1
if (-not $csc) { throw 'The .NET Framework C# compiler (csc.exe) was not found.' }
$define = if ($TestHooks) { '/define:TESTHOOKS' } else { '/define:RELEASE' }
$icon = Join-Path $here 'app.ico'
$iconArg = if (Test-Path $icon) { "/win32icon:$icon" } else { '' }
& $csc.FullName /nologo /target:winexe /optimize+ /warn:4 /platform:anycpu $define "/out:$Out" $iconArg "/win32manifest:$(Join-Path $here 'app.manifest')" `
    /r:System.dll /r:System.Core.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll `
    (Join-Path $here 'FamilyMdmSetup.cs') (Join-Path $here 'SetupWindow.cs') (Join-Path $here 'Logo.cs') (Join-Path $here 'Guide.cs') (Join-Path $here 'Wireless.cs') (Join-Path $here 'Qr.cs')
if ($LASTEXITCODE -ne 0) { throw "csc failed ($LASTEXITCODE)" }
"Built $Out ({0:N0} KB)" -f ((Get-Item $Out).Length / 1KB)
