// The tablet's Media tab (Conductor resonance-worlds t-028): what to play, what is on, and how the place answers.
import assert from 'node:assert/strict'
import test from 'node:test'
import { EffectProfiles } from '../apps/client/src/effectProfiles.ts'
import { EffectsTablet } from '../apps/client/src/effectsTablet.ts'
import { mediaAt, mediaView } from '../apps/client/src/mediaTablet.ts'
import type { MediaNow, MediaPress } from '../apps/client/src/mediaTablet.ts'
import type { TransportState } from '../apps/client/src/mediaTransport.ts'
import type { LibraryTabletState, MediaTabletState } from '../apps/client/src/toolkitState.ts'
import { worldAt } from '../packages/resonance/profiles.ts'

const lib = (more: Partial<LibraryTabletState> = {}): LibraryTabletState => ({ available: true, library: '', path: '', status: '', up: false, libraries: 3, playing: '', ...more })
const film = (more: Partial<MediaTabletState> = {}) => ({ join: false, enable: false, subtitles: false, subtitleLabel: '', 'slide-interval': false, volume: null, ...more }) as MediaTabletState
const now = (more: Partial<MediaNow> = {}): MediaNow => ({
  shelves: [{ id: 'music', label: 'Music' }, { id: 'movies', label: 'Movies' }, { id: 'photos', label: 'Photos' }], shuffle: true, lib: lib(), film: film(),
  place: { world: true, strength: 0.6, screen: false }, wall: 'none', friends: true, guestbook: true, ...more })
const transport = (more: Partial<TransportState>): TransportState => ({ kind: 'audio', running: true, previous: true, next: true, toggle: true, position: 0, duration: 0, ...more })
const music = (more = {}): Partial<LibraryTabletState> => ({ playing: 'x', transport: transport({ position: 60, duration: 240, music: { title: 'Song', detail: 'Band', shuffle: false, repeat: 'off', volume: 0.5, muted: false, saved: false, queued: 4, ...more } }) })
const slides: Partial<LibraryTabletState> = { playing: 'Beach', transport: transport({ kind: 'image', slides: { at: 1, count: 9, seconds: 20 } }) }
const video: Partial<LibraryTabletState> = { playing: 'Film', transport: transport({ kind: 'video', position: 30, duration: 60 }) }
const on = (state: MediaNow) => mediaView(state).buttons.filter(b => !b.disabled).map(b => b.id)
const said = (state: MediaNow) => mediaView(state).texts.map(t => t.text).join(' | ')

const STATES: Record<string, MediaNow> = {
  nothing: now(), out: now({ shelves: [], shuffle: false, lib: lib({ available: false }) }), music: now({ lib: lib({ ...music(), matureAvailable: true }) }),
  film: now({ lib: lib(video), film: film({ subtitles: true, subtitleLabel: 'English', volume: 0.5 }) }), slides: now({ lib: lib({ ...slides, beside: { title: 'Song', running: true, volume: 1 } }), film: film({ 'slide-interval': true }) }),
  invited: now({ film: film({ join: true }) }), hall: now({ place: { world: false, strength: 0, screen: null }, wall: 'call' }), bare: now({ lib: undefined, film: undefined, place: undefined, friends: false, guestbook: false }),
}

test('everything on the Media tab stands on the face, under the tabs, and nothing over anything else', () => {
  for (const [name, state] of Object.entries(STATES)) {
    const { buttons, bars } = mediaView(state), all = [...buttons, ...bars]
    for (const [i, a] of all.entries()) {
      assert.ok(a.x >= 32 && a.y >= 152 && a.x + a.width <= 737 && a.y + a.height <= 492, name + ' ' + a.id)
      assert.ok(a.id === 'seek' || a.height >= 38 && a.width >= 44, name + ': room for a finger on ' + a.id)
      for (const b of all.slice(i + 1)) assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, name + ': ' + a.id + ' over ' + b.id)
    }
    assert.equal(new Set(all.map(a => a.id)).size, all.length, name)
  }
})

test('music, films and pictures each start from the top row, and each has its own keys once it is on', () => {
  assert.deepEqual(on(STATES.nothing!).slice(0, 4), ['shelf-music', 'shelf-movies', 'shelf-photos', 'browse-library'])
  assert.ok(on(STATES.nothing!).includes('shuffle-all'))
  assert.match(said(STATES.nothing!), /Nothing is playing/)
  assert.match(said(STATES.out!), /Join a private room/)
  for (const id of ['lib-previous', 'lib-toggle', 'lib-next', 'lib-stop', 'lib-shuffle', 'lib-repeat', 'lib-favorite', 'lib-queue', 'lib-quieter', 'lib-louder'] as const) assert.ok(on(STATES.music!).includes(id), id)
  for (const id of ['lib-toggle', 'lib-stop', 'media-3d', 'subtitles', 'volume-down', 'volume-up'] as const) assert.ok(on(STATES.film!).includes(id), id)
  for (const id of ['lib-previous', 'lib-toggle', 'lib-next', 'lib-stop', 'slide-interval', 'lib-beside-toggle', 'lib-beside-next', 'lib-quieter'] as const) assert.ok(on(STATES.slides!).includes(id), id)
  assert.ok(!on(STATES.slides!).includes('lib-louder'), 'as loud as it goes')
  assert.match(said(STATES.slides!), /2 of 9 · a new one every 20 seconds/)
  assert.ok(on(now({ lib: lib(slides) })).includes('shuffle-all'), 'pictures leave the ears free')
  assert.ok(on(STATES.invited!).includes('join'))
  // A comic has pages and no timer.
  const comic = now({ shuffle: false, lib: lib({ playing: 'Issue 1', transport: transport({ kind: 'image', comic: true, toggle: false }) }) })
  assert.ok(!on(comic).includes('slide-interval') && !on(comic).includes('lib-toggle'))
})

test('a press finds the key that is drawn there, a bar says how far along, and a key out of use does nothing', () => {
  const view = mediaView(STATES.music!), middle = (id: MediaPress) => { const { x, y, width, height } = [...view.buttons, ...view.bars].find(b => b.id === id)!; return [x + width / 2, y + height / 2] as const }
  assert.deepEqual(mediaAt(view, ...middle('lib-queue')), { id: 'lib-queue', along: 0 })
  assert.equal(mediaAt(view, ...middle('strength')) !== 'off' && (mediaAt(view, ...middle('strength')) as { along: number }).along, 0.5)
  const seek = view.bars.find(b => b.id === 'seek')!, at = mediaAt(view, seek.x + seek.width / 4, seek.y + 5)
  assert.ok(at && at !== 'off' && at.id === 'seek' && Math.abs(at.along - 0.25) < 0.001)
  const strength = view.bars.find(b => b.id === 'strength')!
  assert.deepEqual(mediaAt(view, strength.x + 1, strength.y + 5), { id: 'strength', along: 0 }); assert.deepEqual(mediaAt(view, strength.x + strength.width - 1, strength.y + 5), { id: 'strength', along: 1 })
  assert.equal(mediaAt(view, 10, 300), null)
  const quiet = mediaView(now({ lib: lib(music({ volume: 0 })) })), key = quiet.buttons.find(b => b.id === 'lib-quieter')!
  assert.equal(mediaAt(quiet, key.x + 5, key.y + 5), 'off')
})

test('the strength there is the world’s own, asking for more has it listen again, and a screen is one press', () => {
  const profiles = new EffectProfiles(undefined), tablet = new EffectsTablet(profiles, { snapshot: () => ({}) as never, activate() {} })
  assert.equal(tablet.place().world, false); assert.equal(tablet.place().screen, null)
  profiles.enter(worldAt('neon'))
  const { screen, strength } = tablet.place()
  assert.equal(typeof screen, 'boolean'); assert.equal(strength, profiles.resolved().intensity)
  tablet.strength(0.3); assert.equal(profiles.resolved().intensity, 0.3)
  tablet.strength('up'); assert.equal(profiles.resolved().intensity, 0.35); tablet.strength('down'); assert.equal(tablet.place().strength, 0.3)
  profiles.change({ music: false }); assert.equal(tablet.place().strength, 0, 'nothing answers the music')
  tablet.strength('up'); assert.equal(profiles.resolved().music, true); assert.equal(tablet.place().strength, 0.05)
  tablet.toggleScreen(); assert.equal(tablet.place().screen, !screen)
  profiles.enter(worldAt('hub')); assert.equal(tablet.place().strength, profiles.resolved().intensity, 'each place keeps its own')
})

test('eligible media can open the private converter without replacing Media controls', () => {
  assert.ok(!on(STATES.film!).includes('lib-convert-3d'))
  for (const playing of [video, slides]) {
    const state = now({ lib: lib({ ...playing, convert3d: true }), film: film({ subtitles: true, volume: 0.5, 'slide-interval': true }) })
    const view = mediaView(state), key = view.buttons.find(button => button.id === 'lib-convert-3d')!
    assert.ok(key.width >= 140)
    assert.deepEqual(mediaAt(view, key.x + key.width / 2, key.y + key.height / 2), { id: 'lib-convert-3d', along: 0 })
    assert.ok(on(state).includes('lib-stop'))
    assert.ok(on(state).includes(playing === video ? 'subtitles' : 'slide-interval'))
    const busy = mediaView({ ...state, lib: { ...state.lib!, convertBusy: true, convertMessage: 'Preparing your file' } })
    assert.equal(mediaAt(busy, key.x + key.width / 2, key.y + key.height / 2), 'off')
    assert.ok(busy.texts.some(line => line.text === 'Preparing your file' && line.tone === 'notice'))
  }
})

test('live photo depth is distinct from the export action and can be cancelled', () => {
  const state = now({ lib: lib({ playing: 'Photo', transport: transport({ kind: 'image' }),
    depth: { available: true, active: false, pending: true, note: 'Preparing 3D' }, convert3d: true }) })
  const v = mediaView(state)
  assert.equal(v.buttons.find(b => b.id === 'lib-live-depth')?.label, 'Cancel 3D')
  assert.ok(v.buttons.some(b => b.id === 'lib-convert-3d'))
  assert.match(said(state), /Preparing 3D/)
  const done = mediaView({ ...state, lib: { ...state.lib!, depth: { available: true, active: true, pending: false, note: '' } } })
  assert.equal(done.buttons.find(b => b.id === 'lib-live-depth')?.label, 'Back to 2D')
  assert.ok(!on(STATES.film!).includes('lib-live-depth'))
})

test('browsing keeps the exact category row and highlights the active category without replacing its targets', () => {
  const base = mediaView(STATES.music!)
  const browse = mediaView({ ...STATES.music!, browsing: true, category: 'music' })
  const keys = base.buttons.filter(button => button.id.startsWith('shelf-') || button.id === 'browse-library')
  assert.deepEqual(browse.buttons.map(({ active, ...key }) => key), keys.map(({ active, ...key }) => key))
  assert.deepEqual(browse.buttons.filter(button => button.active).map(button => button.id), ['shelf-music'])
  assert.ok(on(STATES.music!).includes('lib-toggle'))
})
