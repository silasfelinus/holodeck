import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MusicPlayer, parseSavedQueue } from '../apps/client/src/musicPlayer.ts'
import type { Grant } from '../apps/client/src/musicPlayer.ts'
import type { Track } from '../apps/client/src/musicQueue.ts'

const ORIGIN = 'https://room.example.test'
const hex = (n: number) => n.toString(16).padStart(64, '0')
const track = (n: number, extra: Partial<Track> = {}): Track => ({ library: 'music', id: hex(n), title: 'Track ' + n, ...extra })
const settle = async () => { for (let i = 0; i < 20; i++) await new Promise(done => setImmediate(done)) }

class FakeAudio extends EventTarget {
  crossOrigin = ''; preload = ''; volume = 1; muted = false; paused = true; ended = false; currentTime = 0; duration = 100; readyState = 0; currentSrc = ''
  error: { code: number } | null = null
  #src = ''
  get src() { return this.#src }
  set src(value: string) { this.#src = this.currentSrc = value; this.currentTime = 0; this.readyState = 4; this.ended = false; this.error = null }
  hasAttribute() { return !!this.#src }
  removeAttribute() { this.#src = this.currentSrc = ''; this.readyState = 0; this.currentTime = 0 }
  load() {}
  canPlayType(mime: string) { return mime === 'audio/strange' ? '' : 'probably' }
  async play() { if (!this.#src) throw Error('nothing'); this.paused = false; this.ended = false; this.dispatchEvent(new Event('playing')) }
  pause() { if (!this.paused) { this.paused = true; this.dispatchEvent(new Event('pause')) } }
  finish() { this.currentTime = this.duration; this.ended = true; this.paused = true; this.dispatchEvent(new Event('ended')) }
  fail(code: number) { this.error = { code }; this.dispatchEvent(new Event('error')) }
}

function setup(options: { store?: Map<string, string>; mature?: Set<string>; startTimeoutMs?: number; fails?: (item: string) => string | undefined } = {}) {
  const elements = [new FakeAudio(), new FakeAudio()] as const
  const log = { opened: [] as string[], closed: 0 }, clock = { now: 1_000_000 }
  const shown = { mature: false, known: true }
  const data = options.store ?? new Map<string, string>()
  const store = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value) }, removeItem: (key: string) => { data.delete(key) } }
  const isMature = (library: string) => !!options.mature?.has(library)
  const player = new MusicPlayer({ elements: elements as unknown as [HTMLAudioElement, HTMLAudioElement], store, now: () => clock.now, random: () => 0, context: () => undefined, startTimeoutMs: options.startTimeoutMs,
    gate: { get known() { return shown.known }, isMature, allows: library => shown.known && (!isMature(library) || shown.mature) },
    grant: (): Grant => ({
      async open(_library, item) {
        const wrong = options.fails?.(item)
        if (wrong === 'refused') throw Object.assign(Error('no'), { refused: true, status: 403 })
        log.opened.push(item)
        return { url: ORIGIN + '/stream/' + log.opened.length, mime: wrong === 'strange' ? 'audio/strange' : 'audio/mpeg', expiresAt: Date.now() + 300_000, fallbackAvailable: false }
      }, async renew() { return Date.now() + 300_000 }, async close() { log.closed++ } }) })
  const playing = () => elements.filter(audio => !audio.paused)
  const enter = (actor = 1) => { player.connect(ORIGIN, 'bearer-' + actor); player.welcome(actor) }
  return { player, elements, playing, log, clock, shown, data, enter }
}

test('nothing sounds until somebody asks, and one track follows another', async t => {
  const { player, playing, enter } = setup()
  t.after(() => player.stop())
  enter(); player.set({ crossfade: 0 })
  player.load([track(1), track(2)])
  await settle()
  assert.equal(playing().length, 0)
  await player.play()
  assert.equal(player.view().track!.title, 'Track 1')
  playing()[0]!.finish(); await settle()
  assert.equal(player.view().track!.title, 'Track 2')
  assert.equal(playing().length, 1)
  playing()[0]!.finish(); await settle()
  assert.equal(player.view().running, false)
  assert.equal(player.view().track!.title, 'Track 2', 'the last one stays shown')
  await player.play(); await settle()
  assert.equal(player.view().track!.title, 'Track 1', 'Play starts over')
})

test('another room with the same sign-in leaves the music alone', async t => {
  const { player, playing, log, enter, shown } = setup()
  t.after(() => player.stop())
  enter()
  await player.playAll([track(1)])
  playing()[0]!.currentTime = 42
  shown.known = false
  player.connect(ORIGIN, 'bearer-1')
  assert.equal(playing().length, 1)
  shown.known = true; player.welcome(1); await settle()
  assert.equal(playing()[0]!.currentTime, 42)
  assert.equal(log.opened.length, 1, 'not even opened again')
})

test('leaving stops the sound and keeps the place; back soon it goes on, back later it waits', async t => {
  const { player, playing, clock, enter } = setup()
  t.after(() => player.stop())
  enter()
  await player.playAll([track(1), track(2)], 1)
  playing()[0]!.currentTime = 30
  player.leave(); await settle()
  assert.equal(playing().length, 0)
  clock.now += 60_000; enter(); await settle()
  assert.deepEqual([player.view().track!.title, playing()[0]!.currentTime], ['Track 2', 30])
  player.leave(); clock.now += 3_600_000; enter(); await settle()
  assert.equal(playing().length, 0)
  assert.deepEqual([player.view().waiting, player.view().position], [true, 30])
  await player.play()
  assert.equal(playing()[0]!.currentTime, 30)
})

test('a queue comes back on the next visit without starting, and never for somebody else', async t => {
  const store = new Map<string, string>(), first = setup({ store })
  first.enter()
  await first.player.playAll([track(1), track(2)], 0)
  first.playing()[0]!.currentTime = 12
  first.player.close(); first.player.forget()
  assert.equal(first.player.queue.tracks.length, 0)
  const second = setup({ store })
  t.after(() => second.player.stop())
  second.enter(2); await settle()
  assert.equal(second.player.view().track, undefined)
  second.player.leave(); second.enter(1); await settle()
  assert.deepEqual([second.player.view().track!.title, second.player.view().waiting, second.playing().length], ['Track 1', true, 0])
  assert.ok(![...store.values()].join().includes('bearer'))
  // Stopped on purpose: gone.
  second.player.stop()
  assert.ok(![...store.keys()].some(key => key.startsWith('holodeck:music-queue') && key.endsWith(':1')))
})

test('a mature track stops when that is switched off, and is never written down', async t => {
  const { player, playing, shown, data, enter } = setup({ mature: new Set(['spicy']) })
  t.after(() => player.stop())
  shown.mature = true; enter()
  await player.playAll([track(1, { library: 'spicy' }), track(2)])
  player.leave(); enter(); await settle()
  assert.ok(!JSON.stringify([...data.values()]).includes(hex(1)))
  assert.equal(playing().length, 1)
  shown.mature = false; player.gateChanged(); await settle()
  assert.equal(playing().length, 0)
  assert.deepEqual(player.visibleQueue.map(({track}) => track.id), [hex(2)])
  await player.playAll([track(1, { library: 'spicy' })]); await settle()
  assert.equal(playing().length, 0, 'nor can it be asked for')
})

test('one track is laid over the next, but not where a record runs on', async t => {
  const { player, elements, playing, log, clock, enter } = setup()
  t.after(() => player.stop())
  enter(); player.set({ crossfade: 4 })
  await player.playAll([track(1), track(2, { album: 'Moon' }), track(3, { album: 'Moon' })])
  const first = playing()[0]!
  first.currentTime = 80; player.tick(); await settle()
  assert.equal(log.opened.length, 2, 'the next one is made ready')
  assert.equal(playing().length, 1)
  first.currentTime = 96.5; player.tick(); await settle()
  assert.equal(playing().length, 2, 'both sound for a moment')
  assert.equal(player.view().track!.title, 'Track 2')
  clock.now += 4000
  await new Promise(done => setTimeout(done, 120)); await settle()
  assert.equal(playing().length, 1)
  const second = playing()[0]!
  assert.notEqual(second, first)
  second.currentTime = 97; player.tick(); await settle()
  assert.equal(playing().length, 1)
  second.finish(); await settle()
  assert.equal(player.view().track!.title, 'Track 3')
  assert.ok(elements.every(audio => audio.volume <= 1))
})

test('music makes way for a film and goes on afterwards, unless it was paused by hand', async t => {
  const { player, playing, enter } = setup()
  t.after(() => player.stop())
  enter()
  await player.playAll([track(1)])
  player.hold('screen', true); player.hold('band', true)
  assert.deepEqual([playing().length, player.view().held], [0, true])
  player.hold('screen', false); await settle()
  assert.equal(playing().length, 0, 'the band is still on')
  player.hold('band', false); await settle()
  assert.equal(playing().length, 1)
  player.pause(); player.hold('screen', true); player.hold('screen', false); await settle()
  assert.equal(playing().length, 0)
})

test('a lost connection is picked up where it was; what cannot play is passed over', async t => {
  const { player, playing, log, clock, enter } = setup({ fails: item => item === hex(2) ? 'strange' : item === hex(3) ? 'refused' : undefined })
  t.after(() => player.stop())
  enter(); player.set({ crossfade: 0 })
  await player.playAll([track(1), track(2), track(3), track(4)])
  playing()[0]!.currentTime = 33
  playing()[0]!.fail(2); await new Promise(done => setTimeout(done, 30)); await settle()
  assert.deepEqual([playing()[0]!.currentTime, log.opened.length], [33, 2])
  await player.next(); await settle()
  assert.equal(player.view().track!.title, 'Track 4')
  clock.now += 1000; await new Promise(done => setTimeout(done, 80))
  assert.equal(playing().length, 1)
})

test('a queue where nothing plays stops trying and says so', async t => {
  const { player, playing, enter } = setup({ fails: () => 'refused' })
  t.after(() => player.stop())
  enter(); player.set({ repeat: 'queue' })
  await player.playAll(Array.from({ length: 9 }, (_, n) => track(n + 1))); await settle()
  assert.equal(playing().length, 0)
  assert.equal(player.view().running, false)
  assert.match(player.message, /cannot open/)
})

test('a shuffle through the library keeps finding another, until it is told not to', async t => {
  let n = 0
  const { player, playing, enter } = setup()
  t.after(() => player.stop())
  enter(); player.set({ crossfade: 0 })
  assert.equal(await player.tune({ name: 'Shuffle', pick: async () => track(++n) }), true)
  await settle()
  playing()[0]!.finish(); await settle()
  assert.equal(player.view().track!.title, 'Track 2')
  await player.next(); await settle()
  assert.equal(player.view().track!.title, 'Track 3')
  await player.previous(); await settle()
  assert.equal(player.view().track!.title, 'Track 2')
  // Found ahead of time, and not wanted after all.
  playing()[0]!.currentTime = 90; player.tick(); await settle()
  player.keepGoing = false
  await player.next(); await settle()
  playing()[0]!.finish(); await settle()
  assert.equal(player.view().running, false)
  assert.equal(await player.tune({ name: 'Empty', pick: async () => undefined }), false)
})

test('volume, mute and a voice in the room change what is heard, not the settings', async t => {
  const { player, playing, enter } = setup()
  t.after(() => player.stop())
  enter(); player.set({ volume: 0.8 })
  await player.playAll([track(1)])
  player.duck(true, 1000)
  assert.ok(playing()[0]!.volume < 0.3)
  player.duck(false, 5000)
  assert.ok(Math.abs(playing()[0]!.volume - 0.8) < 1e-9)
  player.set({ muted: true })
  assert.equal(playing()[0]!.muted, true)
  assert.equal(player.settings.volume, 0.8)
})

test('a saved queue is read with care', () => {
  const good = { version: 1, at: 0, seconds: 5, tracks: [track(1, { artist: 'A' })] }
  assert.deepEqual(parseSavedQueue(JSON.stringify(good)), { at: 0, seconds: 5, tracks: [track(1, { artist: 'A' })] })
  assert.equal(parseSavedQueue(JSON.stringify({ ...good, at: 9, seconds: -4 }))!.at, 0)
  for (const bad of ['x', 'null', '{"version":2}', JSON.stringify({ ...good, tracks: [{ ...track(1), id: '../../etc' }] }), JSON.stringify({ ...good, tracks: [] })]) assert.equal(parseSavedQueue(bad), undefined)
})

test('shuffle retains the track if headset playback never resolves, and Play retries it without another pick', async t => {
  const { player, elements, playing, log, enter } = setup({ startTimeoutMs: 25 })
  t.after(() => player.stop())
  enter()
  const normal = elements[0].play.bind(elements[0])
  elements[0].play = () => new Promise<void>(() => {})
  let picks = 0
  assert.equal(await player.tune({ name: 'Shuffle', pick: async () => { picks++; return track(1) } }), true)
  await new Promise<void>((resolve, reject) => {
    const deadline = setTimeout(() => reject(Error('player did not report a start timeout')), 1000)
    player.subscribe(() => {
      if (!player.message.includes('slow to start')) return
      clearTimeout(deadline); resolve()
    })
  })
  assert.deepEqual([player.view().running, player.view().loading, player.view().track?.title], [false, false, 'Track 1'])
  elements[0].play = normal
  await player.play()
  assert.equal(picks, 1)
  assert.equal(log.opened.length, 1)
  assert.equal(playing().length, 1)
})

test('a rejected headset start requests Play and retries it in the same gesture', async t => {
  const { player, elements, playing, enter } = setup()
  t.after(() => player.stop())
  enter()
  const normal = elements[0].play.bind(elements[0])
  elements[0].play = async () => { throw Object.assign(Error(), { name: 'NotAllowedError' }) }
  await player.playAll([track(1)])
  assert.equal(player.view().running, false)
  assert.match(player.message, /Press Play to enable audio/)
  let clicked = false
  elements[0].play = () => { assert.equal(clicked, true); return normal() }
  clicked = true
  const resumed = player.play()
  clicked = false
  await resumed
  assert.equal(playing().length, 1)
})

test('a saved song without a verified room explains the room handoff and opens nothing', async t => {
  const { player, log } = setup()
  t.after(() => player.stop())
  player.roomNotice = () => 'Signed in. Rejoin from Account.'
  await player.playAll([track(1)])
  assert.match(player.message, /Rejoin from Account/)
  assert.equal(player.view().running, false)
  assert.deepEqual(log.opened, [])
})

function slowSharedStart(audio: FakeAudio) {
  const play = audio.play.bind(audio)
  let ready!: () => void
  audio.play = () => {
    audio.paused = false
    audio.readyState = 1
    return new Promise<void>(resolve => { ready = () => {
      audio.readyState = 4
      if (!audio.paused && audio.src) void play()
      resolve()
    } })
  }
  return () => ready()
}

test('an opted-in listener keeps a slow authorized stream and catches up without a new grant', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { player, elements, log, clock, enter } = setup()
  t.after(() => player.forget())
  const ready = slowSharedStart(elements[0])
  enter()
  player.follow({ by: 'Host', track: null, next: null, playing: true, position: () => 0 })
  assert.deepEqual(log.opened, [])
  player.follow({ by: 'Host', track: track(2), next: null, playing: true, position: () => (clock.now - 1_000_000) / 1000 })
  await settle()
  t.mock.timers.tick(23_000)
  clock.now += 23_000
  await settle()
  assert.equal(player.view().loading, true)
  ready(); await settle()
  player.tick(); player.tick()
  assert.equal(player.view().loading, false)
  assert.equal(elements[0].paused, false)
  assert.ok(Math.abs(elements[0].currentTime - 23) < 0.5)
  assert.deepEqual(log.opened, [hex(2)])
})

for (const stop of ['manual pause', 'host pause', 'private switch', 'leave', 'permission revoked'] as const) {
  test('late shared audio cannot start after ' + stop, async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { player, elements, log, enter, shown } = setup({ mature: new Set(['limited']) })
    t.after(() => player.forget())
    shown.mature = true
    const ready = slowSharedStart(elements[0])
    enter()
    const lead = { by: 'Host', track: track(2, { library: 'limited' }), next: null, playing: true, position: () => 0 }
    player.follow(lead); await settle()
    t.mock.timers.tick(23_000)
    switch (stop) {
      case 'manual pause': player.pause(); break
      case 'host pause': player.follow({ ...lead, playing: false }); break
      case 'private switch': player.follow({ ...lead, track: null }); break
      case 'leave': player.leave(); break
      case 'permission revoked': shown.mature = false; player.gateChanged(); break
    }
    ready(); await settle()
    assert.ok(elements.every(audio => audio.paused))
    assert.deepEqual(log.opened, [hex(2)])
  })
}

test('a shared start still gives up after a bounded wait', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { player, elements, enter } = setup()
  t.after(() => player.forget())
  const ready = slowSharedStart(elements[0])
  enter()
  player.follow({ by: 'Host', track: track(2), next: null, playing: true, position: () => 0 })
  await settle()
  t.mock.timers.tick(35_000); await settle()
  assert.match(player.message, /Press Play to retry/)
  ready(); await settle()
  assert.ok(elements.every(audio => audio.paused))
})


test('one ordered private queue moves audio to video and back; locked videos are hidden, not opened or saved', async t => {
  const { player, shown, data, enter, log } = setup({ mature: new Set(['spicy']) })
  t.after(() => player.forget())
  shown.mature = true; enter()
  const opened: string[] = []
  let closed = 0
  player.video = { async open(track) { opened.push(track.id) }, close() { closed++ }, toggle() { return true } }
  await player.playAll([track(1), { ...track(2, { library: 'spicy' }), kind: 'video' }, track(3)])
  assert.equal(player.shared()?.next, null)
  await player.next()
  assert.deepEqual(opened, [hex(2)])
  assert.deepEqual(log.opened, [hex(1)])
  assert(player.videoEnded('spicy', hex(2)))
  await settle()
  assert.deepEqual(log.opened, [hex(1), hex(3)])
  assert(closed > 0)
  shown.mature = false; player.gateChanged()
  assert.deepEqual(player.visibleQueue.map(({track}) => track.id), [hex(1), hex(3)])
  await player.goTo(1); player.remove(1)
  assert.deepEqual(opened, [hex(2)])
  assert.equal(player.queue.tracks.length, 3)
  assert(![...data.values()].some(row => row.includes('spicy')))
  shown.mature = true; player.gateChanged()
  assert.equal(player.visibleQueue[1]?.track.kind, 'video')
  player.forget(); enter(2)
  assert.equal(player.visibleQueue.length, 0)
})
