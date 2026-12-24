import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BAND_WING, bandStagePoint, spaceLayout } from '../apps/client/src/spaceLayout.ts'
import { FRONT, HIGHWAY, KEYBED, KEYBED_WIDTH, LOOPER_CELLS, PAD_VOICES, STAGE_SCREEN, STATIONS, looperButtonAt, isBlack, keyAt, keyCentres, padFor, padVoice } from '../apps/client/src/bandStageLayout.ts'
import { BAND_TABS, SCREEN, playheadRect, screenActionAt, screenLayout } from '../apps/client/src/bandScreenLayout.ts'
import type { ScreenView } from '../apps/client/src/bandScreenLayout.ts'
import { DRUM_VOICES } from '../packages/band/kits.ts'
import { BOARD_PX, BOARD_SIZE, RIG_BOARD, RIG_SPOT, RIG_STATIONS, boardActionAt, boardLayout, toStation, wrapWords } from '../apps/client/src/bandRigLayout.ts'
import type { BoardView } from '../apps/client/src/bandRigLayout.ts'
import { HAND_BONES, HAND_JOINTS, STICK, stickInHand } from '../apps/client/src/handJoints.ts'
import { DEFAULT_RIG, DRUM_PARTS, partsOf } from '../packages/band/rig.ts'
import type { RigPart } from '../packages/band/rig.ts'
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
  // Every part of the real-kit instruments, and the board beside each, stands inside the wing and clear of the next station's.
  const reach: Record<string, [number, number]> = {}
  for (const station of RIG_STATIONS) {
    const xs: number[] = []
    for (const part of partsOf(station)) {
      const p = DEFAULT_RIG.parts[part], half = part === 'uke' ? 0.1 : part === 'keys' ? 0.66 : p.size / 2
      xs.push(RIG_SPOT[station][0] + p.x - half, RIG_SPOT[station][0] + p.x + half)
      assert.ok(inside(bandStagePoint([RIG_SPOT[station][0] + p.x, 0, RIG_SPOT[station][2] + p.z]), 0.3), part)
    }
    const board = RIG_BOARD[station], wide = Math.cos(board.turn * Math.PI / 180) * BOARD_SIZE.width / 2
    xs.push(RIG_SPOT[station][0] + board.at[0] - wide, RIG_SPOT[station][0] + board.at[0] + wide)
    assert.ok(inside(bandStagePoint([RIG_SPOT[station][0] + board.at[0], 0, RIG_SPOT[station][2] + board.at[2]]), 0.4), station + ' board')
    reach[station] = [Math.min(...xs), Math.max(...xs)]
  }
  assert.ok(reach.drums![1] < reach.keys![0] && reach.keys![1] < STATIONS.synth[0] - KEYBED_WIDTH / 2 - 0.1 && reach.uke![0] > STATIONS.synth[0] + KEYBED_WIDTH / 2 + 0.1, 'no instrument reaches into the next')
  // The path from the doorway to the stations is clear of solid wing parts.
  const solid = spaceLayout().parts.filter(p => p.collision)
  for (let z = 0.2; z < 5; z += 0.25) {
    const [x, , wz] = bandStagePoint([0, 0, z])
    assert.ok(!solid.some(p => Math.abs(x - p.position[0]) < p.size[0] / 2 + 0.32 && Math.abs(wz - p.position[2]) < p.size[2] / 2 + 0.32), 'clear at ' + z)
  }
})

test('every pad of the real kit has a sound, and every sound but the clap a pad', () => {
  for (const part of DRUM_PARTS) assert.ok(DRUM_VOICES.includes(PAD_VOICES[part]), part)
  assert.equal(padVoice('hat', 'edge'), 'open-hat')
  assert.deepEqual(DRUM_VOICES.filter(voice => !padFor(voice)), ['clap'])
  assert.deepEqual([padFor('mid-tom'), padFor('ride'), padFor('hat')], ['tom-2', 'ride', 'hat'])
})

test('the instrument boards fit, never overlap, and stay to a few buttons', () => {
  const view = (extra: Partial<BoardView>): BoardView => ({ station: 'drums', rig: DEFAULT_RIG, mode: 'home', part: 'all', canUndo: true, lined: false, canReturn: true, touch: null, status: 'Laid out like your kit. Line up touches your real pads, so the two sit in the same place.', ...extra })
  const views: BoardView[] = []
  for (const station of RIG_STATIONS) {
    views.push(view({ station }), view({ station, lined: true }))
    for (const part of [...partsOf(station), 'all'] as (RigPart | 'all')[]) views.push(view({ station, mode: 'adjust', part }))
    if (station !== 'uke') for (const training of [true, false]) for (const running of [true, false]) for (const gear of ['Your keyboard is connected through the computer.', null]) views.push(view({ station, mode: 'play',
      play: { training, level: 'Medium', speed: 0.75, best: 123456, running, gear, canAsk: !gear, sound: true, status: 'Three stars. 100% in time. Try it faster. To play it on the real one, plug it into a computer by USB and open holodeck.example-tailnet.ts.net/gear.html there.' } }))
    if (station === 'drums') for (const song of [true, false]) for (const running of [true, false]) for (const gear of ['Your kit is connected through the computer.', null]) for (const canAsk of [true, false]) views.push(view({ station, mode: 'play',
      play: { training: !song, level: 'Medium', speed: 0, best: null, running, gear, canAsk, sound: true, rhythm: { name: 'Rock with a push', song }, status: 'Both sticks on the hi-hat, the right one drops to the snare. No cable needed. The kick is shown and heard, never scored. It goes round until you stop.' } }))
    for (const every of [true, false]) views.push(view({ station, mode: 'line-up', touch: { name: 'The highest key', done: 1, of: 3, every } }))
  }
  for (const v of views) {
    const board = boardLayout(v)
    for (const b of board.buttons) {
      assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= BOARD_PX.width && b.y + b.h <= BOARD_PX.height, b.id)
      assert.equal(boardActionAt(board, b.x + b.w / 2, b.y + b.h / 2), b.disabled ? undefined : b.id)
      for (const c of board.buttons) if (b.id < c.id) assert.ok(b.x + b.w <= c.x || c.x + c.w <= b.x || b.y + b.h <= c.y || c.y + c.h <= b.y, b.id + ' / ' + c.id)
      // Words never run under a button.
      for (const t of board.texts) if (t.align !== 'center') assert.ok(t.y + t.size / 2 <= b.y || t.y - t.size / 2 >= b.y + b.h || t.x + t.text.length * t.size * 0.5 <= b.x || t.x >= b.x + b.w, v.mode + ' "' + t.text + '" / ' + b.id)
    }
    if (v.mode === 'home') assert.ok(board.buttons.length <= 4, 'a board at rest is simple')
  }
  assert.deepEqual(toStation('drums', RIG_SPOT.drums), [0, 0, 0])
  assert.deepEqual(wrapWords('one two three', 7), ['one two', 'three'])
})

test('a closed hand holds a stick that leaves it past the thumb; an open one holds nothing', () => {
  assert.equal(HAND_JOINTS.length, 25)
  assert.equal(HAND_BONES.length, 24)
  assert.ok(HAND_BONES.flat().every(joint => HAND_JOINTS.includes(joint)))
  const fist: Record<string, [number, number, number]> = { 'thumb-tip': [0.02, 0.01, 0.06], 'index-finger-phalanx-intermediate': [0.03, 0.02, 0.07], 'pinky-finger-metacarpal': [-0.02, 0, -0.02], 'middle-finger-metacarpal': [0, 0.01, 0], 'middle-finger-tip': [0.01, -0.02, 0.03] }
  const at = (hand: typeof fist) => (joint: string) => { const p = hand[joint]; return p && { x: p[0], y: p[1], z: p[2] } }
  const stick = stickInHand(at(fist))!
  assert.ok(stick.tip.z > 0.25 && stick.butt.z < 0)
  assert.ok(Math.abs(Math.hypot(stick.tip.x - stick.butt.x, stick.tip.y - stick.butt.y, stick.tip.z - stick.butt.z) - STICK.ahead - STICK.behind) < 1e-9)
  assert.equal(stickInHand(at({ ...fist, 'middle-finger-tip': [0, 0, 0.17] })), undefined)
  assert.equal(stickInHand(() => undefined), undefined)
  // A grip that loosens a little on a stroke keeps the stick, and does not take one up.
  const loose = at({ ...fist, 'middle-finger-tip': [0, 0, 0.105] })
  assert.ok(stickInHand(loose, true) && !stickInHand(loose))
})

test('the synth\'s keys answer the right spot', () => {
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
