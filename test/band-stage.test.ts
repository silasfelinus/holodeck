import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BAND_WING, bandStagePoint, spaceLayout } from '../apps/client/src/spaceLayout.ts'
import { DRUM_PADS, FRONT, HIGHWAY, KEYBED, KEYBED_WIDTH, LOOPER_CELLS, STAGE_SCREEN, STATIONS, looperButtonAt, inStrumZone, isBlack, keyAt, keyCentres, padAt } from '../apps/client/src/bandStageLayout.ts'
import { BAND_TABS, SCREEN, playheadRect, screenActionAt, screenLayout } from '../apps/client/src/bandScreenLayout.ts'
import type { ScreenView } from '../apps/client/src/bandScreenLayout.ts'
import { DRUM_VOICES } from '../packages/band/kits.ts'
import { editSong } from '../packages/band/edit.ts'
import { defaultSong } from '../packages/band/song.ts'
import { pluckSamples } from '../packages/band/pluck.ts'
import { finishRecording, recordNote, startRecording } from '../packages/band/loop.ts'

const inside = (p: number[], margin: number) => p[0]! > BAND_WING.minX + margin && p[0]! < BAND_WING.maxX - margin && p[2]! > BAND_WING.minZ + margin && p[2]! < BAND_WING.maxZ - margin

test('every station, pad and the screen stand inside the Band Stage, clear of each other and of the walk in', () => {
  for (const [name, at] of [...Object.entries(STATIONS), ...Object.entries(FRONT), ['highway', HIGHWAY.at] as const]) assert.ok(inside(bandStagePoint([at[0], 0, at[2]]), 0.6), name)
  // The front row leaves the walk in from the door clear, and the highway stands between the sax and the accordion.
  assert.ok(Math.abs(FRONT.mic[0]) > 1 && Math.abs(FRONT.looper[0]) > 1)
  assert.ok(HIGHWAY.at[0] > STATIONS.sax[0] && HIGHWAY.at[0] < STATIONS.accordion[0] && HIGHWAY.at[2] > STATIONS.sax[2])
  assert.ok(HIGHWAY.at[1] - HIGHWAY.height / 2 > 0.8)
  assert.deepEqual([looperButtonAt(0.1, 0.2), looperButtonAt(0.9, 0.5), looperButtonAt(0.2, 0.9), looperButtonAt(0.8, 0.9), looperButtonAt(1.2, 0.5)], [0, 3, 4, 5, undefined])
  assert.equal(LOOPER_CELLS, 6)
  const screen = bandStagePoint(STAGE_SCREEN.center)
  assert.ok(inside(screen, 0.2) && screen[2] - BAND_WING.minZ < 0.6, 'screen on the far wall')
  assert.ok(STAGE_SCREEN.center[1] - STAGE_SCREEN.height / 2 > 0.9, 'screen clears the instruments')
  const xs = Object.values(STATIONS).map(s => s[0]).sort((a, b) => a - b)
  for (let i = 1; i < xs.length; i++) assert.ok(xs[i]! - xs[i - 1]! >= 1.6, 'stations a stride apart')
  // Pads never overlap.
  for (const a of DRUM_VOICES) for (const b of DRUM_VOICES) {
    if (a >= b) continue
    const pa = DRUM_PADS[a], pb = DRUM_PADS[b]
    const apart = Math.hypot(pa.at[0] - pb.at[0], pa.at[1] - pb.at[1]) > pa.radius + pb.radius || Math.abs(pa.height - pb.height) > 0.15
    assert.ok(apart, a + ' / ' + b)
  }
  // The path from the doorway to the stations is clear of solid wing parts.
  const solid = spaceLayout().parts.filter(p => p.collision)
  for (let z = 0.2; z < 5; z += 0.25) {
    const [x, , wz] = bandStagePoint([0, 0, z])
    assert.ok(!solid.some(p => Math.abs(x - p.position[0]) < p.size[0] / 2 + 0.32 && Math.abs(wz - p.position[2]) < p.size[2] / 2 + 0.32), 'clear at ' + z)
  }
})

test('drum pads and keys answer the right spot', () => {
  for (const voice of DRUM_VOICES) {
    const pad = DRUM_PADS[voice]
    assert.equal(padAt([STATIONS.drums[0] + pad.at[0], pad.height, STATIONS.drums[2] + pad.at[1]]), voice)
  }
  assert.equal(padAt([STATIONS.drums[0], 0.2, STATIONS.drums[2]]), undefined, 'nothing below a pad')
  const keys = keyCentres()
  assert.equal(keys.length, KEYBED.keys)
  assert.equal(keys.filter(k => k.black).length, 10)
  assert.ok(Math.abs(KEYBED_WIDTH - 15 * KEYBED.whiteWidth) < 1e-9)
  keys.forEach((k, i) => {
    assert.equal(k.black, isBlack(i))
    assert.equal(keyAt(k.x, k.black ? KEYBED.whiteDepth - 0.02 : 0.02), i, 'key ' + i)
  })
  assert.equal(keyAt(-0.01, 0.05), undefined)
  assert.equal(keyAt(KEYBED_WIDTH / 2, 0.3), undefined)
  assert.ok(inStrumZone([STATIONS.uke[0], 1.2, STATIONS.uke[2]]))
  assert.ok(!inStrumZone([STATIONS.uke[0], 0.6, STATIONS.uke[2]]))
})

const view = (tab: ScreenView['tab'], song = defaultSong(), extra: Partial<ScreenView> = {}): ScreenView =>
  ({ tab, song, selected: {}, playing: false, metronome: false, bar: 0, drumView: 'grid', status: 'Ready', nameCounter: 0, ...extra })

test('every tab fits the screen, buttons never overlap, and every button does something', () => {
  let song = editSong(defaultSong(), 'add:drums')
  // Four recorded layers, so the looper tab is at its fullest.
  for (let i = 0; i < 4; i++) { const r = startRecording(song, 'looper-1', 0)!; song = finishRecording(song, recordNote(r, i, 'drums-1', 0, 1)) }
  for (const tab of BAND_TABS.map(t => t.id)) for (const drumView of ['grid', 'sounds'] as const) for (const recording of [null, { looper: 'looper-1', waiting: true }]) {
    const songs = Array.from({ length: 8 }, (_, i) => ({ id: 'song-0000000' + i, name: 'Neon Robots ' + i, savedAt: '2026-12-21T12:00:00.000Z' }))
    const shelf = { connected: true, busy: false, songs, currentId: 'song-00000001', page: recording ? 1 : 0, confirm: 'song-00000002' }
    const layout = screenLayout(view(tab, song, { drumView, playing: true, recording, mic: { available: true, live: !!recording }, shelf }))
    assert.ok(layout.buttons.some(b => b.id === 'tab:' + tab && b.active), tab + ' tab is lit')
    for (const b of layout.buttons) assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= SCREEN.width && b.y + b.h <= SCREEN.height, tab + ' ' + b.id)
    for (const t of layout.texts) assert.ok(t.y >= 0 && t.y <= SCREEN.height, tab + ' text ' + t.text)
    for (let i = 0; i < layout.buttons.length; i++) for (let j = i + 1; j < layout.buttons.length; j++) {
      const a = layout.buttons[i]!, b = layout.buttons[j]!
      const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
      assert.ok(!overlap, tab + ': ' + a.id + ' overlaps ' + b.id)
    }
    const ui = /^(tab|play|stop|metronome|open|select|drum-view|audition|rename|mic-toggle|loop-rec|loop-cancel|trainer-[a-z]+|songs?-[a-z-]+|put-down|pick-up):?/
    for (const b of layout.buttons) {
      // The option already chosen is lit and pressing it again changes nothing.
      if (ui.test(b.id) || b.disabled || (b.active && b.style !== 'cell')) continue
      assert.notDeepEqual(editSong(song, b.id), song, tab + ': ' + b.id + ' changes the song')
    }
    const centre = layout.buttons.find(b => b.id === 'tab:song')!
    assert.equal(screenActionAt(layout, centre.x + centre.w / 2, centre.y + centre.h / 2), 'tab:song')
  }
  // A full band greys out Add.
  let full = defaultSong()
  for (let i = 0; i < 4; i++) full = editSong(full, 'add:keys')
  assert.ok(screenLayout(view('mix', full)).buttons.filter(b => b.id.startsWith('add:')).every(b => b.disabled))
  assert.equal(screenActionAt(screenLayout(view('mix', full)), 1150, 150), undefined, 'a disabled button answers nothing')
})

test('the playhead shows the programming as it plays, inside the screen', () => {
  const song = defaultSong()
  for (const tab of ['drums', 'song', 'keys', 'synth', 'sax', 'accordion', 'looper'] as const) {
    for (let step = 0; step < 64; step += 5) {
      const rect = playheadRect(view(tab, song), step)!
      assert.ok(rect, tab)
      assert.ok(rect.x >= 0 && rect.x + rect.w <= SCREEN.width + 1 && rect.y >= 0 && rect.y + rect.h <= SCREEN.height, tab + ' ' + step)
    }
  }
  const a = playheadRect(view('drums', song), 1)!, b = playheadRect(view('drums', song), 2)!
  assert.ok(b.x > a.x, 'moves right through the bar')
  assert.equal(playheadRect(view('mix', song), 3), null)
})

test('the ukulele pluck is a decaying tone at its pitch', () => {
  const rate = 48000
  const samples = pluckSamples(440, rate, 1)
  assert.equal(samples.length, rate)
  const energy = (from: number, to: number) => { let e = 0; for (let i = from; i < to; i++) e += samples[i]! ** 2; return e }
  assert.ok(energy(0, 4800) > energy(43200, 48000) * 10, 'it rings down')
  assert.ok(samples.every(v => Number.isFinite(v) && Math.abs(v) <= 1.0001))
  // Periodic at the string's length.
  const period = Math.round(rate / 440)
  let diff = 0, total = 0
  for (let i = 2000; i < 2400; i++) { diff += Math.abs(samples[i]! - samples[i + period]!); total += Math.abs(samples[i]!) }
  assert.ok(diff < total * 0.3)
  assert.deepEqual(pluckSamples(440, rate, 0.1, 0.5, 0.6, 3), pluckSamples(440, rate, 0.1, 0.5, 0.6, 3), 'repeatable')
})
