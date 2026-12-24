import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseScene, parseSnapshot, SceneError } from '../packages/scene-protocol/index.ts'
import { SKY_PRESETS, defaultSky, isSkyPreset, parseSky, skySeed } from '../packages/scene-protocol/sky.ts'
import {
  DEFAULT_SKY_SETTINGS, HUB_SKY, SKY_FADE_MS, SKY_LABELS, SKY_SECTION_SECONDS, SKY_TIERS, SKY_TIME_WRAP, SILENT_DRIVE,
  SkyFade, SkyQuality, bestTier, glideSkyHue, isPsychedelic, nextSkyPreset, parseSkySettings, resolveSky, roomSkyFrom, skyFrame, startTier,
} from '../apps/client/src/skyModel.ts'
import { HUE_SPEED } from '../packages/resonance/color.ts'
import { SKY_FRAGMENT } from '../apps/client/src/skyShader.ts'
import { tabletActionAt, isSkyTabletAction } from '../apps/client/src/toolkitState.ts'

const sky = { version: 1, preset: 'aurora', seed: 42, reactive: true, intensity: 0.5, follow: { music: true, video: false } }
const scene = (environment: unknown) => ({ spawn: { position: [0, 1.65, 4], rotation: [0, 0, 0, 1] }, environment, lights: [], objects: [] })

test('a room keeps its own sky in an additive, versioned environment field', () => {
  // Rooms saved before the sky existed still load, byte for byte.
  const old = parseScene(scene({ background: '#1A1424', ambient: 0.7 }))
  assert.deepEqual(old.environment, { background: '#1a1424', ambient: 0.7 })
  assert.equal(Object.hasOwn(old.environment, 'sky'), false)
  const now = parseScene(scene({ background: '#1a1424', ambient: 0.7, sky }))
  assert.deepEqual(now.environment.sky, sky)
  // A sky from a newer contract falls back to the background colour instead of refusing the room.
  const newer = parseScene(scene({ background: '#1a1424', ambient: 0.7, sky: { version: 2, layers: ['anything'] } }))
  assert.equal(newer.environment.sky, undefined)
  assert.equal(newer.environment.background, '#1a1424')
  const snapshot = parseSnapshot({ schemaVersion: 1, roomId: '11111111-1111-4111-8111-111111111111', locationId: 1, name: 'Sky room',
    access: { ownerId: 1, editors: [], viewers: [] }, scene: scene({ background: '#102030', ambient: 1, sky }),
    revision: 1, parentRevision: null, authoredBy: 1, createdAt: '2026-12-19T00:00:00.000Z' })
  assert.equal(snapshot.scene.environment.sky?.preset, 'aurora')
})

test('a version 1 sky is validated strictly', () => {
  const bad: unknown[] = [
    null, [], 'aurora', { ...sky, preset: 'lava' }, { ...sky, seed: -1 }, { ...sky, seed: 2 ** 32 }, { ...sky, seed: 1.5 },
    { ...sky, intensity: 1.1 }, { ...sky, intensity: Number.NaN }, { ...sky, reactive: 'yes' }, { ...sky, follow: { music: true } },
    { ...sky, follow: { music: true, video: false, voices: true } }, { ...sky, extra: 1 }, { version: 0 }, { version: '1' },
    { version: 1, preset: 'day' },
  ]
  for (const value of bad) {
    assert.throws(() => parseSky(value), undefined, JSON.stringify(value))
    assert.throws(() => parseScene(scene({ background: '#000000', ambient: 0, sky: value })), SceneError, JSON.stringify(value))
  }
  assert.throws(() => parseScene(scene({ background: '#000000', ambient: 0, fog: 1 })), SceneError)
  assert.deepEqual(parseSky(sky), sky)
})

test('at least six skies: four calm and four psychedelic, each with its own shader pattern', () => {
  assert.deepEqual([...SKY_PRESETS], ['day', 'sunset', 'starfield', 'aurora', 'kaleidoscope', 'plasma', 'tunnel', 'bloom'])
  assert.deepEqual(SKY_PRESETS.filter(isPsychedelic), ['kaleidoscope', 'plasma', 'tunnel', 'bloom'])
  for (const preset of SKY_PRESETS) assert.ok(SKY_LABELS[preset].length > 2)
  assert.equal(isSkyPreset('tunnel'), true)
  assert.equal(isSkyPreset('constructor'), false)
  assert.equal(nextSkyPreset('bloom'), 'day')
  assert.equal(nextSkyPreset('day', -1), 'bloom')
  // One function per preset, dispatched in preset order, so no sky is a recolour of another.
  const functions = ['skyDay', 'skySunset', 'skyStars', 'skyAurora', 'skyKaleidoscope', 'skyPlasma', 'skyTunnel', 'skyBloom']
  let last = -1
  for (const name of functions) {
    assert.ok(SKY_FRAGMENT.includes('vec3 ' + name + '(vec3 d)'), name + ' is defined')
    const at = SKY_FRAGMENT.indexOf('return ' + name + '(d);')
    assert.ok(at > last, name + ' is dispatched in order')
    last = at
  }
  // Written for WebGL1 so every headset browser compiles it; no reserved WebGL2 words as names.
  assert.ok(!/\b(sample|smooth|flat|input|output|filter|active|common)\b\s*[=(;,]/.test(SKY_FRAGMENT.replace(/\/\/.*$/gm, '')))
  assert.ok(!SKY_FRAGMENT.includes('#version'))
})

test('rooms without a saved sky get a calm one from their background colour', () => {
  assert.equal(defaultSky('#1a1424', 'room-a').preset, 'starfield')
  assert.equal(defaultSky('#8a5a5a', 'room-a').preset, 'sunset')
  assert.equal(defaultSky('#cfe8ff', 'room-a').preset, 'day')
  assert.equal(defaultSky('not-a-colour', 'room-a').preset, 'starfield')
  assert.equal(defaultSky('#1a1424', 'room-a').seed, skySeed('room-a'))
  assert.notEqual(skySeed('room-a'), skySeed('room-b'))
  assert.deepEqual(defaultSky('#1a1424', 'x').follow, { music: true, video: false }, 'film sound is not followed unless asked')
  assert.deepEqual(parseSky(defaultSky('#1a1424', 'room-a')), defaultSky('#1a1424', 'room-a'))
  assert.deepEqual(parseSky(HUB_SKY), HUB_SKY)
})

test('each person can change, reduce or switch off their own sky without touching the room', () => {
  const room = { background: '#1a1424', sky: { ...sky, preset: 'kaleidoscope' as const }, key: 'r' }
  const base = resolveSky(room, DEFAULT_SKY_SETTINGS, false)
  assert.deepEqual([base.visible, base.preset, base.seed, base.reactive, base.intensity], [true, 'kaleidoscope', 42, true, 0.5])
  assert.deepEqual(base.tint.map(v => Math.round(v * 255)), [0x1a, 0x14, 0x24])
  const mine = resolveSky(room, { ...DEFAULT_SKY_SETTINGS, preset: 'day', intensity: 0.2 }, false)
  assert.deepEqual([mine.preset, mine.seed, mine.intensity], ['day', 42, 0.2])
  const off = resolveSky(room, { ...DEFAULT_SKY_SETTINGS, enabled: false }, false)
  assert.deepEqual([off.visible, off.reactive, off.intensity], [false, false, 0], 'one press: flat colour and no pulses')
  const calm = resolveSky(room, DEFAULT_SKY_SETTINGS, true)
  assert.deepEqual([calm.reduced, calm.reactive, calm.intensity], [true, false, 0], 'follows the system reduced-motion setting')
  assert.equal(resolveSky(room, { ...DEFAULT_SKY_SETTINGS, reduced: false }, true).reactive, true, 'unless this person overrides it')
  assert.equal(resolveSky(room, { ...DEFAULT_SKY_SETTINGS, reactive: 'off' }, false).intensity, 0)
  assert.equal(resolveSky(null, DEFAULT_SKY_SETTINGS, false).preset, HUB_SKY.preset)
  // What the owner would save is what they are looking at.
  const proposal = roomSkyFrom(mine, { ...DEFAULT_SKY_SETTINGS, preset: 'day', intensity: 0.2 }, room.sky)
  assert.deepEqual(proposal, { version: 1, preset: 'day', seed: 42, reactive: true, intensity: 0.2, follow: { music: true, video: false } })
  assert.deepEqual(parseSky(proposal), proposal)
})

test('stored settings are sanitised', () => {
  assert.deepEqual(parseSkySettings(null), DEFAULT_SKY_SETTINGS)
  assert.deepEqual(parseSkySettings({ enabled: 'no', preset: '../x', reactive: 'loud', intensity: 9, follow: { music: 1 }, reduced: 'x', beatOffsetMs: 9999 }),
    { ...DEFAULT_SKY_SETTINGS, intensity: 1, beatOffsetMs: 250 })
  assert.deepEqual(parseSkySettings({ enabled: false, preset: 'tunnel', reactive: 'on', intensity: 0.4, follow: { music: false, video: true }, reduced: true, beatOffsetMs: -40.4 }),
    { enabled: false, preset: 'tunnel', reactive: 'on', intensity: 0.4, follow: { music: false, video: true }, reduced: true, beatOffsetMs: -40 })
})

test('the sky drifts by itself and two clients reach the same sky from the same clock and seed', () => {
  const resolved = resolveSky({ background: '#1a1424', sky, key: 'r' }, DEFAULT_SKY_SETTINGS, false)
  const a = skyFrame(resolved, 1_766_000_000, SILENT_DRIVE)
  const later = skyFrame(resolved, 1_766_000_030, SILENT_DRIVE)
  assert.ok(Math.abs(later.time - a.time - 30) < 1e-6 || later.time < a.time, 'thirty seconds on, the sky has moved')
  assert.deepEqual(a.pulse, [0, 0, 0, 0])
  assert.equal(a.flow, 0)
  assert.equal(a.morph, 0)
  assert.ok(a.time >= 0 && a.time < SKY_TIME_WRAP)
  // A second client: its own objects, the same room seed, clock and playback position.
  const drive = { bass: 0.8, mid: 0.4, treble: 0.6, beat: 1, energy: 0.7, position: 3 * SKY_SECTION_SECONDS + 5, active: 1, surge: 0, hue: 0.4, tone: 0.5 }
  const other = resolveSky({ background: '#1a1424', sky: { ...sky }, key: 'r' }, { ...DEFAULT_SKY_SETTINGS }, false)
  assert.deepEqual(skyFrame(resolved, 1_766_000_123.25, drive), skyFrame(other, 1_766_000_123.25, { ...drive }))
  // A different room seed gives a different sky.
  const elsewhere = resolveSky({ background: '#1a1424', sky: { ...sky, seed: 43 }, key: 'r' }, DEFAULT_SKY_SETTINGS, false)
  assert.notDeepEqual(skyFrame(elsewhere, 1_766_000_123.25, drive), skyFrame(resolved, 1_766_000_123.25, drive))
  // Sound moves the pattern; a new section of the music changes it further; reduced effects ignores sound.
  const loud = skyFrame(resolved, 100, drive)
  assert.ok(loud.flow > 0 && loud.pulse.every(v => v > 0 && v <= 0.5), 'scaled by the room strength of 0.5')
  const nextSection = skyFrame(resolved, 100, { ...drive, position: drive.position + SKY_SECTION_SECONDS })
  assert.notEqual(nextSection.morph, loud.morph)
  assert.notEqual(nextSection.hue, loud.hue)
  const reduced = skyFrame(resolveSky({ background: '#1a1424', sky, key: 'r' }, DEFAULT_SKY_SETTINGS, true), 100, drive)
  assert.deepEqual([reduced.flow, reduced.morph, ...reduced.pulse], [0, 0, 0, 0, 0, 0])
  // Reduced effects also slows the drift, the psychedelic skies most of all.
  const psy = { ...sky, preset: 'tunnel' as const, seed: 0 }
  const fast = skyFrame(resolveSky({ background: '#000000', sky: psy, key: 'r' }, DEFAULT_SKY_SETTINGS, false), 100)
  const slow = skyFrame(resolveSky({ background: '#000000', sky: psy, key: 'r' }, DEFAULT_SKY_SETTINGS, true), 100)
  assert.equal(fast.time, 100)
  assert.equal(slow.time, 20)
  assert.ok(slow.vivid < fast.vivid)
  for (const value of [Number.NaN, Infinity]) assert.ok(Number.isFinite(skyFrame(resolved, value, { ...drive, position: value, bass: value }).time))
})

test('the harmony colours the sky, and a section heard in the music changes it, both without a jump', () => {
  const resolved = resolveSky({ background: '#1a1424', sky: { ...sky, preset: 'plasma', intensity: 1 }, key: 'r' }, DEFAULT_SKY_SETTINGS, false)
  const drive = { ...SILENT_DRIVE, active: 1, position: 60, tone: 1, section: { index: 0, age: 60 } }
  const way = (a: number, b: number) => ((b - a) % 1 + 1.5) % 1 - 0.5
  // Whatever the music does, the colour on show never moves faster than its limit: notes that leap,
  // a note half trusted and opposite the sky's own colour, and two skies fading into each other.
  const other = resolveSky({ background: '#1a1424', sky: { ...sky, preset: 'tunnel', seed: 7, intensity: 1 }, key: 'r' }, DEFAULT_SKY_SETTINGS, false)
  let shown: number | null = null
  for (let i = 0; i < 2000; i++) {
    const now = { ...drive, treble: (i % 7) / 7, tone: 0.3 + 0.7 * ((i % 90) / 90), hue: (Math.floor(i / 50) * 5 % 12) / 12 }
    const next: number = glideSkyHue(shown, skyFrame(resolved, 100, now).hue, skyFrame(other, 100, now).hue, (i % 180) / 180, 1000 / 72)
    if (shown !== null) assert.ok(Math.abs(way(shown, next)) * 360 <= HUE_SPEED / 72 + 1e-6, 'at ' + i)
    assert.ok(next >= 0 && next <= 1)
    shown = next
  }
  // And it does get there.
  const goal = skyFrame(resolved, 100, { ...drive, hue: 0.3 }).hue
  for (let i = 0; i < 72 * 6; i++) shown = glideSkyHue(shown, goal, goal, 0, 1000 / 72)
  assert.ok(Math.abs(way(shown!, goal)) < 0.01)
  const red = skyFrame(resolved, 100, { ...drive, hue: 0 }), blue = skyFrame(resolved, 100, { ...drive, hue: 2 / 3 })
  assert.ok(red.tone[0] > red.tone[2] && blue.tone[2] > blue.tone[0] && red.tone[3] > 0.5)
  assert.equal(skyFrame(resolved, 100, { ...drive, tone: 0 }).tone[3], 0, 'no note, no tint')
  // A song has a sky of its own under its chords, and its second colour and the chord's notes go along.
  const song = (color: [number, number, number]) => skyFrame(resolved, 100, { ...drive, tone: 0.3, hue: 0.5, song: { colors: [color, [0, 1, 0], [0, 0, 1]], voices: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], sure: 1 } })
  assert.ok(Math.abs(way(song([1, 0, 0]).hue, song([0, 1, 0]).hue)) > 0.05, 'two songs, one chord, two skies')
  assert.deepEqual([song([1, 0, 0]).song.slice(0, 3), song([1, 0, 0]).voices[2]], [[0, 1, 0], [0, 0, 1]])
  assert.equal(skyFrame(resolved, 100, SILENT_DRIVE).song[3], 0, 'no song, none of it')
  // A new section starts from the look before it and has arrived a few seconds later.
  const at = (index: number, age: number) => skyFrame(resolved, 100, { ...drive, tone: 0, section: { index, age } }).morph
  assert.ok(Math.abs(at(3, 0) - at(2, 60)) < 1e-9)
  assert.ok(Math.abs(at(3, 60) - at(2, 60)) > 0.01)
  assert.equal(at(3, 3), at(3, 60))
})

test('sky detail steps down before the frame rate does, and does not bounce', () => {
  assert.deepEqual([startTier(false), bestTier(false)], [1, 0], 'a desktop starts one step down and may climb to the top')
  assert.deepEqual([startTier(true), bestTier(true)], [2, 2])
  for (const [index, tier] of SKY_TIERS.entries()) {
    assert.equal(tier.width, tier.height * 2, 'equirectangular')
    if (index) assert.ok(tier.width * tier.height / tier.every <= SKY_TIERS[index - 1]!.width * SKY_TIERS[index - 1]!.height / SKY_TIERS[index - 1]!.every, 'each step costs no more than the last')
  }
  // The heaviest headset step shades under a tenth of the pixels a Quest 2 frame has (two 1832 x 1920 eyes).
  const headset = SKY_TIERS[startTier(true)]!
  assert.ok(headset.width * headset.height / headset.every < 2 * 1832 * 1920 / 10)
  const quality = new SkyQuality(startTier(true))
  const run = (fps: number, seconds: number) => { let changes = 0; for (let t = 0; t < seconds * 72; t++) if (quality.update(fps, 72, 1000 / 72)) changes++; return changes }
  assert.equal(run(72, 10), 0, 'a steady headset stays put')
  assert.equal(run(60, 5), 1, 'one step down after a second and a half under 90%, then a pause')
  assert.equal(quality.tier, 3)
  assert.equal(run(72, 19), 0)
  assert.equal(run(72, 6), 1, 'twenty smooth seconds climbs back one step')
  assert.equal(quality.tier, 2)
  assert.equal(run(72, 60), 0, 'never above where a headset starts')
  run(60, 5)
  assert.equal(quality.tier, 3)
  run(72, 30)
  assert.equal(quality.tier, 2)
  assert.equal(run(60, 5), 1, 'a step that fails straight after climbing to it')
  assert.equal(run(72, 120), 0, 'is not tried again')
  assert.equal(quality.tier, 3)
  run(20, 60)
  assert.equal(quality.tier, SKY_TIERS.length - 1, 'bottoms out at the lightest step')
  assert.equal(quality.update(Number.NaN, 72, 14), false)
  quality.reset(0)
  assert.equal(quality.tier, 0)
  // Far too slow (a software renderer, say): two steps at once after a second, without the settling pause.
  const software = new SkyQuality(startTier(false), bestTier(false))
  let changes = 0
  for (let t = 0; t < 1100; t += 16) if (software.update(8, 60, 16)) changes++
  assert.deepEqual([changes, software.tier], [1, 3])
  for (let t = 0; t < 3000; t += 16) software.update(8, 60, 16)
  assert.equal(software.tier, SKY_TIERS.length - 1)
  // A smooth desktop climbs from its start to the best step.
  const desktop = new SkyQuality(startTier(false), bestTier(false))
  for (let t = 0; t < 25000; t += 16) desktop.update(60, 60, 16)
  assert.equal(desktop.tier, 0)
})

test('one sky eases into the next instead of popping', () => {
  const day = resolveSky(null, DEFAULT_SKY_SETTINGS, false)
  const room = resolveSky({ background: '#1a1424', sky, key: 'r' }, DEFAULT_SKY_SETTINGS, false)
  const fade = new SkyFade(day)
  assert.equal(fade.fading, false)
  fade.target(room)
  assert.equal(fade.fading, true)
  assert.equal(fade.blend, 0)
  assert.deepEqual([fade.from.preset, fade.to.preset], ['day', 'aurora'])
  let previous = 0
  for (let t = 0; t < SKY_FADE_MS - 100; t += 100) { fade.advance(100); assert.ok(fade.blend >= previous && fade.blend < 1); previous = fade.blend }
  fade.advance(200)
  assert.equal(fade.fading, false)
  assert.equal(fade.from, fade.to)
  // The same sky with a new strength applies at once, without a fade.
  fade.target({ ...room, intensity: 0.1 })
  assert.equal(fade.fading, false)
  assert.equal(fade.from.intensity, 0.1)
})

test('the tablet reaches the Sky page from Looks', () => {
  assert.equal(tabletActionAt('looks', 500, 470), 'sky')
  assert.equal(tabletActionAt('looks', 100, 470), 'avatar-wardrobe', 'shares the row with My avatar')
  assert.equal(tabletActionAt('looks', 500, 448), null)
  assert.equal(tabletActionAt('sky', 60, 200), 'sky-previous')
  assert.equal(tabletActionAt('sky', 680, 200), 'sky-next')
  assert.equal(tabletActionAt('sky', 384, 200), null, 'the sky name is not a button')
  assert.equal(tabletActionAt('sky', 100, 270), 'sky-room')
  assert.equal(tabletActionAt('sky', 500, 270), 'sky-toggle')
  assert.equal(tabletActionAt('sky', 100, 340), 'sky-reduced')
  assert.equal(tabletActionAt('sky', 100, 470), 'looks')
  assert.equal(tabletActionAt('sky', 500, 470), 'sky-save')
  assert.equal(tabletActionAt('sky', 580, 100), 'looks', 'tabs still work')
  assert.equal(isSkyTabletAction('sky-toggle'), true)
  assert.equal(isSkyTabletAction('sky'), false)
})

test('the tablet Pulse with sound page and its steps', async () => {
  const { stepStrength, stepOffset, strengthLabel } = await import('../apps/client/src/skyModel.ts')
  assert.equal(tabletActionAt('sky', 500, 340), 'sky-pulse')
  assert.equal(tabletActionAt('sky-pulse', 384, 200), 'sky-pulse-mode')
  assert.equal(tabletActionAt('sky-pulse', 100, 270), 'sky-strength-down')
  assert.equal(tabletActionAt('sky-pulse', 384, 270), null, 'the strength reading is not a button')
  assert.equal(tabletActionAt('sky-pulse', 600, 270), 'sky-strength-up')
  assert.equal(tabletActionAt('sky-pulse', 100, 340), 'sky-follow-music')
  assert.equal(tabletActionAt('sky-pulse', 500, 340), 'sky-follow-video')
  assert.equal(tabletActionAt('sky-pulse', 100, 410), 'sky-offset-down')
  assert.equal(tabletActionAt('sky-pulse', 600, 410), 'sky-offset-up')
  assert.equal(tabletActionAt('sky-pulse', 100, 470), 'sky')
  for (const action of ['sky-pulse-mode', 'sky-strength-up', 'sky-follow-video', 'sky-offset-down']) assert.equal(isSkyTabletAction(action), true)
  assert.equal(isSkyTabletAction('sky-pulse'), false, 'a page, not an action')
  assert.deepEqual([stepStrength(0.6, 1), stepStrength(0.6, -1), stepStrength(1, 1), stepStrength(0, -1), stepStrength(0.25, -1)], [0.75, 0.5, 1, 0, 0])
  assert.deepEqual([stepOffset(0, 1), stepOffset(-243, -1), stepOffset(250, 1)], [10, -250, 250])
  assert.deepEqual([0, 0.2, 0.5, 0.6, 1].map(strengthLabel), ['off', 'low', 'medium', 'strong', 'full'])
})
