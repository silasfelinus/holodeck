// Sidecar subtitles for the video now on the cinema screen. The room service
// returns plain-text cues; this module draws nothing itself. It picks the
// active caption for the in-room texture and builds an escaped WebVTT track
// so desktop and fullscreen playback show the same text natively.

export type Cue = { start: number; end: number; text: string }
export type Track = { id: string; label: string; language: string; forced: boolean }
const slug = /^[a-z][a-z0-9-]{0,63}$/
const opaque = /^[0-9a-f]{64}$/

/** Text of every cue showing at `time`, oldest first; cues must be sorted by start. */
export function activeCaption(cues: readonly Cue[], time: number) {
  if (!cues.length || !Number.isFinite(time)) return ''
  // Last cue starting at or before `time`, then walk back over overlaps.
  let low = 0, high = cues.length - 1, last = -1
  while (low <= high) {
    const mid = (low + high) >> 1
    if (cues[mid]!.start <= time) { last = mid; low = mid + 1 } else high = mid - 1
  }
  const lines: string[] = []
  for (let i = last; i >= 0 && lines.length < 3 && last - i < 40; i--) {
    const cue = cues[i]!
    if (time < cue.end) lines.unshift(cue.text)
  }
  return lines.join('\n')
}

function stamp(seconds: number) {
  const ms = Math.round(seconds * 1000)
  const pad = (value: number, width = 2) => String(value).padStart(width, '0')
  return pad(Math.floor(ms / 3600000)) + ':' + pad(Math.floor(ms / 60000) % 60) + ':' +
    pad(Math.floor(ms / 1000) % 60) + '.' + pad(ms % 1000, 3)
}
/** WebVTT for a native <track>. Text is escaped so no cue markup is interpreted. */
export function webVtt(cues: readonly Cue[]) {
  const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/-->/g, '--&gt;')
  return 'WEBVTT\n\n' + cues.map(cue => stamp(cue.start) + ' --> ' + stamp(cue.end) + '\n' + escape(cue.text)).join('\n\n') + '\n'
}

function validTrack(row: unknown): row is Track {
  const r = row as Record<string, unknown> | null
  return !!r && typeof r.id === 'string' && opaque.test(r.id) && typeof r.label === 'string' && r.label.length <= 60 &&
    typeof r.language === 'string' && r.language.length <= 8 && typeof r.forced === 'boolean'
}
function validCue(row: unknown): row is Cue {
  const r = row as Record<string, unknown> | null
  return !!r && typeof r.start === 'number' && typeof r.end === 'number' && Number.isFinite(r.start) &&
    r.end > r.start && r.end <= 86400 && typeof r.text === 'string' && r.text.length <= 400
}

/** Choose the track to show when a video opens: the viewer's last language, else none. */
export function preferredTrack(tracks: readonly Track[], language: string | undefined) {
  if (!language) return undefined
  return tracks.find(t => t.language === language && !t.forced) ?? tracks.find(t => t.language === language)
}

type Fetcher = (path: string) => Promise<unknown>
export class SubtitleTracks {
  private tracks: Track[] = []
  private cues: Cue[] = []
  private index = -1
  private epoch = 0
  private url?: string
  private element?: HTMLTrackElement
  private base?: string
  // Converted films restart their stream at each seek; the native track's cue
  // times are shifted by that start so they line up with the element's clock.
  private shift = 0
  // Session-only preference: the language last chosen, so the next episode follows.
  private language?: string
  private readonly video: HTMLVideoElement
  private readonly fetchJson: Fetcher
  private readonly changed: () => void
  constructor(video: HTMLVideoElement, fetchJson: Fetcher, changed: () => void) {
    this.video = video; this.fetchJson = fetchJson; this.changed = changed
  }

  get label() { return this.index < 0 ? 'Off' : this.tracks[this.index]?.label ?? 'Off' }
  get available() { return this.tracks.length > 0 }
  get showing() { return this.index >= 0 && this.cues.length > 0 }
  caption(time: number) { return this.index < 0 ? '' : activeCaption(this.cues, time) }

  /** Load the track list for a newly opened video. */
  async load(libraryId: string, itemId: string) {
    this.clear()
    if (!slug.test(libraryId) || !opaque.test(itemId)) return
    const epoch = this.epoch
    const base = '/media/libraries/' + libraryId + '/items/' + itemId + '/subtitles'
    try {
      const data = await this.fetchJson(base) as { tracks?: unknown }
      if (epoch !== this.epoch || !Array.isArray(data?.tracks)) return
      this.tracks = data.tracks.filter(validTrack).slice(0, 16)
      this.base = base
      this.changed()
      const preferred = preferredTrack(this.tracks, this.language)
      if (preferred) await this.select(this.tracks.indexOf(preferred), epoch)
    } catch { /* no subtitles for this video */ }
  }

  /** Off → each track in turn → off. */
  async cycle() {
    if (!this.tracks.length) return
    const next = this.index + 1 >= this.tracks.length ? -1 : this.index + 1
    this.language = next < 0 ? undefined : this.tracks[next]!.language || undefined
    await this.select(next, this.epoch)
  }

  private async select(index: number, epoch: number) {
    this.detach()
    this.index = -1; this.cues = []
    if (index < 0) { this.changed(); return }
    const base = this.base
    const track = this.tracks[index]
    if (!base || !track) return
    this.index = index
    this.changed()
    try {
      const data = await this.fetchJson(base + '/' + track.id) as { cues?: unknown }
      if (epoch !== this.epoch || this.index !== index || !Array.isArray(data?.cues)) return
      this.cues = data.cues.filter(validCue).slice(0, 20000).sort((a, b) => a.start - b.start)
      this.attach(track)
    } catch { if (epoch === this.epoch && this.index === index) this.index = -1 }
    this.changed()
  }

  /** Stream start time, in film seconds, of the video element's clock. */
  offset(seconds: number) {
    const shift = Number.isFinite(seconds) && seconds > 0 ? seconds : 0
    if (shift === this.shift) return
    this.shift = shift
    const track = this.index >= 0 ? this.tracks[this.index] : undefined
    if (this.element && track) { this.detach(); this.attach(track) }
  }
  private attach(track: Track) {
    if (typeof URL.createObjectURL !== 'function') return
    const cues = this.shift ? this.cues.filter(cue => cue.end > this.shift)
      .map(cue => ({ start: Math.max(0, cue.start - this.shift), end: cue.end - this.shift, text: cue.text })) : this.cues
    this.url = URL.createObjectURL(new Blob([webVtt(cues)], { type: 'text/vtt' }))
    const element = document.createElement('track')
    element.kind = 'subtitles'; element.label = track.label; element.default = true
    if (track.language) element.srclang = track.language
    element.src = this.url
    this.video.appendChild(element)
    this.element = element
    element.addEventListener('load', () => { if (this.element === element) element.track.mode = 'showing' }, { once: true })
    element.track.mode = 'showing'
  }
  private detach() {
    if (this.element) { this.element.track.mode = 'disabled'; this.element.remove(); this.element = undefined }
    if (this.url) { URL.revokeObjectURL(this.url); this.url = undefined }
  }
  /** Forget the current video's tracks; keeps the language preference. */
  clear() {
    this.epoch++
    this.detach()
    this.tracks = []; this.cues = []; this.index = -1; this.shift = 0
    this.base = undefined
    this.changed()
  }
}
