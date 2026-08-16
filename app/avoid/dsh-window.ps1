# dsh-desktop-pet 避让辅助：输出 DSH 主窗口矩形（物理像素 JSON）。
# 找不到窗口时输出 {"found":false}。由桌宠主进程周期调用。
$ErrorActionPreference = 'SilentlyContinue'
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class DshWinQuery {
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
}
"@
$proc = Get-Process -ErrorAction SilentlyContinue |
  Where-Object { $_.ProcessName -eq 'Deepseek Harness EAC' -and $_.MainWindowHandle -ne 0 } |
  Select-Object -First 1
if (-not $proc) {
  Write-Output '{"found":false}'
  exit 0
}
$r = New-Object DshWinQuery+RECT
[void][DshWinQuery]::GetWindowRect($proc.MainWindowHandle, [ref]$r)
$o = @{
  found = $true
  x = $r.Left; y = $r.Top
  w = $r.Right - $r.Left; h = $r.Bottom - $r.Top
}
Write-Output ($o | ConvertTo-Json -Compress)
