// The sisters' dances (Conductor resonance-worlds t-013) on made-up music, on
// the bones of both sisters' real rigs (names, places and turns only). What
// they look like in a headset still needs eyes.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  B, Counts, DANCE_BONES, DROPS, DanceRig, Dancer, FASTEST, FLOURISHES, LEFT, LOWERS, POSE_SIZE, RIGHT, S, SISTERS_DANCE, SLOWEST, TOUCH, Troupe, UPPERS, atEase, mirror,
} from '../packages/choreography/index.ts'
import type { Pose, Side, Slug } from '../packages/choreography/index.ts'
import type { RestBone } from '../packages/choreography/rig.ts'
import { EffectRack, FULL_PROFILE, SILENCE } from '../packages/resonance/index.ts'
import type { Resonance, ResonanceEvent } from '../packages/resonance/index.ts'

const RIGS = JSON.parse(readFileSync(new URL('./fixtures/sister-rigs.json', import.meta.url), 'utf8')) as Record<Slug, RestBone[]>
const SLUGS: Slug[] = ['serendipity', 'sabrina']
const rigFor = (slug: Slug) => DanceRig.read(RIGS[slug], 0.01)!
const at = (rig: DanceRig, bone: typeof DANCE_BONES[number]) => rig.places[DANCE_BONES.indexOf(bone)]!
const apart = (a: readonly number[], b: readonly number[]) => Math.hypot(...a.map((v, i) => v - b[i]!))

type Song = { bpm: (t: number) => number | null; intensity?: (t: number) => number; build?: (t: number) => number; events?: [number, ResonanceEvent][]; sure?: (t: number) => number; jitter?: number }
/** Plays signals as the engine gives them, frame by frame. */
function perform(troupe: Troupe, seconds: number, song: Song, each: (t: number, sound: Resonance, beats: number) => void, { fps = 72, from = 0, reacting = true } = {}) {
  let beats = 0
  for (let f = 0; f < seconds * fps; f++) {
    const t = from + f / fps, bpm = song.bpm(t), before = t - 1 / fps
    if (bpm !== null) beats += bpm / 60 / fps
    // The engine nudges its beat now and then; a body should not show it.
    const heard = beats + (song.jitter ?? 0) * Math.sin(Math.floor(t / 1.7) * 12.9)
    const sound: Resonance = { ...SILENCE, active: 1, calm: 0, bpm, beatSure: song.sure?.(t) ?? (bpm === null ? 0 : 0.8), beatPhase: ((heard % 1) + 1) % 1, beatCount: Math.floor(heard),
      intensity: song.intensity?.(t) ?? 0.6, build: song.build?.(t) ?? 0, hitMid: Math.exp(-((beats % 2) * 5)), events: (song.events ?? []).filter(([when]) => when > before && when <= t).map(([, name]) => name) }
    troupe.update(sound, reacting, 1000 / fps)
    each(t, sound, beats)
  }
}

test('every move is home on its first count, comes round, and can be mirrored', () => {
  for (const slug of SLUGS) {
    const counts = new Counts(TOUCH[slug])
    for (const move of [...LOWERS, ...UPPERS]) {
      const [a, b] = [atEase(), atEase()]
      counts.t = 0; move.draw(a, counts); counts.t = 8; move.draw(b, counts)
      for (let i = 0; i < POSE_SIZE; i++) assert.ok(Math.abs(a[i]! - b[i]!) < 1e-9, move.id + ' is another pose after eight counts')
      const there = mirror(a, atEase()), back = mirror(there, atEase())
      assert.deepEqual([...back].map(v => v + 0), [...a].map(v => v + 0))
      assert.ok(move.from < move.to && move.likes.serendipity + move.likes.sabrina > 0)
    }
  }
  assert.equal(new Set([...LOWERS, ...UPPERS, ...FLOURISHES, ...DROPS.sabrina, ...DROPS.serendipity].map(m => m.id)).size, LOWERS.length + UPPERS.length + FLOURISHES.length + 4)
})

test('on both rigs hands reach where a pose puts them, feet stay on the floor and knees never lock backwards', () => {
  for (const slug of SLUGS) {
    const rig = rigFor(slug), counts = new Counts(TOUCH[slug])
    for (const move of [...LOWERS, ...UPPERS]) for (let t = 0; t < 8; t += 0.125) {
      const pose = atEase(); counts.t = t; move.draw(pose, counts); rig.solve(pose)
      for (const turn of rig.turns) assert.ok(turn.every(Number.isFinite) && Math.abs(Math.hypot(...turn) - 1) < 1e-6, move.id)
      for (const [side, arm, hand, up, knee, foot, toe] of [[LEFT, 'LeftArm', 'LeftHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase'], [RIGHT, 'RightArm', 'RightHand', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase']] as const) {
        const upper = apart(at(rig, arm), at(rig, side ? 'RightForeArm' : 'LeftForeArm')) + apart(at(rig, side ? 'RightForeArm' : 'LeftForeArm'), at(rig, hand))
        const asked = Math.hypot(pose[S('hx', side)]!, pose[S('hy', side)]!, pose[S('hz', side)]!) * upper
        // Lower than her shoulder the collarbone rests, so the distance is exactly what was asked.
        if (asked > upper * 0.47 && asked < upper * 0.99 && pose[S('hy', side)]! < -0.1 && pose[S('hz', side)]! < 0.25 && !pose[S('shrug', side)]) assert.ok(Math.abs(apart(at(rig, arm), at(rig, hand)) - asked) < 0.006, move.id + ' hand at ' + t)
        assert.ok(at(rig, toe)[1] > 0.005, `${slug} ${move.id}: toes through the floor at ${t}`)
        assert.ok(at(rig, foot)[1] > 0.05, `${slug} ${move.id}: ankle through the floor at ${t}`)
        // The knee is in front of the line from hip to ankle, along the way the foot points.
        const [h, k, a] = [at(rig, up), at(rig, knee), at(rig, foot)], along = (h[1] - k[1]) / (h[1] - a[1])
        assert.ok(k[2] - (h[2] + (a[2] - h[2]) * along) > -0.02, `${slug} ${move.id}: knee bends backwards at ${t}`)
      }
      // Nothing goes through her: hands keep out of the head and the chest.
      for (const hand of ['LeftHand', 'RightHand'] as const) {
        const head = at(rig, 'Head'), chest = at(rig, 'Spine01')
        assert.ok(apart(at(rig, hand), [head[0], head[1] + 0.1, head[2] + 0.03]) > 0.13, `${slug} ${move.id}: ${hand} in her head at ${t}`)
        assert.ok(apart(at(rig, hand), chest) > 0.15, `${slug} ${move.id}: ${hand} in her chest at ${t}`)
      }
    }
  }
  assert.equal(DanceRig.read(RIGS.sabrina.filter(b => b.name !== 'neck'), 0.01), null, 'a rig without the bones is left alone')
})

test('they keep the count at every tempo from 60 to 180, a fast song at half its beats', () => {
  for (let bpm = 60; bpm <= 180; bpm += 10) {
    const troupe = new Troupe(bpm); let worst = 0
    perform(troupe, 16, { bpm: () => bpm, jitter: 0.04 }, (t, _, beats) => {
      if (t < 5) return
      const { count, pace } = troupe.clock, per = bpm > FASTEST ? 2 : 1
      assert.ok(pace >= SLOWEST && pace <= FASTEST, bpm + ' danced at ' + pace)
      const off = Math.abs(((count * per - beats) % 1 + 1.5) % 1 - 0.5)
      worst = Math.max(worst, off * 60000 / bpm)
    })
    assert.equal(troupe.dancing, 1)
    assert.ok(worst < 60, `${bpm}: ${worst.toFixed(0)} ms from the beat`)
  }
})

test('nothing jumps: hands, feet and hips move at human speeds through tempo changes, sections and drops', () => {
  for (const [seed, bpm] of [[1, 62], [2, 96], [3, 118], [4, 128], [5, 140], [6, 176]] as const) {
    const troupe = new Troupe(seed), rigs = { serendipity: rigFor('serendipity'), sabrina: rigFor('sabrina') }
    const last: Record<string, number[]> = {}, fastest: Record<string, number> = {}
    perform(troupe, 60, { bpm: t => t < 40 ? bpm : bpm * 1.12, jitter: 0.05, intensity: t => t < 20 ? 0.3 : 0.95, build: t => t > 14 && t < 20 ? (t - 14) / 6 : 0,
      events: [[9.3, 'section'], [20.1, 'drop'], [20.2, 'section'], [22, 'drop'], [31.7, 'section'], [44.05, 'section'], [45, 'drop']] }, t => {
      for (const slug of SLUGS) {
        const rig = rigs[slug]; rig.solve(troupe.pose(slug))
        for (const bone of ['Hips', 'Head', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot'] as const) {
          const key = slug + ' ' + bone, here = [...at(rig, bone)]
          if (last[key] && t > 4) { const speed = apart(here, last[key]!) * 72; if (speed > (fastest[key] ?? 0)) { fastest[key] = speed } }
          last[key] = here
        }
      }
    })
    for (const [key, speed] of Object.entries(fastest)) {
      const most = key.endsWith('Hand') ? 9.8 : key.endsWith('Foot') ? 4.5 : 2.6
      assert.ok(speed < most, `${bpm} a minute, ${key}: ${speed.toFixed(1)} m/s`)
    }
  }
})

test('planted feet stay put: a foot that slides is lifted', () => {
  const troupe = new Troupe(8), rig = rigFor('sabrina'); let before: { place: number[]; toe: number[] }[] = [], slid = 0, frames = 0
  perform(troupe, 60, { bpm: () => 110, intensity: () => 0.7 }, t => {
    rig.solve(troupe.pose('sabrina'))
    const now = (['LeftToeBase', 'RightToeBase'] as const).map(b => ({ place: [...at(rig, b)], toe: [] }))
    if (t > 5) for (const side of [0, 1]) { frames++; const a = now[side]!.place, b = before[side]!.place; if (a[1]! < 0.05 && Math.hypot(a[0]! - b[0]!, a[2]! - b[2]!) * 72 > 0.35) slid++ }
    before = now
  })
  assert.ok(slid / frames < 0.04, `sliding ${(100 * slid / frames).toFixed(1)}% of the time`)
})

test('new moves come with the bar and the phrase, and at once with a new part of the song', () => {
  const troupe = new Troupe(11), changes: { t: number; count: number; what: string }[] = []; let was = ''
  perform(troupe, 60, { bpm: () => 120, events: [[33, 'section']] }, t => {
    const n = troupe.dancers.sabrina.now
    const what = n ? n.lower + '+' + n.upper : ''
    if (what !== was) { changes.push({ t, count: troupe.clock.count, what }); was = what }
  })
  const steady = changes.filter(c => c.t > 4 && c.t < 32)
  assert.ok(steady.length >= 3, 'moves change')
  for (const c of steady) assert.ok(Math.abs((c.count - steady[0]!.count) % 8) < 0.05 || Math.abs((c.count - steady[0]!.count) % 8 - 8) < 0.05, 'on an eight: ' + c.count)
  assert.ok(changes.some(c => c.t > 33 && c.t < 35.4), 'and with the next bar after the section')
})

test('a rise lifts their arms, and a drop sets each off in her own way within a beat', () => {
  const troupe = new Troupe(21), high: number[] = [], rig = rigFor('serendipity'); let marks: (string | null)[] = [], air = 0
  perform(troupe, 30, { bpm: () => 124, build: t => t > 14 && t < 22 ? (t - 14) / 8 : 0, intensity: t => t < 14 ? 0.35 : 0.8, events: [[22, 'drop'], [22.4, 'section']] }, t => {
    rig.solve(troupe.pose('serendipity'))
    if (t > 21.5 && t < 22) high.push(Math.min(at(rig, 'LeftHand')[1], at(rig, 'RightHand')[1]) - at(rig, 'Head')[1])
    if (Math.abs(t - 22.45) < 0.0075) marks = SLUGS.map(s => troupe.dancers[s].now?.moment ?? null)
    if (t > 22 && t < 23) air = Math.max(air, troupe.pose('serendipity')[B.air]!)
  })
  assert.ok(Math.min(...high) > 0.05, 'both hands above her head at the top of the rise')
  for (const [i, slug] of SLUGS.entries()) assert.ok(DROPS[slug].some(m => m.id === marks[i]), slug + ' did ' + marks[i])
  assert.ok(air > 0.08, 'Serendipity leaves the floor')
})

test('two hours of music without a phrase that comes back, and hardly a pair of moves', () => {
  for (const slug of SLUGS) {
    const dancer = new Dancer(slug, 5), seen = new Map<string, number>(), pairs = new Map<string, number>(); let soonest = Infinity
    let count = 0
    for (let phrase = 0; phrase < 450; phrase++, count += 32) {
      const level = 0.55 + 0.35 * Math.sin(phrase / 5)
      if (phrase % 3 === 0) dancer.refresh(count, level)
      const eights = dancer.compose(count, level), name = eights.map(e => `${e.lower.id}/${e.upper.id}`).join(' ')
      assert.equal(eights.length, 4)
      assert.ok(!seen.has(name), `${slug}: phrase ${phrase} is phrase ${seen.get(name)} again: ${name}`)
      seen.set(name, phrase)
      for (const pair of new Set(eights.map(e => e.lower.id + '/' + e.upper.id))) { if (pairs.has(pair)) soonest = Math.min(soonest, phrase - pairs.get(pair)!); pairs.set(pair, phrase) }
      for (const e of eights) assert.ok(e.lower.likes[slug] > 0 && e.upper.likes[slug] > 0)
    }
    assert.ok(pairs.size > 110, slug + ' danced ' + pairs.size + ' different pairs')
    // At 120 a minute a phrase is 16 seconds.
    assert.ok(soonest >= 20, `${slug}: a pair came back after ${soonest} phrases`)
  }
})

test('each has a style of her own, and they fall into step now and then', () => {
  const counted: Record<Slug, Map<string, number>> = { serendipity: new Map(), sabrina: new Map() }, moving = { serendipity: 0, sabrina: 0 }
  const troupe = new Troupe(31); let together = 0, frames = 0, was: Record<Slug, number> = { serendipity: 0, sabrina: 0 }
  perform(troupe, 400, { bpm: () => 116, intensity: t => 0.5 + 0.4 * Math.sin(t / 20) }, t => {
    if (t < 5) return
    frames++; if (troupe.together) together++
    for (const slug of SLUGS) {
      const id = troupe.dancers[slug].now!.upper; counted[slug].set(id, (counted[slug].get(id) ?? 0) + 1)
      const y = troupe.pose(slug)[B.py]!; moving[slug] += Math.abs(y - was[slug]); was[slug] = y
    }
  }, { fps: 36 })
  assert.ok(together / frames > 0.1 && together / frames < 0.55, 'together ' + together / frames)
  const share = (slug: Slug, ids: string[]) => ids.reduce((n, id) => n + (counted[slug].get(id) ?? 0), 0) / frames
  const go = ['the-monkey', 'the-swim', 'hitch-hike', 'raise-the-roof', 'roll-the-hands', 'clap-along', 'fly-away', 'robot'], slink = ['velvet-arms', 'through-her-hair', 'come-closer', 'grand-reveal', 'frame-the-face', 'hands-on-hips', 'shoulder-roll']
  assert.ok(share('serendipity', go) > share('sabrina', go) * 1.4 && share('sabrina', slink) > share('serendipity', slink) * 1.4)
  assert.ok(moving.serendipity > moving.sabrina * 1.3, 'Serendipity bounces, Sabrina glides')
})

test('without a tempo they idle, a short gap is danced through, and settings are kept', () => {
  const troupe = new Troupe(41), when: Record<number, number> = {}
  perform(troupe, 60, { bpm: t => t < 5 || t > 40 ? null : 120, sure: t => t < 5 || t > 40 ? 0 : t > 20 && t < 24 ? 0.1 : 0.7 }, t => { when[Math.round(t)] = troupe.dancing })
  assert.equal(when[4], 0); assert.equal(when[12], 1); assert.equal(when[23], 1); assert.equal(when[55], 0)
  const hesitant = new Troupe(1); perform(hesitant, 12, { bpm: () => 120, sure: () => 0.22 }, () => {}); assert.equal(hesitant.dancing, 0, 'never on a guess')
  const off = new Troupe(1); perform(off, 12, { bpm: () => 120 }, () => {}, { reacting: false }); assert.equal(off.dancing, 0, 'effects off or reduced')
  const none = new Troupe(1); none.settings = { intensity: 0 }; perform(none, 12, { bpm: () => 120 }, () => {}); assert.equal(none.dancing, 0)
  const size = (intensity: number) => { const t = new Troupe(9); t.settings = { intensity }; perform(t, 20, { bpm: () => 120 }, () => {}); return t.size }
  assert.ok(size(0.2) < 0.4 && size(0.2) < size(0.6) - 0.15 && size(0.6) < size(1) - 0.1, 'a higher intensity dances bigger')
  const odd = new Troupe(1); odd.settings = { intensity: NaN }; perform(odd, 8, { bpm: () => 120 }, () => {}); assert.ok(odd.pose('sabrina').every(Number.isFinite))
})

test('it stands on the rack beside the other effects and costs nothing to draw', () => {
  const rack = new EffectRack(), troupe = new Troupe(1); let ran = 0
  rack.mount(SISTERS_DANCE, ({ sound, profile, deltaMs }) => { ran++; troupe.update(sound, profile.reacting, deltaMs) })
  rack.update(SILENCE, FULL_PROFILE, 14); assert.equal(ran, 1)
  assert.deepEqual(rack.cost(), { draws: 0, triangles: 0, particles: 0 })
})
