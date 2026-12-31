// Sidecar subtitles (SRT and WebVTT) for authorized videos. Files are parsed
// on the room service into plain-text cues: no markup, styling or script is
// ever passed to the client, which draws the text itself.

export type SubtitleCue = { start: number; end: number; text: string }
export type SubtitleTrack = { id: string; label: string; language: string; forced: boolean }

export const SUBTITLE_EXTENSIONS = ['.srt', '.vtt'] as const
export const MAX_SUBTITLE_BYTES = 2 * 1024 ** 2
export const MAX_SUBTITLE_TRACKS = 16
const MAX_CUES = 20_000
const MAX_CUE_TEXT = 320
const MAX_CUE_LINES = 3
const MAX_TIME = 86_400

const names: Record<string, string> = {
  en: 'English', eng: 'English', es: 'Spanish', spa: 'Spanish', fr: 'French', fre: 'French', fra: 'French',
  de: 'German', ger: 'German', deu: 'German', it: 'Italian', ita: 'Italian', pt: 'Portuguese', por: 'Portuguese',
  ja: 'Japanese', jpn: 'Japanese', ko: 'Korean', kor: 'Korean', zh: 'Chinese', chi: 'Chinese', zho: 'Chinese',
  ru: 'Russian', rus: 'Russian', nl: 'Dutch', dut: 'Dutch', nld: 'Dutch', sv: 'Swedish', swe: 'Swedish',
  no: 'Norwegian', nor: 'Norwegian', da: 'Danish', dan: 'Danish', fi: 'Finnish', fin: 'Finnish',
  pl: 'Polish', pol: 'Polish', ar: 'Arabic', ara: 'Arabic', hi: 'Hindi', hin: 'Hindi', he: 'Hebrew', heb: 'Hebrew',
}

const fullNames: Record<string, string> = Object.fromEntries(
  Object.entries(names).filter(([code]) => code.length === 2).map(([code, name]) => [name.toLowerCase(), code]))

/** Readable label for an embedded subtitle stream from its language and title tags. */
export function embeddedTrackLabel(language = '', title = '', forced = false) {
  const primary = language.trim().toLowerCase().split(/[-_]/)[0]!.slice(0, 8)
  const languageName = names[primary] ?? (primary && primary !== 'und' ? primary[0]!.toUpperCase() + primary.slice(1) : '')
  const extra = title.trim().replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 24)
  const label = [languageName || extra || 'Embedded', languageName && extra && extra.toLowerCase() !== languageName.toLowerCase() ? extra : '', forced ? 'Forced' : '']
    .filter(Boolean).join(' · ').slice(0, 60)
  return { label, language: primary === 'und' ? '' : primary, forced }
}

/**
 * Whether `fileName` is a sidecar of the video `videoName`, and its label.
 * `Movie.srt`, `Movie.en.srt`, `Movie.eng.forced.srt` and `Movie.English.SDH.vtt`
 * all belong to `Movie.mkv`; `Movie 2.srt` does not.
 */
export function sidecarLabel(videoName: string, fileName: string) {
  const lower = fileName.toLowerCase()
  const extension = SUBTITLE_EXTENSIONS.find(ext => lower.endsWith(ext))
  if (!extension) return undefined
  const stem = videoName.replace(/\.[^.]+$/, '')
  if (!stem) return undefined
  const base = fileName.slice(0, -extension.length)
  if (base.toLowerCase() !== stem.toLowerCase() && !base.toLowerCase().startsWith(stem.toLowerCase() + '.')) return undefined
  const tags = base.slice(stem.length).split('.').map(tag => tag.trim()).filter(Boolean).slice(0, 4)
  let language = '', forced = false, sdh = false
  const other: string[] = []
  for (const tag of tags) {
    const t = tag.toLowerCase()
    if (t === 'forced') forced = true
    else if (t === 'sdh' || t === 'cc' || t === 'hi') sdh = true
    else if (!language && (names[t.split('-')[0]!] || /^[a-z]{2}(?:-[a-z]{2,4})?$/.test(t))) language = t
    else if (!language && fullNames[t]) language = fullNames[t]!
    else if (/^[\p{L}\p{N} _-]{1,24}$/u.test(tag)) other.push(tag)
  }
  const primary = language.split('-')[0]!
  const languageName = names[primary] ?? (language ? language[0]!.toUpperCase() + language.slice(1) : '')
  const label = [languageName || other.shift() || 'Subtitles', ...other.slice(0, 2), sdh ? 'SDH' : '', forced ? 'Forced' : '']
    .filter(Boolean).join(' · ').slice(0, 60)
  return { label, language: primary.slice(0, 8), forced, extension }
}

function decode(data: Buffer) {
  if (data[0] === 0xff && data[1] === 0xfe) return new TextDecoder('utf-16le').decode(data.subarray(2))
  if (data[0] === 0xfe && data[1] === 0xff) return new TextDecoder('utf-16be').decode(data.subarray(2))
  try { return new TextDecoder('utf-8', { fatal: true }).decode(data).replace(/^\uFEFF/, '') }
  catch { return new TextDecoder('windows-1252').decode(data) }
}

function seconds(stamp: string) {
  const m = /^(?:(\d{1,2}):)?(\d{1,2}):(\d{1,2})[,.](\d{1,3})$/.exec(stamp.trim())
  if (!m) return undefined
  const value = Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]!.padEnd(3, '0')) / 1000
  return Number(m[2]) < 60 && Number(m[3]) < 60 && value <= MAX_TIME ? value : undefined
}

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', nbsp: ' ', quot: '"', apos: "'", lrm: '', rlm: '' }
function plain(lines: string[]) {
  const text = lines
    .map(line => line
      .replace(/\{\\[^}]*\}/g, '')            // ASS overrides such as {\an8}
      .replace(/<[^>]*>/g, '')                // HTML and WebVTT tags
      .replace(/&(#\d{1,6}|[a-z]{2,6});/gi, (whole, name: string) => {
        if (name[0] === '#') { const code = Number(name.slice(1)); return code >= 32 && code < 0x110000 ? String.fromCodePoint(code) : '' }
        return entities[name.toLowerCase()] ?? whole
      })
      .replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '')
      .trim())
    .filter(Boolean)
    .slice(0, MAX_CUE_LINES)
    .join('\n')
  return text.length > MAX_CUE_TEXT ? text.slice(0, MAX_CUE_TEXT - 1) + '…' : text
}

/** Plain-text cues from an SRT or WebVTT file, sorted and bounded. */
export function parseSubtitles(data: Buffer): SubtitleCue[] {
  if (data.length > MAX_SUBTITLE_BYTES) throw new Error('Subtitle file too large')
  const blocks = decode(data).replace(/\r\n?/g, '\n').split(/\n{2,}/)
  const cues: SubtitleCue[] = []
  for (const block of blocks) {
    if (cues.length >= MAX_CUES) break
    const lines = block.split('\n')
    const at = lines.findIndex(line => line.includes('-->'))
    if (at < 0 || at > 2) continue
    const [left, right] = lines[at]!.split('-->')
    const start = seconds(left ?? '')
    const end = seconds((right ?? '').trim().split(/\s+/)[0] ?? '')
    if (start === undefined || end === undefined || end <= start) continue
    const text = plain(lines.slice(at + 1))
    if (text) cues.push({ start, end, text })
  }
  return cues.sort((a, b) => a.start - b.start || a.end - b.end)
}
