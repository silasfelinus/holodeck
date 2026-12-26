// Music-effect presets, controls and saved profiles (Conductor resonance-worlds t-004).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, symlink, mkdir, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  ABYSSAL, CONTROLS, DEFAULT_SETTINGS, EFFECT_WORLDS, EffectRack, FULL_PROFILE, GLOWING_TRIM, HAND_LABELS, MAX_SAVED_PROFILES, PALETTE_CHOICES, PITCH_HUES, PRESETS, PRESET_IDS, RAINBOW, ROOMS, SILENCE,
  controlsOf, defineEffect, djsFor, offersPreset, paceOf, paletteFor, parseSettings, parseShelf, presetOf, profileName, resolveSettings, withPreset, worldAt, worldHue,
  reach,
} from '../packages/resonance/index.ts'
import type { EffectSettings, EffectWorld, ProfileShelf, Resonance } from '../packages/resonance/index.ts'
import { EffectProfileStore, ProfileConflict } from '../packages/resonance/profile-store.ts'
import { EFFECT_PROFILES_KEY, EffectProfiles } from '../apps/client/src/effectProfiles.ts'
import { EffectsTablet } from '../apps/client/src/effectsTablet.ts'
import type { SkyTabletAction } from '../apps/client/src/toolkitState.ts'

const SEA: EffectWorld = { id: 'abyssal', label: 'The Abyssal Symphony', zones: ['abyssal'], own: { music: true, intensity: 0.75 }, controls: CONTROLS }
/** A place that does not follow hands. */
const STILL: EffectWorld = { ...ROOMS, id: 'still', zones: ['still'], controls: ['bass', 'movement', 'dance', 'palette'] }
const memory = (first: Record<string, string> = {}) => { const kept = { ...first }; return { kept, getItem: (key: string) => kept[key] ?? null, setItem: (key: string, value: string) => { kept[key] = value } } }

test('four presets, told apart, with the design\'s own numbers for listening', () => {
  assert.deepEqual(PRESET_IDS.map(id => PRESETS[id].label), ['Ambient relaxation', 'Immersive listening', 'Full psychedelic rave', 'Motion sandbox'])
  const { intensity, motion, bass } = PRESETS.immersive.look
  assert.deepEqual([intensity, motion, bass], [0.75, 0.6, 0.8])
  for (const id of PRESET_IDS) assert.equal(presetOf(withPreset(DEFAULT_SETTINGS, id)), id)
  assert.equal(PRESETS.sandbox.look.music, false, 'the sandbox needs no music')
  assert.ok(PRESETS.ambient.look.intensity < PRESETS.immersive.look.intensity && PRESETS.immersive.look.intensity < PRESETS.rave.look.intensity)
  // What is a person's own stays theirs, reduced flashing above all.
  const mine: EffectSettings = { ...DEFAULT_SETTINGS, soft: true, screen: true, screenShape: 'three', screenDark: 1, locomotion: 'still' }
  for (const id of PRESET_IDS) { const next = withPreset(mine, id); assert.deepEqual([next.soft, next.screen, next.screenShape, next.screenDark, next.locomotion], [true, true, 'three', 1, 'still']); assert.equal(presetOf(next), id) }
  assert.equal(presetOf({ ...withPreset(DEFAULT_SETTINGS, 'rave'), bass: 0.5 }), null)
})

test('settings are checked, and older ones open in newer worlds', () => {
  assert.deepEqual(parseSettings({}), DEFAULT_SETTINGS)
  assert.deepEqual(parseSettings({ intensity: null, bass: 0.333, later: 1 }), { ...DEFAULT_SETTINGS, bass: 0.33 })
  for (const bad of [null, [], { bass: 1.2 }, { bass: '1' }, { bass: NaN }, { palette: 'url(x)' }, { soft: 1 }, { djs: 'dj' }, { intensity: -1 }, { handMirror: 5 }, { handTiming: 'late' }, { ribbons: 1 }, { handSize: 2 }, { screenShape: 'cube' }, { screenSize: 2 }, { screenSpot: '../hall' }, { screenSpot: 'here:abyssal:1,2,3' }, { screenAfter: 'loop' }]) assert.throws(() => parseSettings(bad))
  assert.equal(profileName('  Late   night '), 'Late night')
  for (const bad of ['', '   ', '<b>', 'x'.repeat(49), 4]) assert.throws(() => profileName(bad))
  const shelf = { version: 1, revision: 2, current: { rooms: DEFAULT_SETTINGS }, saved: [{ id: 'aaaaaaaa', name: 'One', settings: DEFAULT_SETTINGS }] }
  assert.deepEqual(parseShelf(shelf), shelf)
  for (const bad of [{ ...shelf, version: 2 }, { ...shelf, current: { '../x': DEFAULT_SETTINGS } }, { ...shelf, saved: [shelf.saved[0], shelf.saved[0]] }, { ...shelf, revision: -1 }, { ...shelf, current: { __proto__x: {} } }]) assert.throws(() => parseShelf(bad))
})

test('a world shows only what does something there', () => {
  assert.equal(worldAt('hub'), ROOMS); assert.equal(worldAt('abyssal', [ROOMS, SEA]), SEA)
  assert.deepEqual(controlsOf(ROOMS), ['intensity', 'bass', 'motion', 'movement', 'dance', 'palette', 'music', 'soft'])
  for (const world of EFFECT_WORLDS) for (const always of ['intensity', 'music', 'soft'] as const) assert.ok(controlsOf(world).includes(always), world.id)
  assert.equal(offersPreset(STILL, 'sandbox'), false, 'nothing there follows hands'); for (const world of [ROOMS, SEA]) assert.equal(offersPreset(world, 'sandbox'), true)
  assert.deepEqual(resolveSettings(DEFAULT_SETTINGS, { music: false, intensity: 0.2 }), { ...DEFAULT_SETTINGS, music: false, intensity: 0.2 })
  assert.deepEqual([djsFor({ djs: 'both' }, true), djsFor({ djs: 'sabrina' }, false), djsFor({ djs: 'none' }, true)], [['serendipity', 'sabrina'], ['serendipity'], []])
  assert.deepEqual([paceOf({ movement: 0 }), paceOf({ movement: 0.5 }), paceOf({ movement: 1 }), paceOf({ movement: 1 }, true)], [0, 1, 2, 1])
})

test('every palette keeps the twelve notes in order', () => {
  for (const palette of PALETTE_CHOICES) {
    const hues = PITCH_HUES.map(h => worldHue(h, paletteFor({ palette }, RAINBOW)))
    const steps = hues.map((h, i) => ((hues[(i + 1) % 12]! - h) % 360 + 360) % 360)
    assert.ok(steps.every(s => s > 3), palette + ' ' + steps.map(Math.round)); assert.ok(Math.abs(steps.reduce((a, b) => a + b) - 360) < 1e-6)
  }
})

const loud = (events: Resonance['events'] = []): Resonance => ({ ...SILENCE, active: 1, calm: 0, sub: 1, bass: 1, low: 1, mid: 1, treble: 1, beat: 1, hitLow: 1, hitMid: 1, hitHigh: 1, surge: 1, energy: 1, intensity: 1, events })
test('the rack hands every effect the settings, with bass response and reduced flashing already in the sound', () => {
  const rack = new EffectRack(), seen: Resonance[] = []
  const burst = defineEffect({ id: 'test-burst', label: 'Burst', follows: 'Kicks', channels: { size: { mix: { bass: 1 } } }, fires: { on: ['hit-low', 'section'] }, cost: { draws: 0, triangles: 0, particles: 0 } })
  let fired = 0, size = 0, particles = 0
  rack.mount(burst, frame => { if (frame.fired) fired++; size = frame.values.size; particles = frame.profile.settings.particles; seen.push({ ...frame.sound }) })
  const sound = loud(['hit-low', 'beat'])
  rack.update(sound, { ...FULL_PROFILE, bass: 0.5, settings: { ...FULL_PROFILE.settings, particles: 0.3 } }, 14)
  assert.deepEqual([seen[0]!.bass, seen[0]!.low, seen[0]!.mid, size, particles, fired], [reach(0.5), reach(0.5), 1, reach(0.5), 0.3, 1])
  assert.equal(sound.bass, 1, 'the engine\'s own reading is left alone')
  // Reduced flashing: nothing sharp gets through, and the rest climbs slowly.
  const calm = new EffectRack(), soft = { ...FULL_PROFILE, settings: { ...FULL_PROFILE.settings, soft: true } }
  let bursts = 0, last = { ...SILENCE }, steepest = 0
  calm.mount(burst, frame => { if (frame.fired) bursts++; steepest = Math.max(steepest, frame.sound.low - last.low); last = { ...frame.sound } })
  for (let i = 0; i < 200; i++) {
    calm.update(i % 20 < 10 ? loud(['hit-low', 'beat', 'drop']) : SILENCE, soft, 14)
    assert.deepEqual([last.beat, last.hitLow, last.hitMid, last.hitHigh, last.surge], [0, 0, 0, 0, 0])
  }
  assert.equal(bursts, 0); assert.ok(steepest < 0.03, String(steepest))
  calm.update(loud(['section', 'beat']), soft, 14)
  assert.equal(bursts, 1, 'a new section still comes through')
})
test('brightness never swings further than before, whatever the profile', () => {
  const rack = new EffectRack()
  let most = 0
  rack.mount(GLOWING_TRIM, ({ values }) => { most = Math.max(most, values.glow) })
  for (const id of PRESET_IDS) rack.update(loud(), { reacting: true, strength: 9, bass: 9, settings: { ...FULL_PROFILE.settings, ...PRESETS[id].look } }, 14)
  assert.ok(most <= 1)
})

test('the store keeps one account\'s profiles apart from another\'s, with revisions', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-effect-profiles-'))
  try {
    const store = new EffectProfileStore(root), saved = [{ id: 'aaaaaaaa', name: 'Late', settings: DEFAULT_SETTINGS }]
    assert.deepEqual(await store.load(1), { version: 1, revision: 0, current: {}, saved: [] })
    const first = await store.save(1, { baseRevision: 0, current: { rooms: withPreset(DEFAULT_SETTINGS, 'rave') }, saved })
    assert.equal(first.revision, 1)
    await assert.rejects(store.save(1, { baseRevision: 0, current: {}, saved: [] }), ProfileConflict)
    // Two at once: one is first, the other hears of it.
    const both = await Promise.allSettled([store.save(1, { baseRevision: 1, current: {}, saved }), store.save(1, { baseRevision: 1, current: {}, saved: [] })])
    assert.deepEqual(both.map(b => b.status), ['fulfilled', 'rejected'])
    assert.deepEqual((await new EffectProfileStore(root).load(1)).saved, saved)
    assert.equal((await store.load(2)).revision, 0)
    await assert.rejects(store.load(0)); await assert.rejects(store.save(3, { baseRevision: 0, current: { rooms: { bass: 7 } as unknown as EffectSettings }, saved: [] }))
    assert.deepEqual(await readdir(join(root, '.effect-profiles')), ['1.json'], 'nothing half written is left')
    const other = await mkdtemp(join(tmpdir(), 'holodeck-effect-link-')); await mkdir(join(other, 'real')); await symlink(join(other, 'real'), join(other, '.effect-profiles'), 'dir')
    await assert.rejects(new EffectProfileStore(other).load(1)); await rm(other, { recursive: true, force: true })
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('changes are kept, undone one gesture at a time, and set apart by world', () => {
  let now = 0
  const storage = memory(), p = new EffectProfiles(storage, { now: () => now })
  assert.equal(p.resolved().intensity, 0.6, 'the rooms are as strong as they are set to')
  assert.deepEqual([p.canUndo, p.canReset, p.preset()], [false, false, null])
  p.usePreset('rave')
  assert.equal(p.preset(), 'rave')
  for (const bass of [0.9, 0.8, 0.7]) { now += 100; p.change({ bass }) }
  now += 100; p.undo()
  assert.equal(p.preset(), 'rave', 'one pull of a slider is one step')
  p.step('bass', -1); p.step('dance', -1)
  assert.deepEqual([p.resolved().bass, p.resolved().dance], [0.95, 0.95])
  p.enter(SEA)
  assert.deepEqual([p.preset(), p.canUndo], ['immersive', false], 'another world has its own')
  p.usePreset('ambient')
  p.change({ soft: true })
  p.enter(STILL); p.usePreset('sandbox')
  assert.equal(p.canReset, false, 'not where nothing follows hands')
  p.enter(ROOMS)
  assert.equal(p.resolved().soft, true, 'reduced flashing goes with the person')
  // What somebody's hands make is theirs: no preset takes it, and a saved profile brings it back.
  p.change({ handMirror: 6, handTiming: 'inner', ribbons: false }); p.usePreset('sandbox')
  assert.deepEqual([p.preset(), p.resolved().handMirror, p.resolved().handTiming, p.resolved().ribbons, p.resolved().music], ['sandbox', 6, 'inner', false, false])
  p.usePreset('rave'); p.reset()
  assert.deepEqual([p.resolved().soft, p.resolved().handMirror, p.resolved().ribbons], [true, 1, true])
  const again = new EffectProfiles(storage)
  assert.deepEqual([again.settings('abyssal').intensity, again.resolved().soft], [0.35, true])
  again.change({ soft: false }); again.enter(SEA)
  assert.equal(again.resolved().soft, false)
  // Steps from an uneven value land on the tablet's own.
  again.change({ bass: 0.33 }); again.step('bass', 1); assert.equal(again.resolved().bass, 0.35)
  again.change({ bass: 0.33 }); again.step('bass', -1); assert.equal(again.resolved().bass, 0.3)
  assert.deepEqual(new EffectProfiles(memory({ [EFFECT_PROFILES_KEY]: '{"current":{"rooms":{"bass":"x"}}}' })).settings(), DEFAULT_SETTINGS)
  // What somebody chose on the old Pulse page comes along.
  assert.deepEqual(new EffectProfiles(memory(), { before: { music: false, intensity: 0.25 } }).resolved(), { ...DEFAULT_SETTINGS, music: false, intensity: 0.25 })
})

/** A room service in memory, with accounts by bearer. */
function service() {
  const shelves = new Map<number, ProfileShelf>()
  const state = { down: false, asked: 0 }
  const ask = (async (_url: string, init: RequestInit) => {
    state.asked++
    if (state.down) throw Error('offline')
    const actorId = Number((init.headers as Record<string, string>).Authorization!.slice(7)), body = JSON.parse(String(init.body))
    const now = shelves.get(actorId) ?? { version: 1 as const, revision: 0, current: {}, saved: [] }
    if (body.action === 'save') {
      if (body.baseRevision !== now.revision) return new Response('{}', { status: 409 })
      shelves.set(actorId, parseShelf({ version: 1, revision: now.revision + 1, current: body.current, saved: body.saved }))
    }
    return Response.json({ actorId, ...(shelves.get(actorId) ?? now) })
  }) as unknown as typeof fetch
  return { shelves, state, ask }
}
const settle = async (p: EffectProfiles) => { for (let i = 0; i < 50 && p.state === 'loading'; i++) await new Promise(done => setTimeout(done, 2)); await new Promise(done => setTimeout(done, 5)) }

test('a headset and a desk share one account\'s profiles without losing either\'s', async () => {
  const { shelves, state, ask } = service(), desk = new EffectProfiles(memory(), { fetch: ask }), headset = new EffectProfiles(memory(), { fetch: ask })
  await assert.rejects(desk.saveAs('Too soon'), /Join a private room/)
  desk.usePreset('rave')
  desk.connect('https://ferngrotto', '1'); await settle(desk)
  assert.equal(shelves.get(1)!.current.rooms!.intensity, 1, 'what was chosen before signing in goes to the account')
  headset.connect('https://ferngrotto', '1'); await settle(headset)
  assert.equal(headset.preset(), 'rave')
  await headset.saveAs('Friday')
  assert.deepEqual(headset.opened, { id: headset.saved[0]!.id, name: 'Friday', changed: false })
  // The desk has not heard of it, and saves its own: both are there.
  desk.usePreset('ambient')
  await desk.saveAs(desk.suggestName())
  assert.deepEqual(desk.saved.map(s => s.name), ['Friday', 'Ambient relaxation'])
  assert.equal(desk.suggestName(), 'Ambient relaxation 2')
  await assert.rejects(desk.saveAs('friday'), /already/)
  // Opening one can be undone, and it says when it has changed.
  desk.open(desk.saved[0]!.id)
  assert.deepEqual([desk.preset(), desk.opened?.name], ['rave', 'Friday'])
  desk.undo()
  assert.deepEqual([desk.preset(), desk.opened?.name], ['ambient', 'Ambient relaxation'])
  desk.open(desk.saved[0]!.id); desk.change({ bass: 0.2 })
  assert.equal(desk.opened?.changed, true)
  await desk.save()
  assert.equal(desk.opened?.changed, false)
  await headset.refresh()
  assert.deepEqual([headset.saved[0]!.settings.bass, headset.resolved().bass], [0.2, 0.2])
  await headset.rename(headset.saved[0]!.id, 'Saturday'); await desk.remove(desk.saved[1]!.id)
  assert.deepEqual(shelves.get(1)!.saved.map(s => s.name), ['Saturday'])
  // Offline: the change stays here, and goes when there is an answer again.
  state.down = true
  headset.change({ dance: 0.1 }); await assert.rejects(headset.save())
  assert.equal(headset.resolved().dance, 0.1)
  state.down = false
  await headset.refresh()
  assert.equal(shelves.get(1)!.current.rooms!.dance, 0.1)
  // Somebody else signs in here: they meet their own, and leave this account alone.
  headset.disconnect(); headset.connect('https://ferngrotto', '2'); await settle(headset)
  assert.deepEqual([headset.saved.length, headset.canReset, shelves.get(1)!.saved.length], [0, false, 1])
  for (let i = 0; i < MAX_SAVED_PROFILES; i++) await headset.saveAs('P' + i)
  await assert.rejects(headset.saveAs('One more'), /delete one first/)
  for (const p of [desk, headset]) p.disconnect()
})

function listening() {
  const s = { label: '', following: true, inRoom: false, enabled: true, reduced: 'auto' as const, canSave: false, status: '', reacting: true, followMusic: true, followVideo: false, offsetMs: 0, listening: '' }
  return { s, snapshot: () => s, activate: (a: SkyTabletAction) => { if (a === 'sky-follow-music') s.followMusic = !s.followMusic; if (a === 'sky-follow-video') s.followVideo = !s.followVideo; if (a === 'sky-offset-up') s.offsetMs += 10 } }
}
test('the tablet\'s pages hold every control, with nothing on top of anything else', async () => {
  const { ask } = service(), p = new EffectProfiles(memory(), { fetch: ask }), heard = listening(), tablet = new EffectsTablet(p, heard)
  p.connect('https://ferngrotto', '1'); await settle(p)
  for (let i = 0; i < 9; i++) await p.saveAs('Set ' + i)
  for (const world of [ROOMS, SEA, STILL, ABYSSAL]) {
    p.enter(world)
    const shown: string[] = []
    for (const page of ['effects', ...(world.controls.includes('motion') ? ['effects-hands' as const] : []), ...(world.screens ? ['effects-screen' as const] : []), 'effects-saved'] as const) {
      const { buttons, bars } = tablet.view(page), all = [...buttons, ...bars]
      for (const [i, a] of all.entries()) {
        assert.ok(a.x >= 32 && a.x + a.width <= 736 && a.y >= 156 && a.y + a.height <= 504, page + ' ' + a.id + ' is on the page')
        assert.ok(a.height >= 42 && a.width >= 48, a.id + ' is big enough to press')
        for (const b of all.slice(i + 1)) assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, page + ': ' + a.id + ' and ' + b.id)
      }
      shown.push(...all.map(b => b.id.split('|')[1] ?? ''))
    }
    for (const control of controlsOf(world)) assert.ok(shown.includes(control), world.id + ' ' + control)
    if (world === ROOMS) assert.ok(!shown.includes('creatures') && !shown.includes('djs'))
    assert.equal(shown.includes('effects-hands'), world.controls.includes('motion'))
    if (world.controls.includes('motion')) for (const key of Object.keys(HAND_LABELS)) assert.ok(shown.includes(key), key)
  }
  // Every saved profile can be reached by turning pages, and it goes round.
  const met = new Set<string>()
  for (let i = 0; i < 12; i++) { for (const b of tablet.view('effects-saved').buttons) if (b.id.startsWith('open|')) met.add(b.label); tablet.activate('page') }
  assert.equal(met.size, 9)
  p.disconnect()
})
test('presses on the tablet do what they say', async () => {
  let now = 0
  const { ask, shelves } = service(), p = new EffectProfiles(memory(), { fetch: ask, now: () => now }), heard = listening(), tablet = new EffectsTablet(p, heard, () => now)
  const press = (page: 'effects' | 'effects-saved' | 'effects-hands', id: string) => { const v = tablet.view(page), b = v.buttons.find(x => x.id === id) ?? v.bars.find(x => x.id === id)!; return tablet.press(page, b.x + b.width / 2, b.y + b.height / 2) }
  assert.equal(press('effects', 'preset|rave'), 'stay'); assert.equal(p.preset(), 'rave')
  p.enter(STILL); press('effects', 'preset|sandbox'); assert.equal(p.canReset, false, 'greyed out there')
  assert.ok(tablet.view('effects').texts.some(t => /follows your hands/.test(t.text)), 'and it says why')
  p.enter(ROOMS)
  assert.equal(press('effects', 'go|effects-hands'), 'effects-hands')
  press('effects-hands', 'preset|sandbox'); assert.equal(p.preset(), 'sandbox'); press('effects-hands', 'undo'); assert.equal(p.preset(), 'rave')
  press('effects-hands', 'hand|handTiming'); press('effects-hands', 'hand|handColor'); press('effects-hands', 'hand|handMirror'); press('effects-hands', 'hand|spirals'); press('effects-hands', 'up|handSize'); press('effects-hands', 'down|motion')
  assert.deepEqual([p.resolved().handTiming, p.resolved().handColor, p.resolved().handMirror, p.resolved().spirals, p.resolved().handSize, p.resolved().motion], ['free', 'music', 2, false, 0.55, 0.85])
  p.reset(); press('effects', 'preset|rave')
  press('effects', 'down|bass'); assert.equal(p.resolved().bass, 0.95)
  press('effects', 'set|bass'); assert.equal(p.resolved().bass, 0.5, 'half way along the bar')
  press('effects', 'turn|palette'); assert.equal(p.resolved().palette, 'ember')
  press('effects', 'turn|soft'); assert.equal(p.resolved().soft, true)
  press('effects', 'undo'); assert.equal(p.resolved().soft, false)
  assert.equal(press('effects', 'go|sky'), 'sky'); assert.equal(press('effects', 'go|effects-saved'), 'effects-saved')
  assert.equal(tablet.press('effects', 5, 5), null)
  assert.ok(tablet.view('effects-saved').buttons.find(b => b.id === 'save-new')!.disabled, 'nowhere to save before joining a room')
  press('effects-saved', 'follow'); assert.deepEqual([heard.s.followMusic, heard.s.followVideo], [true, true])
  press('effects-saved', 'follow'); assert.deepEqual([heard.s.followMusic, heard.s.followVideo], [false, true])
  press('effects-saved', 'late'); assert.equal(heard.s.offsetMs, 10)
  p.connect('https://ferngrotto', '1'); await settle(p)
  press('effects-saved', 'save-new'); await settle(p)
  const [{ id, name }] = shelves.get(1)!.saved as [{ id: string; name: string }]
  assert.equal(name, 'Skies and rooms')
  press('effects-saved', 'delete|' + id); await settle(p); assert.equal(p.saved.length, 1, 'asks first')
  now += 6000; press('effects-saved', 'delete|' + id); await settle(p); assert.equal(p.saved.length, 1, 'and again after a while')
  press('effects-saved', 'delete|' + id); await settle(p); assert.equal(p.saved.length, 0)
  p.enter(SEA); assert.equal(press('effects', 'go|library-player'), 'library-player')
  p.disconnect()
})
