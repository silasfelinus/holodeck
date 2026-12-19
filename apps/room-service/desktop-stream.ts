// Virtual PC desktop (t-096): capture one monitor of this machine with the
// operator's own FFmpeg and hand out encoded pictures one at a time.
//
// Windows: Desktop Duplication (ddagrab) into NVENC when the monitor's DXGI
// output is known, falling back to GDI capture and to software x264, in that
// order, until one produces a picture. Output is H.264 in FLV, whose tags
// give exact picture boundaries, key frames and the decoder configuration
// with no extra frame of delay. "test" is a synthetic pattern for tests and
// local development; "vp8" (IVF) exists for browsers without H.264.
//
// Every FFmpeg argument is built here from numbers this service owns. No
// path, filter, codec or option ever comes from a client.
import { spawn } from 'node:child_process'
import type { ChildProcessByStdio } from 'node:child_process'
import { isAbsolute } from 'node:path'
import type { Readable } from 'node:stream'

export type DesktopMonitor = { x: number; y: number; width: number; height: number; primary: boolean; dxgi?: number }
export type DesktopStreamConfig = { codec: string; description?: Buffer }
export type DesktopUnit = { key: boolean; timestamp: number; data: Buffer }
export type DesktopSourceEvents = {
  config(config: DesktopStreamConfig): void
  unit(unit: DesktopUnit): void
  /** Capture is over. `failed` means it stopped by itself and will not come back. */
  ended(failed: boolean): void
}
export interface DesktopSource {
  start(monitor: DesktopMonitor, events: DesktopSourceEvents): { stop(): void }
}

const MAX_UNIT = 8 * 1024 * 1024

/** FLV tags from a byte stream: the AVC configuration, then one picture per video tag. */
export class FlvDemuxer {
  private pending: Buffer[] = []
  private size = 0
  private header = false
  failed = false
  private readonly events: Pick<DesktopSourceEvents, 'config' | 'unit'>
  constructor(events: Pick<DesktopSourceEvents, 'config' | 'unit'>) { this.events = events }
  push(chunk: Buffer) {
    if (this.failed) return
    this.pending.push(chunk); this.size += chunk.length
    let data = this.pending.length === 1 ? this.pending[0]! : Buffer.concat(this.pending, this.size)
    let at = 0
    try {
      if (!this.header) {
        if (data.length < 13) return this.keep(data, 0)
        if (data.toString('latin1', 0, 3) !== 'FLV' || data.readUInt32BE(5) !== 9) throw Error('not FLV')
        at = 13; this.header = true
      }
      for (;;) {
        if (data.length - at < 11) break
        const kind = data[at]! & 0x1f, length = data.readUIntBE(at + 1, 3)
        if (length > MAX_UNIT) throw Error('oversized tag')
        if (data.length - at < 11 + length + 4) break
        const timestamp = (data.readUIntBE(at + 4, 3) | (data[at + 7]! << 24)) >>> 0
        const body = data.subarray(at + 11, at + 11 + length)
        at += 11 + length + 4
        if (kind !== 9 || length < 5) continue
        if ((body[0]! & 0x0f) !== 7) throw Error('not H.264')
        const key = body[0]! >> 4 === 1, packet = body[1]!
        if (packet === 0) {
          const avcc = Buffer.from(body.subarray(5))
          if (avcc.length < 7 || avcc[0] !== 1) throw Error('bad configuration')
          this.events.config({ codec: 'avc1.' + avcc.toString('hex', 1, 4), description: avcc })
        } else if (packet === 1 && length > 5) this.events.unit({ key, timestamp, data: Buffer.from(body.subarray(5)) })
      }
    } catch { this.failed = true; this.pending = []; this.size = 0; return }
    this.keep(data, at)
  }
  private keep(data: Buffer, at: number) {
    const rest = data.subarray(at)
    this.pending = rest.length ? [rest] : []; this.size = rest.length
  }
}

/** IVF frames (VP8) from a byte stream. */
export class IvfDemuxer {
  private pending: Buffer = Buffer.alloc(0)
  private scale = 0
  failed = false
  private readonly events: Pick<DesktopSourceEvents, 'config' | 'unit'>
  constructor(events: Pick<DesktopSourceEvents, 'config' | 'unit'>) { this.events = events }
  push(chunk: Buffer) {
    if (this.failed) return
    let data = this.pending.length ? Buffer.concat([this.pending, chunk]) : chunk
    let at = 0
    try {
      if (!this.scale) {
        if (data.length < 32) { this.pending = data; return }
        if (data.toString('latin1', 0, 4) !== 'DKIF' || data.toString('latin1', 8, 12) !== 'VP80') throw Error('not VP8 IVF')
        const rate = data.readUInt32LE(16), step = data.readUInt32LE(20)
        if (!rate || !step) throw Error('bad time base')
        this.scale = 1000 * step / rate
        at = data.readUInt16LE(6)
        if (at < 32) throw Error('bad header')
        this.events.config({ codec: 'vp8' })
      }
      for (;;) {
        if (data.length - at < 12) break
        const length = data.readUInt32LE(at)
        if (!length || length > MAX_UNIT) throw Error('bad frame')
        if (data.length - at < 12 + length) break
        const pts = Number(data.readBigUInt64LE(at + 4))
        const frame = Buffer.from(data.subarray(at + 12, at + 12 + length))
        at += 12 + length
        // VP8 frame tag: bit 0 clear means a key frame.
        this.events.unit({ key: (frame[0]! & 1) === 0, timestamp: Math.round(pts * this.scale) >>> 0, data: frame })
      }
    } catch { this.failed = true; this.pending = Buffer.alloc(0); return }
    this.pending = data.subarray(at)
  }
}

export type DesktopCapture = 'ddagrab' | 'gdigrab' | 'test'
export type DesktopEncoder = 'nvenc' | 'x264' | 'vp8'
export type DesktopQuality = { fps: number; height: number; kbps: number }
export const DESKTOP_QUALITY: DesktopQuality = { fps: 30, height: 1080, kbps: 6000 }

export function desktopQuality(env: Record<string, string | undefined>): DesktopQuality {
  const pick = (name: string, fallback: number, min: number, max: number) => {
    const raw = env[name]
    if (raw === undefined || raw === '') return fallback
    const value = Number(raw)
    if (!Number.isInteger(value) || value < min || value > max) throw Error(name + ' must be a whole number from ' + min + ' to ' + max)
    return value
  }
  return { fps: pick('HOLODECK_DESKTOP_FPS', DESKTOP_QUALITY.fps, 5, 60), height: pick('HOLODECK_DESKTOP_HEIGHT', DESKTOP_QUALITY.height, 360, 2160),
    kbps: pick('HOLODECK_DESKTOP_KBPS', DESKTOP_QUALITY.kbps, 500, 40000) }
}

/** FFmpeg arguments for one capture and encoder pair. */
export function desktopArgs(capture: DesktopCapture, encoder: DesktopEncoder, monitor: DesktopMonitor, quality: DesktopQuality): string[] {
  const { fps, height, kbps } = quality
  for (const value of [monitor.x, monitor.y, monitor.width, monitor.height, fps, height, kbps])
    if (!Number.isSafeInteger(value)) throw Error('Invalid desktop capture settings')
  if (monitor.width < 16 || monitor.height < 16 || (capture === 'ddagrab' && (!Number.isSafeInteger(monitor.dxgi) || monitor.dxgi! < 0 || monitor.dxgi! > 15)))
    throw Error('Invalid desktop monitor')
  const scaled = monitor.height > height
  // Even dimensions, never larger than the monitor.
  const scale = "scale=w=-2:h='2*trunc(min(" + height + ",ih)/2)':flags=bilinear"
  const args = ['-nostdin', '-hide_banner', '-loglevel', 'warning', '-nostats', '-fflags', 'nobuffer']
  let filter: string[]
  if (capture === 'ddagrab') {
    // GPU frames go straight to NVENC; anything else needs them in memory.
    const direct = encoder === 'nvenc' && !scaled
    args.push('-f', 'lavfi', '-i', 'ddagrab=output_idx=' + monitor.dxgi + ':framerate=' + fps + ':draw_mouse=1' + (direct ? '' : ',hwdownload,format=bgra'))
    filter = direct ? [] : ['-vf', scale + ',format=yuv420p']
  } else if (capture === 'gdigrab') {
    args.push('-f', 'gdigrab', '-framerate', String(fps), '-draw_mouse', '1', '-offset_x', String(monitor.x), '-offset_y', String(monitor.y),
      '-video_size', monitor.width + 'x' + monitor.height, '-i', 'desktop')
    filter = ['-vf', scale + ',format=yuv420p']
  } else {
    args.push('-re', '-f', 'lavfi', '-i', 'testsrc2=size=' + monitor.width + 'x' + monitor.height + ':rate=' + fps)
    filter = ['-vf', scale + ',format=yuv420p']
  }
  const rate = ['-b:v', kbps + 'k', '-maxrate', kbps + 'k', '-bufsize', Math.round(kbps / 2) + 'k', '-g', String(fps)]
  const video = encoder === 'nvenc'
    ? ['-c:v', 'h264_nvenc', '-preset', 'p2', '-tune', 'ull', '-rc', 'cbr', '-zerolatency', '1', '-delay', '0', '-bf', '0', ...rate]
    : encoder === 'x264'
      ? ['-c:v', 'libx264', '-preset', 'ultrafast', '-tune', 'zerolatency', '-threads', '4', '-x264-params', 'scenecut=0', ...rate]
      : ['-c:v', 'libvpx', '-deadline', 'realtime', '-cpu-used', '8', '-lag-in-frames', '0', '-error-resilient', '1', '-threads', '4', ...rate]
  return [...args, '-an', '-sn', '-dn', ...filter, ...video, '-flush_packets', '1', '-f', encoder === 'vp8' ? 'ivf' : 'flv', 'pipe:1']
}

export type DesktopAttempt = readonly [DesktopCapture, DesktopEncoder]
/** What to try, best first. `platform` is process.platform; `mode` is the operator's HOLODECK_DESKTOP_CAPTURE. */
export function desktopAttempts(platform: string, mode: string, monitor: DesktopMonitor): DesktopAttempt[] {
  if (mode === 'test') return [['test', 'x264']]
  if (mode === 'test-vp8') return [['test', 'vp8']]
  if (platform !== 'win32') return []
  const gdi: DesktopAttempt[] = [['gdigrab', 'nvenc'], ['gdigrab', 'x264']]
  if (mode === 'gdigrab') return gdi
  const dda: DesktopAttempt[] = monitor.dxgi === undefined ? [] : [['ddagrab', 'nvenc'], ['ddagrab', 'x264']]
  if (mode === 'ddagrab') return dda
  if (mode !== 'auto') throw Error('HOLODECK_DESKTOP_CAPTURE must be auto, ddagrab, gdigrab or test')
  return [...dda, ...gdi]
}

type Options = { mode?: string; quality?: DesktopQuality; platform?: string; log?: (line: string) => void; firstPictureMs?: number; restartMs?: number }

/** Capture with a local FFmpeg. One stream at a time is the caller's job. */
export function ffmpegDesktopSource(binary: string, options: Options = {}): DesktopSource {
  if (!isAbsolute(binary)) throw Error('Configure an absolute local FFmpeg executable')
  const mode = options.mode ?? 'auto', quality = options.quality ?? DESKTOP_QUALITY
  const platform = options.platform ?? process.platform
  const log = options.log ?? (line => console.warn('Holodeck desktop: ' + line))
  // The pair that last produced a picture for each monitor, tried first next time.
  const proven = new Map<string, DesktopAttempt>()
  return {
    start(monitor, events) {
      const id = [monitor.x, monitor.y, monitor.width, monitor.height, monitor.dxgi ?? ''].join(',')
      let attempts: DesktopAttempt[]
      try { attempts = desktopAttempts(platform, mode, monitor) } catch { attempts = [] }
      const known = proven.get(id)
      if (known) attempts = [known, ...attempts.filter(pair => pair !== known && (pair[0] !== known[0] || pair[1] !== known[1]))]
      let stopped = false, child: ChildProcessByStdio<null, Readable, Readable> | undefined
      let timer: NodeJS.Timeout | undefined, index = 0, quick = 0
      const finish = (failed: boolean) => { if (stopped) return; stopped = true; clearTimeout(timer); events.ended(failed) }
      const run = () => {
        if (stopped) return
        const pair = attempts[index]
        if (!pair) { finish(true); return }
        let args: string[]
        try { args = desktopArgs(pair[0], pair[1], monitor, quality) } catch { index++; run(); return }
        const began = Date.now()
        let pictures = 0, report = ''
        const demux = pair[1] === 'vp8'
          ? new IvfDemuxer({ config: c => { if (!stopped) events.config(c) }, unit })
          : new FlvDemuxer({ config: c => { if (!stopped) events.config(c) }, unit })
        function unit(value: DesktopUnit) {
          if (stopped) return
          if (!pictures++) { clearTimeout(timer); proven.set(id, pair!) }
          events.unit(value)
        }
        const ffmpeg = child = spawn(binary, args, { stdio: ['ignore', 'pipe', 'pipe'], shell: false, windowsHide: true }) as ChildProcessByStdio<null, Readable, Readable>
        // A capture that shows nothing in time is treated like one that failed to start.
        timer = setTimeout(() => ffmpeg.kill('SIGKILL'), options.firstPictureMs ?? 10_000)
        ffmpeg.stdout.on('data', (data: Buffer) => { demux.push(data); if (demux.failed) ffmpeg.kill('SIGKILL') })
        ffmpeg.stderr.on('data', (data: Buffer) => { report = (report + data.toString('utf8')).slice(-600) })
        ffmpeg.on('error', () => { /* 'close' follows */ })
        ffmpeg.on('close', () => {
          clearTimeout(timer)
          if (stopped || child !== ffmpeg) return
          const reason = report.trim().split(/\r?\n/).at(-1)?.slice(0, 200) ?? ''
          if (!pictures) {
            log(pair.join(' + ') + ' did not start' + (reason ? ': ' + reason : ''))
            index++; run(); return
          }
          // It was working. Screen locks, elevation prompts and resolution
          // changes end a capture; come back a few times, then give up.
          quick = Date.now() - began < 30_000 ? quick + 1 : 0
          log(pair.join(' + ') + ' stopped' + (reason ? ': ' + reason : ''))
          if (quick >= 5) { finish(true); return }
          timer = setTimeout(run, options.restartMs ?? 1500)
        })
      }
      if (!attempts.length) queueMicrotask(() => finish(true))
      else run()
      return { stop() { if (stopped) return; stopped = true; clearTimeout(timer); child?.kill('SIGKILL') } }
    },
  }
}
