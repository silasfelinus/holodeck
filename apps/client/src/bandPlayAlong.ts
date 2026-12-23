// Playing along on the drums or the keyboard: the song's own part to play
// (packages/band/rig-trainer.ts), started from the instrument's board or from
// the instrument itself, scored by when each hit was struck. A hit may come
// from a controller, a finger, or the real pad or key it lies over
// (gearInput.ts). bandRoom.ts keeps the band in time and makes the sound.
import { Lateness, drumChart, keysChart, rigFinished, rigHit, rigNoteTime, rigResult, rigTick, startRigRun } from '../../../packages/band/rig-trainer.ts'
import type { RigChart, RigRun, RigTarget } from '../../../packages/band/rig-trainer.ts'
import type { TrainerLevel } from '../../../packages/band/trainer.ts'
import { STEPS_PER_BEAT, stepSeconds } from '../../../packages/band/clock.ts'
import type { Transport } from '../../../packages/band/clock.ts'
import type { Song } from '../../../packages/band/song.ts'
import type { Scene } from '@babylonjs/core'
import { BandFall } from './bandFall.ts'
import type { BandRig } from './bandRig.ts'
import type { PlayView } from './bandRigLayout.ts'

export type PlayStation = 'drums' | 'keys'
/** Whose hands: what comes over a wire is late by a different amount from a controller's touch. */
export type HitBy = 'hand' | 'gear'
export type PlayHooks = {
  song(): Song
  /** Starts the band at this share of its tempo; answers when the part's first step sounds. Null when this instrument is not in the song. */
  begin(station: PlayStation, speed: number): { origin: number; transport: Transport } | null
  end(): void
  now(): number
  /** Seconds before what is scheduled is heard. */
  latency(): number
  gear(station: PlayStation): { way: string | null; canAsk: boolean; hint: string }
  askGear(): void
}
type Saved = { level: TrainerLevel; speed: number; sound: boolean; best: Record<string, number>; late: Partial<Record<HitBy, number>> }

const KEY = 'holodeck-band-play-v1'
const LEVELS: readonly TrainerLevel[] = ['easy', 'medium', 'hard']
const SPEEDS = [0.5, 0.75, 1] as const
/** Two hits this close together, in milliseconds, on the crash or the top key start it from the real thing. */
const TWICE = 650
const STARTER: Record<PlayStation, RigTarget> = { drums: 'crash', keys: 108 }
const NAME: Record<PlayStation, string> = { drums: 'Drums', keys: 'Keyboard' }
const title = (level: string) => level[0]!.toUpperCase() + level.slice(1)

function load(): Saved {
  const fresh: Saved = { level: 'easy', speed: 0.75, sound: false, best: {}, late: {} }
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (!raw || typeof raw !== 'object') return fresh
    const best = Object.fromEntries(Object.entries(raw.best ?? {}).filter((e): e is [string, number] => Number.isFinite(e[1])))
    const late = Object.fromEntries((['hand', 'gear'] as const).flatMap(by => Number.isFinite(raw.late?.[by]) ? [[by, raw.late[by]]] : []))
    return { level: LEVELS.includes(raw.level) ? raw.level : fresh.level, speed: SPEEDS.includes(raw.speed) ? raw.speed : fresh.speed, sound: raw.sound === true, best, late }
  } catch { return fresh }
}

export class BandPlayAlong {
  private saved = load()
  private run: RigRun | null = null
  private station: PlayStation | null = null
  private shown = false
  private late: Record<HitBy, Lateness> | null = null
  private by: HitBy = 'hand'
  private status: Record<PlayStation, string> = { drums: '', keys: '' }
  private lastStarter = { station: null as PlayStation | null, at: 0 }
  private readonly fall: BandFall

  constructor(scene: Scene, private readonly rig: BandRig, private readonly hooks: PlayHooks) { this.fall = new BandFall(scene, rig) }

  /** The instrument being played along on right now: the band leaves its part to the player. */
  get playing(): PlayStation | null { return this.run ? this.station : null }
  /** Whether a real instrument is to be heard from the game as well as from itself. */
  get sound() { return this.saved.sound }
  private bestKey(station: PlayStation) { return station + ':' + this.saved.level + ':' + this.saved.speed }

  view(station: PlayStation): PlayView {
    const { way, canAsk, hint } = this.hooks.gear(station), running = this.playing === station
    const how = way ? (station === 'drums' ? 'Press Start, or hit your real crash twice.' : 'Press Start, or play your real top key twice.') : hint
    return { level: title(this.saved.level), speed: this.saved.speed, best: this.saved.best[this.bestKey(station)] ?? null, running, gear: way, canAsk, sound: this.saved.sound,
      status: running ? 'Play each one as it lands. ' + (station === 'drums' ? 'The long bar is the kick.' : 'Hold it for as long as its bar.') : [this.status[station], how].filter(Boolean).join(' ') }
  }
  act(station: PlayStation, action: string) {
    if (action === 'play-level') this.saved.level = LEVELS[(LEVELS.indexOf(this.saved.level) + 1) % LEVELS.length]!
    else if (action === 'play-speed') this.saved.speed = SPEEDS[(SPEEDS.indexOf(this.saved.speed as 1) + 1) % SPEEDS.length]!
    else if (action === 'play-sound') this.saved.sound = !this.saved.sound
    else if (action === 'play-gear') { this.hooks.askGear(); return }
    else if (action === 'play-start') { this.start(station); return }
    else if (action === 'play-stop' || action === 'play-close') { if (this.playing === station) this.hooks.end(); this.fall.hide(); this.shown = false; return }
    this.save()
  }
  private save() { try { localStorage.setItem(KEY, JSON.stringify(this.saved)) } catch { /* storage is optional */ } }

  private start(station: PlayStation) {
    const song = this.hooks.song(), drums = song.instruments.find(i => i.kind === 'drums')
    const begun = this.hooks.begin(station, this.saved.speed)
    if (!begun) { this.status[station] = NAME[station] + (station === 'drums' ? ' are' : ' is') + ' not in this song: add ' + (station === 'drums' ? 'them' : 'it') + ' on the big screen\'s Band tab.'; return }
    const chart: RigChart = station === 'keys' ? keysChart(song, this.saved.level) : drumChart(drums as Parameters<typeof drumChart>[0], begun.transport, this.saved.level)
    this.station = station
    this.run = startRigRun(chart, begun.origin, begun.transport)
    const heard = this.hooks.latency()
    this.late = { hand: new Lateness(this.saved.late.hand ?? heard), gear: new Lateness(this.saved.late.gear ?? heard) }
    this.by = 'hand'
    this.status[station] = ''
    this.fall.start(station)
    this.shown = true
  }
  /** The band stopped, whoever stopped it. */
  stop() { if (!this.run) return; this.keepLateness(); this.run = null; this.fall.hide(); this.shown = false; this.rig.draw() }
  private keepLateness() { if (this.late) { this.saved.late = { ...this.saved.late, [this.by]: this.late[this.by].seconds }; this.save() } }

  /** A hit on a pad or a key at audio time `at`. */
  hit(station: PlayStation, target: RigTarget, at: number, by: HitBy) {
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
    this.run = rigHit(run, target, struck)
    if (this.run.last !== run.last && this.run.last) this.fall.burst(target, this.run.last.judgement, this.hooks.now() - this.hooks.latency())
  }

  /** Every frame while the player is on the stage. */
  update() {
    if (!this.run) return
    const station = this.station!, now = this.hooks.now(), heard = now - this.hooks.latency()
    // A note is missed only once a hit on it could no longer be on its way.
    this.run = rigTick(this.run, now - Math.max(0, this.late![this.by].seconds) - (this.by === 'gear' ? 0.1 : 0.02))
    const beats = (rigNoteTime(this.run, { step: 0, target: 0, length: 0, hand: 'right' }) - heard) / (stepSeconds(this.run.transport) * STEPS_PER_BEAT)
    this.fall.update(this.run, heard)
    this.fall.draw(this.run, NAME[station] + ' · ' + title(this.saved.level) + ' · ' + Math.round(this.saved.speed * 100) + '%', Math.max(0, Math.ceil(beats)), null)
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
