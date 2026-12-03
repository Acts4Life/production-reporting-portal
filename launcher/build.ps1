param([Parameter(Mandatory=$true)][uri]$PortalUrl)
$ErrorActionPreference = 'Stop'
if ($PortalUrl.Scheme -notin @('http','https')) { throw 'Use an HTTP or HTTPS portal address.' }
$taskRoot = Split-Path -Parent $PSScriptRoot
$taskOut = Join-Path $taskRoot 'dist\windows-pilot'
New-Item -ItemType Directory -Path $taskOut -Force | Out-Null
$taskCompiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
& $taskCompiler /nologo /target:winexe /reference:System.Windows.Forms.dll /out:"$taskOut\ProductionReporting.exe" "$PSScriptRoot\PortalLauncher.cs"
if ($LASTEXITCODE -ne 0) { throw 'Launcher build failed.' }
[IO.File]::WriteAllText((Join-Path $taskOut 'portal-url.txt'), $PortalUrl.AbsoluteUri)
[IO.File]::WriteAllText((Join-Path $taskOut 'READ-ME.txt'), "First edit portal-url.txt to your server's actual HTTP or HTTPS address. Copy this entire folder from the flash drive to the PC, then double-click ProductionReporting.exe. Keep portal-url.txt beside it. Requires Windows with .NET Framework 4.x and network access to the portal. No Git, Python or Node needed. This launcher is unsigned; workplace policy may require IT approval. Pilot: fictional test information only.")
Write-Output $taskOut
