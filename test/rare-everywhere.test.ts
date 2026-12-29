// Rare events in every world (Conductor resonance-worlds t-023): how often somebody wants them,
// what all worlds remember together, and the calmer version of each.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ARCH, LINTELS, PILLARS, ground } from '../packages/abyssal/plan.ts'
import type { Vec3 } from '../packages/abyssal/plan.ts'
import { CROSSING, SPINE, backAt, besideTo, girth, seenAt } from '../packages/abyssal/leviathan.ts'
import { SeaWonders, WONDERS as SEA } from '../packages/abyssal/wonders.ts'
import { GLEN_WONDERS as GLEN, GlenWonders } from '../packages/faerie/wonders.ts'
import { BEACH_WONDERS as BEACH, BeachWonders } from '../packages/sunset/wonders.ts'
import { CAT_GOD, WONDERS as CLUB, ClubWonders } from '../packages/neon/wonders.ts'
import {
  ABYSSAL, CAREFUL_EVERY_MS, DEFAULT_SETTINGS, EFFECT_WORLDS, EffectRack, FAERIE, FULL_PROFILE, NEAR, NEON, RARE_CALENDAR_KEY, RARITIES, RARITY, REST, ROOMS, RareCalendar, RareDirector, ResonanceEngine, SETTLE, SILENCE, SUNSET,
  controlsOf, defineEffect, defineRare, parseSettings, rareWish, rarityOf, songKey, withPreset,
} from '../packages/resonance/index.ts'
import type { EffectProfile, RareSpec, Rarity, Resonance, ResonanceEvent } from '../packages/resonance/index.ts'
import { seeded } from '../packages/space-couch/sculpt.ts'
import { EffectProfiles } from '../apps/client/src/effectProfiles.ts'
import { RATE, carefulAt, hat, kick, noise, play as sing, quickAt, silence } from './fixtures/music.ts'

const DT = 100, on: Resonance = { ...SILENCE, active: 1, calm: 0 }
type Part = { seconds: number; sound: Partial<Resonance>; ends?: ResonanceEvent }
const verse = { intensity: 0.38, beatSure: 0.6, noteSure: 0.6 }, chorus = { intensity: 0.8, beatSure: 0.85, noteSure: 0.5 }, hush = { intensity: 0.12, beatSure: 0.4, noteSure: 0.8 }, rise = { intensity: 0.5, build: 0.7, beatSure: 0.7, noteSure: 0.5 }
/** Plays one song from its start: the same name has the same places in it. */
function play(piece: string, parts: readonly Part[], frame: (sound: Resonance, ms: number, at: number) => void) {
  let at = 0
  for (const { seconds, sound, ends } of parts) for (let i = 0; i < seconds * 1000 / DT; i++) { at += DT / 1000; frame({ ...on, ...sound, piece, position: at, events: ends && i === seconds * 1000 / DT - 1 ? [ends] : [] }, DT, at) }
}
const SONGS: Part[][] = [
  [{ seconds: 40, sound: verse }, { seconds: 35, sound: chorus }, { seconds: 30, sound: verse }, { seconds: 35, sound: chorus }, { seconds: 14, sound: hush }, { seconds: 45, sound: chorus }, { seconds: 8, sound: {} }],
  [{ seconds: 30, sound: verse }, { seconds: 14, sound: rise, ends: 'drop' }, { seconds: 60, sound: chorus }, { seconds: 20, sound: hush }, { seconds: 14, sound: rise, ends: 'drop' }, { seconds: 60, sound: chorus }],
  [{ seconds: 60, sound: hush }, { seconds: 40, sound: verse }, { seconds: 60, sound: hush }, { seconds: 30, sound: verse }],
  [{ seconds: 40, sound: verse }, { seconds: 16, sound: rise, ends: 'crescendo' }, { seconds: 50, sound: chorus }, { seconds: 40, sound: verse }, { seconds: 50, sound: chorus }],
]
const ORDER = [0, 1, 2, 3, 0, 0, 3, 1, 2, 1, 0]
const WORLDS: [string, readonly RareSpec[]][] = [['ocean', SEA], ['glen', GLEN], ['club', CLUB], ['beach', BEACH]]

test('from never to often, in every world: more of them, and still no song that always has one', () => {
  for (const [name, specs] of WORLDS) {
    const mean: Partial<Record<Rarity, number>> = {}
    for (const rarity of RARITIES) {
      const plays = 24, tally: Record<string, number> = {}; let all = 0
      for (let n = 0; n < plays; n++) {
        const director = new RareDirector(specs, seeded(n * 7919 + 3))
        ORDER.forEach((kind, i) => play('album:' + i, SONGS[kind]!, (sound, ms) => { const began = director.update(sound, ms, { rarity, gentle: false }); if (began) { all++; tally[began.id + i] = (tally[began.id + i] ?? 0) + 1; assert.equal(began.called, false) } }))
      }
      mean[rarity] = all / plays
      for (const [what, times] of Object.entries(tally)) assert.ok(times / plays < 0.75, `${name}, ${rarity}: ${what} ${times} times in ${plays}`)
    }
    const { never, seldom, sometimes, often } = mean as Record<Rarity, number>, said = `${name}: ${JSON.stringify(mean)}`; if (process.env.SAY) console.log(said)
    assert.equal(never, 0); assert.ok(seldom > 0.3 && seldom < sometimes * 0.65, said); assert.ok(sometimes > 1.5 && sometimes < 4.5, said); assert.ok(often > sometimes * 1.5 && often < 10, said)
  }
})

const DROP = defineRare({ id: 'test-drop', label: 'x', follows: 'y', moments: [{ on: ['drop'], now: { least: { active: 0.5 }, seconds: 0 } }], chance: 1, lasts: 5, cooldown: 60 })
const kept = () => { const all: Record<string, string> = {}; return { all, getItem: (k: string) => all[k] ?? null, setItem: (k: string, v: string) => { all[k] = v } } }
test('all worlds and all visits share one memory: a rest between any two, a cooldown for each', () => {
  let wall = 1_790_000_000_000; const store = kept(), now = () => wall, always = () => 0, want = { rarity: 'sometimes', gentle: false } as const
  const calendar = new RareCalendar(store, now), sea = new RareDirector([DROP], always, calendar), club = new RareDirector([defineRare({ ...DROP, id: 'test-other' })], always, calendar)
  const hear = (d: RareDirector, seconds: number, events: ResonanceEvent[] = []) => { let began = null; for (let t = 0; t < seconds; t += 0.1) { wall += 100; began = d.update({ ...on, events: t + 0.1 >= seconds ? events : [] }, 100, want) ?? began } return began }
  assert.ok(hear(sea, SETTLE + 1, ['drop'])); hear(sea, 6); assert.equal(sea.running, null)
  assert.equal(hear(club, SETTLE + 1, ['drop']), null, 'the club knows what has just been in the sea')
  // Somebody closes the page and is back four minutes later, and then after an hour.
  const back = (minutes: number) => { wall += minutes * 60_000; return new RareDirector([DROP], always, new RareCalendar(store, now)) }
  let again = back(2); assert.equal(hear(again, SETTLE + 1, ['drop']), null, 'still resting'); again = back(60); assert.ok(hear(again, SETTLE + 1, ['drop']))
  // In the middle of one: it counts as seen.
  const after = back(1); assert.ok(after.calendar.since(DROP.id) < 60); assert.equal(hear(after, SETTLE + 1, ['drop']), null)
  // Neither nonsense nor a clock set back stops anything for good.
  for (const bad of ['{', 'null', '{"version":1,"at":9e15,"clock":5,"last":9e15,"ended":[["x",9e15]],"songs":[]}', '{"version":2}']) { store.all[RARE_CALENDAR_KEY] = bad; const c = new RareCalendar(store, now); assert.ok(c.sinceAny >= -600 && Number.isFinite(c.clock)) }
  assert.ok(REST * RARITY.often.wait >= 120, 'two minutes at least, however often')
})

test('nothing comes at the same place of the same song twice running', () => {
  const once: Part[] = [{ seconds: 130, sound: {}, ends: 'drop' }, { seconds: 90, sound: {} }], calm = { rarity: 'often', gentle: false } as const
  const director = new RareDirector([{ ...DROP, cooldown: 5 }], () => 0), run = (piece: string, parts = once) => { let at = 0; play(piece, parts, (s, ms, t) => { if (director.update(s, ms, calm)) at = t }); return at }
  const times = Array.from({ length: 6 }, () => Math.round(run('nas:a'))); assert.deepEqual(times, [130, 0, 130, 0, 130, 0], 'on repeat, every other time at most')
  assert.equal(Math.round(run('nas:b')), 130, 'another song is another place')
  assert.equal(Math.round(run('nas:a')), 130); director.invite(); assert.equal(run('nas:a'), 0, 'not even called')
  // Broken off before it came to that place, it has not been heard there.
  assert.equal(Math.round(run('nas:a')), 130); run('nas:a', [{ seconds: 40, sound: {} }]); assert.equal(run('nas:a'), 0)
  // Elsewhere in the song there is room.
  assert.equal(Math.round(run('nas:a')), 130); assert.equal(Math.round(run('nas:a', [{ seconds: 130 - NEAR - 5, sound: {}, ends: 'drop' }, { seconds: 100, sound: {} }])), 130 - NEAR - 5)
  // Winding back to hear it again is the same place too.
  const c = new RareCalendar(), at = (position: number) => c.tick({ active: 1, piece: 'nas:c', position }, 0.1); at(100); c.begins('x', 5); at(101); at(90); assert.ok(c.taken); for (let p = 90; p < 140; p++) at(p); assert.ok(!c.taken)
  // It is remembered between visits, and by no name that anybody could read.
  const store = kept(), first = new RareCalendar(store); first.tick({ active: 1, piece: 'music:Artist/Album/Song.mp3', position: 61 }, 0.1); first.begins('x', 5)
  assert.ok(!/Artist|Song/.test(store.all[RARE_CALENDAR_KEY]!)); const next = new RareCalendar(store); next.tick({ active: 1, piece: 'music:Artist/Album/Song.mp3', position: 70 }, 0.1); assert.ok(next.taken)
  assert.deepEqual([songKey(null), songKey('band-3'), songKey('blob:https://x/1')], [null, null, null]); assert.equal(songKey('https://pc/a.mp3?grant=1'), songKey('https://pc/a.mp3?grant=2')); assert.notEqual(songKey('nas:a'), songKey('nas:b'))
  for (let i = 0; i < 400; i++) { first.tick({ active: 1, piece: 'nas:' + i, position: 50 }, 0.1); first.begins('x', 5) } assert.ok(store.all[RARE_CALENDAR_KEY]!.length < 12_000)
})

test('one choice for a person: in every music world, and no preset, reset or saved profile changes it', () => {
  for (const world of EFFECT_WORLDS) assert.equal(controlsOf(world).includes('rare'), [ABYSSAL, FAERIE, NEON, SUNSET].includes(world), world.id)
  assert.equal(DEFAULT_SETTINGS.rare, 'sometimes'); assert.equal(parseSettings({ bass: 0.5 }).rare, 'sometimes', 'an older profile'); assert.throws(() => parseSettings({ rare: 'always' }))
  assert.equal(withPreset({ ...DEFAULT_SETTINGS, rare: 'never' }, 'rave').rare, 'never')
  assert.deepEqual([rarityOf([]), rarityOf(['sometimes', 'often']), rarityOf(['often', 'seldom'])], ['sometimes', 'often', 'seldom'])
  const p = new EffectProfiles(kept()); p.enter(ABYSSAL); p.usePreset('ambient'); p.change({ rare: 'often' }); p.enter(NEON); assert.equal(p.resolved().rare, 'often'); assert.equal(p.canReset, false)
  p.usePreset('rave'); p.reset(); p.change({ rare: 'never' }); p.enter(ABYSSAL); assert.deepEqual([p.resolved().rare, p.preset()], ['never', 'ambient'])
  p.change({ bass: 0.9 }); p.enter(NEON); p.undo(); assert.equal(p.resolved().rare, 'often'); p.change({ soft: true }); p.enter(ABYSSAL); p.undo(); assert.deepEqual([p.resolved().rare, p.resolved().soft, p.resolved().bass], ['often', true, 0.3], 'undo takes back what was done here, and nothing of the person\'s own since'); p.enter(FAERIE); assert.equal(p.resolved().rare, 'often'); p.enter(ROOMS); assert.equal(p.resolved().rare, 'often')
  assert.deepEqual(rareWish(FULL_PROFILE), { rarity: 'sometimes', gentle: false }); assert.equal(rareWish({ ...FULL_PROFILE, reacting: false }).rarity, null)
  assert.deepEqual(rareWish({ ...FULL_PROFILE, reacting: false, reduced: true }), { rarity: 'sometimes', gentle: true }); assert.equal(rareWish({ ...FULL_PROFILE, reacting: false, reduced: true, strength: 0 }).rarity, null)
})

const SOFT: EffectProfile = { ...FULL_PROFILE, settings: { ...FULL_PROFILE.settings, soft: true } }, REDUCED: EffectProfile = { ...FULL_PROFILE, reacting: false, reduced: true }
const EYES: Vec3 = [0, 1.2, -3.4]
const build = {
  ocean: (random: () => number) => { const rack = new EffectRack(), w = new SeaWonders(random); w.mount(rack, () => EYES); return { rack, w, show: (id: string) => w.show(id as never, EYES, 0.2) } },
  glen: (random: () => number) => { const rack = new EffectRack(), w = new GlenWonders(random); w.mount(rack); return { rack, w, show: (id: string) => w.show(id as never, 0.2) } },
  beach: (random: () => number) => { const rack = new EffectRack(), w = new BeachWonders(random); w.mount(rack); return { rack, w, show: (id: string) => w.show(id as never, 0.2) } },
  club: (random: () => number) => { const rack = new EffectRack(), w = new ClubWonders(random); w.mount(rack, () => EYES); return { rack, w, show: (id: string) => w.show(id as never, 0.2) } },
}
/** Every number that a world's events draw by, flat. */
const numbers = (now: object, path = ''): [string, number][] => Object.entries(now).flatMap(([k, v]) => typeof v === 'number' ? [[path + k, v] as [string, number]] : v && typeof v === 'object' ? numbers(v, path + k + '.') : [])
/** Clocks and angles, whose pace is for the next test, and what only says that something is there while `made` or `star` lets it come. */
const CLOCKS = new Set(['god', 'nine', 'run', 'spawned', 'turned', 'gather.turn', 'petalAge', 'folk', 'beckoned', 'hops', 'sunk', 'yaw', 'pitch', 'pulse', 'sway', 'run.1', 'run.2', 'visitor.0'])
test('every event has a calmer version: it comes for the same music, slower and with less of itself, and never with a beat in it', () => {
  for (const [name, specs] of WORLDS) for (const { id, lasts } of specs) {
    const steepest = (profile: EffectProfile) => {
      const { rack, w, show } = build[name as keyof typeof build](() => 0.999), sound = (i: number): Resonance => ({ ...on, ...chorus, beat: i % 5 ? 0 : 1, beatCount: Math.floor(i / 10), beatPhase: i % 10 / 10, bpm: 120, home: 9 })
      for (let i = 0; i < 20; i++) rack.update(sound(i), profile, 50)
      show(id); let was = new Map(numbers(w.now)), steep = 0, most = 0, pulse = 0
      for (let i = 0; i < (lasts + 1) * 20; i++) {
        rack.update(sound(i), profile, 50); if (!w.on) break
        for (const [key, value] of numbers(w.now)) { if (CLOCKS.has(key)) continue; steep = Math.max(steep, Math.abs(value - was.get(key)!)); most = Math.max(most, value) }
        pulse = Math.max(pulse, new Map(numbers(w.now)).get('pulse') ?? 0); was = new Map(numbers(w.now))
      }
      assert.equal(w.on, null, id + ' is over'); return { steep, most, pulse }
    }
    const full = steepest(FULL_PROFILE)
    for (const profile of [SOFT, REDUCED]) { const gentle = steepest(profile), said = `${id}: ${JSON.stringify({ full, gentle })}`; assert.ok(gentle.most > 0.3, said); assert.ok(gentle.steep < 0.02 && gentle.steep <= full.steep + 1e-9, said); assert.ok(gentle.pulse < 0.2, 'no beat') }
  }
})
test('what moves in the calmer versions', () => {
  // The whale goes by on one side, over nobody, and touches nothing on the way.
  for (const eyes of [EYES, [0, 1.65, -29], [-29.6, 10.3, 6.2], [0, 28.6, 0], [14, 20, -10], [-30, 4, 30], [0, 3, 60], [10, 12, 24]] as Vec3[]) for (const seed of [0.2, 0.8]) {
    const course = besideTo(eyes, seed); let least = Infinity
    for (let age = 2; age < CROSSING; age += 0.4) backAt(course, age, age / 5).forEach(({ at: [x, y, z] }, i) => {
      const low = y - girth(i / (SPINE - 1))[1] * 1.24; least = Math.min(least, Math.hypot(x - eyes[0], y - eyes[1], z - eyes[2]))
      if (seenAt(age) > 0.05) assert.ok(low - ground(x, z) > 0.8, `on the ground at ${[x, y, z]}`)
      if (Math.hypot(x, z) < 16) assert.ok(low > 8.6, 'in the lintels'); if (Math.abs(z - ARCH.z) < 2.5) assert.ok(low > 6.6 + Math.sqrt(Math.max(0, 7.3 ** 2 - x * x)), 'in the arch')
    })
    assert.ok(least > 20, `${least} m from somebody at ${eyes}`)
  }
  assert.ok(PILLARS.length && LINTELS.length)
  const turn = (profile: EffectProfile) => { const s = build.ocean(() => 0.999), g = build.glen(() => 0.999); for (const x of [s, g]) x.rack.update(on, profile, 50); s.show('abyss-great-spiral'); g.show('faerie-gathering'); const a = s.w.now.turned, b = g.w.now.gather.turn; for (let i = 0; i < 100; i++) { s.rack.update({ ...on, ...chorus, bpm: 120 }, profile, 50); g.rack.update({ ...on, ...chorus, bpm: 120 }, profile, 50) } return [s.w.now.turned - a, g.w.now.gather.turn - b] as const }
  const full = turn(FULL_PROFILE); for (const p of [SOFT, REDUCED]) turn(p).forEach((slow, i) => assert.ok(slow > 0 && slow < full[i]! * 0.25, `${slow} of ${full[i]}`))
  // Nobody runs through the club, and no light goes out over the roofs; what is there is still nine stars and a cat with its paw up.
  for (const profile of [SOFT, REDUCED]) {
    const { rack, w, show } = build.club(() => 0.999), go = (seconds: number, see: () => void) => { for (let i = 0; i < seconds * 20; i++) { rack.update({ ...on, ...chorus, bpm: 120, beatCount: i }, profile, 50); see() } }
    go(1, () => {}); let landed = 0; w.onLand = () => landed++; show('neon-nine-lives'); go(37, () => { for (let i = 0; i < 9; i++) assert.equal(w.runner(i).shown, 0) }); assert.equal(landed, 0); assert.ok(w.runner(8).star === 1 && w.now.lines > 0.95)
    show('neon-cat-god'); let paw = 0; go(60, () => { assert.equal(w.now.beckoned, 99); assert.equal(w.now.sunk, 0); paw = Math.max(paw, w.now.paw) }); assert.ok(paw > 0.6)
  }
})
test('reduced effects: rare events hear the music, and nothing else does; never means never by itself', () => {
  const { rack, w } = build.club(() => 0), other = defineEffect({ id: 'test-other', label: 'x', follows: 'y', channels: { size: { mix: { intensity: 1 } } }, fires: { on: ['drop'] }, cost: { draws: 0, triangles: 0, particles: 0 } }); let heard = 0
  rack.mount(other, f => { heard = Math.max(heard, f.values.size, f.sound.intensity, f.heard.intensity, f.fired ? 1 : 0) })
  const night = (profile: EffectProfile) => play('nas:x', [{ seconds: 62, sound: verse }, { seconds: 6, sound: rise, ends: 'drop' }, { seconds: 4, sound: chorus }], (s, ms) => rack.update(s, profile, ms))
  night(REDUCED); assert.equal(w.on, 'neon-cat-god', 'a drop still calls it, though no drop is shown'); assert.equal(w.director.running!.gentle, true); assert.equal(heard, 0)
  const never = (p: EffectProfile): EffectProfile => ({ ...p, settings: { ...p.settings, rare: 'never' } }), quiet = build.club(() => 0), hears = (profile: EffectProfile, seconds: number, sound: Partial<Resonance> = chorus) => { for (let i = 0; i < seconds * 10; i++) quiet.rack.update({ ...on, ...sound }, profile, 100) }
  const drop = (profile: EffectProfile) => { hears(profile, 62, verse); hears(profile, 6, rise); quiet.rack.update({ ...on, ...rise, events: ['drop'] }, profile, 100); hears(profile, 3) }
  drop(never(FULL_PROFILE)); assert.equal(quiet.w.on, null); quiet.w.invite(); drop(never(FULL_PROFILE)); assert.equal(quiet.w.on, 'neon-cat-god', 'the lucky cat still brings it'); assert.ok(quiet.w.now.god > 0.9)
  // Chosen in the middle of one that came by itself, it goes; and one that is more than somebody now wants does too.
  for (const change of [never(FULL_PROFILE), SOFT]) { const c = build.club(() => 0); play('nas:x', [{ seconds: 62, sound: verse }, { seconds: 6, sound: rise, ends: 'drop' }, { seconds: 5, sound: chorus }], (s, ms) => c.rack.update(s, FULL_PROFILE, ms)); assert.ok(c.w.now.god > 0.9); for (let i = 0; i < 40; i++) c.rack.update({ ...on, ...chorus }, change, 100); assert.ok(c.w.now.god < 0.02) }
  // The altar answers whatever is chosen, gently where that is asked for.
  const glen = build.glen(() => 0.999); glen.rack.update(on, never(REDUCED), 50); assert.ok(glen.w.call()); for (let i = 0; i < 600; i++) glen.rack.update(on, never(REDUCED), 50); assert.ok(glen.w.now.gather.come > 0.5 && glen.w.now.gather.tower === 0)
})

/** A dance track made here: a groove, a break without drums or bass, a rise of eight bars with noise and more and more strikes, a gap, and all of it at once. */
function dance(gap: number, pad: number, riser: number) {
  const bar = 60 / 126 * 4, s = silence(24 * bar), chords = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]
  for (let b = 0; b < 24; b++) {
    const at = b * bar, part = b < 8 ? 'groove' : b < 12 ? 'break' : b < 20 ? 'rise' : 'drop', k = (b - 12) / 8, up = part === 'groove' ? 0.1 : part === 'break' ? 0.1 * pad : part === 'rise' ? 0.1 * pad * (1 + k) : 0.16, end = at + bar - (b === 19 ? gap : 0), drums = part === 'groove' || part === 'drop'
    for (const n of chords[b % 4]!) { sing(s, n + 12, at, end, up); if (part === 'drop') sing(s, n + 24, at, end, up * 0.7) }
    if (drums) for (let i = 0; i < 4; i++) { const t = at + i * bar / 4; kick(s, t, part === 'drop' ? 0.9 : 0.7); hat(s, t + bar / 8, 0.3); sing(s, chords[b % 4]![0]! - 24, t + bar / 8, t + bar / 4, part === 'drop' ? 0.5 : 0.3) }
    if (part === 'rise') { const from = Math.round(at * RATE), to = Math.round(end * RATE), n = b < 16 ? 4 : b < 18 ? 8 : 16; for (let i = from; i < to; i++) s[i]! += noise() * riser * (k + (i - from) / (to - from) / 8) ** 1.5; for (let i = 0; i < n; i++) if (at + i * bar / n < end) hat(s, at + i * bar / n, 0.15 + k * 0.2) }
  }
  let most = 0; for (const v of s) most = Math.max(most, Math.abs(v)); for (let i = 0; i < s.length; i++) s[i]! *= 0.9 / most
  return { samples: s, drops: 20 * bar }
}
test('played for real: the drop of a dance track calls the Neon Cat God within two seconds, whether or not the rise before it was loud', () => {
  for (const [gap, pad, riser] of [[0, 0.5, 0.1], [0.5, 0.2, 0.05], [1, 0.5, 0.1]] as const) {
    const { samples, drops } = dance(gap, pad, riser), engine = new ResonanceEngine(), god = new RareDirector([CAT_GOD], () => 0); let read = -Infinity, came: number | null = null; god.invite()
    for (let t = 0; t < samples.length / RATE * 1000; t += 1000 / 60) {
      const end = Math.round(t * RATE / 1000), due = t - read >= CAREFUL_EVERY_MS; if (due) read = t
      if (god.update(engine.update({ quick: quickAt(samples, end), careful: due ? carefulAt(samples, end) : null, sampleRate: RATE, nowMs: t, position: t / 1000, piece: 'a' }), 1000 / 60)) came ??= t / 1000
    }
    assert.ok(came !== null && came > drops && came < drops + 2, `the drop is at ${drops.toFixed(1)}, and it came at ${came}`)
  }
})
