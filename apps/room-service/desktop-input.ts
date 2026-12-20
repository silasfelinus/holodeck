// Virtual PC desktop (t-096): pointer and keyboard on this machine.
//
// On Windows the room service starts desktop-input.ps1 with the system's own
// PowerShell and talks to it in lines of whole numbers, so nothing a client
// sends is ever interpreted as text, a path or a command. The helper lives
// only while a desktop session is open. Elsewhere there is no input.
import { spawn } from 'node:child_process'
import type { ChildProcessByStdio } from 'node:child_process'
import { join } from 'node:path'
import type { Readable, Writable } from 'node:stream'
import { fileURLToPath } from 'node:url'
import type { DesktopMonitor } from './desktop-stream.ts'

export type DesktopLayout = { virtual: { x: number; y: number; width: number; height: number }; monitors: DesktopMonitor[] }
export interface DesktopInput {
  /** Monitors of this machine, primary first. Starts the helper if needed. */
  layout(): Promise<DesktopLayout>
  /** Whether pointer and keyboard can be sent right now. */
  ready(): boolean
  /** Pointer position, 0-65535 across the whole virtual desktop. */
  move(x: number, y: number): void
  button(button: 0 | 1 | 2, down: boolean): void
  wheel(dx: number, dy: number): void
  key(vk: number, extended: boolean, down: boolean): void
  text(text: string): void
  editableFocus?(): Promise<boolean>
  releaseAll(): void
  close(): void
}

/** A point of one monitor (fractions 0-1) as SendInput's 0-65535 virtual-desktop coordinates. */
export function virtualPoint(layout: DesktopLayout['virtual'], monitor: DesktopMonitor, x: number, y: number): [number, number] {
  const clamp = (value: number) => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0))
  const px = monitor.x + clamp(x) * (monitor.width - 1), py = monitor.y + clamp(y) * (monitor.height - 1)
  const scale = (value: number, origin: number, size: number) =>
    Math.min(65535, Math.max(0, Math.round((value - origin) * 65535 / Math.max(1, size - 1))))
  return [scale(px, layout.x, layout.width), scale(py, layout.y, layout.height)]
}

/** The helper's layout line: {"v":[x,y,w,h],"m":[[x,y,w,h,primary,dxgi],...]}. Primary first. */
export function parseLayout(line: string): DesktopLayout {
  const data = JSON.parse(line)
  const whole = (value: unknown, min: number, max: number) => {
    if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) throw Error('Invalid desktop layout')
    return value
  }
  if (!data || !Array.isArray(data.v) || data.v.length !== 4 || !Array.isArray(data.m) || !data.m.length || data.m.length > 8)
    throw Error('Invalid desktop layout')
  const virtual = { x: whole(data.v[0], -65536, 65536), y: whole(data.v[1], -65536, 65536), width: whole(data.v[2], 16, 65536), height: whole(data.v[3], 16, 65536) }
  const monitors: DesktopMonitor[] = data.m.map((row: unknown) => {
    if (!Array.isArray(row) || row.length !== 6) throw Error('Invalid desktop layout')
    const dxgi = whole(row[5], -1, 15)
    return { x: whole(row[0], -65536, 65536), y: whole(row[1], -65536, 65536), width: whole(row[2], 16, 16384), height: whole(row[3], 16, 16384),
      primary: whole(row[4], 0, 1) === 1, ...(dxgi >= 0 ? { dxgi } : {}) }
  })
  monitors.sort((a, b) => Number(b.primary) - Number(a.primary) || a.x - b.x || a.y - b.y)
  return { virtual, monitors }
}

type Helper = ChildProcessByStdio<Writable, Readable, Readable>

/** Windows input through the bundled PowerShell helper. */
export function windowsDesktopInput(options: { powershell?: string; script?: string; log?: (line: string) => void } = {}): DesktopInput {
  const root = process.env.SystemRoot || 'C:\\Windows'
  const powershell = options.powershell ?? join(root, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  const script = options.script ?? fileURLToPath(new URL('./desktop-input.ps1', import.meta.url))
  const log = options.log ?? (line => console.warn('Holodeck desktop: ' + line))
  let helper: Helper | undefined, live = false, starting: Promise<void> | undefined
  let focus: { finish(editable: boolean): void } | undefined
  let waiting: { resolve(line: string): void; reject(error: Error): void }[] = []
  function stop(reason?: string) {
    const old = helper
    helper = undefined; live = false; starting = undefined
    focus?.finish(false); focus = undefined
    for (const item of waiting.splice(0)) item.reject(Error('Desktop input stopped'))
    if (old) { old.removeAllListeners(); old.stdin.on('error', () => {}); try { old.stdin.end() } catch { /* closed */ } ; setTimeout(() => old.kill('SIGKILL'), 500).unref() }
    if (reason) log('input helper stopped: ' + reason)
  }
  function start(): Promise<void> {
    if (live) return Promise.resolve()
    return starting ??= new Promise<void>((resolve, reject) => {
      const child = helper = spawn(powershell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script],
        { stdio: ['pipe', 'pipe', 'pipe'], shell: false, windowsHide: true }) as Helper
      let buffered = '', report = ''
      const timer = setTimeout(() => { if (!live) { stop('did not start in time'); reject(Error('Desktop input unavailable')) } }, 20_000)
      child.stdout.setEncoding('utf8')
      child.stdout.on('data', (text: string) => {
        buffered += text
        if (buffered.length > 65536) { stop('unexpected output'); return }
        for (let end = buffered.indexOf('\n'); end >= 0; end = buffered.indexOf('\n')) {
          const line = buffered.slice(0, end).trim()
          buffered = buffered.slice(end + 1)
          if (!live) { if (line === 'ready') { live = true; clearTimeout(timer); resolve() } }
          else if (line === 'focus 0' || line === 'focus 1') {
            focus?.finish(line === 'focus 1'); focus = undefined
          } else waiting.shift()?.resolve(line)
        }
      })
      child.stderr.on('data', (data: Buffer) => { report = (report + data.toString('utf8')).slice(-400) })
      child.stdin.on('error', () => { /* 'close' follows */ })
      child.on('error', () => { clearTimeout(timer); if (helper === child) stop('could not start PowerShell'); reject(Error('Desktop input unavailable')) })
      child.on('close', () => {
        clearTimeout(timer)
        if (helper !== child) return
        stop(report.trim().split(/\r?\n/)[0]?.slice(0, 200) || 'exited')
        reject(Error('Desktop input unavailable'))
      })
    })
  }
  function send(line: string, droppable = false) {
    if (!live || !helper) return
    // Pointer moves are latest-value traffic; never queue them behind a slow helper.
    if (droppable && helper.stdin.writableLength > 16 * 1024) return
    if (helper.stdin.writableLength > 1024 * 1024) { stop('not reading input'); return }
    helper.stdin.write(line + '\n')
  }
  const whole = (value: number, min: number, max: number) => Number.isInteger(value) && value >= min && value <= max
  return {
    async layout() {
      await start()
      const line = await new Promise<string>((resolve, reject) => {
        const item = { resolve, reject }
        waiting.push(item)
        setTimeout(() => { const at = waiting.indexOf(item); if (at >= 0) { waiting.splice(at, 1); reject(Error('Desktop layout unavailable')) } }, 5000).unref()
        send('q')
      })
      return parseLayout(line)
    },
    ready: () => live,
    move(x, y) { if (whole(x, 0, 65535) && whole(y, 0, 65535)) send('m ' + x + ' ' + y, true) },
    button(button, down) { if (whole(button, 0, 2)) send('b ' + button + ' ' + (down ? 1 : 0)) },
    wheel(dx, dy) { if (whole(dx, -10, 10) && whole(dy, -10, 10)) send('w ' + dx + ' ' + dy) },
    key(vk, extended, down) { if (whole(vk, 1, 254)) send('k ' + vk + ' ' + (extended ? 1 : 0) + ' ' + (down ? 1 : 0)) },
    text(text) { for (let i = 0; i < text.length && i < 64; i++) send('u ' + text.charCodeAt(i)) },
    editableFocus() {
      if (!live || focus) return Promise.resolve(false)
      return new Promise<boolean>(resolve => {
        // Keep the slot occupied until its reply arrives; never match a late reply
        // to a newer click. A stalled UIA provider cannot block ordinary input.
        const timer = setTimeout(() => resolve(false), 700)
        focus = { finish(editable) { clearTimeout(timer); resolve(editable) } }
        send('f')
      })
    },
    releaseAll() { send('r') },
    close() { stop() },
  }
}

/** A fixed layout and no input: the synthetic test capture, and hosts that are not Windows. */
export function fixedDesktopInput(monitors: DesktopMonitor[] = [{ x: 0, y: 0, width: 1280, height: 720, primary: true }]): DesktopInput {
  const right = Math.max(...monitors.map(m => m.x + m.width)), bottom = Math.max(...monitors.map(m => m.y + m.height))
  const x = Math.min(...monitors.map(m => m.x)), y = Math.min(...monitors.map(m => m.y))
  return {
    async layout() { return { virtual: { x, y, width: right - x, height: bottom - y }, monitors } },
    ready: () => false, move() {}, button() {}, wheel() {}, key() {}, text() {}, releaseAll() {}, close() {},
  }
}
