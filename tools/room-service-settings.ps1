# Recover how the running Holodeck room service was started on this Windows
# host, when it was launched by hand and the command is lost.
#
#   powershell -ExecutionPolicy Bypass -File tools\room-service-settings.ps1
#   powershell -ExecutionPolicy Bypass -File tools\room-service-settings.ps1 -Out D:\holodeck-media
#
# Read-only against the running service: it finds the node process running
# the room service, reads that process's HOLODECK_* settings and listening
# port, and prints them. With -Out it also writes a start script and a pm2
# file there, adding the media settings when media-config.json and
# media-id.key are in that folder. It never stops or starts anything.
param([string]$Out, [int]$ProcessId)
$ErrorActionPreference = 'Stop'

Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class HolodeckProcessEnvironment {
  [StructLayout(LayoutKind.Sequential)]
  struct BasicInformation { public IntPtr ExitStatus; public IntPtr Peb; public IntPtr Affinity; public IntPtr Priority; public IntPtr Pid; public IntPtr Parent; }
  [DllImport("ntdll.dll")] static extern int NtQueryInformationProcess(IntPtr process, int kind, ref BasicInformation info, int length, out int returned);
  [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr OpenProcess(int access, bool inherit, int pid);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool ReadProcessMemory(IntPtr process, IntPtr address, byte[] buffer, IntPtr size, out IntPtr read);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
  static long Pointer(IntPtr process, long address) {
    byte[] bytes = new byte[8]; IntPtr read;
    if (!ReadProcessMemory(process, (IntPtr)address, bytes, (IntPtr)8, out read)) throw new Exception("could not read process memory");
    return BitConverter.ToInt64(bytes, 0);
  }
  // 64-bit layout: PEB+0x20 -> process parameters; +0x80 environment, +0x3F0 its size.
  public static string Read(int pid) {
    if (IntPtr.Size != 8) throw new Exception("run this from 64-bit PowerShell");
    IntPtr process = OpenProcess(0x0410, false, pid);
    if (process == IntPtr.Zero) throw new Exception("could not open process " + pid + " (error " + Marshal.GetLastWin32Error() + "); try an administrator shell");
    try {
      BasicInformation info = new BasicInformation(); int returned;
      if (NtQueryInformationProcess(process, 0, ref info, Marshal.SizeOf(typeof(BasicInformation)), out returned) != 0) throw new Exception("could not query process");
      long parameters = Pointer(process, info.Peb.ToInt64() + 0x20);
      long environment = Pointer(process, parameters + 0x80);
      long size = Pointer(process, parameters + 0x3F0);
      if (size <= 0 || size > 4 * 1024 * 1024) size = 32768;
      byte[] block = new byte[size]; IntPtr read;
      if (!ReadProcessMemory(process, (IntPtr)environment, block, (IntPtr)size, out read)) throw new Exception("could not read environment");
      return Encoding.Unicode.GetString(block, 0, (int)read.ToInt64());
    } finally { CloseHandle(process); }
  }
}
'@

$all = @(Get-CimInstance Win32_Process -Filter "Name='node.exe'")
if ($ProcessId) { $candidates = @($all | Where-Object { $_.ProcessId -eq $ProcessId }) }
# Every node process is checked: under pm2 the command line names pm2, not the room service.
else { $candidates = $all }

$found = @()
foreach ($process in $candidates) {
  try { $block = [HolodeckProcessEnvironment]::Read([int]$process.ProcessId) }
  catch { if ($ProcessId) { Write-Host ("PID " + $process.ProcessId + ": " + $_.Exception.Message) }; continue }
  $settings = [ordered]@{}
  foreach ($line in ($block -split "`0")) {
    if ($line -match '^(HOLODECK_[A-Z0-9_]+)=(.*)$') { $settings[$Matches[1]] = $Matches[2] }
    if ($line -eq '') { break }
  }
  if ($settings.Contains('HOLODECK_ROOT')) { $found += [pscustomobject]@{ Process = $process; Settings = $settings } }
}

if (-not $found.Count) {
  Write-Host 'No running room service found (a node process with HOLODECK_ROOT set).'
  Write-Host 'Node processes on this machine:'
  foreach ($process in $all) { Write-Host ("  PID " + $process.ProcessId + "  started " + $process.CreationDate + "  " + $process.CommandLine) }
  Write-Host 'None of them has room service settings, so the room service is not running.'
  if (Get-Command pm2 -ErrorAction SilentlyContinue) { Write-Host 'pm2 apps:'; & pm2 ls --no-color | Out-Host }
  $roomRoots = @(Get-ChildItem -Path 'D:\', $env:USERPROFILE -Directory -Depth 2 -ErrorAction SilentlyContinue | Where-Object { $_.Name -match 'holodeck' -and $_.FullName -notmatch 'holodeck-media|\\code\\' } | Select-Object -First 8)
  foreach ($folder in $roomRoots) { Write-Host ('Possible room storage: ' + $folder.FullName) }
  $certs = @(Get-ChildItem -Path 'D:\', $env:USERPROFILE -Include '*.pem', '*.crt', '*.key' -File -Recurse -Depth 3 -ErrorAction SilentlyContinue | Where-Object { $_.FullName -notmatch 'node_modules|\\\.git\\|AppData|holodeck-media' } | Select-Object -First 20)
  foreach ($file in $certs) { Write-Host ('Possible TLS file: ' + $file.FullName) }
  $history = (Get-PSReadLineOption -ErrorAction SilentlyContinue).HistorySavePath
  if ($history -and (Test-Path $history)) {
    $lines = @(Select-String -Path $history -Pattern 'HOLODECK_(ROOT|ORIGINS|TLS|HOST|PORT)' | Select-Object -Last 12)
    if ($lines.Count) { Write-Host 'PowerShell history lines that set room service values:'; foreach ($line in $lines) { Write-Host ('  ' + $line.Line) } }
  }
  exit 1
}

if ($found.Count -gt 1) { Write-Host ('Found ' + $found.Count + ' room services; using the newest. Use -ProcessId to pick another.') }
$service = @($found | Sort-Object { $_.Process.CreationDate } -Descending)[0]
$process = $service.Process
$settings = $service.Settings
Write-Host ('Room service: PID ' + $process.ProcessId + ', started ' + $process.CreationDate)
Write-Host ('  node:    ' + $process.ExecutablePath)
Write-Host ('  command: ' + $process.CommandLine)
$listening = @(Get-NetTCPConnection -State Listen -OwningProcess $process.ProcessId -ErrorAction SilentlyContinue)
foreach ($socket in $listening) { Write-Host ('  listens: ' + $socket.LocalAddress + ':' + $socket.LocalPort) }
Write-Host 'Settings it was started with:'
foreach ($name in $settings.Keys) { Write-Host ('  ' + $name + '=' + $settings[$name]) }
if (-not $settings.Contains('HOLODECK_TLS_KEY')) { Write-Host 'Note: no TLS files are set. The room service refuses media without TLS.' }

if (-not $Out) { Write-Host 'Run again with -Out <folder> to write a start script from these settings.'; exit 0 }

$Out = (Resolve-Path $Out).Path
$config = Join-Path $Out 'media-config.json'
$key = Join-Path $Out 'media-id.key'
if ((Test-Path $config) -and (Test-Path $key)) {
  $settings['HOLODECK_MEDIA_CONFIG'] = $config
  $settings['HOLODECK_MEDIA_ID_KEY_FILE'] = $key
  Write-Host ('Adding media settings from ' + $Out)
} else { Write-Host ('No media-config.json and media-id.key in ' + $Out + '; run tools\media-provision.mjs first, then this again.') }

$serviceFolder = Join-Path (Split-Path $PSScriptRoot -Parent) 'apps\room-service'
$node = $process.ExecutablePath
if (-not $node) { $node = 'node' }

$cmd = @('@echo off', 'rem Holodeck room service, written by tools\room-service-settings.ps1')
foreach ($name in $settings.Keys) { $cmd += ('set "' + $name + '=' + $settings[$name] + '"') }
$cmd += ('cd /d "' + $serviceFolder + '"')
$cmd += ('"' + $node + '" main.ts')
$cmdPath = Join-Path $Out 'start-room-service.cmd'
Set-Content -Path $cmdPath -Value $cmd -Encoding ASCII

function Quote([string]$value) { return "'" + $value.Replace('\', '\\').Replace("'", "\'") + "'" }
$pairs = @()
foreach ($name in $settings.Keys) { $pairs += ('      ' + $name + ': ' + (Quote $settings[$name])) }
$pm2 = @(
  '// Holodeck room service for pm2, written by tools\room-service-settings.ps1',
  'module.exports = {',
  '  apps: [{',
  "    name: 'holodeck-room',",
  "    script: 'main.ts',",
  ('    cwd: ' + (Quote $serviceFolder) + ','),
  ('    interpreter: ' + (Quote $node) + ','),
  '    env: {',
  ($pairs -join ",`r`n"),
  '    },',
  '  }],',
  '}'
)
$pm2Path = Join-Path $Out 'holodeck-room.config.cjs'
Set-Content -Path $pm2Path -Value $pm2 -Encoding ASCII

Write-Host ('Wrote ' + $cmdPath)
Write-Host ('Wrote ' + $pm2Path)
Write-Host 'Nothing was stopped or started. To switch over (people in the room reconnect):'
Write-Host ('  Stop-Process -Id ' + $process.ProcessId + '; pm2 start "' + $pm2Path + '"; pm2 save')
Write-Host ('Without pm2, run "' + $cmdPath + '" in a window that stays open.')
