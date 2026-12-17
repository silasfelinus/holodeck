// Bounded, local short-video compatibility conversion. Never accept a path,
// URL, command, filter, or encoder option from a client.
import { spawn } from 'node:child_process'
import { isAbsolute } from 'node:path'
export const MAX_VIDEO_FALLBACK_SOURCE = 32 * 1024 * 1024
export const MAX_VIDEO_FALLBACK_OUTPUT = 16 * 1024 * 1024
export const MAX_VIDEO_FALLBACK_SECONDS = 30
export type VideoConverter = (source: Buffer, mime: string, signal: AbortSignal) => Promise<Buffer>
const formats: Record<string, string> = {
  'video/mp4': 'mov', 'video/quicktime': 'mov',
  'video/webm': 'matroska', 'video/x-matroska': 'matroska',
}
export function localVideoConverter(binary: string): VideoConverter {
  if (!isAbsolute(binary)) throw Error('Configure an absolute local FFmpeg executable')
  return async (source, mime, signal) => {
    if (!Object.hasOwn(formats, mime) || !source.length ||
        source.length > MAX_VIDEO_FALLBACK_SOURCE || signal.aborted) throw Error('Video fallback unavailable')
    return await new Promise<Buffer>((resolve, reject) => {
      // Output is a short, seekable-by-range fragmented MP4; do not silently
      // return a partial movie. One extra second lets us detect oversize duration.
      const child = spawn(binary, [
        '-nostdin', '-hide_banner', '-loglevel', 'error', '-nostats', '-progress', 'pipe:2',
        '-protocol_whitelist', 'pipe', '-max_alloc', '67108864', '-threads', '1',
        '-max_pixels', '16777216', '-f', formats[mime]!, '-i', 'pipe:0',
        '-map', '0:v:0', '-map', '0:a:0?', '-sn', '-dn', '-map_metadata', '-1', '-map_chapters', '-1',
        '-filter_threads', '1', '-vf', "scale=w='min(1280,iw)':h='min(720,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,fps=24",
        '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-profile:v', 'baseline', '-preset', 'veryfast',
        '-threads', '1', '-b:v', '1500k', '-maxrate', '1800k', '-bufsize', '3600k', '-g', '48',
        '-c:a', 'aac', '-ac', '2', '-ar', '44100', '-b:a', '96k',
        '-t', String(MAX_VIDEO_FALLBACK_SECONDS + 1),
        '-movflags', 'frag_keyframe+empty_moov+default_base_moof', '-f', 'mp4', 'pipe:1',
      ], { stdio: ['pipe', 'pipe', 'pipe'], shell: false, windowsHide: true, signal, killSignal: 'SIGKILL' })
      const chunks: Buffer[] = []
      let size = 0, failed = false, progress = '', end = false, duration = 0, stderrBytes = 0
      const fail = () => { failed = true; child.kill('SIGKILL') }
      const timer = setTimeout(fail, 20000)
      child.stdout.on('data', (data: Buffer) => {
        if (failed) return
        size += data.length
        if (size > MAX_VIDEO_FALLBACK_OUTPUT) { fail(); return }
        chunks.push(data)
      })
      // Consume fixed-key progress only, never return FFmpeg diagnostic text.
      child.stderr.on('data', (data: Buffer) => {
        if (failed) return
        stderrBytes += data.length
        if (stderrBytes > 65536) { fail(); return }
        progress += data.toString('utf8')
        const lines = progress.split('\n')
        progress = lines.pop() ?? ''
        for (const line of lines) {
          const time = /^out_time_us=(\d+)\r?$/.exec(line)
          if (time) {
            duration = Math.max(duration, Number(time[1]))
            if (duration > MAX_VIDEO_FALLBACK_SECONDS * 1000000) { fail(); return }
          }
          if (line.trim() === 'progress=end') end = true
        }
      })
      child.stdin.on('error', fail)
      child.on('error', () => { failed = true })
      child.on('close', code => {
        clearTimeout(timer)
        if (failed || signal.aborted || code !== 0 || !size || !end || duration <= 0)
          reject(Error('Video fallback unavailable'))
        else resolve(Buffer.concat(chunks, size))
      })
      child.stdin.end(source)
    })
  }
}
