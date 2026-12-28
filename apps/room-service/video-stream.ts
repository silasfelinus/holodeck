// Full-length compatibility playback for films the headset browser cannot
// decode (most MKV, HEVC/10-bit, AC3/DTS audio). FFmpeg reads the source only
// through a one-use loopback URL backed by the catalog's verified range reads,
// so every byte is still authorized and checked like direct playback. Output
// is fragmented MP4 (H.264 + AAC stereo) for browsers with H.264, such as
// Chrome and the Quest browser, or live WebM (VP8 + Opus) for browsers
// without it, streamed to the browser; seeking starts a new stream at the
// requested time.
//
// Never accepts a path, URL, codec, filter or option from a client.
import { spawn } from 'node:child_process'
import type { ChildProcessByStdio } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import type { Server } from 'node:http'
import { isAbsolute } from 'node:path'
import type { Readable } from 'node:stream'
import { MAX_MEDIA_CHUNK } from '../../packages/media-catalog/delivery.ts'

export const STREAM_SOURCE_MIMES = new Set(['video/x-matroska', 'video/mp4', 'video/quicktime', 'video/webm'])
export const MAX_STREAM_SECONDS = 24 * 60 * 60
/** Verified read of `start..end` (inclusive, at most one media chunk) of the source file. */
export type SourceReader = (start: number, end: number) => Promise<Buffer>
export type StreamFormat = 'mp4' | 'webm'
export const STREAM_MIME: Record<StreamFormat, string> = { mp4: 'video/mp4', webm: 'video/webm' }
// copyVideo: H.264 8-bit 4:2:0, copied into MP4. vpx: VP8/VP9, copied into WebM.
export type SourceProbe = { duration: number; copyVideo: boolean; vpx?: boolean }
export type StreamConverter = {
  probe(size: number, read: SourceReader, signal: AbortSignal): Promise<SourceProbe>
  stream(size: number, read: SourceReader, start: number, probe: SourceProbe, signal: AbortSignal, format?: StreamFormat): Promise<Readable>
}

/** One loopback HTTP endpoint for one FFmpeg process; closed with it. */
export async function openVerifiedMovieSource(size: number, read: SourceReader, signal: AbortSignal) {
  const token = randomBytes(24).toString('hex')
  let active = 0
  const server: Server = createServer((req, res) => {
    if (req.url !== '/' + token || (req.method !== 'GET' && req.method !== 'HEAD') || active >= 2 || signal.aborted) {
      res.writeHead(404).end(); return
    }
    const m = /^bytes=(\d{1,16})-(\d{0,16})$/.exec(req.headers.range ?? 'bytes=0-')
    const start = m ? Number(m[1]) : NaN
    const end = m && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1
    if (!Number.isSafeInteger(start) || start >= size || end < start) {
      res.writeHead(416, { 'Content-Range': 'bytes */' + size }).end(); return
    }
    res.writeHead(206, { 'Content-Type': 'application/octet-stream', 'Accept-Ranges': 'bytes',
      'Content-Length': String(end - start + 1), 'Content-Range': 'bytes ' + start + '-' + end + '/' + size })
    if (req.method === 'HEAD') { res.end(); return }
    active++
    void (async () => {
      try {
        for (let at = start; at <= end && !res.destroyed && !signal.aborted;) {
          const last = Math.min(at + MAX_MEDIA_CHUNK - 1, end)
          const data = await read(at, last)
          if (data.length !== last - at + 1) throw Error('short read')
          await new Promise<void>((resolve, reject) => res.write(data, error => error ? reject(error) : resolve()))
          at = last + 1
        }
        res.end()
      } catch { res.destroy() }
      finally { active-- }
    })()
  })
  server.headersTimeout = 10_000
  await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve) })
  const address = server.address()
  if (!address || typeof address !== 'object') { server.close(); throw Error('Loopback unavailable') }
  const close = () => {
    signal.removeEventListener('abort', close)
    server.closeAllConnections(); server.close()
  }
  if (signal.aborted) { close(); throw Error('Loopback unavailable') }
  signal.addEventListener('abort', close, { once: true })
  return { url: 'http://127.0.0.1:' + address.port + '/' + token, close }
}

const common = ['-nostdin', '-hide_banner', '-nostats', '-protocol_whitelist', 'http,tcp',
  '-max_alloc', '268435456', '-reconnect', '0', '-seekable', '1']

/** Parse FFmpeg's own input report: the container duration and the first video codec. */
export function parseProbe(report: string): SourceProbe | undefined {
  const time = /Duration: (\d{1,2}):(\d{2}):(\d{2}(?:\.\d+)?)/.exec(report)
  const duration = time ? Number(time[1]) * 3600 + Number(time[2]) * 60 + Number(time[3]) : NaN
  if (!Number.isFinite(duration) || duration <= 0 || duration > MAX_STREAM_SECONDS) return undefined
  const video = /Stream #0:\d+(?:\[[^\]]*\])?(?:\([^)]*\))?: Video: ([^\n]*)/.exec(report)?.[1] ?? ''
  if (!video) return undefined
  // H.264 8-bit 4:2:0 already plays everywhere: copy it and only convert audio.
  const copyVideo = /^h264\b/.test(video) && /\byuv420p\b/.test(video)
  return { duration, copyVideo, vpx: /^vp[89]\b/.test(video) }
}

export function localStreamConverter(binary: string, limits = { concurrent: 2 }): StreamConverter {
  if (!isAbsolute(binary)) throw Error('Configure an absolute local FFmpeg executable')
  let running = 0
  const run = (args: string[]) => spawn(binary, args, { stdio: ['ignore', 'pipe', 'pipe'], shell: false, windowsHide: true }) as
    ChildProcessByStdio<null, Readable, Readable>
  return {
    async probe(size, read, signal) {
      const source = await openVerifiedMovieSource(size, read, signal)
      try {
        const child = run([...common, '-loglevel', 'info', '-i', source.url])
        const kill = () => child.kill('SIGKILL')
        signal.addEventListener('abort', kill, { once: true })
        const timer = setTimeout(kill, 20_000)
        let report = ''
        child.stdout.resume()
        child.stderr.on('data', (data: Buffer) => { if (report.length < 65536) report += data.toString('utf8') })
        await new Promise<void>(resolve => child.on('close', () => resolve()))
        clearTimeout(timer); signal.removeEventListener('abort', kill)
        const probe = parseProbe(report)
        if (!probe || signal.aborted) throw Error('Video conversion unavailable')
        return probe
      } finally { source.close() }
    },
    async stream(size, read, start, probe, signal, format = 'mp4') {
      if (running >= limits.concurrent) throw Error('busy')
      if (!Number.isFinite(start) || start < 0 || start >= probe.duration) throw Error('Invalid start')
      const source = await openVerifiedMovieSource(size, read, signal)
      running++
      // Two encoder threads so FFmpeg shares Ferngrotto's CPU with the room
      // service and ComfyUI; 720p is above the in-room 1024x576 screen.
      const scale = ['-vf', "scale=w='min(1280,iw)':h='min(720,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2", '-pix_fmt', 'yuv420p']
      const video = format === 'webm'
        ? probe.vpx ? ['-c:v', 'copy'] : [...scale, '-c:v', 'libvpx', '-deadline', 'realtime', '-cpu-used', '8',
          '-b:v', '2M', '-maxrate', '3M', '-bufsize', '6M', '-g', '48', '-threads', '2']
        : probe.copyVideo ? ['-c:v', 'copy'] : [...scale, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22',
          '-maxrate', '4M', '-bufsize', '8M', '-g', '48', '-threads', '2']
      const container = format === 'webm'
        ? ['-c:a', 'libopus', '-ac', '2', '-ar', '48000', '-b:a', '128k', '-live', '1', '-f', 'webm', 'pipe:1']
        : ['-c:a', 'aac', '-ac', '2', '-ar', '48000', '-b:a', '160k',
          '-movflags', 'frag_keyframe+empty_moov+default_base_moof', '-frag_duration', '2000000', '-f', 'mp4', 'pipe:1']
      const child = run([...common, '-loglevel', 'error', '-ss', String(Math.floor(start * 1000) / 1000), '-i', source.url,
        '-map', '0:v:0', '-map', '0:a:0?', '-sn', '-dn', '-map_metadata', '-1', '-map_chapters', '-1',
        ...video, ...container])
      let ended = false
      const stop = () => { if (!ended) { ended = true; running--; source.close() } ; child.kill('SIGKILL') }
      signal.addEventListener('abort', stop, { once: true })
      child.on('close', () => { if (!ended) { ended = true; running--; source.close() } })
      // Drain diagnostics without keeping or returning them.
      child.stderr.resume()
      return child.stdout
    },
  }
}
