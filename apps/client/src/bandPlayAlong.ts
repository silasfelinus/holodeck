// Playing along on the drums, the keyboard or the ukulele: the song's own part to play
// (packages/band/rig-trainer.ts), started from the instrument's board or from
// the instrument itself. Training goes round until it is stopped and gives no
// points, so it can be followed on a real instrument that is not connected at
// all; Score plays it once and counts when each hit was struck. A hit may come
// from a controller, a finger, or the real pad or key it lies over
// (gearInput.ts). bandRoom.ts keeps the band in time and makes the sound.
import { RIG_BARS, Lateness, drumChart, keysChart, ukeChart, nextRound, rigFinished, rigHit, rigNoteTime, rigResult, rigTick, roundChart, roundEnd, startRigRun, waiting } from '../../../packages/band/rig-trainer.ts'
import type { RigRun, RigTarget } from '../../../packages/band/rig-trainer.ts'
import { FIRST_PACE, RHYTHMS, listenFirst, nextPace, rhythmBars, rhythmChart, roundAccuracy, roundReport } from '../../../packages/band/rhythms.ts'
import type { TrainerLevel } from '../../../packages/band/trainer.ts'
import { STEPS_PER_BEAT, stepSeconds } from '../../../packages/band/clock.ts'
import type { Transport } from '../../../packages/band/clock.ts'
import type { Song } from '../../../packages/band/song.ts'
import type { DrumPart, RigStation } from '../../../packages/band/rig.ts'
import type { Scene } from '@babylonjs/core'
import { BandBeatChart } from './bandBeatChart.ts'
import { BandFall, LEAD } from './bandFall.ts'
import type { BandRig } from './bandRig.ts'
import type { PlayView } from './bandRigLayout.ts'

/** Whose hands: what comes over a wire is late by a different amount from a controller's touch. */
export type HitBy = 'hand' | 'gear' | 'ear' | 'motion'
export type PlayHooks = {
  song(): Song
  /** Starts the band at this share of its tempo, `countIn` bars before the part; answers when the part's first step sounds, and which bar of the song that is. Null when this instrument is not in the song. */
  begin(station: RigStation, speed: number, countIn: number): { origin: number; transport: Transport; bar: number } | null
  /** From audio time `at` on, the band plays at this share of its tempo; null when it is too late for that. */
  pace(speed: number, at: number): Transport | null
  /** The game plays this pad itself at audio time `at`, to be followed. */
  cue(part: DrumPart, at: number): void
  end(): void
  now(): number
  /** Seconds before what is scheduled is heard. */
  latency(): number
  gear(station: RigStation): { way: string | null; canAsk: boolean; hint: string }
  askGear(station: RigStation): void
  /** Whether the headset sees the player's own hands. */
  hands(): boolean
}
type Saved = { training: boolean; level: TrainerLevel; /** 0 starts slow and builds up. */ speed: number; /** A rhythm's id, or the song's own part. */ rhythm: string | null; /** The speed each part has been built up to. */ pace: Record<string, number>; sound: boolean; best: Record<string, number>; late: Partial<Record<HitBy, number>> }

const KEY = 'holodeck-band-play-v1'
const LEVELS: readonly TrainerLevel[] = ['easy', 'medium', 'hard']
const SPEEDS = [0, 0.5, 0.75, 1] as const
/** Seconds before it is due that a sound is handed over. */
const AHEAD = 0.15
/** Two hits this close together, in milliseconds, on the crash or the top key start it from the real thing. */
const TWICE = 650
const STARTER: Record<RigStation, RigTarget | null> = { drums: 'crash', keys: 108, uke: null }
const NAME: Record<RigStation, string> = { drums: 'Drums', keys: 'Keyboard', uke: 'Ukulele' }
const START: Record<RigStation, string> = { drums: 'Press Start, or hit your real crash twice.', keys: 'Press Start, or play your real top key twice.', uke: 'Press Start: two bars are counted in while you pick it up.' }
/** On the real one with no cable: the headset sees the hands, and not the feet. */
const WATCHED: Record<RigStation, string> = { drums: 'No cable needed. The kick is shown and heard, never scored.', keys: 'Play your real keyboard. The headset watches your fingers, so it needs no cable.', uke: '' }
const HOW: Record<RigStation, string> = { drums: 'The long bar and the thump are your foot: they are never scored.', keys: 'Hold it for as long as its bar.', uke: 'Any strum in time counts; the right chord makes it perfect.' }
/** Seconds a hit may still be on its way: a strum is listened to before it is known. */
const GRACE: Record<HitBy, number> = { hand: 0.02, gear: 0.1, ear: 0.42, motion: 0.25 }
const title = (level: string) => level[0]!.toUpperCase() + level.slice(1)

function load(): Saved {
  const fresh: Saved = { training: true, level: 'easy', speed: 0, rhythm: null, pace: {}, sound: false, best: {}, late: {} }
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (!raw || typeof raw !== 'object') return fresh
    const numbers = (from: unknown) => Object.fromEntries(Object.entries(from ?? {}).filter((e): e is [string, number] => Number.isFinite(e[1])))
    const best = numbers(raw.best), pace = numbers(raw.pace), rhythm = raw.rhythm === 'song' || RHYTHMS.some(r => r.id === raw.rhythm) ? raw.rhythm : null
    const late = Object.fromEntries((['hand', 'gear', 'ear', 'motion'] as const).flatMap(by => Number.isFinite(raw.late?.[by]) ? [[by, raw.late[by]]] : []))
    return { training: raw.training !== false, level: LEVELS.includes(raw.level) ? raw.level : fresh.level, speed: SPEEDS.includes(raw.speed) ? raw.speed : fresh.speed, rhythm, pace, sound: raw.sound === true, best, late }
  } catch { return fresh }
}

export class BandPlayAlong {
  private saved = load()
  private run: RigRun | null = null
  private station: RigStation | null = null
  private shown = false
  /** Which time round a training is on; 0 while scoring. */
  private round = 0
  private heardAny = false
  /** The share of the song's tempo it goes at now, what was said of the last round, and the round the next speed was settled in. */
  private pace = 1
  private report = ''
  private paced = 0
  /** The notes sounded for the player so far, and those shown. */
  private cued = 0
  private lit = 0
  private late: Record<HitBy, Lateness> | null = null
  private by: HitBy = 'hand'
  private status: Record<RigStation, string> = { drums: '', keys: '', uke: '' }
  private lastStarter = { station: null as RigStation | null, at: 0 }
  private readonly fall: BandFall
  private readonly chart: BandBeatChart

  constructor(scene: Scene, private readonly rig: BandRig, private readonly hooks: PlayHooks) { this.fall = new BandFall(scene, rig); this.chart = new BandBeatChart(scene, rig.station('drums')) }

  /** The instrument being played along on right now: the band leaves its part to the player. */
  get playing(): RigStation | null { return this.run ? this.station : null }
  /** The instrument whose score is in view, during a run and after it. */
  get showing(): RigStation | null { return this.shown ? this.station : null }
  /** Whether a real instrument is to be heard from the game as well as from itself. */
  get sound() { return this.saved.sound }
  /** The drum rhythm picked: a training begins with one, a score with the song's own part. They are all in four. */
  private get rhythm() {
    if (this.hooks.song().transport.beatsPerBar !== 4) return undefined
    return RHYTHMS.find(r => r.id === (this.saved.rhythm ?? (this.saved.training ? 'rock' : 'song')))
  }
  /** A score is for one speed. */
  private get speed() { return this.saved.training ? this.saved.speed : this.saved.speed || 0.75 }
  private partKey(station: RigStation) { return station + ':' + ((station === 'drums' && this.rhythm?.id) || this.saved.level) }
  private bestKey(station: RigStation) { return this.partKey(station) + ':' + this.speed }

  view(station: RigStation): PlayView {
    const { way, canAsk, hint } = this.hooks.gear(station), running = this.playing === station, { training } = this.saved
    const rhythm = station === 'drums' ? this.rhythm : undefined
    const start = (way ? START[station] : WATCHED[station] || hint) + (training ? ' It goes round until you stop.' : '')
    return { training, level: title(this.saved.level), speed: this.speed, rhythm: station === 'drums' ? { name: rhythm?.name ?? 'This song', song: !rhythm } : null, best: training ? null : this.saved.best[this.bestKey(station)] ?? null, running, gear: way, canAsk, sound: station === 'uke' ? null : this.saved.sound,
      status: running ? 'Play each one as it lands. ' + HOW[station] : [this.status[station] || rhythm?.how, start].filter(Boolean).join(' ') }
  }
  act(station: RigStation, action: string) {
    if (action === 'play-mode') { this.saved.training = !this.saved.training; this.status[station] = '' }
    else if (action === 'play-level') this.saved.level = LEVELS[(LEVELS.indexOf(this.saved.level) + 1) % LEVELS.length]!
    else if (action === 'play-speed') { const speeds = SPEEDS.filter(s => s || this.saved.training); this.saved.speed = speeds[(speeds.indexOf(this.speed as 1) + 1) % speeds.length]! }
    else if (action === 'play-prev' || action === 'play-next') {
      const all = this.hooks.song().transport.beatsPerBar === 4 ? ['song', ...RHYTHMS.map(r => r.id)] : ['song'], at = all.indexOf(this.rhythm?.id ?? 'song')
      this.saved.rhythm = all[(at + (action === 'play-next' ? 1 : all.length - 1)) % all.length]!
      this.status[station] = ''
    }
    else if (action === 'play-sound') this.saved.sound = !this.saved.sound
    else if (action === 'play-gear') { this.hooks.askGear(station); return }
    else if (action === 'play-start') { this.start(station); return }
    else if (action === 'play-stop' || action === 'play-close') { if (this.playing === station) this.hooks.end(); this.hide(); return }
    this.save()
  }
  private save() { try { localStorage.setItem(KEY, JSON.stringify(this.saved)) } catch { /* storage is optional */ } }

  private start(station: RigStation) {
    const song = this.hooks.song(), part = song.instruments.find(i => i.kind === station)
    const { level, training } = this.saved
    this.pace = this.speed || (this.saved.pace[this.partKey(station)] ?? FIRST_PACE)
    // With nothing connected the player presses Start and then has to pick up the sticks. A drum training plays the rhythm to them first, which is time enough.
    const listen = training && station === 'drums', begun = this.hooks.begin(station, this.pace, listen || this.hooks.gear(station).way ? 2 : 4)
    if (!begun || !part) { this.status[station] = NAME[station] + (station === 'drums' ? ' are' : ' is') + ' not in this song: add ' + (station === 'drums' ? 'them' : 'it') + ' on the big screen\'s Band tab.'; return }
    const rhythm = this.rhythm, bars = training ? 4 : RIG_BARS
    const chart = part.kind === 'drums' ? rhythm ? rhythmChart(rhythm, bars) : drumChart(part, begun.transport, level, bars) : part.kind === 'uke' ? ukeChart(song, part, level, begun.bar) : keysChart(song, level, begun.bar)
    this.station = station
    const rounds = training ? roundChart(chart) : chart
    this.run = startRigRun(listen ? listenFirst(rounds, Math.max(2, rhythm ? rhythmBars(rhythm) : 0) * chart.stepsInBar) : rounds, begun.origin, begun.transport)
    this.cued = this.lit = this.paced = 0
    this.report = ''
    const heard = this.hooks.latency()
    this.late = { hand: new Lateness(this.saved.late.hand ?? heard), gear: new Lateness(this.saved.late.gear ?? heard), ear: new Lateness(this.saved.late.ear ?? heard), motion: new Lateness(this.saved.late.motion ?? heard) }
    this.by = this.hooks.gear(station).way ? 'gear' : station !== 'uke' && this.hooks.hands() ? 'motion' : 'hand'
    this.round = training ? 1 : 0
    this.heardAny = false
    this.status[station] = ''
    this.fall.start(station)
    if (station === 'drums') this.chart.start()
    this.shown = true
  }
  /** The band stopped, whoever stopped it. */
  stop() { if (!this.run) return; this.keepLateness(); this.run = null; this.hide(); this.rig.draw() }
  private hide() { this.fall.hide(); this.chart.hide(); this.shown = false }
  private keepLateness() { if (this.late) { if (this.round && !this.speed) this.saved.pace = { ...this.saved.pace, [this.partKey(this.station!)]: this.pace }; this.saved.late = { ...this.saved.late, [this.by]: this.late[this.by].seconds }; this.save() } }

  /** A hit on a pad, a key or the strings at audio time `at`; `notes` is what was heard in a real strum. */
  hit(station: RigStation, target: RigTarget, at: number, by: HitBy, notes?: readonly number[]) {
    if (this.playing !== station) {
      if (this.run || !this.rig.playing(station) || by !== 'gear' || target !== STARTER[station]) return
      const ms = performance.now(), twice = this.lastStarter.station === station && ms - this.lastStarter.at < TWICE
      this.lastStarter = { station: twice ? null : station, at: ms }
      if (twice) { this.start(station); this.rig.draw() }
      return
    }
    const run = this.run!
    // The foot is never scored.
    if (target === 'kick' || target === 'hat-pedal') return
    this.by = by
    const struck = this.late![by].hear(run, target, at)
    if (struck < run.origin - 0.2) return
    this.run = rigHit(run, target, struck, notes)
    if (this.run !== run) this.heardAny = true
    if (this.run.last !== run.last && this.run.last) this.fall.burst(target, this.run.last.judgement, this.hooks.now() - this.hooks.latency())
  }

  /** What the prompts ask for at audio time `at`, so a stroke seen between two pads can go to the right one. */
  asked(station: RigStation, at: number): RigTarget[] { return this.run && this.playing === station ? waiting(this.run, at - this.late!.motion.seconds) : [] }

  /** Every frame while the player is on the stage. */
  update() {
    if (!this.run) return
    const station = this.station!, now = this.hooks.now(), heard = now - this.hooks.latency()
    // A note is missed only once a hit on it could no longer be on its way.
    this.run = rigTick(this.run, now - Math.max(0, this.late![this.by].seconds) - GRACE[this.by])
    this.cues(this.run, now, heard)
    const beats = (rigNoteTime(this.run, { step: 0 }) - heard) / (stepSeconds(this.run.transport) * STEPS_PER_BEAT)
    this.fall.update(this.run, heard)
    if (station === 'drums') this.chart.update(this.run, heard)
    const name = station === 'drums' && this.rhythm ? this.rhythm.name : NAME[station] + ' · ' + title(this.saved.level)
    const { judged } = this.run, listen = this.round === 1 && this.run.chart.notes.some((n, i) => n.listen && !judged[i])
    this.fall.draw(this.run, name + ' · ' + Math.round(this.pace * 100) + '%', Math.max(0, Math.ceil(beats)), null, this.round && { round: this.round, heard: this.heardAny, listen, report: this.report })
    if (this.round) {
      this.settle(this.run, heard)
      for (let next = nextRound(this.run, heard); next !== this.run; next = nextRound(this.run, heard)) {
        const half = this.run.chart.notes.length / 2, faster = this.run.after && this.run.after.bpm - this.run.transport.bpm
        this.report = [roundReport(this.run, this.run.origin, roundEnd(this.run)), faster ? faster > 0 ? 'faster' : 'slower' : ''].filter(Boolean).join(', ')
        this.cued = Math.max(0, this.cued - half); this.lit = Math.max(0, this.lit - half)
        this.run = next
        this.round++
      }
      return
    }
    if (!rigFinished(this.run)) return
    const done = this.run, result = rigResult(done), key = this.bestKey(station), best = Math.max(this.saved.best[key] ?? 0, done.score)
    this.saved.best = { ...this.saved.best, [key]: best }
    this.keepLateness()
    this.run = null
    this.status[station] = (result.stars === 3 ? 'Three stars. ' : '') + Math.round(result.accuracy * 100) + '% in time.' + (result.stars === 3 && this.speed < 1 ? ' Try it faster.' : '')
    this.fall.clear()
    this.fall.draw(done, '', 0, best)
    this.hooks.end()
    this.rig.draw()
  }
  /** What is only shown is sounded too, and its pad lights: the foot every time, and all of a rhythm that is played to the player. */
  private cues(run: RigRun, now: number, heard: number) {
    if (run.chart.station !== 'drums') return
    const { notes } = run.chart
    for (; this.cued < notes.length; this.cued++) {
      const note = notes[this.cued]!, at = rigNoteTime(run, note)
      if (at > now + AHEAD) break
      // After a hitch, what is long past stays silent.
      if (note.cue && at > now - 0.05) this.hooks.cue(note.target as DrumPart, Math.max(now, at))
    }
    for (; this.lit < notes.length && rigNoteTime(run, notes[this.lit]!) <= heard; this.lit++) if (notes[this.lit]!.cue) this.rig.flash(notes[this.lit]!.target as DrumPart)
  }
  /** Just before the next round comes into sight, a training that builds up settles how fast it goes. */
  private settle(run: RigRun, heard: number) {
    const end = roundEnd(run)
    if (this.speed || this.paced === this.round || heard < end - LEAD - 0.12) return
    this.paced = this.round
    const pace = nextPace(this.pace, roundAccuracy(run, run.origin, end - LEAD - 0.5)), after = pace !== this.pace && this.hooks.pace(pace, end)
    if (after) { this.pace = pace; this.run = { ...run, after } }
  }
  /** The player walked off the stage. */
  leave() { if (this.shown) this.hide() }
  dispose() { this.fall.dispose(); this.chart.dispose() }
}
