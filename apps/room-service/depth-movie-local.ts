import { spawn } from 'node:child_process'
import { statSync } from 'node:fs'
import { basename, dirname, isAbsolute } from 'node:path'
import { MAX_STREAM_SECONDS, openVerifiedMovieSource, type SourceReader } from './video-stream.ts'

const WIDTH = 640, HEIGHT = 360, FPS = 24, FRAMES = 48
const PIXELS = WIDTH * HEIGHT * 3
export const MAX_DEPTH_MOVIE_RESULT = 3 * 1024 * 1024
const FORMATS: Readonly<Record<string, string>> = {
  'video/mp4': 'mov', 'video/quicktime': 'mov',
  'video/webm': 'matroska', 'video/x-matroska': 'matroska',
}
export const isDepthMovieMime = (mime: string) => Object.hasOwn(FORMATS, mime)
export type DepthMovieConverter = (source: { size: number; mime: string; start: number; read: SourceReader }, signal: AbortSignal) => Promise<Buffer>
type Config = { ffmpeg: string; python: string; script: string; conductorLease: string; lease: string; quarantine: string }

export function validDepthMovie(data: Buffer) {
  return Buffer.isBuffer(data) && data.length >= 20 && data.length <= MAX_DEPTH_MOVIE_RESULT &&
    data.readUInt32BE(0) >= 16 && data.readUInt32BE(0) <= data.length && data.toString('ascii', 4, 8) === 'ftyp'
}

function run(binary: string, args: string[], input: Buffer | undefined, bound: number, signal: AbortSignal, busyCode?: number) {
  if (signal.aborted) return Promise.reject(Error('unavailable'))
  return new Promise<Buffer>((resolve, reject) => {
    const child = spawn(binary, args, {
      stdio: [input ? 'pipe' : 'ignore', 'pipe', 'ignore'], shell: false,
      windowsHide: true, signal, killSignal: 'SIGKILL',
    })
    let size = 0, failed = false
    const chunks: Buffer[] = []
    const stop = () => { failed = true; child.kill('SIGKILL') }
    child.on('error', () => { failed = true })
    child.stdin?.on('error', stop)
    child.stdout?.on('data', (part: Buffer) => {
      if (failed) return
      size += part.length
      if (size > bound) { stop(); return }
      chunks.push(part)
    })
    child.on('close', code => {
      if (!signal.aborted && busyCode !== undefined && code === busyCode) reject(Error('busy'))
      else if (failed || code !== 0 || signal.aborted || !size) reject(Error('unavailable'))
      else resolve(Buffer.concat(chunks, size))
    })
    if (input) child.stdin!.end(input)
  })
}

/** The helper owns the canonical shared GPU lease. The browser keeps original audio/captions. */
export function localDepthMovie(config: Config): DepthMovieConverter | undefined {
  const { ffmpeg, python, script, conductorLease, lease, quarantine } = config
  if (![ffmpeg, python, script, conductorLease, lease, quarantine].every(isAbsolute) ||
      basename(conductorLease) !== 'gpu_lease.py' || lease === quarantine) return
  try {
    if (![ffmpeg, python, script, conductorLease, lease].every(p => statSync(p).isFile()) ||
        !statSync(dirname(quarantine)).isDirectory()) return
  } catch { return }
  return async ({ size, mime, start, read }, requestSignal) => {
    if (!isDepthMovieMime(mime) || !Number.isSafeInteger(size) || size <= 0 ||
        !Number.isFinite(start) || start < 0 || start >= MAX_STREAM_SECONDS || requestSignal.aborted) throw Error('unavailable')
    const signal = AbortSignal.any([requestSignal, AbortSignal.timeout(35_000)])
    const source = await openVerifiedMovieSource(size, read, signal)
    let flat: Buffer
    try {
      const demuxer = FORMATS[mime]!
      flat = await run(ffmpeg, ['-nostdin', '-hide_banner', '-loglevel', 'error',
        '-protocol_whitelist', 'http,tcp', '-max_alloc', '134217728', '-threads', '2',
        '-ss', start.toFixed(3), '-f', demuxer, ...(demuxer === 'mov' ? ['-enable_drefs', '0'] : []),
        '-i', source.url, '-map', '0:v:0', '-an', '-sn', '-dn', '-filter_threads', '1',
        '-vf', 'scale=640:360:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=640:360:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=24',
        '-frames:v', String(FRAMES), '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'pipe:1'],
      undefined, PIXELS * FRAMES, signal)
    } finally { source.close() }
    const frames = flat.length / PIXELS
    if (!Number.isInteger(frames) || frames < 1 || frames > FRAMES) throw Error('unavailable')
    const stereo = await run(python, ['-BI', script, String(WIDTH), String(HEIGHT), String(FPS),
      String(frames), conductorLease, lease, quarantine], flat, flat.length * 2, signal, 75)
    if (stereo.length !== flat.length * 2) throw Error('unavailable')
    const result = await run(ffmpeg, ['-nostdin', '-hide_banner', '-loglevel', 'error',
      '-protocol_whitelist', 'pipe', '-f', 'rawvideo', '-pix_fmt', 'rgb24',
      '-video_size', '1280x360', '-framerate', String(FPS), '-i', 'pipe:0',
      '-frames:v', String(frames), '-map_metadata', '-1', '-an', '-sn', '-dn',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-threads', '2', '-pix_fmt', 'yuv420p', '-crf', '23',
      '-movflags', 'frag_keyframe+empty_moov+default_base_moof', '-f', 'mp4', 'pipe:1'],
    stereo, MAX_DEPTH_MOVIE_RESULT, signal)
    if (!validDepthMovie(result)) throw Error('unavailable')
    return result
  }
}
