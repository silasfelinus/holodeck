// The music worlds' speed test (Conductor resonance-worlds t-025): which steps are
// tried and in what order, what a result holds, and what it says to turn down. What
// counts as keeping up is the Infinite Gallery's (gallery-core/speedTest.ts), so that
// a frame rate means the same in both. Pure and clock-free: the client
// (worldSpeedTest.ts) shows each step and passes in the frames it saw. A result says
// what one device did on one day, in counts and times only: no song, room, name or account.
import { VERDICT_LABELS } from '../gallery-core/speedTest.ts'
import type { FrameTimes, SpeedEnd, SpeedResult, SpeedVerdict } from '../gallery-core/speedTest.ts'
import { exact } from '../gallery-core/screens.ts'
import { DEFAULT_SETTINGS, EFFECT_WORLDS, PRESETS, PRESET_IDS, ROOMS, withPreset } from './profiles.ts'
import type { EffectSettings, EffectWorld, PresetId } from './profiles.ts'
import { SPEED_SPOTS } from './speedSpots.ts'

/** The owner's floor for a headset, in frames a second: a headset that can is asked for it while it is tested. */
export const FLOOR_RATE = 72
/** One thing at a time turned down, from the least that anybody misses to the most; `all` is every one of them at once. */
export const TURNS = ['corners', 'detail-1', 'detail-2', 'detail-3', 'particles', 'creatures', 'sisters', 'all'] as const
export type Turn = typeof TURNS[number]
/** What is left of an amount that is turned down. */
export const LEFT = 0.25
export const TURN_LABELS: Readonly<Record<Turn, string>> = {
  corners: 'softer corners of the view', 'detail-1': 'a little less that drifts and grows', 'detail-2': 'half of what drifts and grows', 'detail-3': 'the least that drifts and grows',
  particles: 'fewer particles', creatures: 'fewer creatures', sisters: 'nobody at the booth', all: 'all of it turned down',
}
/** `own`: the preset everybody begins with, at the rate the headset had before the test asked for 72. */
export type WorldStepKind = 'preset' | 'event' | 'turn' | 'own'
export type WorldStep = { id: string; world: string; preset: PresetId; kind: WorldStepKind; turn: Turn | null }
export const speedStep = (world: string, preset: PresetId, more: Turn | 'event' | 'own' | null = null): WorldStep => ({
  id: [world, preset, ...(more ? [more] : [])].join('/'), world, preset, kind: more === null ? 'preset' : more === 'event' || more === 'own' ? more : 'turn', turn: more === 'event' || more === 'own' ? null : more })
/** A step by its name; null for one that this version does not know. */
export function stepOf(id: string): WorldStep | null {
  const [world = '', preset = '', more = null, ...rest] = id.split('/')
  if (rest.length || !/^[a-z][a-z0-9-]{1,31}$/.test(world) || !(PRESET_IDS as readonly string[]).includes(preset)) return null
  if (more !== null && more !== 'event' && more !== 'own' && !(TURNS as readonly string[]).includes(more)) return null
  return speedStep(world, preset as PresetId, more as Turn | 'event' | 'own' | null)
}
const nameOf = (world: string) => EFFECT_WORLDS.find(w => w.id === world)?.label ?? world
export function stepLabel({ world, preset, kind, turn }: WorldStep) {
  return nameOf(world) + ': ' + PRESETS[preset].label + (kind === 'event' ? ', with its largest rare event' : kind === 'own' ? ', at the headset\u2019s own rate' : turn ? ', with ' + TURN_LABELS[turn] : '')
}
/** Every music world there is, in the order it is visited. */
export const SPEED_WORLDS: readonly EffectWorld[] = EFFECT_WORLDS.filter(w => w.id !== ROOMS.id)

/** The settings of a step. Reduced flashing stays as the person has it; nothing rare comes by itself. */
export function speedSettings(step: WorldStep, mine: Pick<EffectSettings, 'soft'>): EffectSettings {
  const look = { ...withPreset(DEFAULT_SETTINGS, step.preset), rare: 'never' as const, soft: mine.soft }, down = (turn: Turn) => step.turn === turn || step.turn === 'all'
  if (down('particles')) look.particles = Math.min(look.particles, LEFT)
  if (down('creatures')) look.creatures = Math.min(look.creatures, LEFT)
  if (down('sisters')) look.djs = 'none'
  return look
}
/** How much of what drifts and grows a step is held to: 0 is all of it. Null in a world that has no such amounts. */
export function speedDetail(step: WorldStep): number | null {
  if (!SPEED_SPOTS[step.world]?.detail) return null
  return step.turn === 'all' ? 3 : step.turn?.startsWith('detail-') ? Number(step.turn.slice(-1)) : 0
}

export type WorldMeasure = FrameTimes & {
  id: string; verdict: SpeedVerdict
  /** The page's own work a frame, and the graphics chip's where the browser tells; milliseconds. */
  script: number; gpu: number | null
  drawCalls: number; triangles: number
  /** How many of the sisters were at the booth. */
  sisters: number
  /** Percent of the frames in which the booth was not before them. */
  turned: number
}
export type WorldSpeedResult = {
  version: 1; id: string; at: string; build: string
  device: SpeedResult['device']; immersive: boolean
  /** Frames a second it was held to, and what the headset or display does by itself. */
  target: number; own: number
  pixels: [number, number]
  /** The test's song could be heard by the engine; without it the worlds were measured in silence. */
  song: boolean
  /** Reduced flashing, or reduced effects, was on: less moves then. */
  soft: boolean; reduced: boolean
  /** The corners of the view can be drawn more softly here. */
  corners: boolean
  end: SpeedEnd
  steps: WorldMeasure[]
}
type Done = Pick<WorldMeasure, 'id' | 'verdict' | 'sisters'>
type Can = Pick<WorldSpeedResult, 'corners' | 'target' | 'own'>
const smooth = (m: Pick<WorldMeasure, 'verdict'> | undefined) => m?.verdict === 'smooth'
/** The preset whose late frames are worth taking apart: the one everybody begins with, or else the first of the others that did not hold. */
const APART: readonly PresetId[] = ['immersive', 'rave', 'ambient', 'sandbox']
export function takenApart(done: readonly Pick<WorldMeasure, 'id' | 'verdict'>[], world: string): PresetId | null {
  return APART.find(preset => { const m = done.find(d => d.id === speedStep(world, preset).id); return !!m && !smooth(m) }) ?? null
}
/**
 * What comes after these steps, or null at the end. World by world, so that nobody is moved about more than they
 * have to be: every preset, the largest rare event, and, where one of the presets did not hold, one thing at a time
 * turned down until it is known which of them helps. A livelier preset is left out once a calmer one had to be stopped.
 */
export function nextWorldStep(done: readonly Done[], can: Can, worlds: readonly EffectWorld[] = SPEED_WORLDS): WorldStep | null {
  const of = (step: WorldStep) => done.find(d => d.id === step.id)
  for (const { id: world, controls } of worlds) {
    const at = (preset: PresetId, more: Parameters<typeof speedStep>[2] = null) => speedStep(world, preset, more), stopped = (preset: PresetId) => of(at(preset))?.verdict === 'stopped'
    for (const preset of PRESET_IDS) {
      if (of(at(preset)) || (preset === 'immersive' && stopped('ambient')) || (preset === 'rave' && (stopped('ambient') || stopped('immersive')))) continue
      return at(preset)
    }
    const usual = of(at('immersive'))
    if (usual && usual.verdict !== 'stopped' && SPEED_SPOTS[world]?.event && !of(at('immersive', 'event'))) return at('immersive', 'event')
    const apart = takenApart(done, world)
    if (apart) {
      const whole = of(at(apart))!, look = PRESETS[apart].look
      let held = false
      for (const turn of TURNS) {
        const step = at(apart, turn), was = of(step)
        if (was) { held ||= smooth(was); continue }
        if (turn === 'corners' && !can.corners) continue
        if (turn.startsWith('detail-') && (!SPEED_SPOTS[world]?.detail || (['detail-1', 'detail-2'] as const).some(less => less < turn && smooth(of(at(apart, less)))))) continue
        if (turn === 'particles' && (!controls.includes('particles') || look.particles <= LEFT)) continue
        if (turn === 'creatures' && (!controls.includes('creatures') || look.creatures <= LEFT)) continue
        if (turn === 'sisters' && !whole.sisters) continue
        // Only where nothing by itself was enough.
        if (turn === 'all' && held) continue
        return step
      }
    }
    if (can.own > can.target && smooth(usual) && !of(at('immersive', 'own'))) return at('immersive', 'own')
  }
  return null
}
/** How many steps there will be at least, for whoever waits. */
export const leastSteps = (can: Can, worlds: readonly EffectWorld[] = SPEED_WORLDS) => {
  const done: Done[] = []
  for (let step = nextWorldStep(done, can, worlds); step && done.length < 200; step = nextWorldStep(done, can, worlds)) done.push({ id: step.id, verdict: 'smooth', sisters: 0 })
  return done.length
}

// ----- what it says -----
const HELPS = 1.03
/** What was tried on the preset that did not hold, what helped most first: those that made it smooth, the least missed before the others, and then by the frames they gave. */
export function helped(result: Pick<WorldSpeedResult, 'steps'>, world: string): { turn: Turn; measure: WorldMeasure; smooth: boolean }[] {
  const apart = takenApart(result.steps, world), whole = apart && result.steps.find(m => m.id === speedStep(world, apart).id)
  if (!apart || !whole) return []
  return TURNS.flatMap(turn => { const measure = result.steps.find(m => m.id === speedStep(world, apart, turn).id); return measure ? [{ turn, measure, smooth: smooth(measure) }] : [] })
    .filter(t => t.smooth || t.measure.verdict !== 'stopped' && t.measure.fps >= whole.fps * HELPS).sort((a, b) => Number(b.smooth) - Number(a.smooth) || (a.smooth ? 0 : b.measure.fps - a.measure.fps))
}
/** What a device should begin with in the music worlds. */
export type WorldStart = {
  /** How much of what drifts and grows, 0 (all of it) to 3; it still gives way by itself when frames come late. */
  detail: Record<string, number>
  /** Worlds where the corners of the view are drawn more softly. */
  corners: string[]
  /** 72, or null for the headset's own rate. */
  rate: number | null
}
/** What this result speaks for: only what was seen to hold with the preset everybody begins with. Null when that was not measured everywhere. */
export function suggestedStart(result: WorldSpeedResult, worlds: readonly EffectWorld[] = SPEED_WORLDS): WorldStart | null {
  const start: WorldStart = { detail: {}, corners: [], rate: null }, of = (world: string, more: Turn | 'own' | null = null) => result.steps.find(m => m.id === speedStep(world, 'immersive', more).id)
  if (!result.immersive || !result.song || result.reduced) return null
  for (const { id } of worlds) {
    const usual = of(id)
    if (!usual) return null
    const levels = SPEED_SPOTS[id]?.detail
    if (smooth(usual)) { if (levels) start.detail[id] = 0; continue }
    const soft = of(id, 'corners')
    // The corners first: nobody who looks ahead sees those.
    if (soft && (smooth(soft) || soft.fps >= usual.fps * HELPS)) start.corners.push(id)
    if (levels) start.detail[id] = smooth(soft) ? 0 : [1, 2, 3].find(n => smooth(of(id, ('detail-' + n) as Turn))) ?? 3
  }
  // Its own rate only where that held in every world.
  if (result.own > FLOOR_RATE && result.target === FLOOR_RATE && !worlds.every(({ id }) => smooth(of(id, 'own')))) start.rate = FLOOR_RATE
  return start
}
/** Both sisters were at a booth in some step: without that, what was measured is not the most there is. */
export const bothPlayed = (result: Pick<WorldSpeedResult, 'steps'>) => result.steps.some(m => m.sisters > 1)
const list = (words: readonly string[]) => words.length < 2 ? words.join('') : words.slice(0, -1).join(', ') + ' and ' + words.at(-1)
/** What came of it, in a line for each world. */
export function worldSpeedLines(result: WorldSpeedResult, worlds: readonly EffectWorld[] = SPEED_WORLDS): string[] {
  const lines: string[] = [], { target } = result
  for (const { id, label } of worlds) {
    const presets = PRESET_IDS.flatMap(preset => { const m = result.steps.find(s => s.id === speedStep(id, preset).id); return m ? [{ preset, m }] : [] })
    if (!presets.length) continue
    const poor = presets.filter(p => !smooth(p.m)), event = result.steps.find(m => m.id === speedStep(id, 'immersive', 'event').id), apart = takenApart(result.steps, id), ways = helped(result, id)
    const what = !poor.length ? 'smooth at ' + target + (presets.length === PRESET_IDS.length ? ' in every preset' : ' in what was tried') : list(poor.map(p => PRESETS[p.preset].short + ' ' + Math.round(p.m.fps))) + ' of ' + target
    const tried = apart && TURNS.some(turn => result.steps.some(m => m.id === speedStep(id, apart, turn).id)), best = ways[0]
    const advice = !apart || !tried ? '' : !best ? '. Nothing it turned down helped' : best.smooth ? (best.turn === 'all' ? '. Smooth only with ' : '. Smooth with ') + TURN_LABELS[best.turn] : '. What helps most: ' + TURN_LABELS[best.turn] + ' (' + Math.round(best.measure.fps) + ')'
    lines.push(label + ': ' + what + advice + '.' + (event && !smooth(event) && !poor.some(p => p.preset === 'immersive') ? ' Its largest rare event: ' + Math.round(event.fps) + '.' : ''))
  }
  if (!lines.length) return ['Nothing was measured.']
  const own = result.steps.filter(m => stepOf(m.id)?.kind === 'own')
  if (own.length) lines.push(own.every(smooth) ? 'There is room for ' + result.own + ' frames a second' + (own.length < worlds.length ? ' in ' + list(own.map(m => nameOf(stepOf(m.id)!.world))) : '') + '.' : result.own + ' frames a second is too many for ' + list(own.filter(m => !smooth(m)).map(m => nameOf(stepOf(m.id)!.world))) + ': 72 is steadier.')
  if (!result.song) lines.push('Its song could not be heard here, so this was measured in silence.')
  if (!bothPlayed(result)) lines.push('The sisters were not both at a booth, so it was easier than it gets. Join your room first and both play.')
  if (result.reduced) lines.push('Reduced effects is on here, so less moved than usual.')
  if (result.steps.some(m => m.turned > 40)) lines.push('The booth was out of view for part of it, so some of this may flatter.')
  if (result.end === 'interrupted') lines.push('The page closed before the end.')
  else if (result.end !== 'finished') lines.push('It was stopped before its end.')
  return lines
}
const DEVICES: Record<WorldSpeedResult['device'], string> = { quest2: 'Quest 2', quest3: 'Quest 3', headset: 'Headset', desktop: 'Desktop' }
export const worldSpeedTitle = (r: Pick<WorldSpeedResult, 'device' | 'immersive'>) => DEVICES[r.device] + (r.immersive ? ' in VR' : r.device === 'desktop' ? '' : ', flat page')
/** The whole result as plain text. */
export function worldSpeedReport(r: WorldSpeedResult): string {
  const pad = (v: string | number, n: number) => String(v).padStart(n), start = suggestedStart(r)
  return [
    'Music worlds speed test \u00b7 ' + worldSpeedTitle(r) + ' \u00b7 ' + r.at.slice(0, 16).replace('T', ' ') + ' UTC \u00b7 build ' + r.build,
    'held to ' + r.target + ' frames a second' + (r.own !== r.target ? ' (its own rate is ' + r.own + ')' : '') + ', ' + r.pixels.join(' x ') + (r.immersive ? ' an eye' : '') + ' \u00b7 song ' + (r.song ? 'heard' : 'not heard') + (r.soft ? ' \u00b7 reduced flashing' : '') + (r.reduced ? ' \u00b7 reduced effects' : '') + ' \u00b7 ' + r.end,
    ...worldSpeedLines(r), ...(start ? ['begins with: ' + JSON.stringify(start)] : []), '',
    'step | fps | middle ms | slow ms | late % | script ms | gpu ms | draws | triangles | sisters | booth out of view % | verdict',
    ...r.steps.map(m => [m.id.padEnd(28), pad(m.fps, 5), pad(m.middle, 5), pad(m.slow, 5), pad(m.late, 5), pad(m.script, 5), pad(m.gpu ?? '-', 5), pad(m.drawCalls, 4), pad(m.triangles, 7), m.sisters, pad(m.turned, 3), VERDICT_LABELS[m.verdict]].join(' | ')),
  ].join('\n')
}

// ----- as it is kept -----
/** Beside the rooms on the room service's own disk, one file for each account. */
export const WORLD_SPEED_FOLDER = '.world-speed-tests'
const NUMBERS: Record<string, number> = { frames: 1e5, fps: 1000, middle: 1e5, slow: 1e5, late: 100, script: 1e5, drawCalls: 1e6, triangles: 1e9, sisters: 2, turned: 100 }
const MAX_STEPS = 200
const number = (value: unknown, max: number, what: string) => { if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max) throw Error('Invalid speed test ' + what); return value }
const FLAGS = ['immersive', 'song', 'soft', 'reduced', 'corners'] as const
export function parseWorldSpeed(value: unknown): WorldSpeedResult {
  const row = exact(value, ['version', 'id', 'at', 'build', 'device', 'target', 'own', 'pixels', 'end', 'steps', ...FLAGS], 'speed test')
  const text = (v: unknown, ok: RegExp, what: string) => { if (typeof v !== 'string' || !ok.test(v)) throw Error('Invalid speed test ' + what); return v }
  if (row.version !== 1 || FLAGS.some(flag => typeof row[flag] !== 'boolean') || !Array.isArray(row.pixels) || row.pixels.length !== 2 || !Array.isArray(row.steps) || row.steps.length > MAX_STEPS) throw Error('Invalid speed test')
  if (!Object.hasOwn(DEVICES, String(row.device)) || !['finished', 'stopped', 'left', 'interrupted'].includes(row.end as string)) throw Error('Invalid speed test')
  const seen = new Set<string>(), steps = row.steps.map(raw => {
    const s = exact(raw, ['id', 'verdict', 'gpu', ...Object.keys(NUMBERS)], 'speed test step')
    if (typeof s.id !== 'string' || !stepOf(s.id) || seen.has(s.id) || typeof s.verdict !== 'string' || !Object.hasOwn(VERDICT_LABELS, s.verdict)) throw Error('Invalid speed test step')
    seen.add(s.id)
    for (const [key, max] of Object.entries(NUMBERS)) number(s[key], max, key)
    if (s.gpu !== null) number(s.gpu, 1e5, 'gpu')
    return s as unknown as WorldMeasure
  })
  return {
    version: 1, id: text(row.id, /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/, 'id'), at: text(row.at, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/, 'time'), build: text(row.build, /^[A-Za-z0-9._-]{1,40}$/, 'build'),
    device: row.device as WorldSpeedResult['device'], immersive: row.immersive as boolean, target: number(row.target, 240, 'rate'), own: number(row.own, 240, 'rate'), pixels: row.pixels.map(p => number(p, 20_000, 'size')) as [number, number],
    song: row.song as boolean, soft: row.soft as boolean, reduced: row.reduced as boolean, corners: row.corners as boolean, end: row.end as SpeedEnd, steps,
  }
}
