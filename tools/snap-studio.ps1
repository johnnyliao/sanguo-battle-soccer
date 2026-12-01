param(
    [string]$OutDir = 'c:\Users\Johnny\sanguo-battle-soccer\scratch-shots',
    [string]$Name,
    [switch]$Front
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

[StructLayout(LayoutKind.Sequential)]
public struct NativeRect { public int Left; public int Top; public int Right; public int Bottom; }

public static class NativeWin {
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr value);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out NativeRect rect);
    [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr hWnd, int attr, out NativeRect rect, int size);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int cmd);
    [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
}
"@

# Physical-pixel coordinates: must run before any rect is read.
try {
    [void][NativeWin]::SetProcessDpiAwarenessContext([IntPtr]::new(-4))
} catch {
    [void][NativeWin]::SetProcessDPIAware()
}

function Get-WindowBounds([IntPtr]$hwnd) {
    $rect = New-Object NativeRect
    $size = [System.Runtime.InteropServices.Marshal]::SizeOf([type][NativeRect])
    $hr = [NativeWin]::DwmGetWindowAttribute($hwnd, 9, [ref]$rect, $size)   # DWMWA_EXTENDED_FRAME_BOUNDS
    if ($hr -ne 0) {
        $rect = New-Object NativeRect
        if (-not [NativeWin]::GetWindowRect($hwnd, [ref]$rect)) { return $null }
    }
    return $rect
}

if (-not $Name) { $Name = Get-Date -Format 'yyyyMMdd-HHmmss' }

$procs = @(Get-Process -Name 'RobloxStudioBeta' -ErrorAction SilentlyContinue |
    Where-Object { $_.MainWindowHandle.ToInt64() -ne 0 })
if ($procs.Count -eq 0) {
    [Console]::Error.WriteLine('ERROR: Roblox Studio (RobloxStudioBeta) is not running or has no main window.')
    exit 1
}

# Choose the largest visible main window; hidden ones only as a fallback.
$hwnd = [IntPtr]::Zero
$bestScore = [long]::MinValue
foreach ($p in $procs) {
    $h = $p.MainWindowHandle
    $b = Get-WindowBounds $h
    if ($null -eq $b) { continue }
    $area = [long]($b.Right - $b.Left) * [long]($b.Bottom - $b.Top)
    if ([NativeWin]::IsWindowVisible($h)) { $score = $area } else { $score = $area - 1000000000 }
    if ($score -gt $bestScore) { $bestScore = $score; $hwnd = $h }
}
if ($hwnd.ToInt64() -eq 0) {
    [Console]::Error.WriteLine('ERROR: could not read any Roblox Studio window rectangle.')
    exit 1
}

if ($Front) {
    [void][NativeWin]::ShowWindow($hwnd, 9)   # SW_RESTORE
    [void][NativeWin]::SetForegroundWindow($hwnd)
    Start-Sleep -Milliseconds 400
} elseif ([NativeWin]::IsIconic($hwnd)) {
    [Console]::Error.WriteLine('ERROR: Roblox Studio window is minimized. Re-run with -Front to restore it.')
    exit 1
}

$rect = Get-WindowBounds $hwnd
$x = $rect.Left
$y = $rect.Top
$w = $rect.Right - $rect.Left
$h = $rect.Bottom - $rect.Top
if ($w -le 0 -or $h -le 0) {
    [Console]::Error.WriteLine("ERROR: invalid window size ${w}x${h}.")
    exit 1
}

if (-not (Test-Path -LiteralPath $OutDir)) {
    New-Item -ItemType Directory -Path $OutDir -Force | Out-Null
}
$outPath = Join-Path $OutDir ($Name + '.png')

$bmp = New-Object System.Drawing.Bitmap $w, $h
$g = [System.Drawing.Graphics]::FromImage($bmp)
try {
    $g.CopyFromScreen($x, $y, 0, 0, $bmp.Size)
    $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
} finally {
    $g.Dispose()
    $bmp.Dispose()
}

$fullPath = (Resolve-Path -LiteralPath $outPath).Path
Write-Output ("Saved: {0}  ({1}x{2})" -f $fullPath, $w, $h)
exit 0
