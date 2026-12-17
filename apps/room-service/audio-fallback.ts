// Operator-enabled, bounded, one-shot personal audio conversion.
// No filesystem paths from clients, no network protocols, no external queue.
import { spawn } from 'node:child_process'
import { isAbsolute } from 'node:path'
export const MAX_FALLBACK_SOURCE = 32 * 1024 * 1024
export const MAX_FALLBACK_OUTPUT = 16 * 1024 * 1024
export type AudioConverter = (source: Buffer, mime: string, signal: AbortSignal) => Promise<Buffer>
const formats: Record<string, string> = {
  'audio/wav': 'wav', 'audio/flac': 'flac', 'audio/ogg': 'ogg',
  'audio/mpeg': 'mp3', 'audio/aac': 'aac', 'audio/mp4': 'mov',
}
export function localAudioConverter(binary: string): AudioConverter {
  if (!isAbsolute(binary)) throw Error('Configure an absolute local FFmpeg executable')
  return async (source, mime, signal) => {
    if (!Object.hasOwn(formats, mime) || !source.length || source.length > MAX_FALLBACK_SOURCE || signal.aborted)
      throw Error('Audio fallback unavailable')
    return await new Promise<Buffer>((resolve, reject) => {
      const child = spawn(binary, ['-nostdin', '-hide_banner', '-loglevel', 'error',
        '-protocol_whitelist', 'pipe', '-threads', '1', '-f', formats[mime]!, '-i', 'pipe:0',
        '-map', '0:a:0', '-vn', '-sn', '-dn', '-map_metadata', '-1', '-map_chapters', '-1',
        '-ac', '2', '-ar', '44100', '-threads', '1', '-c:a', 'libmp3lame', '-b:a', '128k', '-f', 'mp3', 'pipe:1'],
        { stdio: ['pipe', 'pipe', 'ignore'], shell: false, windowsHide: true, signal, killSignal: 'SIGKILL' })
      const chunks: Buffer[] = []; let size = 0, failed = false
      const fail = () => { failed = true; child.kill('SIGKILL') }
      child.stdout.on('data', (data: Buffer) => {
        if (failed) return
        size += data.length
        if (size > MAX_FALLBACK_OUTPUT) { fail(); return }
        chunks.push(data)
      })
      child.stdin.on('error', fail)
      child.on('error', () => { failed = true })
      child.on('close', code => {
        if (failed || signal.aborted || code !== 0 || !size) reject(Error('Audio fallback unavailable'))
        else resolve(Buffer.concat(chunks, size))
      })
      child.stdin.end(source)
    })
  }
}
