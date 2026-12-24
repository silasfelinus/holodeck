// The Infinite Gallery's speed test (t-032, owner roadmap Phase 5): which
// configurations are tried and in what order, what counts as keeping up, when
// to stop, and the result as it is kept and copied. Pure and clock-free: the
// client (gallerySpeedTest.ts) shows each step and passes in the frames it saw.
// A result says what one device did on one day. It holds counts and times
// only: no folder, picture, name or account of the visitor.
import { exact, GALLERY_ENVIRONMENTS, SLIDESHOW_SECONDS, ENVIRONMENT_LABELS, GALLERY_TIERS, defaultGalleryConfig, parseGalleryConfig, screenIdOf } from './screens.ts'
import type { Furnishing, GalleryConfig, GalleryEnvironment, GalleryLayout, GalleryTier, PerformanceSettings } from './screens.ts'

/** The owner's five configurations: screens, and videos playing at once. */
export const SPEED_SIZES: { label: string; counts: Record<GalleryTier, number>; videos: number }[] = [
  { label: 'Baseline', counts: { giant: 1, midsize: 3, small: 12, auxiliary: 0 }, videos: 1 },
  { label: 'Default', counts: { giant: 1, midsize: 3, small: 12, auxiliary: 20 }, videos: 4 },
  { label: 'Heavy', counts: { giant: 1, midsize: 4, small: 24, auxiliary: 35 }, videos: 8 },
  { label: 'Extreme', counts: { giant: 1, midsize: 4, small: 32, auxiliary: 63 }, videos: 16 },
  // "Hardware-dependent": the same sixteen, so that the extra hundred screens are the only difference.
  { label: 'Experimental', counts: { giant: 1, midsize: 4, small: 60, auxiliary: 135 }, videos: 16 },
]
/** One piece of test scenery: a draw call of its own, about the size of one asset from a modular kit. */
export const PIECE_TRIANGLES = 5_000
const PIECES = [10, 20, 40, 80] as const
/** Finders Keepers' rubber ducks (finders-keepers t-008): copies of one mesh, drawn together, nearly all of them near. Its jobs have 60 to 330 about. */
const FLOCKS = [100, 200, 300, 500, 900] as const

export const SPEED_PARTS = ['screens', 'causes', 'places', 'scenery', 'ducks'] as const
export type SpeedPart = typeof SPEED_PARTS[number]
export type SpeedStep = {
  id: string; part: SpeedPart; label: string
  layout: GalleryLayout; environment: GalleryEnvironment
  counts: Record<GalleryTier, number>
  videos: number
  /** Extra pieces of scenery on top of the environment's own. */
  pieces: number
  /** The pictures stay: nothing on the wall changes. */
  still?: true
  /** Rubber ducks round the visitor, with one still picture on the wall and nothing else to draw. */
  ducks?: number
  /** Set where the step tries one amount of seats, lights and trees rather than the device's own. */
  furnishing?: Furnishing
}
const total = (counts: Record<GalleryTier, number>) => GALLERY_TIERS.reduce((sum, t) => sum + counts[t], 0)
/** Every step in order: the five sizes on the wall, then the default size taken apart (nothing changing, pictures only, twice the videos), then each other place at the default size, then more and more scenery, and last more and more ducks by themselves. */
export function speedSteps(): SpeedStep[] {
  const base = { layout: 'wall-of-wonders', environment: 'cosmic-void', pieces: 0 } as const, usual = SPEED_SIZES[1]!
  return [
    ...SPEED_SIZES.map(s => ({ ...base, id: 'screens-' + total(s.counts), part: 'screens' as const, label: s.label + ': ' + total(s.counts) + ' screens, ' + s.videos + (s.videos === 1 ? ' video' : ' videos'), counts: s.counts, videos: s.videos })),
    // One thing at a time beside screens-36: what the bare wall, its pictures and its videos each cost.
    { ...base, id: 'still-36', part: 'causes', label: '36 screens, nothing changing', counts: usual.counts, videos: 0, still: true },
    { ...base, id: 'pictures-36', part: 'causes', label: '36 screens, pictures only', counts: usual.counts, videos: 0 },
    { ...base, id: 'videos-8', part: 'causes', label: '36 screens, 8 videos', counts: usual.counts, videos: 8 },
    ...GALLERY_ENVIRONMENTS.filter(e => e !== 'void' && e !== base.environment).map(environment => ({ ...base, id: 'place-' + environment, part: 'places' as const, label: ENVIRONMENT_LABELS[environment], environment, counts: usual.counts, videos: usual.videos })),
    { ...base, id: 'place-dreamscape', part: 'places', label: 'Floating Dreamscape', layout: 'floating-dreamscape', counts: usual.counts, videos: usual.videos },
    { ...base, id: 'place-museum', part: 'places', label: 'Infinite Museum', layout: 'infinite-museum', counts: usual.counts, videos: usual.videos },
    { ...base, id: 'place-studio', part: 'places', label: 'Wall of Wonders with everything round it', environment: 'void', furnishing: 'full', counts: usual.counts, videos: usual.videos },
    ...PIECES.map(pieces => ({ ...base, id: 'scenery-' + pieces, part: 'scenery' as const, label: pieces + ' more pieces of scenery', counts: usual.counts, videos: usual.videos, pieces })),
    ...FLOCKS.map(ducks => ({ ...base, id: 'ducks-' + ducks, part: 'ducks' as const, label: ducks + ' rubber ducks', counts: { giant: 1, midsize: 0, small: 0, auxiliary: 0 }, videos: 0, still: true as const, ducks })),
  ]
}

/** The test's own library: made by the page, never asked of the catalog. */
export const SPEED_LIBRARY = 'speed-test'
const folder = (n: number) => ({ libraryId: SPEED_LIBRARY, folderId: String(n).repeat(64), recursive: false })
/** The wall for a step: the biggest screens show the videos and every other one a slideshow, a new picture every 4 to 8 seconds. */
export function speedConfig(step: SpeedStep, performance: PerformanceSettings): GalleryConfig {
  const config = defaultGalleryConfig(performance.profile)
  for (const t of GALLERY_TIERS) config.tiers[t].count = step.counts[t]
  const ids = GALLERY_TIERS.flatMap(t => Array.from({ length: step.counts[t] }, (_, i) => screenIdOf(t, i))), audio = { muted: true, volume: 0 }
  return parseGalleryConfig({
    ...config, layout: step.layout, environment: step.environment,
    groups: [
      ...(step.videos ? [{ id: 'videos', name: 'Videos', members: ids.slice(0, step.videos), program: { kind: 'videos', folders: [folder(1)] }, audio, synchronized: false }] : []),
      { id: 'pictures', name: 'Pictures', members: GALLERY_TIERS.map(t => 'tier:' + t), program: { kind: 'slideshow', folders: [folder(2)], ...(step.still ? { minSeconds: SLIDESHOW_SECONDS.max, maxSeconds: SLIDESHOW_SECONDS.max } : { minSeconds: 4, maxSeconds: 8 }) }, audio, synchronized: false },
    ],
    performance: { ...performance, ...(step.furnishing ? { furnishing: step.furnishing } : {}) },
  })
}

// ----- what counts as keeping up -----
/** A frame this much longer than it should be was missed... */
const LATE = 1.5
/** ...unless it and a neighbour together still kept to their two. */
const PAIR = 2.5
/**
 * Which frames came too late for the display. A headset wakes the page a little early or a little late for the same
 * beat, so one long interval beside a short one is no missed frame, and does not count as one.
 */
export function lateFrames(intervals: readonly number[], target: number): boolean[] {
  const beat = 1000 / target
  return intervals.map((v, i) => v > LATE * beat && Math.min(intervals[i - 1] ?? Infinity, intervals[i + 1] ?? Infinity) + v > PAIR * beat)
}
/** Work the page does in some frames and not in others: a control redrawn, a piece of a new picture handed over, a video's next frame copied, a card with words painted on a screen. */
export const FRAME_JOBS = ['tablet', 'board', 'pictures', 'videos', 'cards'] as const
export type FrameJob = typeof FRAME_JOBS[number]
/** For each job, and for none at all: the frames that came right after it, and how many of those were late. */
export type LateAfter = Partial<Record<FrameJob | 'nothing', [frames: number, late: number]>>
/** `jobs[i]` holds what the page did just before interval i, a bit for each job in FRAME_JOBS' order. */
export function lateAfter(intervals: readonly number[], jobs: readonly number[], target: number): LateAfter {
  const out: LateAfter = {}
  lateFrames(intervals, target).forEach((late, i) => {
    const did = FRAME_JOBS.filter((_, bit) => (jobs[i] ?? 0) >> bit & 1)
    for (const job of did.length ? did : ['nothing' as const]) { const seen = out[job] ??= [0, 0]; seen[0]++; if (late) seen[1]++ }
  })
  return out
}
/** Below this share of the target for this long, a step ends early: nobody should have to stand in it. */
export const TOO_SLOW = { share: 0.4, seconds: 1.5 }
export type SpeedVerdict = 'smooth' | 'uneven' | 'slow' | 'stopped'
export const VERDICT_LABELS: Record<SpeedVerdict, string> = { smooth: 'smooth', uneven: 'a little uneven', slow: 'too slow', stopped: 'stopped, far too slow' }
export type FrameTimes = {
  frames: number
  /** Frames a second, over the whole step. */
  fps: number
  /** The middle frame, and the slowest one in twenty, in milliseconds. */
  middle: number; slow: number
  /** Percent of frames that came late. */
  late: number
}
const round = (value: number, places = 1) => Math.round(value * 10 ** places) / 10 ** places
export function frameTimes(intervals: readonly number[], target: number): FrameTimes {
  const kept = intervals.filter(v => Number.isFinite(v) && v > 0), sorted = [...kept].sort((a, b) => a - b), n = sorted.length
  if (!n) return { frames: 0, fps: 0, middle: 0, slow: 0, late: 0 }
  const at = (share: number) => sorted[Math.min(n - 1, Math.floor(n * share))]!, sum = sorted.reduce((a, b) => a + b, 0)
  return { frames: n, fps: round(1000 * n / sum), middle: round(at(0.5)), slow: round(at(0.95)), late: round(100 * lateFrames(kept, target).filter(Boolean).length / n) }
}
export function speedVerdict(t: FrameTimes, target: number): SpeedVerdict {
  if (t.fps >= target * 0.95 && t.late <= 3) return 'smooth'
  return t.fps >= target * 0.85 && t.late <= 12 ? 'uneven' : 'slow'
}
/** The display's own rate: the headset's if it says so, or the usual one nearest to an idle page. */
export function displayRate(stated: number | undefined, idle: readonly number[]): number {
  if (stated && Number.isFinite(stated) && stated >= 30 && stated <= 240) return Math.round(stated)
  const { middle } = frameTimes(idle, 60), rate = middle ? 1000 / middle : 60
  // A page that cannot even idle at 60 is held to 60 all the same.
  return [60, 72, 75, 80, 90, 100, 120, 144, 165, 240].reduce((best, r) => Math.abs(r - rate) < Math.abs(best - rate) ? r : best)
}

// ----- the result -----
export type SpeedMeasure = FrameTimes & {
  id: string; verdict: SpeedVerdict
  /** The page's own work a frame, and the graphics chip's where the browser tells; milliseconds. */
  script: number; gpu: number | null
  drawCalls: number; triangles: number; textureMB: number
  /** Videos asked for, playing, and new frames a second that each delivered. */
  videosWanted: number; videosLive: number; videoFps: number
  /** Milliseconds from asking for a picture until it is decoded: the usual one and the slowest. */
  pictureMs: number; pictureSlowMs: number
  /** What the page had just done when frames came late; results from before this was counted have none. */
  after?: LateAfter
}
export type SpeedEnd = 'finished' | 'stopped' | 'left' | 'interrupted'
export type SpeedResult = {
  version: 1; id: string; at: string; build: string
  device: 'quest2' | 'quest3' | 'headset' | 'desktop'
  immersive: boolean
  /** Frames a second the display runs at. */
  target: number
  /** Pixels drawn for one eye, or for the page. */
  pixels: [number, number]
  performance: PerformanceSettings
  /** How the test's videos were encoded; empty when this browser could not make them. */
  video: string
  end: SpeedEnd
  steps: SpeedMeasure[]
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const VERDICTS: readonly string[] = Object.keys(VERDICT_LABELS)
const NUMBERS: Record<string, number> = { frames: 1e5, fps: 1000, middle: 1e5, slow: 1e5, late: 100, script: 1e5, drawCalls: 1e6, triangles: 1e9, textureMB: 1e5, videosWanted: 200, videosLive: 200, videoFps: 1000, pictureMs: 1e6, pictureSlowMs: 1e6 }
function bounded(value: unknown, max: number, what: string) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max) throw Error('Invalid speed test ' + what)
  return value
}
export const SPEED_STEPS: readonly SpeedStep[] = speedSteps()
export function parseSpeedResult(value: unknown): SpeedResult {
  const row = exact(value, ['version', 'id', 'at', 'build', 'device', 'immersive', 'target', 'pixels', 'performance', 'video', 'end', 'steps'], 'speed test')
  const text = (v: unknown, ok: RegExp, what: string) => { if (typeof v !== 'string' || !ok.test(v)) throw Error('Invalid speed test ' + what); return v }
  if (row.version !== 1 || typeof row.immersive !== 'boolean' || !Array.isArray(row.pixels) || row.pixels.length !== 2 || !Array.isArray(row.steps) || row.steps.length > SPEED_STEPS.length) throw Error('Invalid speed test')
  if (!['quest2', 'quest3', 'headset', 'desktop'].includes(row.device as string) || !['finished', 'stopped', 'left', 'interrupted'].includes(row.end as string)) throw Error('Invalid speed test')
  const known = new Set(SPEED_STEPS.map(s => s.id))
  const steps = row.steps.map(raw => {
    const { after, ...counted } = (raw ?? {}) as Record<string, unknown>, s = exact(counted, ['id', 'verdict', 'gpu', ...Object.keys(NUMBERS)], 'speed test step')
    if (typeof s.id !== 'string' || !known.delete(s.id) || typeof s.verdict !== 'string' || !VERDICTS.includes(s.verdict)) throw Error('Invalid speed test step')
    for (const [key, max] of Object.entries(NUMBERS)) bounded(s[key], max, key)
    if (s.gpu !== null) bounded(s.gpu, 1e5, 'gpu')
    if (after === undefined) return s as unknown as SpeedMeasure
    const jobs = exact(after, [...FRAME_JOBS, 'nothing'].filter(j => Object.hasOwn(after as object, j)), 'speed test step')
    for (const pair of Object.values(jobs)) { if (!Array.isArray(pair) || pair.length !== 2) throw Error('Invalid speed test step'); bounded(pair[0], 1e5, 'frames'); bounded(pair[1], pair[0], 'late frames') }
    return { ...s, after: jobs } as unknown as SpeedMeasure
  })
  return {
    version: 1, id: text(row.id, uuid, 'id'), at: text(row.at, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/, 'time'), build: text(row.build, /^[A-Za-z0-9._-]{1,40}$/, 'build'),
    device: row.device as SpeedResult['device'], immersive: row.immersive, target: bounded(row.target, 240, 'rate'), pixels: row.pixels.map(p => bounded(p, 20_000, 'size')) as [number, number],
    performance: parseGalleryConfig({ ...defaultGalleryConfig(), performance: row.performance }).performance, video: text(row.video, /^[A-Za-z0-9 .,=/;"-]{0,80}$/, 'video'), end: row.end as SpeedEnd, steps,
  }
}

/**
 * Which step comes after these: a size that had to be stopped makes the
 * bigger ones pointless. More scenery is tried unless the usual gallery had to be stopped: what a piece
 * costs shows as well where the frames are a little late.
 */
export function nextSpeedStep(done: readonly Pick<SpeedMeasure, 'id' | 'verdict'>[], steps: readonly SpeedStep[] = SPEED_STEPS): SpeedStep | undefined {
  const verdicts = new Map(done.map(m => [m.id, m.verdict]))
  const last = steps.reduce((at, s, i) => verdicts.has(s.id) ? i : at, -1)
  const ended = (part: SpeedPart) => steps.some(s => s.part === part && verdicts.get(s.id) === 'stopped')
  const usual = verdicts.get('screens-36'), room = !!usual && usual !== 'stopped'
  return steps.slice(last + 1).find(s => !(s.part === 'screens' && ended('screens')) && !(s.part === 'scenery' && (ended('scenery') || !room)) && !(s.part === 'ducks' && ended('ducks')))
}

/** Every video asked for was playing, near enough at its own 30 frames a second; a browser that does not count video frames says 0. */
export function videosHeld(m: Pick<SpeedMeasure, 'videosWanted' | 'videosLive' | 'videoFps'>) { return m.videosLive >= m.videosWanted && (m.videoFps === 0 || m.videoFps >= 24) }
/** Next to nothing lost beside a step it is compared with: the share of its frames that smooth asks of the display. */
const beside = (m: Pick<SpeedMeasure, 'fps' | 'verdict'>, base: Pick<SpeedMeasure, 'fps'>) => m.verdict === 'smooth' || (m.verdict === 'uneven' && m.fps >= base.fps * 0.95)
export type SpeedSummary = {
  /** The most screens that stayed smooth; null when not even the smallest did. */
  best: SpeedStep | null
  /** The most videos that all kept playing at once while the frames stayed smooth; null when none were tried. */
  videos: number | null
  /** Pieces of scenery that still fit beside the default 36 screens, or cost them next to nothing where those are a little uneven already; null when that was not tried. */
  pieces: number | null
  /** The most rubber ducks that stayed smooth by themselves; null when none were tried. */
  ducks: number | null
  /** Places that did not stay smooth. */
  heavy: string[]
  lines: string[]
}
const STEP = new Map(SPEED_STEPS.map(s => [s.id, s]))
export function speedSummary(result: SpeedResult): SpeedSummary {
  const of = (part: SpeedPart) => result.steps.filter(m => STEP.get(m.id)?.part === part), smooth = (m: SpeedMeasure) => m.verdict === 'smooth'
  const held = of('screens').filter(smooth).at(-1), best = held ? STEP.get(held.id)! : null
  const tried = result.video ? of('screens').filter(m => m.videosWanted) : [], videos = tried.length ? Math.max(0, ...tried.filter(m => smooth(m) && videosHeld(m)).map(m => m.videosWanted)) : null
  const scenery = of('scenery'), base = result.steps.find(m => m.id === 'screens-36'), pieces = scenery.length ? STEP.get(scenery.filter(m => base && beside(m, base)).at(-1)?.id ?? '')?.pieces ?? 0 : null
  const flocks = of('ducks'), ducks = flocks.length ? STEP.get(flocks.filter(smooth).at(-1)?.id ?? '')?.ducks ?? 0 : null
  const heavy = of('places').filter(m => !smooth(m)).map(m => STEP.get(m.id)!.label)
  const lines = [
    best ? total(best.counts) + ' screens stay smooth at ' + result.target + ' frames a second' + (videos === null ? '. This browser could not make test videos, so none were playing.' : videos ? ', and up to ' + videos + (videos === 1 ? ' video plays' : ' videos play') + ' properly at once.' : ', but the videos did not keep up.')
      : of('screens').length ? 'Not even 16 screens stayed smooth at ' + result.target + ' frames a second.' : 'Nothing was measured.',
    ...(pieces === null ? (base && !smooth(base) ? ['No room for more scenery beside 36 screens.'] : []) : [pieces ? 'Beside 36 screens ' + (base && smooth(base) ? 'there is room for at least ' + pieces + ' more pieces of scenery' : pieces + ' more pieces of scenery cost next to nothing') + ' (' + (pieces * PIECE_TRIANGLES).toLocaleString('en-US') + ' triangles).' : 'No room for more scenery beside 36 screens.']),
    ...(ducks === null ? [] : [ducks ? 'Finders Keepers: ' + ducks + ' rubber ducks at once stay smooth.' : 'Finders Keepers: not even ' + STEP.get(flocks[0]!.id)!.ducks + ' rubber ducks stayed smooth.']),
    ...(!best ? [] : heavy.length ? ['Heavier than the rest: ' + heavy.join(', ') + '.'] : of('places').length ? ['Every place it tried stayed smooth.'] : []),
    ...(result.end === 'interrupted' ? ['The page closed before the test was over: the step after the last one here may be more than it can take.'] : result.end !== 'finished' ? ['The test was stopped before its end.'] : []),
  ]
  return { best, videos, pieces, ducks, heavy, lines }
}
/** Settings this result speaks for, or null when the ones in use already do. The five sizes only, and only what was seen to hold. */
export function suggestedSettings(result: SpeedResult): PerformanceSettings | null {
  // Where even the smallest wall is a little uneven, fewer videos are no cure for it: a bigger one that does as well holds too.
  const least = result.steps.find(m => m.id === 'screens-16'), now = result.performance
  const smooth = (id: string) => { const m = result.steps.find(x => x.id === id); return !!m && videosHeld(m) && (m.verdict === 'smooth' || (!!least && beside(m, least))) }
  // Without videos it says nothing about how many to allow.
  if (!result.video) return null
  if (!result.steps.some(m => m.id === 'screens-36' || (m.id === 'screens-16' && m.verdict !== 'smooth'))) return null
  // Eight at once is more than the room service lends one viewer: six is the most a gallery can use.
  const maxVideos = smooth('screens-64') || smooth('screens-100') ? 6 : smooth('screens-36') ? 4 : smooth('screens-16') ? 2 : 1
  const next: PerformanceSettings = { ...now, maxVideos, ...(maxVideos <= 2 ? { pictures: now.pictures === 'light' ? 'light' : 'medium', videoRate: Math.min(now.videoRate, 24) as PerformanceSettings['videoRate'], smooth: true } : {}), ...(maxVideos === 1 ? { edges: result.immersive ? 'soft' : now.edges } : {}) }
  return JSON.stringify(next) === JSON.stringify(now) ? null : next
}
const DEVICES: Record<SpeedResult['device'], string> = { quest2: 'Quest 2', quest3: 'Quest 3', headset: 'Headset', desktop: 'Desktop' }
export function speedTitle(r: SpeedResult) { return DEVICES[r.device] + (r.immersive ? ' in VR' : r.device === 'desktop' ? '' : ', flat page') }
/** The whole result as plain text, to paste into a chat. */
export function speedReport(r: SpeedResult): string {
  const pad = (v: string | number, n: number) => String(v).padStart(n)
  const p = r.performance
  return [
    'Infinite Gallery speed test · ' + speedTitle(r) + ' · ' + r.at.slice(0, 16).replace('T', ' ') + ' UTC · build ' + r.build,
    r.target + ' fps display, ' + r.pixels.join(' x ') + (r.immersive ? ' an eye' : '') + ' · settings: ' + p.profile + ', ' + p.maxVideos + ' videos, pictures ' + p.pictures + ', video ' + p.videoRate + '/s, edges ' + p.edges + ', pace ' + p.pace + ', furniture ' + p.furnishing + ' · test video ' + (r.video || 'not possible here') + ' · ' + r.end,
    ...speedSummary(r).lines, '',
    'step | fps | middle ms | slow ms | late % | script ms | gpu ms | draws | triangles | textures MB | videos | video fps | picture ms (slowest) | verdict | late frames right after',
    ...r.steps.map(m => [STEP.get(m.id)!.id.padEnd(22), pad(m.fps, 5), pad(m.middle, 5), pad(m.slow, 6), pad(m.late, 5), pad(m.script, 5), pad(m.gpu ?? '-', 5), pad(m.drawCalls, 4), pad(m.triangles, 7), pad(m.textureMB, 5), m.videosLive + '/' + m.videosWanted, pad(m.videoFps, 4), m.pictureMs + ' (' + m.pictureSlowMs + ')', m.verdict.padEnd(7), Object.entries(m.after ?? {}).map(([job, [frames, late]]) => job + ' ' + late + '/' + frames).join(', ')].join(' | ')),
  ].join('\n')
}

/**
 * Eases the gallery off while the frame rate is behind, one level at a time,
 * and gives it back slowly: 1 copies videos to their screens half as often, 2
 * also halves how many play, 3 leaves one playing and stills the scenery.
 * Each time it has to ease off again soon after giving back, it waits longer.
 */
export class SmoothKeeper {
  level = 0
  #behind = 0
  #ahead = 0
  #patience = 15
  #since = Infinity
  static readonly LEVELS = 3
  /** One look at the frame rate, some seconds after the last. True when the level changed. */
  look(fps: number, target: number, seconds: number): boolean {
    if (!(fps > 0) || !(target > 0) || !(seconds > 0) || seconds > 5) { this.#behind = this.#ahead = 0; return false }
    this.#since += seconds
    if (fps < target * 0.88) { this.#behind += seconds; this.#ahead = 0 }
    else if (fps >= target * 0.96) { this.#ahead += seconds; this.#behind = Math.max(0, this.#behind - seconds) }
    else this.#ahead = 0
    if (this.#behind >= 3 && this.level < SmoothKeeper.LEVELS) {
      if (this.#since < 30) this.#patience = Math.min(240, this.#patience * 2)
      this.level++; this.#behind = 0
      return true
    }
    if (this.#ahead >= this.#patience && this.level > 0) { this.level--; this.#ahead = 0; this.#since = 0; return true }
    return false
  }
  reset() { this.level = 0; this.#behind = this.#ahead = 0; this.#patience = 15; this.#since = Infinity }
  videos(most: number) { return this.level >= 3 ? Math.min(1, most) : this.level === 2 ? Math.ceil(most / 2) : most }
  videoRate(rate: number) { return this.level ? rate / 2 : rate }
  get still() { return this.level >= 3 }
}
