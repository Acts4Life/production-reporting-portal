param(
    [ValidateRange(1024, 65535)][int]$Port = 8765,
    [switch]$OpenBrowser,
    [switch]$Stop
)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$runtimeDir = Join-Path $projectRoot 'var'
$statePath = Join-Path $runtimeDir 'local-demo.json'
$url = "http://127.0.0.1:$Port/"

function Get-OwnedServer {
    if (!(Test-Path -LiteralPath $statePath)) { return $null }
    $saved = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
    $server = Get-Process -Id $saved.pid -ErrorAction SilentlyContinue
    if ($server -and $server.StartTime.ToUniversalTime().Ticks -eq ([datetime]$saved.startedAt).ToUniversalTime().Ticks) {
        return [pscustomobject]@{ Process = $server; Port = $saved.port }
    }
    return $null
}

$owned = Get-OwnedServer
if ($Stop) {
    if ($owned) { Stop-Process -Id $owned.Process.Id; Write-Output 'Local demo stopped.' }
    else { Write-Output 'The local demo is already stopped.' }
    exit 0
}
if ($owned) {
    $url = "http://127.0.0.1:$($owned.Port)/"
} else {
    if (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue) {
        throw "Port $Port is already in use. Choose another with -Port."
    }
    $configPath = Join-Path $projectRoot 'data/config.json'
    if (!(Test-Path -LiteralPath $configPath)) {
        Copy-Item -LiteralPath (Join-Path $projectRoot 'data/config.example.json') -Destination $configPath
    }
    New-Item -ItemType Directory -Force -Path $runtimeDir | Out-Null
    $python = Get-Command python.exe -ErrorAction Stop
    $server = Start-Process -FilePath $python.Source -ArgumentList @('-m', 'http.server', "$Port", '--bind', '127.0.0.1') -WorkingDirectory $projectRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $runtimeDir 'local-demo.stdout.log') -RedirectStandardError (Join-Path $runtimeDir 'local-demo.stderr.log')
    @{ pid = $server.Id; startedAt = $server.StartTime.ToUniversalTime().ToString('o'); port = $Port } | ConvertTo-Json | Set-Content -LiteralPath $statePath -Encoding UTF8
}
$ready = $false
for ($attempt = 0; $attempt -lt 20; $attempt++) {
    try {
        $response = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 2
        if ($response.StatusCode -eq 200 -and $response.Content -match 'data-locale="en"') { $ready = $true; break }
    } catch { Start-Sleep -Milliseconds 250 }
}
if (!$ready) { throw 'The demo did not become ready. Check var/local-demo.stderr.log.' }
Write-Output "Local demo running at $url"
if ($OpenBrowser) { Start-Process $url }
