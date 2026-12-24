import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  FRAME_JOBS, PIECE_TRIANGLES, SPEED_LIBRARY, SPEED_SIZES, SPEED_STEPS, SmoothKeeper, displayRate, frameTimes, lateAfter, lateFrames, nextSpeedStep, parseSpeedResult, speedConfig, speedReport, speedSummary, speedVerdict, suggestedSettings,
} from '../packages/gallery-core/speedTest.ts'
import type { SpeedMeasure, SpeedResult, SpeedVerdict } from '../packages/gallery-core/speedTest.ts'
import { MAX_SPEED_RESULTS, SpeedResultStore } from '../packages/gallery-core/speedStore.ts'
import { defaultGalleryConfig, galleryScreens, parseGalleryConfig, profileSettings } from '../packages/gallery-core/screens.ts'
import { GalleryProgramRunner } from '../packages/gallery-core/programs.ts'
import { wallOfWonders } from '../packages/gallery-core/wall.ts'
import { videosDue } from '../packages/gallery-core/budget.ts'
import { floatingDreamscape } from '../packages/gallery-core/dreamscape.ts'

const quest = profileSettings('quest2')
const measure = (id: string, verdict: SpeedVerdict = 'smooth', over: Partial<SpeedMeasure> = {}): SpeedMeasure => ({
  id, verdict, frames: 430, fps: 72, middle: 13.9, slow: 14.2, late: 0.2, script: 4, gpu: null, drawCalls: 34, triangles: 20_000, textureMB: 40,
  videosWanted: SPEED_STEPS.find(s => s.id === id)!.videos, videosLive: SPEED_STEPS.find(s => s.id === id)!.videos, videoFps: 30, pictureMs: 12, pictureSlowMs: 40, ...over,
})
const result = (steps: SpeedMeasure[], over: Partial<SpeedResult> = {}): SpeedResult => ({
  version: 1, id: '00000000-0000-4000-8000-000000000001', at: '2026-12-22T21:49:00.000Z', build: 'abc1234', device: 'quest2', immersive: true, target: 72, pixels: [1440, 1584],
  performance: quest, video: '1280x720 mp4;codecs=avc1.42E01F', end: 'finished', steps, ...over,
})

test('the five sizes are the owner\'s, and every step is a wall the gallery can hang', () => {
  assert.deepEqual(SPEED_SIZES.map(s => [Object.values(s.counts).reduce((a, b) => a + b, 0), s.videos]), [[16, 1], [36, 4], [64, 8], [100, 16], [200, 16]])
  assert.equal(new Set(SPEED_STEPS.map(s => s.id)).size, SPEED_STEPS.length)
  for (const step of SPEED_STEPS) {
    const config = speedConfig(step, quest), screens = galleryScreens(config)
    assert.equal(screens.length, Object.values(step.counts).reduce((a, b) => a + b, 0), step.id)
    if (config.layout !== 'infinite-museum') assert.deepEqual((config.layout === 'wall-of-wonders' ? wallOfWonders(config, screens) : floatingDreamscape(config, screens)).unplaced, [], step.id)
    // The biggest screens play the videos, every other one a slideshow, and nobody's own folder is named.
    const runner = new GalleryProgramRunner(config, 1, 0), wants = runner.wants()
    assert.ok(wants.every(w => w.folders.every(f => f.libraryId === SPEED_LIBRARY)))
    for (const w of wants) runner.setPool(w.group, Array.from({ length: 240 }, (_, i) => ({ libraryId: SPEED_LIBRARY, itemId: (w.kind === 'video' ? 'b' : 'a') + i.toString(16).padStart(63, '0') })), 0)
    const shows = screens.map(s => runner.show(s.id).kind)
    assert.equal(shows.filter(k => k === 'video').length, step.videos, step.id)
    assert.equal(shows.filter(k => k === 'image').length, screens.length - step.videos, step.id)
    assert.ok(config.groups.every(g => g.audio.muted))
  }
  // The default wall taken apart: nothing changing, then only pictures, then more videos than usual.
  const quiet = speedConfig(SPEED_STEPS.find(s => s.id === 'still-36')!, quest).groups.at(-1)!.program
  assert.ok(quiet.kind === 'slideshow' && quiet.minSeconds > 60, 'no picture changes while it is measured')
  // Every environment and all three layouts are met, and the wall with all its furniture and lights, whatever the device usually shows.
  assert.equal(new Set(SPEED_STEPS.map(s => s.environment)).size, 7)
  assert.equal(speedConfig(SPEED_STEPS.find(s => s.id === 'place-studio')!, quest).performance.furnishing, 'full')
  assert.equal(speedConfig(SPEED_STEPS[0]!, quest).performance.furnishing, 'light')
  assert.equal(new Set(SPEED_STEPS.map(s => s.layout)).size, 3)
})

test('keeping up is judged against the display, and one slow frame in a hundred is forgiven', () => {
  const at = (fps: number, n = 400) => Array.from({ length: n }, () => 1000 / fps)
  assert.equal(speedVerdict(frameTimes(at(72), 72), 72), 'smooth')
  assert.equal(speedVerdict(frameTimes([...at(72, 396), 30, 30, 30, 30], 72), 72), 'smooth')
  assert.equal(speedVerdict(frameTimes([...at(72, 370), ...at(36, 30)], 72), 72), 'uneven')
  assert.equal(speedVerdict(frameTimes(at(60), 72), 72), 'slow', 'good on a monitor, not in this headset')
  assert.equal(speedVerdict(frameTimes(at(60), 60), 60), 'smooth')
  assert.deepEqual(frameTimes([], 72), { frames: 0, fps: 0, middle: 0, slow: 0, late: 0 })
  assert.equal(displayRate(72, at(10)), 72, 'the headset says')
  assert.equal(displayRate(undefined, at(118)), 120)
  assert.equal(displayRate(undefined, at(12)), 60, 'a page that cannot idle at 60 is not let off')
})

test('a frame woken late and made up for is not a missed one', () => {
  const beat = 1000 / 72
  // The display kept its beat: the page was only woken 9 ms late for one frame and on time for the next.
  assert.deepEqual(lateFrames([beat, beat + 9, beat - 9, beat, beat - 8, beat + 8, beat], 72), Array(7).fill(false))
  assert.deepEqual(lateFrames([beat, 2 * beat, beat], 72), [false, true, false])
  assert.deepEqual(lateFrames([beat, 2 * beat + 3, beat - 3, 2 * beat], 72), [false, true, false, true], 'a real one stays one, wavering or not')
  assert.equal(frameTimes([...Array.from({ length: 200 }, (_, i) => i % 2 ? beat + 8 : beat - 8)], 72).late, 0)
})

test('late frames are laid at the door of what the page had just done', () => {
  const beat = 1000 / 72, bit = (job: typeof FRAME_JOBS[number]) => 1 << FRAME_JOBS.indexOf(job)
  const after = lateAfter([beat, 2 * beat, beat, 2 * beat, beat], [0, bit('tablet'), bit('videos'), bit('videos') | bit('pictures'), 0], 72)
  assert.deepEqual(after, { nothing: [2, 0], tablet: [1, 1], videos: [2, 1], pictures: [1, 1] })
  const ok = result([measure('screens-16', 'uneven', { after })])
  assert.deepEqual(parseSpeedResult(JSON.parse(JSON.stringify(ok))), ok)
  assert.match(speedReport(ok), /uneven .*nothing 0\/2.*tablet 1\/1/)
  for (const wrong of [{ other: [1, 1] }, { tablet: [1, 2] }, { tablet: [1] }, { tablet: 1 }, null, 'x', [1]]) assert.throws(() => parseSpeedResult({ ...ok, steps: [{ ...ok.steps[0], after: wrong }] }), JSON.stringify(wrong))
})

test('videos that start together are spread over the display\'s frames', () => {
  const beat = 1000 / 72, run = (count: number, rate: number, frames = 720) => {
    const players = Array.from({ length: count }, () => ({ drawnAt: 0, rate, copies: 0 })), most: number[] = []
    for (let i = 1; i <= frames; i++) { const now = 1e4 + i * beat, due = videosDue(players, now, beat); for (const p of due) { p.drawnAt = now; p.copies++ } most.push(due.length) }
    return { most: Math.max(...most.slice(10)), rates: players.map(p => p.copies / (frames * beat / 1000)) }
  }
  assert.equal(run(8, 24).most, 3, 'not all eight in one frame and none in the next two')
  assert.equal(run(4, 24).most, 2)
  assert.equal(run(1, 24).most, 1)
  for (const [count, rate] of [[1, 24], [4, 24], [8, 24], [4, 30], [6, 30]] as const) assert.ok(run(count, rate).rates.every(r => r > rate * 0.93 && r < rate * 1.25), count + ' at ' + rate + ': ' + run(count, rate).rates)
  assert.deepEqual(videosDue([], 0, beat), [])
})

test('a size that had to be stopped ends the bigger ones, and the rest still runs', () => {
  const run = (verdict: (id: string) => SpeedVerdict) => { const done: { id: string; verdict: SpeedVerdict }[] = []; for (let s = nextSpeedStep(done); s; s = nextSpeedStep(done)) done.push({ id: s.id, verdict: verdict(s.id) }); return done.map(d => d.id) }
  assert.deepEqual(run(() => 'smooth'), SPEED_STEPS.map(s => s.id))
  const capped = run(id => id === 'screens-64' ? 'stopped' : 'smooth')
  assert.ok(!capped.includes('screens-100') && !capped.includes('screens-200') && capped.includes('place-museum') && capped.includes('scenery-80'))
  assert.ok(run(id => id === 'screens-36' ? 'slow' : 'smooth').includes('scenery-80'), 'what a piece costs is worth knowing where frames are a little late')
  assert.ok(run(id => id === 'screens-36' ? 'stopped' : 'smooth').every(id => !id.startsWith('scenery')), 'but not where the usual wall cannot be stood in')
  assert.ok(run(id => id === 'screens-16' ? 'stopped' : 'smooth').every(id => !id.startsWith('scenery')))
  assert.deepEqual(run(id => id === 'scenery-20' ? 'stopped' : 'smooth').filter(id => id.startsWith('scenery')), ['scenery-10', 'scenery-20'])
  assert.deepEqual(run(id => id === 'ducks-300' ? 'stopped' : 'smooth').filter(id => id.startsWith('ducks')), ['ducks-100', 'ducks-200', 'ducks-300'])
  assert.ok(run(id => id === 'screens-36' ? 'stopped' : 'smooth').includes('ducks-100'), 'ducks are tried by themselves, whatever the wall did')
})

test('the summary says only what was seen to hold', () => {
  const s = speedSummary(result([measure('screens-16'), measure('screens-36'), measure('screens-64', 'smooth', { videosLive: 5 }), measure('screens-100', 'slow'), measure('place-psychedelia', 'uneven'), measure('place-museum'), measure('scenery-10'), measure('scenery-20', 'slow')]))
  assert.equal(s.best?.id, 'screens-64')
  assert.equal(s.videos, 4, 'three of the eight never played')
  assert.equal(s.pieces, 10)
  assert.deepEqual(s.heavy, ['Psychedelia'])
  assert.match(s.lines.join('\n'), /64 screens stay smooth at 72 frames a second, and up to 4 videos play properly/)
  assert.ok(s.lines.join('\n').includes((10 * PIECE_TRIANGLES).toLocaleString('en-US')))
  assert.equal(s.ducks, null)
  assert.equal(speedSummary(result([measure('ducks-100'), measure('ducks-200'), measure('ducks-300', 'slow')])).ducks, 200)
  const none = speedSummary(result([measure('screens-16', 'stopped')]))
  assert.deepEqual([none.best, none.pieces, none.lines.length], [null, null, 1])
  assert.match(speedSummary(result([measure('screens-16', 'smooth', { videosLive: 0 })], { video: '' })).lines[0]!, /could not make test videos/)
  assert.match(speedSummary(result([measure('screens-16')], { end: 'interrupted' })).lines.at(-1)!, /closed before the test was over/)
  // As text it holds every step, for a paste into a chat.
  const text = speedReport(result([measure('screens-16'), measure('screens-36', 'slow', { gpu: 15.2 })]))
  assert.match(text, /Quest 2 in VR/); assert.match(text, /1440 x 1584 an eye/); assert.match(text, /screens-36.*15\.2.*slow/)
})

test('suggested settings follow the videos that kept playing', () => {
  const steps = (...held: string[]) => ['screens-16', 'screens-36', 'screens-64'].map(id => measure(id, held.includes(id) ? 'smooth' : 'slow'))
  assert.equal(suggestedSettings(result(steps('screens-16', 'screens-36'))), null, 'four already is what it has')
  assert.equal(suggestedSettings(result(steps('screens-16', 'screens-36', 'screens-64')))?.maxVideos, 6, 'never more than the room service lends')
  assert.deepEqual(suggestedSettings(result(steps('screens-16'))), { ...quest, maxVideos: 2, pictures: 'medium', videoRate: 24 })
  assert.deepEqual(suggestedSettings(result(steps())), { ...quest, maxVideos: 1, pictures: 'medium', videoRate: 24, edges: 'soft' })
  assert.equal(suggestedSettings(result(steps('screens-16'), { video: '' })), null)
  assert.equal(suggestedSettings(result([])), null)
  for (const s of [steps(), steps('screens-16'), steps('screens-16', 'screens-36', 'screens-64')]) { const p = suggestedSettings(result(s))!; assert.deepEqual(parseGalleryConfig({ ...defaultGalleryConfig(), performance: p }).performance, p) }
})

test('a wall that is a little uneven from the start is judged by what each addition costs', () => {
  // The owner's Quest 2, 2026-12-23: the same few frames went missing whatever was shown.
  const run = result([['screens-16', 'uneven', 68.6], ['screens-36', 'uneven', 69.5], ['screens-64', 'slow', 54], ['scenery-10', 'uneven', 67.1], ['scenery-20', 'uneven', 67.4], ['scenery-40', 'uneven', 66.5], ['scenery-80', 'slow', 60.9]]
    .map(([id, verdict, fps]) => measure(id as string, verdict as SpeedVerdict, { fps: fps as number, videoFps: 28.7 })), { performance: { ...quest, maxVideos: 1, pictures: 'medium', videoRate: 24, edges: 'soft' } })
  assert.equal(speedSummary(run).pieces, 40)
  assert.match(speedSummary(run).lines.join('\n'), /Not even 16 screens stayed smooth[\s\S]*40 more pieces of scenery cost next to nothing/)
  assert.equal(suggestedSettings(run)?.maxVideos, 4, 'four videos did as well as one')
  assert.equal(suggestedSettings(run)?.pictures, 'medium', 'nothing else is touched')
})

test('the gallery eases off when it falls behind, comes back slowly, and does not see-saw', () => {
  const k = new SmoothKeeper(), look = (fps: number, seconds: number) => { let changes = 0; for (let i = 0; i < seconds; i++) if (k.look(fps, 72, 1)) changes++; return changes }
  assert.equal(look(72, 30), 0)
  look(50, 3); assert.equal(k.level, 1)
  assert.deepEqual([k.videos(4), k.videoRate(30), k.still], [4, 15, false])
  look(50, 3); assert.deepEqual([k.level, k.videos(4), k.videos(1)], [2, 2, 1])
  look(50, 30); assert.deepEqual([k.level, k.videos(4), k.still], [3, 1, true])
  look(72, 14); assert.equal(k.level, 3)
  look(72, 1); assert.equal(k.level, 2)
  // Falling behind again right after: the next return takes twice as long.
  look(50, 3); assert.equal(k.level, 3)
  look(72, 29); assert.equal(k.level, 3)
  look(72, 1); assert.equal(k.level, 2)
  k.reset(); assert.equal(k.level, 0)
  // The headset was off for a while: that is not falling behind.
  assert.equal(k.look(2, 72, 40), false); assert.equal(k.level, 0)
})

test('results are strict and hold nothing of the visitor\'s', () => {
  const ok = result([measure('screens-16')])
  assert.deepEqual(parseSpeedResult(JSON.parse(JSON.stringify(ok))), ok)
  const bad: unknown[] = [
    { ...ok, name: 'x' }, { ...ok, version: 2 }, { ...ok, device: '../etc' }, { ...ok, build: 'a b' }, { ...ok, video: '<b>' }, { ...ok, id: 'x' }, { ...ok, at: 'today' }, { ...ok, pixels: [1] },
    { ...ok, performance: { ...quest, maxVideos: 99 } }, { ...ok, steps: [measure('screens-16'), measure('screens-16')] }, { ...ok, steps: [{ ...measure('screens-16'), id: 'other' }] },
    { ...ok, steps: [{ ...measure('screens-16'), fps: -1 }] }, { ...ok, steps: [{ ...measure('screens-16'), fps: NaN }] }, { ...ok, steps: [{ ...measure('screens-16'), folder: 'x' }] },
  ]
  for (const value of bad) assert.throws(() => parseSpeedResult(value), JSON.stringify(value).slice(0, 60))
})

test('the room service keeps each account\'s newest tests apart', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-speed-'))
  try {
    const store = new SpeedResultStore(root), nth = (n: number, over: Partial<SpeedResult> = {}) => result([measure('screens-16')], { id: '00000000-0000-4000-8000-' + String(n).padStart(12, '0'), at: '2026-12-22T21:' + String(n).padStart(2, '0') + ':00.000Z', ...over })
    assert.deepEqual(await store.load(1), [])
    await Promise.all(Array.from({ length: 15 }, (_, i) => store.save(1, nth(i))))
    const kept = await store.load(1)
    assert.equal(kept.length, MAX_SPEED_RESULTS)
    assert.equal(kept[0]!.at, nth(14).at, 'newest first')
    // The same test, saved again once it went further.
    assert.equal((await store.save(1, nth(14, { end: 'stopped' }))).filter(r => r.id === nth(14).id).length, 1)
    assert.equal((await new SpeedResultStore(root).load(1))[0]!.end, 'stopped')
    assert.deepEqual(await store.load(2), [])
    await assert.rejects(store.save(1, { ...nth(1), path: '/private' }))
    await assert.rejects(store.load(-1))
    if (process.platform !== 'win32') assert.equal((await stat(join(root, '.gallery-speed-tests', '1.json'))).mode & 0o777, 0o600)
    assert.ok((await readFile(join(root, '.gallery-speed-tests', '1.json'), 'utf8')).length < 40_000)
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('a Quest 2 is asked for 72 frames a second, and what was kept before that still opens', () => {
  assert.equal(quest.pace, 'steady')
  assert.equal(profileSettings('desktop').pace, 'headset')
  const { pace: _pace, ...before } = quest
  assert.deepEqual(parseGalleryConfig({ ...defaultGalleryConfig(), performance: before }).performance, quest)
  assert.deepEqual(parseSpeedResult({ ...result([measure('screens-16', 'smooth')]), performance: before }).performance, quest)
  assert.throws(() => parseGalleryConfig({ ...defaultGalleryConfig(), performance: { ...quest, pace: 'fast' } }))
})
