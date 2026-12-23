import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BookPlayer, bookDetail, bookFault, hours } from '../apps/client/src/bookPlayer.ts'
import type { BookPlace } from '../packages/media-catalog/books.ts'

const id = (n: number) => String(n).repeat(64)
const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve() }
function deck(options: { place?: BookPlace; lengths?: boolean; stored?: string } = {}) {
  const clock = { now: 1_000_000 }, saves: { part: number; seconds: number; length?: number }[] = [], store = new Map(options.stored ? [['holodeck.books.speed.v1', options.stored]] : [])
  const server = { place: options.place, up: true, hold: undefined as Promise<void> | undefined }
  const lengths = [600, 700, 500]
  const audio = { item: '', at: 0, length: 0, running: false, rate: 1, opened: [] as [string, number][] }
  const player = new BookPlayer({ now: () => clock.now, placed() {}, store: { getItem: key => store.get(key) ?? null, setItem: (key, value) => { store.set(key, value) } },
    async get(path, body) {
      if (!server.up) throw Error('gone')
      if (path.endsWith('/place')) { const change = body as typeof saves[number]; await server.hold; saves.push(change); server.place = { ...change, fraction: .5, finished: false, at: clock.now }; return { place: server.place, synced: true } }
      return { item: { book: { title: 'The Long Walk', author: 'Ann Author', narrator: 'Nel Voice', part: 0, parts: 3, ...(options.lengths === false ? {} : { length: 1800 }) } }, sync: 'audiobookshelf', synced: true, place: server.place,
        parts: lengths.map((length, at) => ({ id: id(at + 1), ...(options.lengths === false ? {} : { length, start: [0, 600, 1300][at] }) })),
        chapters: [{ title: 'Out', part: 0, at: 0 }, { title: 'Far', part: 1, at: 50 }, { title: 'Home', part: 2, at: 100 }] }
    },
    panel: { async openFromBrowser(_library, _kind, item, _siblings, at) { Object.assign(audio, { item, at, length: lengths[Number(item[0]) - 1], running: false }); audio.opened.push([item[0]!, at]); return true },
      closePrivate() { audio.item = ''; audio.running = false }, privateNow: () => audio.item ? { kind: 'audio', library: 'audiobooks', item: audio.item, running: audio.running } : undefined,
      privatePosition: () => ({ seconds: audio.at, duration: audio.length }), seekPrivate(at) { audio.at = at }, setRate(rate) { audio.rate = rate }, activate(action) { audio.running = action === 'play' } } })
  /** Listen for a while, as the ticker on the page would see it. */
  const listen = async (seconds: number) => { for (let i = 0; i < seconds; i++) { clock.now += 1000; if (audio.running) audio.at++; player.tick(); await settle() } }
  return { player, audio, saves, server, clock, listen, open: () => player.open('audiobooks', id(9)) }
}

test('a book opens where it was left, plays on through its files, and saves as it goes', async () => {
  const { player, audio, saves, listen, open } = deck({ place: { part: 0, seconds: 580, fraction: .3, finished: false, at: 1 } })
  assert.equal(await open(), true)
  assert.deepEqual(audio.opened, [['1', 580]]); assert.equal(audio.running, true)
  await listen(14); assert.equal(saves.length, 0)
  await listen(2); assert.deepEqual(saves.map(row => row.part), [0])
  assert.equal(player.view()!.chapter, 'Out'); assert.equal(player.view()!.position, 596); assert.equal(player.view()!.duration, 1800)
  audio.at = 600
  assert.equal(player.ended(), true); await settle()
  assert.deepEqual(audio.opened.at(-1), ['2', 0]); assert.equal(audio.running, true)
  await listen(51); assert.equal(player.view()!.chapter, 'Far')
  await player.toggle(); await settle()
  assert.deepEqual(saves.at(-1), { part: 1, seconds: 51, length: 700 }, 'pausing saves at once')
  const count = saves.length
  await listen(60); assert.equal(saves.length, count, 'and a place that does not move is not sent again')
  await player.toggle(); await listen(3); player.close(); await settle()
  assert.equal(saves.at(-1)!.seconds, 54); assert.equal(audio.item, ''); assert.equal(player.view(), undefined)
})

test('listening on elsewhere moves the book when it is taken up again', async () => {
  const { player, audio, server, clock, listen, open } = deck()
  await open(); await listen(40); await player.toggle(); await settle()
  clock.now += 3_600_000; server.place = { part: 2, seconds: 30, fraction: .7, finished: false, at: clock.now }
  await player.toggle()
  assert.deepEqual(audio.opened.at(-1), ['3', 30]); assert.equal(audio.running, true)
  assert.match(player.view()!.note, /last listened/)
  // Without an answer it goes on from where it is.
  await player.toggle(); clock.now += 60_000; server.up = false
  await player.toggle(); assert.equal(audio.running, true); assert.equal(audio.at, 30)
})

test('skips and scrubbing run over the whole book, and chapters step like a player', async () => {
  const { player, audio, listen, open } = deck()
  await open(); await listen(1)
  audio.at = 590; player.tick(); await player.skip(30)
  assert.deepEqual([audio.item[0], audio.at], ['2', 20])
  player.tick(); await player.skip(-30); assert.deepEqual([audio.item[0], audio.at], ['1', 590])
  await player.seekFraction(.75); assert.deepEqual([audio.item[0], audio.at], ['3', 50])
  player.tick(); await player.stepChapter(1); assert.deepEqual([audio.item[0], audio.at], ['3', 100])
  await player.stepChapter(1); assert.equal(audio.at, 100, 'there is none after the last')
  audio.at = 140; player.tick(); await player.stepChapter(-1); assert.equal(audio.at, 100, 'first to the start of this one')
  await player.stepChapter(-1); assert.deepEqual([audio.item[0], audio.at], ['2', 50])
  await player.skip(-9999); assert.deepEqual([audio.item[0], audio.at], ['1', 0])
})

test('without the lengths of the files it still skips from one to the next', async () => {
  const { player, audio, listen, open } = deck({ lengths: false })
  await open(); await listen(1); audio.at = 590; player.tick()
  await player.skip(30); assert.deepEqual([audio.item[0], audio.at], ['2', 0])
  player.tick(); await player.seekFraction(.5); assert.equal(audio.at, 350)
})

test('a finished book starts over, and says so on its tile', async () => {
  const { player, audio, saves, listen, open } = deck({ place: { part: 2, seconds: 499, fraction: 1, finished: true, at: 1 } })
  await open(); assert.deepEqual(audio.opened, [['1', 0]])
  await player.openChapter(2); await listen(1); audio.at = 500; audio.running = false
  assert.equal(player.ended(), false); await settle()
  assert.deepEqual(saves.at(-1), { part: 2, seconds: 500, length: 500 })
  await player.toggle(); assert.deepEqual([audio.item[0], audio.at, audio.running], ['1', 0, true])
  const about = { title: 'x', author: 'Ann Author', length: 7200, part: 0, parts: 1 }
  assert.equal(bookDetail(about), 'Ann Author · 2 h')
  assert.equal(bookDetail(about, { part: 0, seconds: 0, fraction: .25, finished: false, at: 1 }), 'Ann Author · 1 h 30 min left')
  assert.equal(bookDetail(about, { part: 0, seconds: 0, fraction: 1, finished: true, at: 1 }), 'Ann Author · Finished')
  assert.equal(hours(2520), '42 min')
  assert.match(bookFault('x', { reason: 'missing' }), /not where/)
})

test('the last place is sent even when it is stopped while another is on its way', async () => {
  const { player, saves, server, listen, open } = deck()
  let release = () => {}
  await open(); server.hold = new Promise(done => { release = done })
  await listen(20); player.close(); assert.equal(saves.length, 0)
  release(); await settle(); await settle()
  assert.deepEqual(saves.map(row => row.seconds), [15, 20])
})

test('the reading speed is kept, and goes on with the next file', async () => {
  const { player, audio, open } = deck({ stored: '1.5' })
  await open(); assert.equal(audio.rate, 1.5); assert.equal(player.view()!.speed, '1.5×')
  player.nextSpeed(); assert.equal(audio.rate, 1.75)
  await player.openChapter(1); assert.equal(audio.rate, 1.75)
})
