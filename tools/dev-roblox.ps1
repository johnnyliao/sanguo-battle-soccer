# 一鍵啟動 Roblox 開發：rojo serve（埠 34872）＋ rbxtsc watch，已在跑的就不重開。
$ErrorActionPreference = 'Stop'
$env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
$roblox = Join-Path $PSScriptRoot '..\roblox' | Resolve-Path

$serveUp = Get-NetTCPConnection -LocalPort 34872 -State Listen -ErrorAction SilentlyContinue
if ($serveUp) {
    Write-Host "[serve] 已在跑（埠 34872），不重開。"
} else {
    Start-Process powershell -WorkingDirectory $roblox -ArgumentList '-NoExit', '-Command', "`$host.UI.RawUI.WindowTitle='rojo serve'; npm run serve"
    Write-Host "[serve] 已開新視窗。"
}

$watchUp = Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -match 'npm-cli\.js.* run watch|rbxtsc.* -w' }
if ($watchUp) {
    Write-Host "[watch] 已在跑，不重開。"
} else {
    Start-Process powershell -WorkingDirectory $roblox -ArgumentList '-NoExit', '-Command', "`$host.UI.RawUI.WindowTitle='rbxtsc watch'; npm run watch"
    Write-Host "[watch] 已開新視窗。"
}

Write-Host "好了：Studio 切到『編輯模式』→ 外掛程式 → Rojo → Connect。"
