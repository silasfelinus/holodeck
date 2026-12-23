// Playing along on the drums, the keyboard or the ukulele: the song's own part to play
// (packages/band/rig-trainer.ts), started from the instrument's board or from
// the instrument itself. Training goes round until it is stopped and gives no
// points, so it can be followed on a real instrument that is not connected at
// all; Score plays it once and counts when each hit was struck. A hit may come
// from a controller, a finger, or the real pad or key it lies over
// (gearInput.ts). bandRoom.ts keeps the band in time and makes the sound.
import { Lateness, drumChart, keysChart, ukeChart, nextRound, rigFinished, rigHit, rigNoteTime, rigResult, rigTick, roundChart, startRigRun, waiting } from '../../../packages/band/rig-trainer.ts'
import type { RigRun, RigTarget } from '../../../packages/band/rig-trainer.ts'
import type { TrainerLevel } from '../../../packages/band/trainer.ts'
import { STEPS_PER_BEAT, stepSeconds } from '../../../packages/band/clock.ts'
import type { Transport } from '../../../packages/band/clock.ts'
import type { Song } from '../../../packages/band/song.ts'
import type { RigStation } from '../../../packages/band/rig.ts'
import type { Scene } from '@babylonjs/core'
import { BandFall } from './bandFall.ts'
import type { BandRig } from './bandRig.ts'
import type { PlayView } from './bandRigLayout.ts'

/** Whose hands: what comes over a wire is late by a different amount from a controller's touch. */
export type HitBy = 'hand' | 'gear' | 'ear' | 'motion'
export type PlayHooks = {
  song(): Song
  /** Starts the band at this share of its tempo, `countIn` bars before the part; answers when the part's first step sounds, and which bar of the song that is. Null when this instrument is not in the song. */
  begin(station: RigStation, speed: number, countIn: number): { origin: number; transport: Transport; bar: number } | null
  end(): void
  now(): number
  /** Seconds before what is scheduled is heard. */
  latency(): number
  gear(station: RigStation): { way: string | null; canAsk: boolean; hint: string }
  askGear(station: RigStation): void
  /** Whether the headset sees the player's own hands. */
  hands(): boolean
}
type Saved = { training: boolean; level: TrainerLevel; speed: number; sound: boolean; best: Record<string, number>; late: Partial<Record<HitBy, number>> }

const KEY = 'holodeck-band-play-v1'
const LEVELS: readonly TrainerLevel[] = ['easy', 'medium', 'hard']
const SPEEDS = [0.5, 0.75, 1] as const
/** Two hits this close together, in milliseconds, on the crash or the top key start it from the real thing. */
const TWICE = 650
const STARTER: Record<RigStation, RigTarget | null> = { drums: 'crash', keys: 108, uke: null }
const NAME: Record<RigStation, string> = { drums: 'Drums', keys: 'Keyboard', uke: 'Ukulele' }
const START: Record<RigStation, string> = { drums: 'Press Start, or hit your real crash twice.', keys: 'Press Start, or play your real top key twice.', uke: 'Press Start: two bars are counted in while you pick it up.' }
/** On the real one with no cable: the headset sees the hands, and not the feet. */
const WATCHED: Record<RigStation, string> = { drums: 'Play your real kit. The headset watches your sticks, so it needs no cable. It can\'t see your feet, so the kick is not counted.', keys: 'Play your real keyboard. The headset watches your fingers, so it needs no cable.', uke: '' }
const HOW: Record<RigStation, string> = { drums: 'The long bar is the kick.', keys: 'Hold it for as long as its bar.', uke: 'Any strum in time counts; the right chord makes it perfect.' }
/** Seconds a hit may still be on its way: a strum is listened to before it is known. */
const GRACE: Record<HitBy, number> = { hand: 0.02, gear: 0.1, ear: 0.42, motion: 0.25 }
const title = (level: string) => level[0]!.toUpperCase() + level.slice(1)

function load(): Saved {
  const fresh: Saved = { training: true, level: 'easy', speed: 0.75, sound: false, best: {}, late: {} }
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (!raw || typeof raw !== 'object') return fresh
    const best = Object.fromEntries(Object.entries(raw.best ?? {}).filter((e): e is [string, number] => Number.isFinite(e[1])))
    const late = Object.fromEntries((['hand', 'gear', 'ear', 'motion'] as const).flatMap(by => Number.isFinite(raw.late?.[by]) ? [[by, raw.late[by]]] : []))
    return { training: raw.training !== false, level: LEVELS.includes(raw.level) ? raw.level : fresh.level, speed: SPEEDS.includes(raw.speed) ? raw.speed : fresh.speed, sound: raw.sound === true, best, late }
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
  private late: Record<HitBy, Lateness> | null = null
  private by: HitBy = 'hand'
  private status: Record<RigStation, string> = { drums: '', keys: '', uke: '' }
  private lastStarter = { station: null as RigStation | null, at: 0 }
  private readonly fall: BandFall

  constructor(scene: Scene, private readonly rig: BandRig, private readonly hooks: PlayHooks) { this.fall = new BandFall(scene, rig) }

  /** The instrument being played along on right now: the band leaves its part to the player. */
  get playing(): RigStation | null { return this.run ? this.station : null }
  /** The instrument whose score is in view, during a run and after it. */
  get showing(): RigStation | null { return this.shown ? this.station : null }
  /** Whether a real instrument is to be heard from the game as well as from itself. */
  get sound() { return this.saved.sound }
  private bestKey(station: RigStation) { return station + ':' + this.saved.level + ':' + this.saved.speed }

  view(station: RigStation): PlayView {
    const { way, canAsk, hint } = this.hooks.gear(station), running = this.playing === station, { training } = this.saved
    const start = (way ? START[station] : WATCHED[station] || hint) + (training ? ' It goes round until you press Stop.' : '')
    return { training, level: title(this.saved.level), speed: this.saved.speed, best: training ? null : this.saved.best[this.bestKey(station)] ?? null, running, gear: way, canAsk, sound: station === 'uke' ? null : this.saved.sound,
      status: running ? 'Play each one as it lands. ' + HOW[station] : [this.status[station], start].filter(Boolean).join(' ') }
  }
  act(station: RigStation, action: string) {
    if (action === 'play-mode') { this.saved.training = !this.saved.training; this.status[station] = '' }
    else if (action === 'play-level') this.saved.level = LEVELS[(LEVELS.indexOf(this.saved.level) + 1) % LEVELS.length]!
    else if (action === 'play-speed') this.saved.speed = SPEEDS[(SPEEDS.indexOf(this.saved.speed as 1) + 1) % SPEEDS.length]!
    else if (action === 'play-sound') this.saved.sound = !this.saved.sound
    else if (action === 'play-gear') { this.hooks.askGear(station); return }
    else if (action === 'play-start') { this.start(station); return }
    else if (action === 'play-stop' || action === 'play-close') { if (this.playing === station) this.hooks.end(); this.fall.hide(); this.shown = false; return }
    this.save()
  }
  private save() { try { localStorage.setItem(KEY, JSON.stringify(this.saved)) } catch { /* storage is optional */ } }

  private start(station: RigStation) {
    const song = this.hooks.song(), part = song.instruments.find(i => i.kind === station)
    const { level, training } = this.saved
    // With nothing connected the player presses Start and then has to pick up the sticks.
    const begun = this.hooks.begin(station, this.saved.speed, this.hooks.gear(station).way ? 2 : 4)
    if (!begun || !part) { this.status[station] = NAME[station] + (station === 'drums' ? ' are' : ' is') + ' not in this song: add ' + (station === 'drums' ? 'them' : 'it') + ' on the big screen\'s Band tab.'; return }
    const chart = part.kind === 'drums' ? drumChart(part, begun.transport, level) : part.kind === 'uke' ? ukeChart(song, part, level, begun.bar) : keysChart(song, level, begun.bar)
    this.station = station
    this.run = startRigRun(training ? roundChart(chart) : chart, begun.origin, begun.transport)
    const heard = this.hooks.latency()
    this.late = { hand: new Lateness(this.saved.late.hand ?? heard), gear: new Lateness(this.saved.late.gear ?? heard), ear: new Lateness(this.saved.late.ear ?? heard), motion: new Lateness(this.saved.late.motion ?? heard) }
    this.by = this.hooks.gear(station).way ? 'gear' : station !== 'uke' && this.hooks.hands() ? 'motion' : 'hand'
    this.round = training ? 1 : 0
    this.heardAny = false
    this.status[station] = ''
    this.fall.start(station)
    this.shown = true
  }
  /** The band stopped, whoever stopped it. */
  stop() { if (!this.run) return; this.keepLateness(); this.run = null; this.fall.hide(); this.shown = false; this.rig.draw() }
  private keepLateness() { if (this.late) { this.saved.late = { ...this.saved.late, [this.by]: this.late[this.by].seconds }; this.save() } }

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
    this.run = rigTick(this.run, now - Math.max(0, this.late![this.by].seconds) - GRACE[this.by], note => this.by === 'motion' && note.target === 'kick')
    const beats = (rigNoteTime(this.run, { step: 0, target: 0, length: 0, hand: 'right' }) - heard) / (stepSeconds(this.run.transport) * STEPS_PER_BEAT)
    this.fall.update(this.run, heard)
    this.fall.draw(this.run, NAME[station] + ' · ' + title(this.saved.level) + ' · ' + Math.round(this.saved.speed * 100) + '%', Math.max(0, Math.ceil(beats)), null, this.round && { round: this.round, heard: this.heardAny })
    if (this.round) {
      for (let next = nextRound(this.run, heard); next !== this.run; next = nextRound(this.run, heard)) { this.run = next; this.round++ }
      return
    }
    if (!rigFinished(this.run)) return
    const done = this.run, result = rigResult(done), key = this.bestKey(station), best = Math.max(this.saved.best[key] ?? 0, done.score)
    this.saved.best = { ...this.saved.best, [key]: best }
    this.keepLateness()
    this.run = null
    this.status[station] = (result.stars === 3 ? 'Three stars. ' : '') + Math.round(result.accuracy * 100) + '% in time.' + (result.stars === 3 && this.saved.speed < 1 ? ' Try it faster.' : '')
    this.fall.clear()
    this.fall.draw(done, '', 0, best)
    this.hooks.end()
    this.rig.draw()
  }
  /** The player walked off the stage. */
  leave() { if (this.shown) { this.fall.hide(); this.shown = false } }
  dispose() { this.fall.dispose() }
}
