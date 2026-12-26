// Runs the music worlds' speed test (Conductor resonance-worlds t-025) from one press,
// in the headset or on the page. worldSpeed.ts says what is tried and in what order;
// this takes somebody there, waits until everything stands and the sisters are at their
// booth, plays the engine a song that nobody hears, and collects the frames. The result
// is kept after every step, so that one the browser gave up on is still there.
import { AWAY_MS } from './galleryPerformance'
import type { FrameMeter } from './galleryPerformance'
import { quickEar } from './roomEars'
import { TOO_SLOW, displayRate, frameTimes, speedVerdict } from '../../../packages/gallery-core/speedTest.ts'
import type { SpeedEnd } from '../../../packages/gallery-core/speedTest.ts'
import type { BodySample, V3 } from '../../../packages/resonance/motion.ts'
import { FLOOR_RATE, leastSteps, nextWorldStep, parseWorldSpeed, speedDetail, speedSettings } from '../../../packages/resonance/worldSpeed.ts'
import type { WorldMeasure, WorldSpeedResult, WorldStep } from '../../../packages/resonance/worldSpeed.ts'
import type { EffectSettings } from '../../../packages/resonance/profiles.ts'
import { SONG, speedBody, speedSong } from '../../../packages/resonance/speedSong.ts'

const STORE_KEY = 'holodeck:world-speed-tests'
const KEPT = 5
/** A step settles this long once everything is there, and longer the first time a world is seen: what a shader or a model costs once is not what a step is about. */
const SETTLE_MS = 4_000, FIRST_MS = 5_000, MEASURE_MS = 26_000
/** How long a world may take to stand, and the sisters to come to the booth or leave it. */
const BUILD_MS = 60_000, COME_MS = 20_000
/** Away for this long and the test ends; back sooner, the step it was on starts again. */
const GIVE_UP_MS = 90_000
type Access = { origin: string; bearer: string }

export type WorldSpeedHost = {
  readonly meter: FrameMeter
  /** Null when it can start here, or why not. */
  refuses(): string | null
  /** Remembers where they are, and answers the way back there. */
  leave(): () => void
  /** Puts them at the world's spot. */
  place(world: string): void
  /** They stand in that world. */
  inside(world: string): boolean
  built(world: string): boolean
  /** How many of the sisters are to be at the booth now, and how many are. */
  sisters(): { wanted: number; there: number }
  /** Another step: its settings stand in for the person's own, and the world is held to so much detail. All null when it is over. */
  show(step: WorldStep | null, settings: EffectSettings | null, detail: number | null): void
  /** Its largest rare event begins, at its fullest; null ends it. */
  event(world: string | null): void
  /** Asks the headset for this many frames a second. */
  rate(ask: number): void
  /** The booth is before them. */
  facing(world: string): boolean
  soft(): boolean; reduced(): boolean
  device(): { name: WorldSpeedResult['device']; immersive: boolean; rate?: number; corners: boolean; rates: readonly number[]; pixels: [number, number]; build: string }
  /** The private room they are signed in to, if they are. */
  access(): Access | undefined
}
/** `before` is what the step before this one made. Nothing in it changes while a step is measured, or showing it would be measured too. */
export type WorldSpeedView = { state: 'idle' | 'preparing' | 'running'; step: WorldStep | null; at: number; of: number; before: { fps: number; verdict: WorldMeasure['verdict'] } | null; target: number; result: WorldSpeedResult | null; message: string }

/** The song, on its way to the engine and to no speaker. */
class Song {
  #context?: AudioContext
  #ear?: AnalyserNode
  #buffer?: AudioBuffer
  #source?: AudioBufferSourceNode
  #from = 0
  /** Inside the press that starts the test, or a browser refuses it. */
  open() {
    try {
      this.#context = new AudioContext()
      void this.#context.resume().catch(() => {})
      this.#ear = quickEar(this.#context.createAnalyser())
    } catch { /* no sound here: the result says so */ }
  }
  make() {
    if (!this.#context) return
    const samples = speedSong(this.#context.sampleRate)
    this.#buffer = this.#context.createBuffer(1, samples.length, this.#context.sampleRate)
    this.#buffer.copyToChannel(samples, 0)
  }
  /** From the top. */
  begin() {
    this.#source?.stop(); this.#source?.disconnect(); this.#source = undefined
    if (!this.#context || !this.#ear || !this.#buffer) return
    const source = this.#source = this.#context.createBufferSource()
    source.buffer = this.#buffer; source.loop = true; source.loopStart = SONG.rise; source.loopEnd = this.#buffer.duration
    source.connect(this.#ear); source.start(); this.#from = this.#context.currentTime
  }
  get plays() { return !!this.#source && this.#context?.state === 'running' }
  get heard(): { node: AnalyserNode; position: number; piece: string } | null {
    if (!this.plays) return null
    const at = this.#context!.currentTime - this.#from, round = SONG.seconds - SONG.rise
    return { node: this.#ear!, position: at < SONG.seconds ? at : SONG.rise + (at - SONG.rise) % round, piece: 'speed-test' }
  }
  close() { this.#source?.disconnect(); this.#source = undefined; this.#ear?.disconnect(); void this.#context?.close().catch(() => {}); this.#context = this.#ear = this.#buffer = undefined }
}

const middle = (list: number[]) => list.length ? Math.round([...list].sort((a, b) => a - b)[list.length >> 1]! * 10) / 10 : 0

export class WorldSpeedTest {
  onChange: () => void = () => {}
  readonly #host: WorldSpeedHost
  readonly #song = new Song()
  #state: WorldSpeedView['state'] = 'idle'
  #run = 0
  #result: WorldSpeedResult | null = null
  #results: WorldSpeedResult[]
  /** Those of the same account from other devices. */
  #others: WorldSpeedResult[] = []
  #back: (() => void) | null = null
  #step: WorldStep | null = null
  #world = ''
  /** Everything of this step is there, and since when; and since when it is measured. */
  #ready = 0
  #from = 0
  #asked = 0
  #settle = SETTLE_MS
  /** The sisters did not come, or did not leave, in time for this step: it goes on without. */
  #given = false
  #restarts = 0
  #intervals: number[] = []
  #script: number[] = []
  #gpu: number[] = []
  #recent: number[] = []
  #turned = 0
  #heartbeat?: ReturnType<typeof setInterval>
  #lastFrame = 0
  #message = ''
  #sharing = false

  constructor(host: WorldSpeedHost) { this.#host = host; this.#results = this.#restore() }
  #restore(): WorldSpeedResult[] {
    try { return (JSON.parse(localStorage.getItem(STORE_KEY) ?? '[]') as unknown[]).flatMap(r => { try { return [parseWorldSpeed(r)] } catch { return [] } }).slice(0, KEPT) } catch { return [] }
  }
  #keep(result: WorldSpeedResult) {
    this.#results = [structuredClone(result), ...this.#results.filter(r => r.id !== result.id)].slice(0, KEPT)
    try { localStorage.setItem(STORE_KEY, JSON.stringify(this.#results)) } catch { /* private mode: kept until the page closes */ }
  }
  get running() { return this.#state !== 'idle' }
  /** Newest first: this device's, and those of the same account on others. */
  get results(): WorldSpeedResult[] { const mine = new Set(this.#results.map(r => r.id)); return [...this.#results, ...this.#others.filter(r => !mine.has(r.id))].sort((a, b) => a.at < b.at ? 1 : -1) }
  get view(): WorldSpeedView {
    const last = this.#result?.steps.at(-1), at = this.#result?.steps.length ?? 0
    return { state: this.#state, step: this.#step, at: at + 1, of: this.#result ? Math.max(at + 1, leastSteps(this.#result)) : 0, before: this.running && last ? { fps: last.fps, verdict: last.verdict } : null, target: this.#result?.target ?? 0, result: this.#state === 'idle' ? this.#result : null, message: this.#message }
  }
  close() { this.#result = null; this.#message = ''; this.onChange() }

  // ----- what the rest of the page asks while it runs -----
  /** For the engine's ears, in place of whatever else plays. */
  get heard() { return this.running ? this.#song.heard : null }
  /** For the engine's hands, in place of their own. */
  body(eyes: V3, yaw: number, floor: number | null): BodySample | null { return this.#state === 'running' ? speedBody(performance.now() / 1000, eyes, yaw, floor) : null }
  /** The corners of the view are drawn more softly in this step. */
  get corners() { return this.#step?.turn === 'corners' || (this.#step?.turn === 'all' && !!this.#result?.corners) }

  /** Call it from a press: the browser lets sound begin only then. */
  async start() {
    if (this.running) return
    const no = this.#host.refuses()
    if (no) { this.#message = no; this.onChange(); return }
    const run = ++this.#run
    this.#song.open()
    this.#state = 'preparing'; this.#result = null; this.#step = null; this.#message = ''; this.#recent = []; this.#world = ''
    this.#lastFrame = performance.now()
    // Nothing draws while the headset is off or the tab is away, so a timer notices.
    this.#heartbeat = setInterval(() => { if (performance.now() - this.#lastFrame > GIVE_UP_MS) this.stop('stopped') }, 5_000)
    this.onChange()
    // A second to see what the display does by itself, and to read the card.
    await new Promise(done => setTimeout(done, 1_200))
    if (run !== this.#run) return
    this.#song.make()
    const { name, rates, ...device } = this.#host.device(), own = displayRate(device.rate, this.#recent)
    const target = device.immersive && rates.includes(FLOOR_RATE) ? FLOOR_RATE : own
    if (target !== own) this.#host.rate(target)
    this.#host.meter.watch(true)
    this.#back = this.#host.leave()
    this.#result = { version: 1, id: crypto.randomUUID(), at: new Date().toISOString(), build: device.build, device: name, immersive: device.immersive, target, own, pixels: device.pixels, song: false, soft: this.#host.soft(), reduced: this.#host.reduced(), corners: device.immersive && device.corners, end: 'interrupted', steps: [] }
    this.#state = 'running'
    this.#next()
  }
  stop(end: SpeedEnd = 'stopped') {
    if (!this.running) return
    this.#run++
    clearInterval(this.#heartbeat)
    const result = this.#result, back = this.#back
    this.#state = 'idle'; this.#step = null; this.#back = null
    this.#song.close(); this.#host.meter.watch(false)
    if (result) {
      this.#host.event(null); this.#host.show(null, null, null)
      if (result.own !== result.target) this.#host.rate(result.own)
      // Whoever went somewhere else by themselves stays there.
      if (end !== 'left') back?.()
      if (result.steps.length) { result.end = end; this.#keep(result); void this.share() } else this.#result = null
    }
    this.onChange()
  }
  #next() {
    const result = this.#result!, step = nextWorldStep(result.steps, result)
    if (!step) { this.stop('finished'); return }
    const { kind } = this.#step ?? {}
    if (kind === 'event') this.#host.event(null)
    if (kind === 'own') this.#host.rate(result.target)
    this.#step = step; this.#restarts = 0; this.#given = false
    this.#host.show(step, speedSettings(step, { soft: result.soft }), speedDetail(step))
    if (step.kind === 'own') this.#host.rate(result.own)
    const moved = step.world !== this.#world
    if (moved) { this.#world = step.world; this.#host.place(step.world) }
    this.#settle = moved ? FIRST_MS : SETTLE_MS
    this.#begin()
    this.onChange()
  }
  #begin() { this.#asked = performance.now(); this.#ready = this.#from = this.#turned = 0; this.#intervals = []; this.#script = []; this.#gpu = []; this.#recent = [] }
  /** Whether this step can be looked at: the world stands, and whoever plays is where they belong. */
  #there(step: WorldStep, waited: number): boolean {
    if (!this.#host.inside(step.world)) { if (waited > 3_000) this.stop('left'); return false }
    if (!this.#host.built(step.world)) { if (waited > BUILD_MS) this.stop('stopped'); return false }
    const { wanted, there } = this.#host.sisters()
    if (wanted === there || this.#given) return true
    if (waited > COME_MS) this.#given = true
    return false
  }
  /** After every frame: how long since the one before, or undefined after a pause. */
  frame(interval: number | undefined) {
    if (!this.running) return
    const now = performance.now()
    this.#lastFrame = now
    if (this.#state !== 'running') { if (interval !== undefined) this.#recent.push(interval); return }
    const step = this.#step!, result = this.#result!
    if (!this.#ready) {
      if (!this.#there(step, now - this.#asked)) return
      this.#ready = now; this.#song.begin()
      if (step.kind === 'event') this.#host.event(step.world)
      return
    }
    if (!this.#host.inside(step.world)) { this.stop('left'); return }
    if (interval === undefined) {
      // They looked away, or a single frame took over a second. Once is forgiven; a world that does it again and again is too much.
      // While it settles that is what a new place costs once, and it is half as bad.
      this.#restarts += this.#from ? 1 : 0.5
      if (this.#restarts > 2) { this.#intervals = [AWAY_MS]; this.#finish('stopped') } else this.#begin()
      return
    }
    if (now - this.#ready < this.#settle) return
    if (!this.#from) { this.#from = now; result.song ||= this.#song.plays; return }
    const meter = this.#host.meter, target = step.kind === 'own' ? result.own : result.target
    this.#intervals.push(interval); this.#script.push(meter.script.last)
    if (meter.gpu.last) this.#gpu.push(meter.gpu.last)
    if (!this.#host.facing(step.world)) this.#turned++
    this.#recent.push(interval)
    let recent = this.#recent.reduce((a, b) => a + b, 0)
    while (this.#recent.length > 1 && recent - this.#recent[0]! > TOO_SLOW.seconds * 1000) recent -= this.#recent.shift()!
    // Far too slow for long enough: nobody should have to stand in this.
    if (recent >= TOO_SLOW.seconds * 900 && 1000 * this.#recent.length / recent < target * TOO_SLOW.share) { this.#finish('stopped'); return }
    if (now - this.#from >= MEASURE_MS) this.#finish()
  }
  #finish(stopped?: 'stopped') {
    const result = this.#result!, step = this.#step!, { meter } = this.#host, target = step.kind === 'own' ? result.own : result.target, times = frameTimes(this.#intervals, target)
    result.steps.push({ id: step.id, verdict: stopped ?? speedVerdict(times, target), ...times, script: middle(this.#script), gpu: this.#gpu.length ? middle(this.#gpu) : null,
      drawCalls: meter.drawCalls, triangles: meter.triangles, sisters: this.#host.sisters().there, turned: Math.round(100 * this.#turned / Math.max(1, this.#intervals.length)) })
    this.#keep(result)
    this.#next()
  }

  // ----- the account -----
  async #ask(body: unknown): Promise<WorldSpeedResult[]> {
    const access = this.#host.access()
    if (!access) throw Error('Not signed in')
    const res = await fetch(access.origin + '/account/world-speed-tests', { method: 'POST', headers: { Authorization: 'Bearer ' + access.bearer, 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20_000) })
    if (!res.ok) throw Error('Not kept')
    return ((await res.json()).results as unknown[]).flatMap(r => { try { return [parseWorldSpeed(r)] } catch { return [] } })
  }
  /** Keeps this device's tests with the account, so that the desk can read what the headset measured. One that could not be sent goes the next time somebody signs in. */
  async share() {
    if (this.#sharing || !this.#host.access()) return
    this.#sharing = true
    try {
      this.#others = await this.#ask({ action: 'load' })
      for (const r of this.#results) {
        const kept = this.#others.find(x => x.id === r.id)
        if (!(this.running && r.end === 'interrupted') && (!kept || kept.steps.length !== r.steps.length || kept.end !== r.end)) this.#others = await this.#ask({ action: 'save', result: r })
      }
    } catch { /* an older room service, or it is busy: the tests are still on this device */ } finally { this.#sharing = false }
    this.onChange()
  }
  /** Whether a result has reached the account. */
  kept(id: string) { return this.#others.some(r => r.id === id) }
}
