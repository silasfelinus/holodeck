# Holodeck Steam library (t-097): close the game that is playing.
#
# Started by the room service on this Windows host when a Kind Robots admin
# presses Quit on the tablet. The game's install folder comes from Steam's own
# manifest on this PC, through the environment (HOLODECK_STEAM_GAME_DIR),
# never from the network or a command line. Only processes whose program file
# is inside that folder are touched. First each one is asked to close its main
# window, as if its close button were pressed; with HOLODECK_STEAM_FORCE=1,
# any still open after ten seconds are ended. Prints how many it found.
$ErrorActionPreference = 'Stop'
$dir = $env:HOLODECK_STEAM_GAME_DIR
if (-not $dir -or -not [System.IO.Path]::IsPathRooted($dir) -or -not (Test-Path -LiteralPath $dir -PathType Container)) { '0'; exit 0 }
$root = [System.IO.Path]::GetFullPath($dir).TrimEnd('\') + '\'
$force = $env:HOLODECK_STEAM_FORCE -eq '1'

function GameProcesses {
  @(Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
    $_.ExecutablePath -and [System.IO.Path]::GetFullPath($_.ExecutablePath).StartsWith($root, [System.StringComparison]::OrdinalIgnoreCase)
  })
}

$found = GameProcesses
foreach ($row in $found) {
  try { $p = Get-Process -Id $row.ProcessId -ErrorAction Stop; if ($p.MainWindowHandle -ne 0) { [void]$p.CloseMainWindow() } } catch { }
}
if ($force -and $found.Count) {
  for ($i = 0; $i -lt 20 -and (GameProcesses).Count; $i++) { Start-Sleep -Milliseconds 500 }
  foreach ($row in GameProcesses) { try { Stop-Process -Id $row.ProcessId -Force -ErrorAction Stop } catch { } }
}
"$($found.Count)"
