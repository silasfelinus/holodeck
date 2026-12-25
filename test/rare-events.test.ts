// Rare events (Conductor resonance-worlds t-012): the director that says when, and the three
// of the ocean: the Leviathan, the great spiral and the coral moon.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BUDGET } from '../packages/abyssal/detail.ts'
import { CROSSING, LONG, SPINE, aheadAt, ageAt, backAt, courseTo, girth, leviathan, seenAt, trailAt, wayAt } from '../packages/abyssal/leviathan.ts'
import { ARCH, LINTELS, PILLARS, WATERS, ground } from '../packages/abyssal/plan.ts'
import type { Vec3 } from '../packages/abyssal/plan.ts'
import { CORAL_MOON, GREAT_SPIRAL, LEVIATHAN, RARE_IN_THE_SEA, SeaWonders, WONDERS, strandAt } from '../packages/abyssal/wonders.ts'
import type { WonderId } from '../packages/abyssal/wonders.ts'
import { CAREFUL_EVERY_MS, EffectRack, FULL_PROFILE, REST, RareDirector, ResonanceEngine, SETTLE, SILENCE, defineRare } from '../packages/resonance/index.ts'
import type { EffectProfile, Rarity, Resonance, ResonanceEvent } from '../packages/resonance/index.ts'
import { seeded } from '../packages/space-couch/sculpt.ts'
import { RATE, carefulAt, hat, kick, play, quickAt, silence } from './fixtures/music.ts'

const DT = 100, on: Resonance = { ...SILENCE, active: 1, calm: 0 }
type Part = { seconds: number; sound: Partial<Resonance>; ends?: ResonanceEvent }
const verse = { intensity: 0.38, beatSure: 0.6, noteSure: 0.6 }, chorus = { intensity: 0.8, beatSure: 0.85, noteSure: 0.5 }, hush = { intensity: 0.12, beatSure: 0.4, noteSure: 0.8 }, rise = { intensity: 0.5, build: 0.7, beatSure: 0.7, noteSure: 0.5 }
/** Runs a director, or anything else that hears, through parts of a song. */
function hear(parts: readonly Part[], frame: (sound: Resonance, ms: number) => void) {
  for (const { seconds, sound, ends } of parts) for (let i = 0; i < seconds * 1000 / DT; i++) frame({ ...on, ...sound, events: ends && i === seconds * 1000 / DT - 1 ? [ends] : [] }, DT)
}
const song = (kind: number): Part[] => [
  [{ seconds: 40, sound: verse }, { seconds: 35, sound: chorus }, { seconds: 30, sound: verse }, { seconds: 35, sound: chorus }, { seconds: 14, sound: hush }, { seconds: 45, sound: chorus }, { seconds: 8, sound: {} }],
  [{ seconds: 30, sound: verse }, { seconds: 14, sound: rise, ends: 'drop' as const }, { seconds: 60, sound: chorus }, { seconds: 20, sound: hush }, { seconds: 14, sound: rise, ends: 'drop' as const }, { seconds: 60, sound: chorus }],
  [{ seconds: 60, sound: hush }, { seconds: 40, sound: verse }, { seconds: 60, sound: hush }, { seconds: 30, sound: verse }],
  [{ seconds: 40, sound: verse }, { seconds: 16, sound: rise, ends: 'crescendo' as const }, { seconds: 50, sound: chorus }, { seconds: 40, sound: verse }, { seconds: 50, sound: chorus }],
][kind % 4]!
/** Eleven songs, about forty minutes. */
const ALBUM = [0, 1, 2, 3, 0, 0, 3, 1, 2, 1, 0].map(song)
function album(random: () => number, rarity: Rarity = 'sometimes') {
  const director = new RareDirector(WONDERS, random), came: { id: string; at: number; song: number }[] = []; let now = 0
  ALBUM.forEach((parts, i) => hear(parts, (sound, ms) => { now += ms / 1000; const began = director.update(sound, ms, { rarity, gentle: false }); if (began) came.push({ id: began.id, at: now, song: i }) }))
  return { came, long: now }
}

test('over an album nothing rare is predictable, and nothing comes twice within its cooldown', () => {
  const plays = Array.from({ length: 60 }, (_, i) => album(seeded(i * 7919 + 3))), all = plays.flatMap(p => p.came)
  assert.ok(plays[0]!.long > 2100)
  for (const { came } of plays) {
    assert.ok(came.length <= 5, 'rare: ' + came.length)
    came.forEach((c, i) => {
      assert.ok(c.at > SETTLE); const before = came[i - 1], same = came.slice(0, i).findLast(b => b.id === c.id), lasts = (id: string) => WONDERS.find(w => w.id === id)!.lasts
      if (before) assert.ok(c.at - before.at > lasts(before.id) + REST - 1, 'one at a time, and a rest between them')
      if (same) assert.ok(c.at - same.at >= lasts(c.id) + WONDERS.find(w => w.id === c.id)!.cooldown - 1, c.id + ' again after ' + (c.at - same.at))
    })
  }
  const mean = all.length / plays.length; assert.ok(mean > 2 && mean < 4.5, `${mean} an album`)
  for (const { id } of WONDERS) assert.ok(plays.filter(p => p.came.some(c => c.id === id)).length > 15, id + ' does come')
  // Nobody who knows the album can say when: no song has the same thing in it more than two times in three.
  for (const { id } of WONDERS) for (let k = 0; k < ALBUM.length; k++) { const share = plays.filter(p => p.came.some(c => c.id === id && c.song === k)).length / plays.length; assert.ok(share < 0.67, `${id} in song ${k}: ${share}`) }
  assert.ok(new Set(plays.map(p => p.came.map(c => c.id + c.song).join())).size > 40, 'hardly two evenings alike')
})

test('each waits for its own moment in the music', () => {
  const always = () => 0, warm: Part = { seconds: SETTLE + 2, sound: { intensity: 0.5, beatSure: 0.5 } }
  const first = (...parts: Part[]) => { const director = new RareDirector(WONDERS, always); let id: string | null = null; hear([warm, ...parts], (sound, ms) => { id ??= director.update(sound, ms)?.id ?? null }); return id }
  assert.equal(first({ seconds: 5, sound: rise }), LEVIATHAN.id); assert.equal(first({ seconds: 1, sound: verse, ends: 'crescendo' }), LEVIATHAN.id)
  assert.equal(first({ seconds: 6, sound: verse }, { seconds: 8, sound: chorus }), LEVIATHAN.id, 'from quiet to the full height of the song')
  assert.equal(first({ seconds: 1, sound: verse, ends: 'drop' }), GREAT_SPIRAL.id); assert.equal(first({ seconds: 1, sound: { intensity: 0.5, beatSure: 0.1 }, ends: 'drop' }), null, 'a crash with no beat is no dance')
  assert.equal(first({ seconds: 44, sound: { ...chorus, intensity: 0.6 } }), GREAT_SPIRAL.id)
  assert.equal(first({ seconds: 9, sound: { ...chorus, intensity: 0.6 } }, { seconds: 7, sound: hush }), CORAL_MOON.id); assert.equal(first({ seconds: 9, sound: { ...chorus, intensity: 0.6 } }, { seconds: 7, sound: { ...hush, noteSure: 0.1 } }), null, 'a hush with no notes in it is only an end')
  assert.equal(first({ seconds: 50, sound: { intensity: 0.4, beatSure: 0.1, noteSure: 0.8 } }), CORAL_MOON.id)
  assert.equal(first({ seconds: 60, sound: { intensity: 0.5, beatSure: 0.6, noteSure: 0.5 } }), null, 'nothing for a song that just goes on')
  // Not in the first minute, and not at all for somebody who wants none.
  const early = new RareDirector(WONDERS, always); hear([{ seconds: 20, sound: rise, ends: 'crescendo' }], (s, ms) => assert.equal(early.update(s, ms), null))
  const never = new RareDirector(WONDERS, always); hear(ALBUM[1]!, (s, ms) => assert.equal(never.update(s, ms, { rarity: 'never', gentle: false }), null))
  const off = new RareDirector(WONDERS, always); off.invite(); hear(ALBUM[1]!, (s, ms) => assert.equal(off.update(s, ms, { rarity: null, gentle: false }), null, 'effects off: not even called'))
})

test('luck: a moment that passes makes the next likelier, a call makes it certain, and neither hurries a cooldown', () => {
  const spec = defineRare({ id: 'test-event', label: 'x', follows: 'y', moments: [{ on: ['drop'], now: { least: { active: 0.5 }, seconds: 0 } }], chance: 0.2, lasts: 10, cooldown: 400 })
  let asked = 0; const rolls: number[] = [], director = new RareDirector([spec], () => { asked++; return 0.5 }), drop: Part = { seconds: 62, sound: {}, ends: 'drop' }
  hear([{ seconds: SETTLE, sound: {} }], (s, ms) => director.update(s, ms))
  for (let i = 0; i < 6 && !director.came['test-event']; i++) { hear([drop], (s, ms) => director.update(s, ms)); rolls.push(asked) }
  assert.deepEqual(rolls, [1, 2, 3, 4, 6], 'at 20, 28, 36, 44 and then 52 in a hundred, and once more for which side it comes from')
  hear([{ seconds: 12, sound: {} }], (s, ms) => director.update(s, ms)); assert.equal(director.running, null)
  director.invite(); hear([drop, drop], (s, ms) => director.update(s, ms)); assert.equal(director.came['test-event'], 1, 'called too soon')
  hear([{ seconds: 400, sound: {} }], (s, ms) => director.update(s, ms)); director.invite(); hear([drop], (s, ms) => director.update(s, ms)); assert.equal(director.came['test-event'], 2); assert.equal(asked, 7, 'no lot was drawn for it, only its side')
  assert.throws(() => defineRare({ ...spec, cooldown: 5 }), /stay away/); assert.throws(() => defineRare({ ...spec, moments: [{ now: { seconds: 3 } }] }), /always there/); assert.throws(() => defineRare({ ...spec, moments: [{ now: { least: { loudness: 1 } as never, seconds: 3 } }] }), /unknown signal/)
})

/** An original piece: a quiet tune, a rise of fourteen seconds, all of it at once, and a hush. */
function piece() {
  const beat = 0.5, s = silence(74), chords = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], tune = [69, 72, 76, 74, 72, 67, 64, 67]
  for (let bar = 0; bar < 36; bar++) {
    const at = bar * 2, part = bar < 8 ? 'quiet' : bar < 15 ? 'rise' : bar < 28 ? 'full' : 'hush', up = part === 'quiet' ? 0.05 : part === 'rise' ? 0.06 * 1.33 ** (bar - 8) : part === 'full' ? 0.6 : 0.045
    for (const n of chords[bar % 4]!) play(s, n, at, at + 1.95, up * 0.5)
    for (let i = 0; i < 4; i++) { const t = at + i * beat; play(s, tune[(bar * 4 + i) % 8]!, t, t + 0.45, up * 0.7); if (part === 'full') { kick(s, t, 0.7); hat(s, t + 0.25, 0.4) } else if (part === 'rise') hat(s, t, up * 0.6) }
  }
  let most = 0; for (const v of s) most = Math.max(most, Math.abs(v)); for (let i = 0; i < s.length; i++) s[i]! *= 0.9 / most
  return s
}
test('played for real, the engine hears the moments: the rise calls the Leviathan, and the hush the moon', () => {
  const samples = piece(), engine = new ResonanceEngine(), whale = new RareDirector([LEVIATHAN], () => 0), moon = new RareDirector([CORAL_MOON], () => 0), came: Record<string, number> = {}; let read = -Infinity
  whale.invite(); moon.invite()
  for (let t = 0; t < 74000; t += 1000 / 60) {
    const end = Math.round(t * RATE / 1000), due = t - read >= CAREFUL_EVERY_MS; if (due) read = t
    const sound = engine.update({ quick: quickAt(samples, end), careful: due ? carefulAt(samples, end) : null, sampleRate: RATE, nowMs: t, position: t / 1000, piece: 'a' })
    for (const director of [whale, moon]) { const began = director.update(sound, 1000 / 60); if (began) came[began.id] ??= t / 1000 }
  }
  assert.ok(came[LEVIATHAN.id]! > 20 && came[LEVIATHAN.id]! < 38, 'in the rise or as it breaks: ' + JSON.stringify(came)); assert.ok(came[CORAL_MOON.id]! > 58 && came[CORAL_MOON.id]! < 68, 'in the hush: ' + JSON.stringify(came))
})

const EYES: Vec3[] = [[0, 1.2, -3.4], [0, 1.65, -29], [-29.6, 10.3, 6.2], [0, 28.6, 0], [14, 20, -10], [-30, 4, 30], [0, 3, 60], [10, 12, 24]]
test('the Leviathan comes over whoever is there, and touches neither them, nor stone, nor ground', () => {
  for (const eyes of EYES) for (const seed of [0.2, 0.8]) {
    const course = courseTo(eyes, seed); let least = Infinity
    for (let age = 2; age < CROSSING; age += 0.4) {
      const back = backAt(course, age, age / 5); assert.equal(back.length, SPINE)
      let long = 0; back.forEach(({ at, side, up }, i) => {
        assert.ok([...at, ...side, ...up].every(Number.isFinite)); assert.ok(Math.abs(Math.hypot(...side) - 1) < 1e-6 && Math.abs(side[0] * up[0] + side[1] * up[1] + side[2] * up[2]) < 1e-6)
        if (i) long += Math.hypot(...at.map((v, k) => v - back[i - 1]!.at[k]!))
        const [x, y, z] = at, low = y - girth(i / (SPINE - 1))[1] * 1.24; least = Math.min(least, Math.hypot(x - eyes[0], y - eyes[1], z - eyes[2]))
        if (seenAt(age) > 0.05) assert.ok(low - ground(x, z) > 0.8, `on the ground at ${at}`)
        if (Math.hypot(x, z) < 16) assert.ok(low > 8.6, `in the lintels at ${at}`)
        if (Math.abs(z - ARCH.z) < 2.5) assert.ok(low > 6.6 + Math.sqrt(Math.max(0, 7.3 ** 2 - x * x)), `in the arch at ${at}`)
      })
      assert.ok(Math.abs(long - LONG) < LONG * 0.06, `${long} m long`)
    }
    assert.ok(least > 6.5, `${least} m from somebody at ${eyes}`); if (Math.abs(eyes[0]) < 9 && eyes[2] > -12 && eyes[2] < 26) assert.ok(least < 15, `${least} m is not over their head`)
  }
  assert.ok(LINTELS.length); assert.ok(seenAt(0) === 0 && seenAt(24) === 1 && seenAt(CROSSING) === 0); assert.ok(Math.abs(aheadAt(ageAt(12)) - 12) < 1e-6)
  // What falls from it starts where it has been, and only then.
  const course = courseTo([0, 1.2, -3.4], 0.2), early = trailAt(course, 15), late = trailAt(course, 45); assert.ok(early.some(t => t[3] < 0) && late.every(t => t[3] > 0)); assert.ok(late.every(t => t[1] > 9)); assert.deepEqual(wayAt(course, 0).map(v => Math.round(v * 10) / 10), [0, 14.5, -3.4])
})

test('it is one whole mesh, and there is room for it on a Quest 2', () => {
  const s = leviathan(), n = s.positions.length / 3
  for (const list of [s.positions, s.normals, s.colors, s.own]) assert.ok(list.every(Number.isFinite)); assert.ok(s.indices.every(i => i < n)); assert.equal(s.colors.length, n * 4); assert.equal(s.own.length, n * 2)
  assert.ok(Math.max(...s.positions.filter((_, i) => i % 3 === 2)) <= 1.06)
  // With what the widest view had before it: 284,000 and the plankton's 2,520 more, and 66 draws.
  assert.ok(RARE_IN_THE_SEA.cost.triangles + 286_520 < BUDGET.triangles, `${RARE_IN_THE_SEA.cost.triangles}`); assert.ok(RARE_IN_THE_SEA.cost.draws + 68 < BUDGET.draws)
})

test('the great spiral winds inside the pillars and over the lintels', () => {
  for (let school = 0; school < 3; school++) for (let i = 0; i <= 100; i++) for (const aside of [-1.6, 0, 1.6]) for (const now of [0, 11, 40]) {
    const [x, y, z] = strandAt(school, i / 100, now * 0.24, aside); assert.ok(y > 3.3 && y < WATERS.ceiling)
    if (y < 8.4) for (const p of PILLARS) assert.ok(Math.hypot(p.at[0] - x, p.at[2] - z) > 0.8, `in a pillar at ${[x, y, z]}`)
  }
})

function sea(profile: EffectProfile = FULL_PROFILE) { const rack = new EffectRack(), wonders = new SeaWonders(() => 0); wonders.mount(rack, () => [0, 1.2, -3.4]); return { wonders, rack, run: (seconds: number, see: (age: number) => void = () => {}, p = profile) => { for (let t = 0; t < seconds; t += 0.05) { rack.update({ ...on, beat: 1, intensity: 1, home: 9 }, p, 50); see(t) } } } }
test('each comes and goes softly, and the sea is as it was afterwards', () => {
  for (const { id, lasts } of WONDERS) {
    const { wonders, run } = sea(), rest = JSON.stringify({ ...wonders.now, pulse: 0, run: 0, turned: 0 }), voices: boolean[] = []; let before = { ...wonders.now }, most = 0
    run(1); wonders.onVoice = (_, going) => voices.push(going); wonders.show(id as WonderId, [0, 1.2, -3.4])
    // Nothing that fills the view may change by a tenth of itself in a tenth of a second, let alone flash.
    run(lasts + 1, () => { for (const key of ['night', 'spiral', 'whale', 'snow', 'pearls', 'flee'] as const) { assert.ok(Math.abs(wonders.now[key] - before[key]) < 0.05, `${key} jumps`); most = Math.max(most, wonders.now[key]) } before = { ...wonders.now } })
    assert.ok(most > 0.95, id); assert.equal(wonders.on, null); assert.equal(JSON.stringify({ ...wonders.now, pulse: 0, run: 0, turned: 0 }), rest); assert.deepEqual(voices, id === LEVIATHAN.id ? [false, true] : [])
  }
})
test('whoever turns the effects off, wants no creatures or leaves is left alone', () => {
  const one = sea(); one.run(1); one.wonders.show(CORAL_MOON.id, [0, 1, 0]); one.run(20); assert.ok(one.wonders.now.night > 0.9)
  one.run(4, () => {}, { ...FULL_PROFILE, reacting: false }); assert.ok(one.wonders.now.night < 0.02)
  const away = sea(); away.run(1); away.wonders.show(LEVIATHAN.id, [0, 1, 0]); away.run(20); const [x, y, z] = away.wonders.aside([2, 21, 10]); assert.ok(Math.hypot(x, y, z) > 1, 'jellyfish give way'); assert.deepEqual(away.wonders.aside([40, 3, -40]).map(v => v + 0), [0, 0, 0])
  away.wonders.leave(); assert.equal(away.wonders.on, null); assert.equal(away.wonders.now.whale, 0); assert.equal(away.rack.list().length, 0)
  const alone = sea({ ...FULL_PROFILE, settings: { ...FULL_PROFILE.settings, creatures: 0 } }), play = (parts: Part[]) => hear(parts, (s, ms) => alone.rack.update(s, { ...FULL_PROFILE, settings: { ...FULL_PROFILE.settings, creatures: 0 } }, ms))
  play([{ seconds: 70, sound: verse }, { seconds: 10, sound: rise, ends: 'crescendo' }, { seconds: 2, sound: chorus, ends: 'drop' }]); assert.equal(alone.wonders.on, null)
  play([{ seconds: 10, sound: chorus }, { seconds: 8, sound: hush }]); assert.equal(alone.wonders.on, CORAL_MOON.id, 'a moon is no creature')
})
