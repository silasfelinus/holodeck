// Listening together (Conductor resonance-worlds t-024): whole pages against the room service's
// own bookkeeping, on made-up clocks, lines and players. The line itself, sign-ins and libraries
// are in the room service's integration test, and two real pages in the browser's.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MusicPlayer } from '../apps/client/src/musicPlayer.ts'
import type { Track } from '../apps/client/src/musicQueue.ts'
import { Together } from '../apps/client/src/together.ts'
import { Songs } from '../apps/room-service/songs.ts'
import { parseSongCommand, parseSongEvent } from '../packages/scene-protocol/together.ts'
import type { SongEvent } from '../packages/scene-protocol/together.ts'
import { parsePoseUpdate } from '../packages/scene-protocol/presence.ts'
import { ABYSS_SPACE } from '../apps/client/src/spaceLayout.ts'
import { DREAM } from '../packages/dream-theatre/plan.ts'
import { GLEN } from '../packages/faerie/plan.ts'
import { CLUB } from '../packages/neon/club.ts'
import { LEVIATHAN, SeaWonders } from '../packages/abyssal/wonders.ts'
import { FAIRY_GATHERING, GlenWonders } from '../packages/faerie/wonders.ts'
import { ClubWonders, NINE_LIVES } from '../packages/neon/wonders.ts'
import { ResonanceEngine, SILENCE, WorldColor, colorGap } from '../packages/resonance/index.ts'
import type { EffectFrame, EffectRack, Resonance, SongCompany } from '../packages/resonance/index.ts'
import { RATE, carefulAt, hat, kick, play, quickAt, silence } from './fixtures/music.ts'

const ROOM = '13d1ce24-2894-4fb7-a527-858a63c613fc', hex = (n: number) => n.toString(16).padStart(64, '0')
const track = (n: number, library = 'music'): Track => ({ library, id: hex(n), title: 'Track ' + n })
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise(done => setImmediate(done)) }

/** An audio element whose time goes by in the test, and that takes a while over a jump, as real ones do. */
class Sound extends EventTarget {
  crossOrigin = ''; preload = ''; volume = 1; muted = false; paused = true; ended = false; duration = 200; readyState = 0; currentSrc = ''; playbackRate = 1; error = null; jumps = 0
  #src = ''; #at = 0; #busy = 0
  readonly #slow: number
  constructor(slow: number) { super(); this.#slow = slow }
  get src() { return this.#src }
  set src(value: string) { this.#src = this.currentSrc = value; this.#at = 0; this.readyState = 4; this.ended = false; this.#busy = this.#slow }
  get currentTime() { return this.#at }
  set currentTime(value: number) { this.#at = value; this.#busy = this.#slow; this.jumps++; this.ended = false }
  get seeking() { return this.#busy > 0 }
  hasAttribute() { return !!this.#src }
  removeAttribute() { this.#src = this.currentSrc = ''; this.readyState = 0; this.#at = 0 }
  load() {}
  canPlayType() { return 'probably' }
  async play() { this.paused = false; this.ended = false; this.dispatchEvent(new Event('playing')) }
  pause() { if (!this.paused) { this.paused = true; this.dispatchEvent(new Event('pause')) } }
  pass(ms: number) {
    if (!this.#src) return
    const waits = Math.min(ms, this.#busy); this.#busy -= waits
    if (this.paused) return
    this.#at += (ms - waits) / 1000 * this.playbackRate
    if (this.#at >= this.duration) { this.#at = this.duration; this.ended = true; this.paused = true; this.dispatchEvent(new Event('ended')) }
  }
}
type Page = { id: string; player: MusicPlayer; together: Together; sounds: [Sound, Sound]; libraries: Set<string>; lag: number; world: string | null; heard: SongEvent[]; skew: number; at(): number }

/** A room: the service's bookkeeping, a line with a delay for each page, and clocks that all show something else. */
function room() {
  const songs = new Songs(), pages: Page[] = [], posts: { due: number; go(): void }[] = [], SERVICE = 1_700_000_000_000
  let now = 0, lines = 0
  const post = (lag: number, go: () => void) => posts.push({ due: now + lag, go })
  const tell = (page: Page, event: SongEvent) => post(page.lag, () => { if (pages.includes(page)) { page.heard.push(event); page.together.receive(parseSongEvent(JSON.parse(JSON.stringify(event)))) } })
  const named = (page: Page) => [songs.of(ROOM)!.item, songs.of(ROOM)!.next].flatMap(ref => ref && page.libraries.has(ref.libraryId) ? [{ ...ref, name: 'Track ' + parseInt(ref.itemId, 16) + '.mp3', title: 'Track ' + parseInt(ref.itemId, 16) }] : [])
  const open = () => { const song = songs.of(ROOM); for (const page of pages) tell(page, { type: 'song-open', roomId: ROOM, open: song ? { id: song.id, by: song.by, mine: song.host === page.id, may: page.libraries.has(song.item.libraryId) ? 'yes' : 'track' } : null }) }
  const state = () => { const song = songs.of(ROOM)!; for (const page of pages) if (song.listeners.has(page.id)) { songs.opened(song, page.id, named(page)); } for (const page of pages) if (song.listeners.has(page.id)) tell(page, songs.view(song, page.id, SERVICE + now)) }
  function take(page: Page, raw: unknown) {
    const command = parseSongCommand(JSON.parse(JSON.stringify(raw))), at = Math.round(SERVICE + now), { id } = page, song = songs.of(ROOM)
    if (command.type === 'song-clock') tell(page, { type: 'song-clock', nonce: command.nonce, at })
    else if (command.type === 'song-watch') open()
    else if (command.type === 'song-share') { if (songs.share(ROOM, id, id, command, at)) { open(); state() } }
    else if (command.type === 'song-leave') away(page)
    else if (!song) tell(page, { type: 'song-left' })
    else if (command.type === 'song-join') { songs.join(song, id, command.world, at); state() }
    else if (command.type === 'song-set') { const { turn } = song; songs.set(song, command, at); if (song.turn !== turn) open(); state() }
    else if (command.type === 'song-world') { if (songs.travel(song, id, command.world, at)) state() }
    else if (command.type === 'song-move') { if (songs.section(song, id, command.turn, command.at, at)) state() }
    else if (command.type === 'song-wonder') { if (songs.wonder(song, id, command, at)) state() }
    else { const keeper = pages.find(page => page.id === songs.keeper(song, song.listeners.get(id)!.world)); if (keeper) tell(keeper, { type: 'song-call' }) }
  }
  function away(page: Page) {
    const song = songs.of(ROOM), others = pages.filter(other => other !== page && song?.listeners.has(other.id))
    if (!song?.listeners.has(page.id)) return
    if (songs.leave(song, page.id)) { for (const other of others) tell(other, { type: 'song-left' }); open() } else state()
  }
  return {
    songs, pages, away, get now() { return now },
    enter(id: string, { libraries = ['music'], lag = 15, slow = 90, world = 'abyssal' as string | null, crossfade = 0 } = {}) {
      const skew = 5000 * ++lines, sounds: [Sound, Sound] = [new Sound(slow), new Sound(slow)], owned = new Set(libraries), at = () => now + skew
      const player = new MusicPlayer({ elements: sounds as unknown as [HTMLAudioElement, HTMLAudioElement], now: at, random: () => 0, context: () => undefined, gate: { known: true, allows: () => true, isMature: () => false },
        grant: () => ({ async open(library, item) { if (!owned.has(library)) throw Object.assign(Error('no'), { refused: true, status: 403 }); return { url: 'https://room.test/' + item, mime: 'audio/mpeg', expiresAt: Date.now() + 3e5, fallbackAvailable: false } }, async renew() { return Date.now() + 3e5 }, async close() {} }) })
      let asked = 0
      const page: Page = { id, player, sounds, libraries: owned, lag, world, heard: [], skew, at,
        together: new Together({ player, now: at, nonce: () => (++asked).toString(16).padStart(32, '0'), changed: () => {}, send: command => { post(lag, () => take(page, command)); return true } }) }
      player.connect('https://room.test', 'bearer-' + id); player.welcome(lines); player.set({ crossfade })
      pages.push(page); page.together.connected()
      return page
    },
    /** Time goes by for everybody, `each` seeing every frame. */
    async run(seconds: number, each: (ms: number) => void = () => {}, step = 20) {
      for (let ms = 0; ms < seconds * 1000; ms += step) {
        now += step
        for (const page of pages) for (const sound of page.sounds) sound.pass(step)
        for (let i = 0; i < posts.length; i++) if (posts[i]!.due <= now) { const [one] = posts.splice(i--, 1); one!.go() }
        for (const page of pages) { if (Math.round(now) % 250 < step) page.player.tick(); page.together.update(page.world) }
        each(now)
        if (Math.round(now) % 100 < step) await settle()
      }
    },
    close() { for (const page of pages) page.player.forget() },
  }
}
const at = (page: Page) => page.player.view().position, title = (page: Page) => page.player.view().track?.title

test('only the event and its time can be sent: nothing that was heard, and nothing else', () => {
  const now = { item: { libraryId: 'music', itemId: hex(1) }, next: null, playing: true, position: 3, at: 5000 }, wonder = { type: 'song-wonder', world: 'abyssal', id: LEVIATHAN.id, seed: 0.5, lasts: 73, place: [0, 1.6, 0], called: false }
  for (const command of [{ type: 'song-share', ...now }, { type: 'song-set', ...now }, { type: 'song-move', turn: 1, at: 5000 }, wonder]) {
    assert.deepEqual(parseSongCommand(command), command)
    for (const more of [{ spectrum: [0, 1] }, { title: 'x' }, { samples: 'AAAA' }]) assert.throws(() => parseSongCommand({ ...command, ...more }))
  }
  for (const wrong of [{ position: Infinity }, { position: -1 }, { item: { ...now.item, path: '/music/x.mp3' } }, { at: 0.5 }]) assert.throws(() => parseSongCommand({ type: 'song-set', ...now, ...wrong }))
  for (const wrong of [{ seed: 2 }, { lasts: 1e6 }, { place: [0, 0] }, { id: 'no such name!' }]) assert.throws(() => parseSongCommand({ ...wonder, ...wrong }))
})

test('people can be seen in every music world, however far off it stands', () => {
  for (const { origin: [x, y, z] } of [ABYSS_SPACE, GLEN, CLUB, DREAM]) for (const off of [-60, 60]) {
    const head = { position: [x + off, y + 1.6, -(z + off)], rotation: [0, 0, 0, 1] }
    assert.deepEqual(parsePoseUpdate({ type: 'pose', revision: 1, sequence: 1, pose: { mode: 'desktop', head, left: null, right: null } }).pose.head, head)
  }
})

test('one plays for the room: whoever listens along is at the same place, through jumps, pauses and the next track', async t => {
  const r = room(), kate = r.enter('Kate'), silas = r.enter('Silas', { lag: 60, slow: 220 }), robin = r.enter('Robin', { libraries: [] })
  t.after(() => r.close())
  await silas.player.playAll([track(7), track(8)]); await r.run(1)
  assert.equal(kate.together.view().action, null, 'nothing on: nothing to play for anybody')
  void kate.player.playAll([track(1), track(2), track(3)]); await r.run(2)
  assert.deepEqual([kate.together.view().action, silas.together.view().action], ['share', 'share'])
  kate.together.press(); await r.run(1)
  assert.deepEqual([kate.together.view().action, kate.together.view().line], ['end', 'The room can listen along'])
  assert.deepEqual([silas.together.view().action, silas.together.view().line, title(silas)], ['join', 'Kate plays music for the room', 'Track 7'], 'told, and left alone')
  assert.match(robin.together.view().line, /not in your library/)
  silas.together.press(); await r.run(6)
  assert.deepEqual([title(silas), silas.player.view().with, silas.together.view().line, kate.together.view().line], ['Track 1', 'Kate', 'Along with Kate', 'One person listens along'])
  const apart: number[] = []
  await r.run(8, () => apart.push(Math.abs(at(kate) - at(silas))))
  assert.ok(Math.max(...apart) < 0.03, 'within 30 ms: ' + Math.max(...apart))
  // She jumps ahead, and he is there with her; and stops and goes on.
  kate.player.seek(120); await r.run(7); assert.ok(at(kate) > 120 && Math.abs(at(kate) - at(silas)) < 0.03, at(kate) + ' ' + at(silas))
  kate.player.pause(); await r.run(1); assert.deepEqual([kate.player.playing, silas.player.playing], [false, false]); assert.ok(Math.abs(at(kate) - at(silas)) < 0.1)
  await kate.player.play(); await r.run(5); assert.ok(silas.player.playing && Math.abs(at(kate) - at(silas)) < 0.03)
  // He cannot lead her, and can stop for himself and come back to where she is by then.
  silas.player.seek(3); void silas.player.next(); await r.run(0.5); assert.deepEqual([title(silas), title(kate)], ['Track 1', 'Track 1'])
  silas.player.pause(); await r.run(5); assert.equal(silas.player.playing, false); assert.equal(kate.player.playing, true)
  await silas.player.play(); await r.run(5); assert.ok(silas.player.playing && Math.abs(at(kate) - at(silas)) < 0.03, 'back with her')
  // The next track was ready before hers ended.
  kate.player.seek(197); await r.run(9); assert.deepEqual([title(kate), title(silas)], ['Track 2', 'Track 2']); assert.ok(silas.player.playing && at(silas) > 3 && Math.abs(at(kate) - at(silas)) < 0.03, at(kate) + ' ' + at(silas))
  // Something of his own is his own, and his queue is as it was.
  silas.together.press(); await r.run(0.5)
  assert.deepEqual([silas.player.following, title(silas), silas.player.queue.tracks.length, silas.player.view().waiting], [false, 'Track 7', 2, true]); assert.equal(kate.together.view().line, 'The room can listen along')
})

test('a track that is not everybody\'s leaves the others in the quiet world, and the next one brings them back', async t => {
  const r = room(), kate = r.enter('Kate', { libraries: ['music', 'own'] }), silas = r.enter('Silas'); t.after(() => r.close())
  void kate.player.playAll([track(1), track(5, 'own'), track(2)]); await r.run(1); kate.together.press(); await r.run(0.5); silas.together.press(); await r.run(3)
  assert.ok(silas.together.company())
  void kate.player.next(); await r.run(2)
  assert.deepEqual([title(kate), title(silas), silas.player.playing, silas.together.company()], ['Track 5', undefined, false, null])
  assert.match(silas.together.view().line, /^Kate plays something that is not in your library/); assert.match(silas.player.message, /not in your library/)
  assert.equal(JSON.stringify(silas.heard).includes(hex(5)), false, 'nobody is told which it is')
  void kate.player.next(); await r.run(5); assert.equal(title(silas), 'Track 2'); assert.ok(Math.abs(at(kate) - at(silas)) < 0.03)
})

test('whoever comes late, loses the line or is left alone', async t => {
  const r = room(), kate = r.enter('Kate'), silas = r.enter('Silas'); t.after(() => r.close())
  void kate.player.playAll([track(1), track(2)]); await r.run(1); kate.together.press(); await r.run(40)
  silas.together.press(); await r.run(5); assert.ok(at(silas) > 40 && Math.abs(at(kate) - at(silas)) < 0.03, 'into the middle of it')
  // His line drops: the song goes on by itself, and finds hers again without a word.
  r.away(silas); silas.together.gone(); await r.run(3); assert.ok(silas.player.playing); assert.equal(title(silas), 'Track 1')
  silas.together.connected(); await r.run(5); assert.ok(silas.player.following && Math.abs(at(kate) - at(silas)) < 0.03); assert.equal(silas.together.view().action, 'leave')
  // Hers does, and she is back.
  r.away(kate); kate.together.gone(); await r.run(4); assert.ok(silas.player.playing, 'his plays on')
  kate.together.connected(); await r.run(6); assert.equal(kate.together.view().line, 'One person listens along'); assert.ok(Math.abs(at(kate) - at(silas)) < 0.03)
  // She stops for good. His goes to its end, and then his own waits.
  kate.player.stop(); await r.run(4); assert.equal(r.songs.of(ROOM), undefined); assert.ok(silas.player.playing)
  silas.sounds.find(sound => !sound.paused)!.currentTime = 199; await r.run(3); assert.deepEqual([silas.player.playing, silas.player.following], [false, false])
})

const PARTS = 17
/** A minute and a half in parts of seventeen seconds, on chords, with drums in some. */
function song(seconds: number) {
  const samples = silence(seconds), chords = [[45, 57, 60, 64], [41, 53, 57, 60], [43, 55, 59, 62], [40, 52, 55, 59]]
  for (let b = 0; b < seconds * 2; b++) {
    const at = b / 2, part = Math.floor(at / PARTS) % 3
    if (part > 0) kick(samples, at, 0.6)
    if (part === 2) { hat(samples, at); hat(samples, at + 0.25) }
    if (b % 4 === 0) for (const midi of chords[(b / 4 + part) % 4]!) play(samples, midi + (part === 2 ? 12 : 0), at, at + 1.9, part ? 0.07 : 0.04)
  }
  return samples
}
test('the parts of a song begin for everybody at one moment, with one count of beats and the same colours, for a late one too', () => {
  const SECONDS = 82, samples = song(SECONDS), LATE = 38
  type Ear = { name: string; engine: ResonanceEngine; color: WorldColor; off: number; fps: number; next: number; careful: number; sound: Resonance; moved: number[] }
  const ear = (name: string, from: number, off: number, fps: number): Ear => ({ name, engine: new ResonanceEngine(), color: new WorldColor('abyssal'), off, fps, next: from * 1000, careful: -1e9, sound: SILENCE, moved: [] })
  const [lead, friend, late] = [ear('lead', 0, 0, 60), ear('friend', 0, 0.015, 45), ear('late', LATE, -0.02, 36)], told = [{ count: 0, at: 0, when: -1e9 }], gaps = { mix: 0, look: 0 }
  for (let ms = 0; ms < SECONDS * 1000; ms++) {
    for (const one of [lead, friend, late]) {
      if (ms < one.next) continue
      one.next += 1000 / one.fps
      const end = Math.max(0, Math.round((ms / 1000 + one.off) * RATE)), due = ms - one.careful >= 48
      if (due) one.careful = ms
      const { count, at } = told.findLast(word => word.when <= ms)!, company: SongCompany = { piece: 'a', leads: one === lead, section: { count, at } }
      one.sound = one.engine.update({ quick: quickAt(samples, end), careful: due ? carefulAt(samples, end) : null, sampleRate: RATE, nowMs: ms, position: ms / 1000, piece: 'a', company })
      one.color.update(one.sound, 1000 / one.fps)
      if (one.sound.events.includes('section')) one.moved.push(ms)
      if (one.engine.moves !== null) { assert.equal(one, lead, 'only one says when'); told.push({ count: told.length, at: Math.round(one.engine.moves), when: ms + 40 }) }
    }
    if (ms % 1000 !== 700 || ms < 20_000) continue
    gaps.mix = Math.max(gaps.mix, colorGap(lead.color.mix, friend.color.mix))
    if (ms > (LATE + 3) * 1000) gaps.mix = Math.max(gaps.mix, colorGap(lead.color.mix, late.color.mix))
    const turns = (one: Ear) => (Math.round(one.sound.beatCount + one.sound.beatPhase - 0.4) % 32 + 32) % 32
    // While all three can tell the beat, since a while.
    if (ms > 22_000 && ms < 34_000) assert.equal(turns(lead), turns(friend), 'beats at ' + ms)
  }
  assert.ok(told.length > 3 && lead.moved.length === told.length - 1, 'parts: ' + told.length)
  assert.deepEqual([friend.moved.length, friend.sound.section, late.sound.section], [lead.moved.length, lead.sound.section, lead.sound.section])
  lead.moved.forEach((ms, i) => { assert.ok(Math.abs(ms - told[i + 1]!.at) < 40 && Math.abs(friend.moved[i]! - ms) <= 45, 'part ' + i + ' at ' + ms + ' and ' + friend.moved[i]); assert.ok(Math.abs((ms / 500 + 0.5) % 1 - 0.5) < 0.16 || ms < 20_000 || Math.floor(ms / 1000 / PARTS) % 3 === 0, 'on a beat: ' + ms) })
  // Somebody who comes late sees no change as they come: the world is as it stands.
  assert.ok(late.moved.every(ms => ms > (LATE + 1) * 1000) && late.moved.length < lead.moved.length)
  assert.ok(gaps.mix < 0.16, 'the chord in the water: ' + gaps.mix)
  for (let i = 0; i < 3; i++) assert.ok(colorGap(lead.color.look.colors[i]!, friend.color.look.colors[i]!) < 0.05, 'the song\'s own colours')
  assert.ok(Math.abs(lead.color.look.sure - late.color.look.sure) < 0.12, 'as sure of them after three quarters of a minute')
})

/** A world of one page with its rare events, without a scene. */
function sea(page: Page, lots: () => number, rarity: 'sometimes' | 'never' = 'sometimes', soft = false) {
  const wonders = new SeaWonders(lots), eyes: [number, number, number] = [0, 1.6, 0]
  let draw: (frame: EffectFrame) => void = () => {}
  const rack = { mount: (_: unknown, each: typeof draw) => { draw = each; return () => { draw = () => {} } } } as unknown as EffectRack
  wonders.mount(rack, () => eyes); page.together.shares('abyssal', wonders.director)
  const settings = { rare: rarity, soft, creatures: 1 }
  return { wonders, eyes, mount: () => wonders.mount(rack, () => eyes), frame: (sound: Resonance) => draw({ values: { heard: 1, pulse: 0 }, sound, heard: sound, profile: { reacting: true, reduced: false, strength: 1, bass: 1, settings }, deltaMs: 100, fired: null } as unknown as EffectFrame) }
}
test('one Leviathan: it begins for everybody in the world at once, goes the same way, and is found by whoever comes in the middle', async t => {
  const r = room(), kate = r.enter('Kate'), silas = r.enter('Silas'), robin = r.enter('Robin'), ann = r.enter('Ann', { world: 'faerie' }); t.after(() => r.close())
  void kate.player.playAll([track(1)]); await r.run(1); kate.together.press(); await r.run(0.5); for (const page of [silas, robin, ann]) page.together.press(); await r.run(2)
  // Nobody but Kate draws lots: his would all have won.
  const hers = sea(kate, () => 0.3), his = sea(silas, () => 0), quiet = sea(robin, () => 0, 'never'); hers.eyes[0] = 4; his.eyes[2] = -6
  const drop: Resonance = { ...SILENCE, active: 1, calm: 0, build: 0, events: ['crescendo'] }, on: Resonance = { ...drop, events: [] }, all = [hers, his, quiet]
  await r.run(70, ms => { if (ms % 100 < 20) for (const one of all) one.frame(on) })
  let began = 0
  for (let i = 0; i < 12 && !began; i++) { for (const one of all) one.frame(drop); await r.run(1, ms => { if (ms % 100 < 20) for (const one of all) one.frame(on) }); if (hers.wonders.on) began = r.now; else for (let s = 0; s < 61; s++) for (let f = 0; f < 10; f++) for (const one of all) one.frame(on) }
  assert.ok(began, 'one of her lots wins')
  assert.deepEqual([hers.wonders.on, his.wonders.on], [LEVIATHAN.id, LEVIATHAN.id])
  await r.run(18, ms => { if (ms % 100 < 20) for (const one of all) one.frame(on) })
  const [a, b] = [hers, his].map(one => one.wonders.director.running!) as [NonNullable<typeof hers.wonders.director.running>, NonNullable<typeof hers.wonders.director.running>]
  assert.ok(Math.abs(a.age - b.age) < 0.25 && a.seed === b.seed, a.age + ' ' + b.age); assert.deepEqual(a.place, [4, 1.6, 0])
  for (const [i, back] of hers.wonders.back.entries()) for (let c = 0; c < 3; c++) assert.ok(Math.abs(back.at[c]! - his.wonders.back[i]!.at[c]!) < 1.6, 'the same whale in the same water')
  assert.equal(quiet.wonders.now.whale, 0, 'whoever chose never is shown none')
  // He goes away and comes back into the middle of it; Ann comes over from the glen.
  his.wonders.leave(); silas.world = null; await r.run(3, ms => { if (ms % 100 < 20) hers.frame(on) }); silas.world = 'abyssal'; ann.world = 'abyssal'; const hersToo = sea(ann, () => 0), calls: boolean[] = []; hersToo.wonders.onVoice = (_, going) => calls.push(going); his.mount(); await r.run(0.4, ms => { if (ms % 100 < 20) hers.frame(on) })
  await r.run(3, ms => { if (ms % 100 < 20) for (const one of [hers, his, hersToo]) one.frame(on) })
  for (const one of [his, hersToo]) { const { running } = one.wonders.director; assert.equal(running?.id, LEVIATHAN.id); assert.ok(Math.abs(running!.age - hers.wonders.director.running!.age) < 0.3, running!.age + ' and hers ' + hers.wonders.director.running!.age); assert.ok(one.wonders.now.whale > 0.5) }
  assert.deepEqual(calls, [], 'its first call is long over')
  // The conch goes to whoever draws the lots.
  const heard = kate.heard.length; his.wonders.invite(); await r.run(0.5); assert.ok(kate.heard.slice(heard).some(event => event.type === 'song-call'))
  // The speed test (worldSpeedTest.ts) tries an event out here, and nobody else is shown it.
  const speed = sea(kate, () => 0); speed.wonders.director.calendar.testing = true; const sent = silas.heard.length
  assert.equal(speed.wonders.director.start(LEVIATHAN.id, true)?.id, LEVIATHAN.id); await r.run(0.5); assert.equal(silas.heard.slice(sent).some(event => event.type === 'song-state'), false)
  speed.wonders.director.leave(); kate.together.shares('abyssal', hers.wonders.director)
  // It is over at the same time for all; and with nobody else, everything is as it was.
  kate.together.press(); await r.run(1); assert.equal(his.wonders.director.company!.on, false); assert.equal(hers.wonders.on, LEVIATHAN.id, 'it goes to its end')
})

test('the altar calls for everybody in the glen; into the middle of the dance and of the nine', async t => {
  const r = room(), kate = r.enter('Kate', { world: 'faerie' }), silas = r.enter('Silas', { world: 'faerie' }); t.after(() => r.close())
  void kate.player.playAll([track(1)]); await r.run(1); kate.together.press(); await r.run(0.5); silas.together.press(); await r.run(1)
  const glen = (page: Page) => {
    const wonders = new GlenWonders(() => 0.99); let draw: (frame: EffectFrame) => void = () => {}
    const mount = () => wonders.mount({ mount: (_: unknown, each: typeof draw) => { draw = each; return () => {} } } as unknown as EffectRack)
    mount(); page.together.shares('faerie', wonders.director)
    return { wonders, mount, frame: () => draw({ values: {}, sound: { ...SILENCE, active: 1, beatSure: 1, bpm: 120 }, heard: { ...SILENCE, active: 1 }, profile: { reacting: true, strength: 1, bass: 1, settings: { rare: 'sometimes', soft: false, creatures: 1 } }, deltaMs: 100 } as unknown as EffectFrame) }
  }
  const hers = glen(kate), his = glen(silas), both = (seconds: number) => r.run(seconds, ms => { if (ms % 100 < 20) { hers.frame(); his.frame() } })
  await both(1); assert.equal(his.wonders.call(), true); assert.equal(his.wonders.on, null, 'not before the others'); await both(1)
  assert.deepEqual([hers.wonders.on, his.wonders.on], [FAIRY_GATHERING.id, FAIRY_GATHERING.id], 'no lot, but asked for')
  await both(24); his.wonders.leave(); his.mount(); await both(2)
  assert.ok(Math.abs(hers.wonders.now.gather.turn - his.wonders.now.gather.turn) < 0.1, hers.wonders.now.gather.turn + ' ' + his.wonders.now.gather.turn); assert.ok(his.wonders.now.gather.come > 0.8)
  // The nine have run as far for somebody who comes late.
  const club = (age: number) => { const wonders = new ClubWonders(); let draw: (frame: EffectFrame) => void = () => {}, told = false; wonders.director.company = { on: true, keeps: false, now: () => told ? null : (told = true, { key: 'a', id: NINE_LIVES.id, seed: 0.5, age, place: [0, 1.6, -6] }), begin() {}, call() {} }
    wonders.mount({ mount: (_: unknown, each: typeof draw) => { draw = each; return () => {} } } as unknown as EffectRack, () => [0, 1.6, -6])
    let beats = age * 2
    return (seconds: number) => { for (let i = 0; i < seconds * 20; i++) draw({ values: {}, sound: { ...SILENCE, active: 1, beatSure: 1, bpm: 120, beatCount: beats += 0.1 }, heard: SILENCE, profile: { reacting: true, strength: 1, settings: { rare: 'often', soft: false, creatures: 1 } }, deltaMs: 50 } as unknown as EffectFrame); return wonders.now.hops } }
  const early = club(0)(10), late = club(8)(2); assert.ok(Math.abs(early - late) < 0.6, early + ' ' + late)
})
