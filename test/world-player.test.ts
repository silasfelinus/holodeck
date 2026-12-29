// The music player that stands in a world (resonance-worlds t-005): what each press does,
// how the shelves are laid out, and how a body is touched.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FACE, lettersOn, MusicDesk, PAGE_BAR, pageOf, SHELF_VIEW, slides } from '../apps/client/src/musicDesk.ts'
import type { DeskHost, DeskKey } from '../apps/client/src/musicDesk.ts'
import { facing, KnobTouch, lowered, meetsBall } from '../apps/client/src/worldPlayerBody.ts'
import { JUKEBOX } from '../apps/client/src/jukeboxLayout.ts'
import { Touch } from '../apps/client/src/tabletInput.ts'
import type { MusicView } from '../apps/client/src/musicShelves.ts'
import type { SurfaceRow, TileSource } from '../apps/client/src/mediaBrowser.ts'
import type { Track } from '../apps/client/src/musicQueue.ts'

const track: Track = { library: 'music', id: 'a'.repeat(64), title: 'Slow Tide', artist: 'The Drowned Choir', album: 'Tidal Hymns' }
function setUp({ total = 30, tracks = 9 } = {}) {
  const did: string[] = [], state = { track: undefined as Track | undefined, running: false, available: true, library: true, allowed: true, wanted: [] as string[], says: undefined as string | undefined, led: undefined as string | undefined }
  const settings = { volume: 0.5, muted: false, shuffle: false, repeat: 'off' as const, crossfade: 4, even: true }
  let shelf!: Parameters<DeskHost['shelves']>[0]
  const row = (key: string, kind: SurfaceRow['kind'], open: () => void): SurfaceRow => ({ key, label: key, detail: '', kind, hue: 1, open })
  const desk = new MusicDesk({
    player: { settings, message: '', view: () => ({ with: state.led, track: state.track, running: state.running, loading: false, waiting: false, held: false, position: 3, duration: 100, index: 0, count: state.track ? 4 : 0, previous: true, next: true }),
      set: change => { Object.assign(settings, change) }, cycleRepeat: () => did.push('repeat'), toggle: () => did.push('toggle'), next: async () => { did.push('next') }, previous: async () => { did.push('previous') }, stop: () => did.push('stop'), seekFraction: at => did.push('seek ' + at) },
    now: () => ({ available: state.available, library: state.library ? { id: 'music', label: 'Music' } : undefined, shuffle: true }), allows: () => state.allowed, heart: () => ({ saved: false, busy: false, toggle: () => did.push('star') }), favorites: () => true,
    shuffleAll: () => did.push('shuffle all'), library: () => did.push('library'), detail: () => 'detail', tile: one => row(one.id, 'audio', () => {}),
    shelves: own => { shelf = own; return {
      open: (library, label, at = 'home', open) => own.show({ at: 'music', library, label, shelf: at, open, rows: new Map() }),
      empty: () => state.says,
      tiles: (view): TileSource => ({ key: view.shelf + (view.open?.id ?? ''), total: view.open || view.shelf === 'queue' ? tracks : total, shape: 'square', layout: view.open || view.shelf === 'queue' ? 'tracks' : 'grid', letters: [], want: (first, last) => state.wanted.push(first + '-' + last),
        at: i => view.open || view.shelf === 'queue' ? row('track ' + i, 'audio', () => did.push('play ' + i)) : row('album ' + i, 'folder', () => own.show({ ...view, open: { id: 'x' + i, name: 'Album ' + i } })) }),
    } } })
  const press = (key: DeskKey, along?: number) => { const spot = desk.spots().find(one => one.key === key); assert.ok(spot?.on, key + ' can be pressed'); return desk.act(key, along) }
  return { desk, did, state, settings, press, shelf: () => shelf }
}
const inside = ({ x, y, width, height }: { x: number; y: number; width: number; height: number }) => x >= 0 && y >= 0 && x + width <= FACE.width && y + height <= FACE.height

test('nothing on the face lies over anything else, it all fits, and it can be hit from across a room', () => {
  const { desk, state, press } = setUp()
  const check = () => {
    const spots = desk.spots()
    for (const spot of spots) {
      assert.ok(inside(spot), spot.key)
      assert.equal(desk.spotAt(spot.x + spot.width / 2, spot.y + spot.height / 2)?.key, spot.key)
      // On the jukebox, whose face is about a metre wide.
      if (!slides(spot.key)) assert.ok(Math.min(spot.width, spot.height) / FACE.width * JUKEBOX.face.width >= 0.065, spot.key)
      for (const other of spots) if (other !== spot) assert.ok(spot.x + spot.width <= other.x || other.x + other.width <= spot.x || spot.y + spot.height <= other.y || other.y + other.height <= spot.y, spot.key + ' over ' + other.key)
    }
  }
  check(); state.track = track; check(); press('album'); check(); press('tile-0'); check()
})

test('with others in the room one more key plays for them or listens along, and whoever listens along does not lead', () => {
  const { desk, did, state, press } = setUp(), room = { action: 'join' as const, label: 'Listen along', line: 'Kate plays music for the room', on: false, by: 'Kate' }
  desk.together = { view: () => room, press: () => { did.push('room'); return true } }
  const layout = () => { const spots = desk.spots(); for (const spot of spots) { assert.ok(inside(spot) && (slides(spot.key) || Math.min(spot.width, spot.height) >= 72), spot.key); for (const other of spots) if (other !== spot) assert.ok(spot.x + spot.width <= other.x || other.x + other.width <= spot.x || spot.y + spot.height <= other.y || other.y + other.height <= spot.y, spot.key + ' over ' + other.key) } }
  layout(); assert.equal(desk.say(), room.line); const quiet = desk.drawn()
  press('together'); assert.deepEqual(did, ['room']); assert.ok(desk.spots().some(spot => spot.key === 'shuffle-all'))
  state.track = track; state.running = true; room.line = 'Along with Kate'; room.on = true; state.led = 'Kate'
  layout(); assert.notEqual(desk.drawn(), quiet)
  for (const key of ['previous', 'next', 'seek'] as const) assert.equal(desk.spots().find(spot => spot.key === key)!.on, false, key)
  press('toggle'); press('louder'); press('stop')
})

test('it works the one player: play, back, on, stop, star, repeat, volume and the place in the track', () => {
  const { did, state, settings, press, desk } = setUp()
  state.track = track; state.running = true
  for (const key of ['toggle', 'previous', 'next', 'stop', 'favorite', 'repeat'] as const) press(key)
  press('seek', 0.25)
  assert.deepEqual(did, ['toggle', 'previous', 'next', 'stop', 'star', 'repeat', 'seek 0.25'])
  press('louder'); assert.equal(settings.volume, 0.6); press('quieter'); press('quieter'); assert.equal(settings.volume, 0.4)
  press('volume', 0.83); assert.equal(settings.volume, 0.85)
  settings.muted = true; assert.equal(desk.now().volume, 0); press('louder'); assert.equal(settings.muted, false); assert.equal(settings.volume, 0.1)
  press('shuffle'); assert.equal(settings.shuffle, true)
})

test('with nothing on, Play offers the albums and the whole library can be shuffled', () => {
  const { desk, did, press } = setUp()
  assert.ok(!desk.spots().some(spot => spot.key === 'seek' || spot.key === 'volume'))
  for (const key of ['next', 'previous', 'stop', 'queue'] as const) assert.equal(desk.spots().find(spot => spot.key === key)!.on, false, key)
  press('shuffle-all'); press('library'); assert.deepEqual(did, ['shuffle all', 'library'])
  press('toggle'); assert.equal(desk.view?.shelf, 'album')
})

test('from the shelf to an album to a track, and back to what is on', () => {
  const { desk, did, press, state } = setUp()
  press('album'); assert.equal(desk.heading(), 'Albums')
  press('page-on'); assert.equal(desk.page, 1)
  press('tile-9'); assert.equal(desk.heading(), 'Album 9'); assert.equal(desk.page, 0)
  press('back'); assert.equal(desk.heading(), 'Albums'); assert.equal(desk.page, 1, 'where one left it')
  press('tile-8'); press('tile-3'); assert.deepEqual(did, ['play 3']); assert.equal(desk.view, undefined, 'the track that was chosen shows')
  press('album'); press('tile-8'); press('play-all'); assert.deepEqual(did, ['play 3', 'play 0'])
  state.track = track; press('queue'); press('tile-2'); assert.equal(desk.view?.shelf, 'queue', 'the queue stays open'); press('back'); assert.equal(desk.view, undefined)
})

test('a page asks for itself and the one after it, and the last page is not overrun', () => {
  const { desk, press, state } = setUp({ total: 30 })
  press('album'); state.wanted.length = 0
  assert.equal(desk.tiles().length, 8); assert.equal(state.wanted.at(-1), '0-15')
  press('page-bar', 0.99); assert.equal(desk.page, 3); assert.deepEqual(desk.tiles().map(tile => tile.index), [24, 25, 26, 27, 28, 29]); assert.equal(state.wanted.at(-1), '24-29')
  assert.equal(desk.spots().find(spot => spot.key === 'page-on')!.on, false)
  assert.equal(desk.turn(9), false)
  const short = setUp({ total: 5 }); short.press('album'); assert.ok(!short.desk.spots().some(spot => spot.key.startsWith('page')))
})

test('pages keep inside the shelf, and letters on the bar never touch and lead to their page', () => {
  for (const [layout, each] of [['grid', 8], ['tracks', 7]] as const) {
    const page = pageOf(layout, 100)
    assert.equal(page.each, each); assert.equal(page.pages, Math.ceil(100 / each)); assert.equal(pageOf(layout, 0).pages, 1)
    for (let i = 0; i < each; i++) { const { x, y, width, height } = page.rect(i); assert.ok(x >= SHELF_VIEW.x - 1e-9 && y >= SHELF_VIEW.y - 1e-9 && x + width <= SHELF_VIEW.x + SHELF_VIEW.width + 1e-6 && y + height <= SHELF_VIEW.y + SHELF_VIEW.height + 1e-6) }
  }
  const letters = lettersOn({ layout: 'grid', total: 900, letters: [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((label, i) => ({ label, at: i * 34 })) }), { pages } = pageOf('grid', 900)
  assert.ok(letters.length > 8 && letters.length < 26)
  letters.forEach(({ x, page }, i) => { if (i) assert.ok(x - letters[i - 1]!.x >= 34); assert.equal(Math.floor((x - PAGE_BAR.x) / PAGE_BAR.width * pages), page) })
})

test('what may not be looked at any more is put away', () => {
  const { desk, press, state } = setUp()
  press('album'); desk.check(); assert.ok(desk.view)
  state.allowed = false; desk.check(); assert.equal(desk.view, undefined, 'mature media switched off')
  state.allowed = true; press('album'); state.available = false; desk.check(); assert.equal(desk.view, undefined, 'out of the room')
  assert.ok(desk.spots().every(spot => !spot.on)); assert.equal(desk.act('album'), false); assert.equal(desk.act('shuffle-all'), false)
})

test('a word from the shelves stands in place of the tiles, and the passing time alone draws nothing again', () => {
  const { desk, press, state, shelf } = setUp()
  state.track = track
  const before = desk.drawn(); assert.equal(desk.drawn(), before); state.running = true; assert.notEqual(desk.drawn(), before)
  press('album'); state.says = 'Nothing here to play.'; assert.equal(desk.empty(), 'Nothing here to play.')
  shelf().say('That shelf did not answer.'); assert.equal(desk.say(), 'That shelf did not answer.'); press('back'); assert.equal(desk.say(), '')
  const other: MusicView = { at: 'music', library: 'music', label: 'Music', shelf: 'artist', rows: new Map() }, drawn = desk.drawn()
  shelf().changed(other); assert.equal(desk.drawn(), drawn, 'a shelf that is not up says nothing')
})

test('a knob is pressed once as a finger arrives, and again only after it has gone', () => {
  const touch = new KnobTouch(), knobs = JUKEBOX.knobs!, at = (i: number, out: number) => [knobs[i]!.at[0], knobs[i]!.at[1], knobs[i]!.at[2] - out] as const
  assert.deepEqual([0.3, 0.05, 0.02, 0.08, 0.05, 0.3, 0.05].map(out => touch.step(at(1, out), knobs)), [-1, 1, -1, -1, -1, -1, 1])
  assert.equal(touch.step(at(2, 0.02), knobs), 2, 'on to the next one')
  assert.equal(touch.step(null, knobs), -1); assert.equal(touch.step(at(2, 0.02), knobs), 2)
})

test('a ray meets a knob in front of it, at the near side', () => {
  assert.ok(Math.abs(meetsBall([0, 1, -2], [0, 0, 1], [0, 1, 0], 0.1)! - 1.9) < 1e-9)
  assert.equal(meetsBall([0, 1, -2], [0, 0, -1], [0, 1, 0], 0.1), undefined, 'behind')
  assert.equal(meetsBall([0.2, 1, -2], [0, 0, 1], [0, 1, 0], 0.1), undefined, 'beside')
})

test('a sheet that can come down does so for whoever sits or is small, and no farther than it may', () => {
  const face = { ...JUKEBOX.face, at: [0, 1.9, -0.2] as const, lowers: 0.42 }
  assert.equal(lowered(face, 1.65), 0); assert.ok(Math.abs(lowered(face, 1.35) - 0.25) < 1e-9); assert.equal(lowered(face, 0.9), 0.42)
  assert.equal(lowered({ ...face, lowers: undefined }, 0.9), 0, 'the others stay where they are')
})
test('a face looks out of its front, up when it leans back', () => {
  assert.deepEqual(facing({}).map(n => n + 0), [0, 0, -1])
  assert.ok(facing({ lean: 0.5 })[1] > 0.4 && facing({ lean: 0.5 })[2] < -0.8)
})

test('a screen of another size is touched the same way as the tablet', () => {
  const touch = new Touch(FACE.width, FACE.height), step = (front: number, x = 900, y = 700) => touch.step({ x, y, front }, false)?.kind
  assert.deepEqual([step(0.05), step(-0.01), step(0.05)], [undefined, 'down', 'up'])
  assert.deepEqual([step(0.05, 1100), step(-0.01, 1100)], [undefined, undefined], 'past its edge')
})

test('journey reads only the permitted current clock and does not call transport', () => {
  const { desk, did, state } = setUp()
  assert.equal(desk.songClock(), null)
  state.track = track; state.running = true
  assert.deepEqual(desk.songClock(), { key: track.library + ':' + track.id, running: true, position: 3, duration: 100 })
  state.running = false; assert.equal(desk.songClock()?.running, false)
  state.allowed = false; assert.equal(desk.songClock(), null)
  state.allowed = true; state.available = false; assert.equal(desk.songClock(), null)
  assert.deepEqual(did, [])
})