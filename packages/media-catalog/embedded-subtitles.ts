// Embedded text subtitles inside an authorized video. FFprobe lists streams
// and FFmpeg extracts one stream to SRT. Paths never leave this process, and
// bitmap tracks (PGS, DVD) are skipped because they cannot become plain cues.
import { spawn } from 'node:child_process'
import { isAbsolute } from 'node:path'
import { MAX_SUBTITLE_BYTES, MAX_SUBTITLE_TRACKS, embeddedTrackLabel } from './subtitles.ts'
import type { SubtitleTrack } from './subtitles.ts'

const TEXT_CODECS = new Set(['subrip', 'srt', 'ass', 'ssa', 'webvtt', 'mov_text', 'text', 'hdmv_text_subtitle'])
const PROBE_MS = 8_000
const EXTRACT_MS = 15_000

export type EmbeddedTrack = SubtitleTrack & { stream: number }

function binaries(ffmpeg = process.env.HOLODECK_VIDEO_FFMPEG || process.env.HOLODECK_IMAGE_FFMPEG ||
    process.env.HOLODECK_DESKTOP_FFMPEG || 'ffmpeg') {
  if (ffmpeg !== 'ffmpeg' && !isAbsolute(ffmpeg)) return undefined
  const probe = ffmpeg === 'ffmpeg' ? 'ffprobe' : ffmpeg.replace(/ffmpeg(\.exe)?$/i, 'ffprobe$1')
  if (probe !== 'ffprobe' && !isAbsolute(probe)) return undefined
  return { ffmpeg, probe }
}

function run(binary: string, args: string[], timeoutMs: number, maxBytes: number) {
  return new Promise<Buffer>((resolve, reject) => {
    const child = spawn(binary, args, { stdio: ['ignore', 'pipe', 'ignore'], shell: false, windowsHide: true })
    const parts: Buffer[] = []
    let bytes = 0, failed = false
    const fail = () => { failed = true; child.kill('SIGKILL') }
    const timer = setTimeout(fail, timeoutMs)
    child.stdout.on('data', (data: Buffer) => {
      if (failed) return
      bytes += data.length
      if (bytes > maxBytes) { fail(); return }
      parts.push(data)
    })
    child.on('error', () => { failed = true })
    child.on('close', code => {
      clearTimeout(timer)
      if (failed || code !== 0) reject(Error('Embedded subtitle unavailable'))
      else resolve(Buffer.concat(parts))
    })
  })
}

export async function listEmbeddedSubtitles(videoPath: string, idFor: (stream: number) => string): Promise<EmbeddedTrack[]> {
  const tools = binaries()
  if (!tools) return []
  let raw: Buffer
  try {
    raw = await run(tools.probe, ['-v', 'error', '-protocol_whitelist', 'file', '-select_streams', 's',
      '-show_entries', 'stream=index,codec_name,codec_type:stream_tags=language,title:stream_disposition=forced',
      '-of', 'json', videoPath], PROBE_MS, 64 * 1024)
  } catch { return [] }
  let parsed: { streams?: Array<{ index?: number; codec_name?: string; codec_type?: string; tags?: { language?: string; title?: string }; disposition?: { forced?: number } }> }
  try { parsed = JSON.parse(raw.toString('utf8')) } catch { return [] }
  const tracks: EmbeddedTrack[] = []
  for (const stream of parsed.streams ?? []) {
    if (tracks.length >= MAX_SUBTITLE_TRACKS) break
    if (stream.codec_type !== 'subtitle' || !TEXT_CODECS.has(String(stream.codec_name || '').toLowerCase())) continue
    if (!Number.isSafeInteger(stream.index) || stream.index! < 0) continue
    const named = embeddedTrackLabel(stream.tags?.language, stream.tags?.title, stream.disposition?.forced === 1)
    tracks.push({ id: idFor(stream.index!), label: named.label, language: named.language, forced: named.forced, stream: stream.index! })
  }
  return tracks
}

export async function extractEmbeddedSubtitles(videoPath: string, stream: number) {
  const tools = binaries()
  if (!tools || !Number.isSafeInteger(stream) || stream < 0) throw Error('Embedded subtitle unavailable')
  const data = await run(tools.ffmpeg, ['-nostdin', '-hide_banner', '-loglevel', 'error', '-protocol_whitelist', 'file',
    '-i', videoPath, '-map', '0:' + stream, '-c:s', 'srt', '-f', 'srt', 'pipe:1'], EXTRACT_MS, MAX_SUBTITLE_BYTES)
  if (!data.length) throw Error('Embedded subtitle unavailable')
  return data
}
