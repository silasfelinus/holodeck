# Holodeck virtual PC desktop (t-096): pointer and keyboard helper.
#
# Started by the room service on this Windows host, in the signed-in user's
# own session, only while the virtual desktop is switched on and in use. It
# reads one short command per line on standard input and passes it to the
# standard Windows input call (SendInput). Every field is a whole number: no
# text, path or script ever reaches this process from the network, and it
# starts no other program. It releases every held key and button and exits
# when its input closes.
#
#   q                 print the monitor layout as one JSON line
#   m X Y             move the pointer; X and Y are 0-65535 across all monitors
#   b BUTTON DOWN     BUTTON 0 left, 1 right, 2 middle; DOWN 1 or 0
#   w DX DY           scroll, in wheel notches
#   k VK EXT DOWN     press or release one virtual key
#   u UNIT            type one UTF-16 code unit
#   f                 asynchronously report editable focus as one bit
#   r                 release everything held
$ErrorActionPreference = 'Stop'

Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class HolodeckDesktopInput {
  [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Sequential)] struct KEYBDINPUT { public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Explicit)] struct INPUTUNION { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
  [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public INPUTUNION u; }
  [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint count, INPUT[] inputs, int size);
  [DllImport("user32.dll")] static extern uint MapVirtualKey(uint code, uint mapType);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr value);

  static readonly uint[] Down = { 0x0002, 0x0008, 0x0020 };
  static readonly uint[] Up = { 0x0004, 0x0010, 0x0040 };
  static readonly HashSet<int> Buttons = new HashSet<int>();
  static readonly Dictionary<int, bool> Keys = new Dictionary<int, bool>();

  // Monitor rectangles in real pixels, so they match what FFmpeg captures.
  public static void Aware() {
    try { if (SetProcessDpiAwarenessContext(new IntPtr(-4))) return; } catch { }
    try { SetProcessDPIAware(); } catch { }
  }
  static void Mouse(int dx, int dy, uint data, uint flags) {
    INPUT[] input = new INPUT[1];
    input[0].type = 0;
    input[0].u.mi.dx = dx; input[0].u.mi.dy = dy; input[0].u.mi.mouseData = data; input[0].u.mi.dwFlags = flags;
    SendInput(1, input, Marshal.SizeOf(typeof(INPUT)));
  }
  static void Keyboard(ushort vk, ushort scan, uint flags) {
    INPUT[] input = new INPUT[1];
    input[0].type = 1;
    input[0].u.ki.wVk = vk; input[0].u.ki.wScan = scan; input[0].u.ki.dwFlags = flags;
    SendInput(1, input, Marshal.SizeOf(typeof(INPUT)));
  }
  // MOVE | ABSOLUTE | VIRTUALDESK
  public static void Move(int x, int y) {
    if (x < 0 || x > 65535 || y < 0 || y > 65535) return;
    Mouse(x, y, 0, 0x0001 | 0x8000 | 0x4000);
  }
  public static void Button(int button, bool down) {
    if (button < 0 || button > 2) return;
    if (down) Buttons.Add(button); else if (!Buttons.Remove(button)) return;
    Mouse(0, 0, 0, down ? Down[button] : Up[button]);
  }
  public static void Wheel(int dx, int dy) {
    if (dx < -10 || dx > 10 || dy < -10 || dy > 10) return;
    if (dy != 0) Mouse(0, 0, unchecked((uint)(dy * 120)), 0x0800);
    if (dx != 0) Mouse(0, 0, unchecked((uint)(dx * 120)), 0x1000);
  }
  public static void Key(int vk, bool extended, bool down) {
    if (vk < 1 || vk > 254) return;
    if (down) Keys[vk] = extended; else if (!Keys.Remove(vk)) return;
    uint flags = (extended ? 0x0001u : 0u) | (down ? 0u : 0x0002u);
    Keyboard((ushort)vk, (ushort)MapVirtualKey((uint)vk, 0), flags);
  }
  // KEYEVENTF_UNICODE: the character itself, whatever the keyboard layout.
  public static void Unit(int unit) {
    if (unit < 32 || unit > 65535 || unit == 127) return;
    Keyboard(0, (ushort)unit, 0x0004);
    Keyboard(0, (ushort)unit, 0x0004 | 0x0002);
  }
  public static void Release() {
    foreach (int button in new List<int>(Buttons)) Button(button, false);
    foreach (int vk in new List<int>(Keys.Keys)) Key(vk, Keys[vk], false);
  }
}
'@

[HolodeckDesktopInput]::Aware()
Add-Type -AssemblyName System.Windows.Forms

# Which Desktop Duplication output each monitor is, for FFmpeg's ddagrab. This
# part is optional: when it fails, capture falls back to GDI.
$dxgi = @{}
try {
  Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class HolodeckDesktopOutputs {
  [StructLayout(LayoutKind.Sequential)] struct RECT { public int left, top, right, bottom; }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct OUTPUT_DESC {
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string DeviceName;
    public RECT DesktopCoordinates; public int AttachedToDesktop; public int Rotation; public IntPtr Monitor;
  }
  // Only the methods called are typed; the others keep their place in the interface.
  [ComImport, Guid("ae02eedb-c735-4690-8d52-5a8dc20213aa"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IDXGIOutput {
    void SetPrivateData(); void SetPrivateDataInterface(); void GetPrivateData(); void GetParent();
    [PreserveSig] int GetDesc(out OUTPUT_DESC desc);
  }
  [ComImport, Guid("2411e7e1-12ac-4ccf-bd14-9798e8534dc0"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IDXGIAdapter {
    void SetPrivateData(); void SetPrivateDataInterface(); void GetPrivateData(); void GetParent();
    [PreserveSig] int EnumOutputs(uint index, out IDXGIOutput output);
  }
  [ComImport, Guid("770aae78-f26f-4dba-a829-253c83d1b387"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IDXGIFactory1 {
    void SetPrivateData(); void SetPrivateDataInterface(); void GetPrivateData(); void GetParent();
    [PreserveSig] int EnumAdapters(uint index, out IDXGIAdapter adapter);
  }
  [DllImport("dxgi.dll")] static extern int CreateDXGIFactory1(ref Guid id, out IDXGIFactory1 factory);

  // Device names of the first adapter's outputs, in ddagrab's output_idx order.
  public static string[] First() {
    List<string> names = new List<string>();
    Guid id = new Guid("770aae78-f26f-4dba-a829-253c83d1b387");
    IDXGIFactory1 factory; IDXGIAdapter adapter;
    if (CreateDXGIFactory1(ref id, out factory) != 0 || factory == null) return names.ToArray();
    try {
      if (factory.EnumAdapters(0, out adapter) != 0 || adapter == null) return names.ToArray();
      try {
        for (uint i = 0; i < 16; i++) {
          IDXGIOutput output;
          if (adapter.EnumOutputs(i, out output) != 0 || output == null) break;
          try {
            OUTPUT_DESC desc;
            names.Add(output.GetDesc(out desc) == 0 && desc.AttachedToDesktop != 0 ? desc.DeviceName : "");
          } finally { Marshal.ReleaseComObject(output); }
        }
      } finally { Marshal.ReleaseComObject(adapter); }
    } finally { Marshal.ReleaseComObject(factory); }
    return names.ToArray();
  }
}
'@
  $names = [HolodeckDesktopOutputs]::First()
  for ($i = 0; $i -lt $names.Length; $i++) { if ($names[$i]) { $dxgi[$names[$i]] = $i } }
} catch { $dxgi = @{} }

function Layout {
  $virtual = [System.Windows.Forms.SystemInformation]::VirtualScreen
  $rows = @()
  foreach ($screen in [System.Windows.Forms.Screen]::AllScreens) {
    $b = $screen.Bounds
    $index = -1
    if ($dxgi.ContainsKey($screen.DeviceName)) { $index = [int]$dxgi[$screen.DeviceName] }
    $primary = 0
    if ($screen.Primary) { $primary = 1 }
    $rows += ('[{0},{1},{2},{3},{4},{5}]' -f $b.X, $b.Y, $b.Width, $b.Height, $primary, $index)
  }
  return ('{{"v":[{0},{1},{2},{3}],"m":[{4}]}}' -f $virtual.X, $virtual.Y, $virtual.Width, $virtual.Height, ($rows -join ','))
}

# Windows UI Automation yields control metadata, never the field name or value.
# Some providers can stall. Keep this on one background worker, off the input loop.
$focusAvailable = $false
try {
  Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
  $clientAssembly = [System.Windows.Automation.AutomationElement].Assembly.Location
  $typesAssembly = [System.Windows.Automation.ControlType].Assembly.Location
  Add-Type -ReferencedAssemblies @($clientAssembly, $typesAssembly) -TypeDefinition @'
using System;
using System.Threading;
using System.Windows.Automation;
public static class HolodeckEditFocus {
  static int busy;
  public static void Probe() {
    if (Interlocked.CompareExchange(ref busy, 1, 0) != 0) {
      Console.Out.WriteLine("focus 0"); Console.Out.Flush(); return;
    }
    ThreadPool.QueueUserWorkItem(delegate {
      bool editable = false;
      try {
        Thread.Sleep(110); // Let the remote app finish handling the click.
        AutomationElement element = AutomationElement.FocusedElement;
        if (element != null && element.Current.IsEnabled && !element.Current.IsPassword
            && element.Current.ControlType == ControlType.Edit) {
          object value;
          editable = element.TryGetCurrentPattern(ValuePattern.Pattern, out value)
            && !((ValuePattern)value).Current.IsReadOnly;
        }
      } catch { } finally {
        Interlocked.Exchange(ref busy, 0);
        Console.Out.WriteLine(editable ? "focus 1" : "focus 0");
        Console.Out.Flush();
      }
    });
  }
}
'@
  $focusAvailable = $true
} catch { }

$out = [Console]::Out
$out.WriteLine('ready')
$out.Flush()
try {
  while ($true) {
    $line = [Console]::In.ReadLine()
    if ($null -eq $line) { break }
    $part = $line.Trim().Split(' ')
    $n = @(0, 0, 0)
    $ok = $true
    for ($i = 1; $i -lt $part.Length -and $i -le 3; $i++) {
      $value = 0
      if (-not [int]::TryParse($part[$i], [ref]$value)) { $ok = $false; break }
      $n[$i - 1] = $value
    }
    if (-not $ok) { continue }
    try {
      switch ($part[0]) {
        'q' { $out.WriteLine((Layout)); $out.Flush() }
        'm' { if ($part.Length -eq 3) { [HolodeckDesktopInput]::Move($n[0], $n[1]) } }
        'b' { if ($part.Length -eq 3) { [HolodeckDesktopInput]::Button($n[0], $n[1] -eq 1) } }
        'w' { if ($part.Length -eq 3) { [HolodeckDesktopInput]::Wheel($n[0], $n[1]) } }
        'k' { if ($part.Length -eq 4) { [HolodeckDesktopInput]::Key($n[0], $n[1] -eq 1, $n[2] -eq 1) } }
        'u' { if ($part.Length -eq 2) { [HolodeckDesktopInput]::Unit($n[0]) } }
        'f' {
          if ($part.Length -eq 1) {
            if ($focusAvailable) { [HolodeckEditFocus]::Probe() }
            else { $out.WriteLine('focus 0'); $out.Flush() }
          }
        }
        'r' { [HolodeckDesktopInput]::Release() }
      }
    } catch { }
  }
} finally {
  [HolodeckDesktopInput]::Release()
}
