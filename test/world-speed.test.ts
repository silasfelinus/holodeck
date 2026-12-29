// The music worlds' speed test (Conductor resonance-worlds t-025), as far as it can be
// tried without a headset: what is tried in which order, what a result says and speaks
// for, how it is kept, and the song it brings.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { SpeedResultStore } from '../packages/gallery-core/speedStore.ts'
import { DEFAULT_SETTINGS, PRESET_IDS, PRESETS, parseSettings } from '../packages/resonance/profiles.ts'
import { CAREFUL_EVERY_MS, CAREFUL_FFT, CAREFUL_MAX_DB, CAREFUL_MIN_DB, QUICK_FFT, QUICK_MAX_DB, QUICK_MIN_DB, ResonanceEngine } from '../packages/resonance/index.ts'
import { MotionField } from '../packages/resonance/motion.ts'
import { SPEED_SPOTS } from '../packages/resonance/speedSpots.ts'
import { CONSTELLATION_GARDEN } from '../packages/resonance/studioWorld.ts'
import { SONG, SONG_BPM, speedBody, speedSong } from '../packages/resonance/speedSong.ts'
import { DEVICE_STARTS, parseWorldStart } from '../packages/resonance/worldStart.ts'
import { SPEED_WORLDS, TURNS, WORLD_SPEED_FOLDER, helped, leastSteps, nextWorldStep, parseWorldSpeed, speedDetail, speedSettings, speedStep, stepOf, suggestedStart, takenApart, worldSpeedLines, worldSpeedReport } from '../packages/resonance/worldSpeed.ts'
import type { WorldMeasure, WorldSpeedResult, WorldStep } from '../packages/resonance/worldSpeed.ts'
import { EFFECT_WORLDS, ROOMS } from '../packages/resonance/profiles.ts'
import { WONDERS as SEA } from '../packages/abyssal/wonders.ts'
import { GLEN_WONDERS } from '../packages/faerie/wonders.ts'
import { BEACH_WONDERS } from '../packages/sunset/wonders.ts'
import { WONDERS as CLUB_WONDERS } from '../packages/neon/wonders.ts'
import { EffectProfiles } from '../apps/client/src/effectProfiles.ts'
import { print, readResults, roomsOf, rowOf } from '../tools/speed-results.mjs'
import { cardView } from '../apps/client/src/worldSpeedWords.ts'

/** A made-up device: how many frames a second each step makes. For the rules only; no number in here was ever measured. */
type Pretend = (step: WorldStep) => number
function pretend(fps: Pretend, more: Partial<WorldSpeedResult> = {}): WorldSpeedResult {
  const result: WorldSpeedResult = { version: 1, id: '00000000-0000-4000-8000-000000000001', at: '2026-01-01T00:00:00.000Z', build: 'abc1234', device: 'headset', immersive: true, target: 72, own: 90, pixels: [1000, 1000], song: true, soft: false, reduced: false, corners: true, end: 'finished', steps: [], ...more }
  for (let step = nextWorldStep(result.steps, result); step; step = nextWorldStep(result.steps, result)) {
    const rate = fps(step), target = step.kind === 'own' ? result.own : result.target, measure: WorldMeasure = { id: step.id, verdict: rate >= target ? 'smooth' : rate < target * 0.4 ? 'stopped' : rate >= target * 0.85 ? 'uneven' : 'slow', frames: 300, fps: rate, middle: 14, slow: 15, late: 0, script: 4, gpu: null, drawCalls: 60, triangles: 200000, sisters: speedSettings(step, { soft: false }).djs === 'none' ? 0 : 2, turned: 0 }
    result.steps.push(measure)
    assert.ok(result.steps.length < 100, 'it comes to an end')
  }
  return result
}

/** How many of the worlds have a rare event of their own. */
const EVENTS = SPEED_WORLDS.filter(w => SPEED_SPOTS[w.id]?.event).length

test('every music world has a place to be tested from, an event of its own, and every preset is tried', () => {
  assert.deepEqual(SPEED_WORLDS.map(w => w.id), EFFECT_WORLDS.filter(w => w !== ROOMS).map(w => w.id))
  const events: Record<string, readonly { id: string; lasts: number }[]> = { abyssal: SEA, faerie: GLEN_WONDERS, neon: CLUB_WONDERS, sunset: BEACH_WONDERS }
  for (const { id } of SPEED_WORLDS) {
    const spot = SPEED_SPOTS[id]
    assert.ok(spot, id + ' says where somebody stands while its speed is tested (speedSpots.ts)')
    const far = Math.hypot(spot.look[0] - spot.feet[0], spot.look[2] - spot.feet[2])
    assert.ok(far > 5 && far < 16, id + ': the booth is before them, ' + far)
    const event = events[id]?.find(e => e.id === spot.event?.id)
    assert.ok(!events[id] === !spot.event && (!spot.event || (event && spot.event.age + 12 < event.lasts)), id + ': its event is there, and goes on while it is measured')
  }
  const all = pretend(() => 90)
  for (const { id } of SPEED_WORLDS) for (const preset of PRESET_IDS) assert.ok(all.steps.some(m => m.id === speedStep(id, preset).id), id + ' ' + preset)
  assert.equal(all.steps.length, SPEED_WORLDS.length * 5 + EVENTS, 'four presets, an event where there is one, and the headset\u2019s own rate')
  assert.equal(leastSteps(all), all.steps.length)
  assert.equal(leastSteps({ corners: false, target: 60, own: 60 }), SPEED_WORLDS.length * 4 + EVENTS)
  // One world after another: nobody is sent back to one they have left.
  const order = all.steps.map(m => stepOf(m.id)!.world); assert.deepEqual([...new Set(order)], order.filter((w, i) => w !== order[i - 1]))
})

test('where a preset does not hold, one thing at a time is turned down, and only as far as it has to be', () => {
  // Only the ocean is too much with both sisters there, and a little less that drifts is enough.
  const sea = pretend(({ world, preset, turn, kind }) => world !== 'abyssal' || kind === 'own' ? 90 : preset === 'ambient' || preset === 'sandbox' ? 72 : turn === 'sisters' || turn === 'detail-1' ? 72 : turn === 'corners' ? 68 : 62)
  assert.equal(takenApart(sea.steps, 'abyssal'), 'immersive', 'what everybody begins with, before the rave')
  const tried = sea.steps.filter(m => m.id.startsWith('abyssal/')).map(m => stepOf(m.id)!.turn).filter(Boolean)
  assert.deepEqual(tried, ['corners', 'detail-1', 'particles', 'creatures', 'sisters'], 'no more detail than was needed, and not everything at once')
  assert.deepEqual(helped(sea, 'abyssal').map(h => h.turn), ['detail-1', 'sisters', 'corners'])
  assert.equal(takenApart(sea.steps, 'neon'), null)
  assert.deepEqual(suggestedStart(sea), { detail: { abyssal: 1, faerie: 0, neon: 0, theatre: 0, sunset: 0 }, corners: ['abyssal'], rate: 72 }, 'its own rate was not tried in the ocean')
  const [line] = worldSpeedLines(sea); assert.match(line!, /Abyssal Symphony: Immersive 62 and Rave 62 of 72\. Smooth with a little less that drifts and grows\./)
  // Nothing helps by itself: then everything is tried at once.
  const poor = pretend(({ turn }) => turn === 'all' ? 72 : 50)
  assert.ok(SPEED_WORLDS.every(w => poor.steps.some(m => m.id === w.id + '/immersive/all')))
  assert.match(worldSpeedLines(poor)[0]!, /Smooth only with all of it turned down/)
  assert.equal(suggestedStart(poor)!.detail.abyssal, 3)
  // Far too slow at the calmest: the livelier ones are left out, and nobody stands in them.
  const lost = pretend(() => 20); assert.ok(!lost.steps.some(m => m.id === 'neon/rave' || m.id === 'neon/immersive' || m.id.endsWith('/event')))
  assert.equal(suggestedStart(lost), null)
  // Nobody was there, so nobody is sent away; and no corners where they cannot be softened.
  const alone = { ...pretend(() => 90), steps: [] as WorldMeasure[] }; alone.steps.push(...PRESET_IDS.map(p => ({ id: 'abyssal/' + p, verdict: 'slow', sisters: 0 } as WorldMeasure)), { id: 'abyssal/immersive/event', verdict: 'slow', sisters: 0 } as WorldMeasure)
  const next: string[] = []; for (let s = nextWorldStep(alone.steps, { ...alone, corners: false }); s?.world === 'abyssal'; s = nextWorldStep(alone.steps, { ...alone, corners: false })) { next.push(s.turn ?? s.kind); alone.steps.push({ id: s.id, verdict: 'slow', sisters: 0 } as WorldMeasure) }
  assert.deepEqual(next, ['detail-1', 'detail-2', 'detail-3', 'particles', 'creatures', 'all'])
})

test('the Studio world speed test uses the composed effect and no invented rare event', () => {
  const id = CONSTELLATION_GARDEN.id, step = speedStep(id, 'rave')
  assert.deepEqual(speedSettings(step, DEFAULT_SETTINGS).recipe, CONSTELLATION_GARDEN.recipe)
  assert.equal(SPEED_SPOTS[id]!.event, null)
  assert.equal(speedDetail(step), null)
})

test('a step\u2019s settings are the preset, with nothing rare coming by itself and reduced flashing as the person has it', () => {
  for (const preset of PRESET_IDS) { const s = speedSettings(speedStep('neon', preset), { soft: true }); assert.deepEqual(parseSettings(s), s); assert.equal(s.particles, PRESETS[preset].look.particles); assert.equal(s.rare, 'never'); assert.equal(s.soft, true); assert.equal(s.screen, false) }
  assert.equal(speedSettings(speedStep('neon', 'rave', 'sisters'), DEFAULT_SETTINGS).djs, 'none'); assert.equal(speedSettings(speedStep('neon', 'rave', 'particles'), DEFAULT_SETTINGS).particles, 0.25)
  assert.equal(speedDetail(speedStep('abyssal', 'rave')), 0, 'everything the world can draw, on every device'); assert.equal(speedDetail(speedStep('abyssal', 'rave', 'detail-2')), 2); assert.equal(speedDetail(speedStep('abyssal', 'rave', 'all')), 3); assert.equal(speedDetail(speedStep('neon', 'rave', 'detail-3')), 3)
  for (const turn of TURNS) assert.equal(stepOf(speedStep('faerie', 'rave', turn).id)!.turn, turn)
  for (const wrong of ['', 'neon', 'neon/loud', 'neon/rave/louder', 'neon/rave/all/more', '../rave']) assert.equal(stepOf(wrong), null, wrong)
})

test('what it speaks for: only what was seen, and only from inside a headset', () => {
  assert.deepEqual(suggestedStart(pretend(() => 90)), { detail: { abyssal: 0, faerie: 0, neon: 0, theatre: 0, sunset: 0 }, corners: [], rate: null }, 'room for its own rate')
  assert.equal(suggestedStart(pretend(({ kind }) => kind === 'own' ? 80 : 72))!.rate, 72)
  for (const no of [{ immersive: false }, { song: false }, { reduced: true }]) assert.equal(suggestedStart(pretend(() => 90, no)), null)
  const half = pretend(() => 90); half.steps = half.steps.filter(m => !m.id.startsWith('neon')); assert.equal(suggestedStart(half), null, 'a world is missing')
  assert.match(worldSpeedLines({ ...half, end: 'stopped' }).at(-1)!, /stopped before its end/)
  assert.deepEqual(worldSpeedLines({ ...half, steps: [] }), ['Nothing was measured.'])
  const said = worldSpeedReport(pretend(() => 90, { song: false, reduced: true })); assert.match(said, /measured in silence/); assert.match(said, /Reduced effects is on/); assert.match(said, /neon\/immersive\/event/)
  assert.deepEqual(DEVICE_STARTS, {}, 'no headset has been tested yet. Once one has, its row is what speed-results.mjs printed, and this line goes')
  const start = { detail: { abyssal: 1 }, corners: ['neon'], rate: 72 }; assert.deepEqual(parseWorldStart(start), start)
  for (const wrong of [null, 3, {}, { ...start, rate: 144 }, { ...start, detail: { abyssal: 9 } }, { ...start, corners: ['../x'] }]) assert.equal(parseWorldStart(wrong), null)
})

test('a result is checked, and kept for each account apart from the gallery\u2019s', async () => {
  const result = pretend(() => 60), root = await mkdtemp(join(tmpdir(), 'holodeck-world-speed-'))
  try {
    assert.deepEqual(parseWorldSpeed(JSON.parse(JSON.stringify(result))), result)
    for (const wrong of [{ ...result, room: 'x' }, { ...result, steps: [...result.steps, result.steps[0]] }, { ...result, steps: [{ ...result.steps[0], id: 'neon/loud' }] }, { ...result, steps: [{ ...result.steps[0], fps: -1 }] }, { ...result, device: 'toString' }, { ...result, build: '<b>' }]) assert.throws(() => parseWorldSpeed(wrong), /Invalid speed test/)
    const store = new SpeedResultStore(root, WORLD_SPEED_FOLDER, parseWorldSpeed)
    await store.save(1, { ...result, steps: result.steps.slice(0, 2), end: 'interrupted' }); await store.save(1, result)
    assert.deepEqual(await store.load(1), [result], 'saved again as it goes on'); assert.deepEqual(await store.load(2), [])
    assert.deepEqual(await new SpeedResultStore(root).load(1), [], 'the gallery\u2019s are somewhere else')
    for (let i = 0; i < 14; i++) await store.save(1, { ...result, id: result.id.slice(0, -2) + String(10 + i) })
    assert.equal((await store.load(1)).length, 12, 'the longest ones there are still fit')
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('the PC that keeps the tests prints them, and the row a headset of that kind begins with', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-speed-results-')), store = new SpeedResultStore(root, WORLD_SPEED_FOLDER, parseWorldSpeed), day = (n: number, more: Partial<WorldSpeedResult>) => pretend(() => 72, { id: '00000000-0000-4000-8000-00000000001' + n, at: '2026-01-0' + n + 'T00:00:00.000Z', ...more })
  try {
    assert.match(print(await readResults(root)), /No speed test is kept here yet/)
    const quest = day(1, { device: 'quest2' }), desk = day(2, { device: 'desktop', immersive: false }), half = day(3, { device: 'quest3', end: 'stopped' })
    await store.save(1, quest); await store.save(2, desk); await store.save(1, half)
    const { results, unread } = await readResults(root)
    assert.deepEqual([results.map(r => r.at.slice(9, 10)).join(''), unread], ['321', 0], 'of every account, newest first')
    const text = print({ results, unread })
    assert.match(text, /Quest 3 in VR/); assert.match(text, /2 older/); assert.equal(rowOf(desk), null); assert.equal(rowOf(half), null, 'only a whole test in a headset speaks for others')
    const alone = { ...quest, steps: quest.steps.map(m => ({ ...m, sisters: Math.min(1, m.sisters) })) }
    assert.equal(rowOf(alone), null, 'nor one without both sisters'); assert.match(worldSpeedReport(alone), /not both at a booth/); assert.doesNotMatch(worldSpeedReport(quest), /not both/)
    const row = /quest2: (\{.*\}),/.exec(text)![1]!
    assert.deepEqual(parseWorldStart(JSON.parse(row)), suggestedStart(quest))
    assert.equal(roomsOf(['--rooms', root]), root); assert.equal(roomsOf([], { HOLODECK_ROOT: root }), root); assert.throws(() => roomsOf(['--rooms']))
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('its settings stand in for a person\u2019s own and are never kept; whoever changes something themselves ends it', () => {
  const kept = new Map<string, string>(), storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v) } }, p = new EffectProfiles(storage)
  p.enter(EFFECT_WORLDS.find(w => w.id === 'neon')!); p.change({ particles: 0.1 })
  const before = kept.get('holodeck.effect-profiles'); let ended = 0; p.onTouched = () => { ended++ }
  p.trial('neon', speedSettings(speedStep('neon', 'rave'), p.settings()))
  assert.equal(p.preset(), 'rave'); assert.equal(p.resolved().particles, 1); assert.equal(p.settings('abyssal').particles, DEFAULT_SETTINGS.particles, 'only there')
  assert.equal(kept.get('holodeck.effect-profiles'), before)
  p.trial(null); assert.equal(p.resolved().particles, 0.1); assert.equal(ended, 0)
  p.trial('neon', speedSettings(speedStep('neon', 'rave'), p.settings())); p.step('particles', 1)
  assert.equal(ended, 1); assert.equal(p.resolved().particles, 0.15, 'from their own, and not from the test\u2019s')
})

// ----- the song -----
/** What an AnalyserNode shows of `samples` up to `end`: Blackman window, decibels to bytes. */
function spectrum(samples: Float32Array, end: number, size: number, low: number, high: number): Uint8Array {
  const re = new Float64Array(size), im = new Float64Array(size), out = new Uint8Array(size / 2)
  for (let i = 0; i < size; i++) { const w = 0.42 - 0.5 * Math.cos(2 * Math.PI * i / size) + 0.08 * Math.cos(4 * Math.PI * i / size); re[i] = (samples[end - size + i] ?? 0) * w }
  for (let i = 1, j = 0; i < size; i++) { let bit = size >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { const t = re[i]!; re[i] = re[j]!; re[j] = t } }
  for (let n = 2; n <= size; n <<= 1) for (let i = 0; i < size; i += n) for (let k = 0; k < n / 2; k++) { const a = -2 * Math.PI * k / n, c = Math.cos(a), s = Math.sin(a), p = i + k, q = p + n / 2, x = re[q]! * c - im[q]! * s, y = re[q]! * s + im[q]! * c; re[q] = re[p]! - x; im[q] = im[p]! - y; re[p]! += x; im[p]! += y }
  for (let i = 0; i < size / 2; i++) out[i] = Math.max(0, Math.min(255, 255 * (20 * Math.log10(Math.hypot(re[i]!, im[i]!) / size + 1e-12) - low) / (high - low)))
  return out
}
test('its song gives a world something to do: a beat, notes, and everything loud while it is measured', () => {
  const rate = 24000, song = speedSong(rate), engine = new ResonanceEngine()
  assert.ok(Math.abs(song.length / rate - SONG.seconds) < 0.001); assert.ok(song.every(v => Number.isFinite(v) && Math.abs(v) < 2)); assert.deepEqual(speedSong(8000), speedSong(8000), 'the same every time')
  const met = { hits: 0, notes: new Set<number>(), sure: 0, frames: 0, loud: 0, low: 0 }
  let careful = -Infinity, now = 0
  // Twice from the top, as two steps of a test are, and looked at where the second is measured.
  for (const round of [0, 1]) for (let t = 0; t < 8; t += 1 / 60) {
    now += 1000 / 60
    const end = Math.round(t * rate), due = now - careful >= CAREFUL_EVERY_MS; if (due) careful = now
    const sound = engine.update({ quick: spectrum(song, end, QUICK_FFT, QUICK_MIN_DB, QUICK_MAX_DB), careful: due ? spectrum(song, end, CAREFUL_FFT, CAREFUL_MIN_DB, CAREFUL_MAX_DB) : null, sampleRate: rate, nowMs: now, position: t, offsetMs: 0, piece: 'speed-test' })
    if (!round || t < 2.5 || t > 7.5) continue
    met.frames++; met.loud += sound.intensity; met.low = Math.max(met.low, sound.low); if (sound.events.includes('hit-low')) met.hits++; if (sound.note !== null) met.notes.add(sound.note); met.sure = Math.max(met.sure, sound.beatSure)
  }
  assert.ok(met.hits >= 8, 'kicks: ' + met.hits + ' of about ' + Math.round(5 * SONG_BPM / 60)); assert.ok(met.notes.size >= 3, 'notes: ' + met.notes.size); assert.ok(met.loud / met.frames > 0.5, 'intensity ' + met.loud / met.frames); assert.ok(met.low > 0.6)
})
test('its hands do what hands do there: circles, together and apart', () => {
  const field = new MotionField(), seen = new Set<string>()
  for (let ms = 0; ms < 12000; ms += 1000 / 72) for (const mark of field.update({ me: speedBody(ms / 1000, [0, 1.6, 0], 0.7, 0) }, 0.6, 1000 / 72).marks) seen.add(mark.kind)
  for (const kind of ['circle', 'together', 'apart']) assert.ok(seen.has(kind), kind + ' in ' + [...seen])
})

test('the card says what is tried and what came of it, and offers only what it can do', () => {
  const result = pretend(() => 90), view = { state: 'idle' as const, step: null, at: 1, of: 0, before: null, target: 0, result: null, message: '' }, card = (more: object, offered = false, used: WorldSpeedResult | null = null) => cardView({ view: { ...view, ...more }, kept: () => false }, offered, used)
  assert.equal(card({}), null); assert.deepEqual(card({}, true)!.buttons.map(b => b.id), ['start', 'done'])
  assert.deepEqual(card({ state: 'running', step: speedStep('neon', 'rave'), of: 18 })!.buttons.map(b => b.id), ['stop'])
  assert.deepEqual(card({ result })!.buttons.map(b => b.id), ['use', 'again', 'done']); assert.deepEqual(card({ result }, false, result)!.buttons.map(b => b.id), ['again', 'done'])
  assert.deepEqual(card({ result: { ...result, immersive: false } })!.buttons.map(b => b.id), ['again', 'done'])
})
