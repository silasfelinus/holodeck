import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LibraryFeed } from '../apps/client/src/libraryFeed.ts'
import type { FeedPage } from '../apps/client/src/libraryFeed.ts'
import { gridFor, Scroll, tileAt, tilesNear, tileUnder } from '../apps/client/src/libraryGrid.ts'
import { categoriesOf } from '../apps/client/src/libraryCategories.ts'
import type { CategoryId } from '../packages/media-catalog/category.ts'

const settle = () => new Promise(resolve => setTimeout(resolve, 5))
const page = (offset: number, limit: number, total = 13_000, revision = 'a'): FeedPage<number> =>
  ({ revision, total, tiles: Array.from({ length: Math.max(0, Math.min(limit, total - offset)) }, (_, i) => offset + i) })

test('a long list knows its length at once and fetches only the stretch near the view', async () => {
  const asked: number[] = []
  let changes = 0
  const feed = new LibraryFeed<number>(async (offset, limit) => { asked.push(offset); return page(offset, limit) }, () => { changes++ })
  await feed.start()
  assert.equal(feed.state, 'ready'); assert.equal(feed.total, 13_000); assert.equal(feed.at(59), 59)
  assert.equal(feed.at(9_000), undefined, 'a placeholder until it is needed')
  feed.want(9_000, 9_100)
  await settle()
  assert.deepEqual(asked, [0, 9_000, 9_060])
  assert.equal(feed.at(9_100), 9_100)
  feed.want(9_010, 9_110)
  await settle()
  assert.equal(asked.length, 3, 'nothing is fetched twice')
  assert.ok(changes >= 3)
})

test('scrolling fast past thousands never asks for what went by', async () => {
  const asked: number[] = [], waiting: (() => void)[] = []
  const feed = new LibraryFeed<number>(async (offset, limit) => {
    asked.push(offset)
    if (offset) await new Promise<void>(resolve => waiting.push(resolve))
    return page(offset, limit)
  }, () => {})
  await feed.start()
  for (let at = 100; at < 12_000; at += 100) feed.want(at, at + 30)
  assert.equal(asked.length, 3)
  waiting.splice(0).forEach(go => go())
  await settle()
  assert.deepEqual(asked.slice(3), [11_900], 'only where the scroll came to rest')
})

test('a short answer leaves placeholders and the rest is asked for from there', async () => {
  const asked: number[] = []
  const feed = new LibraryFeed<number>(async (offset, limit) => { asked.push(offset); return offset ? page(offset, limit, 5) : page(0, 2, 5).tiles.length && { ...page(0, 2, 5) } }, () => {})
  await feed.start()
  assert.deepEqual([feed.at(1), feed.at(2)], [1, undefined])
  feed.want(0, 4)
  await settle()
  assert.deepEqual([asked, feed.at(4)], [[0, 2], 4])
})

test('a library re-read while scrolling starts its list again; failures keep what is there and retry', async () => {
  let revision = 'a', broken = false, now = 0, calls = 0
  const feed = new LibraryFeed<number>(async (offset, limit, held) => {
    calls++
    if (broken) throw Error('offline')
    if (held && held !== revision) throw Object.assign(Error('changed'), { changed: true })
    return page(offset, limit, revision === 'a' ? 500 : 480, revision)
  }, () => {}, () => now)
  await feed.start()
  revision = 'b'
  feed.want(300, 320)
  await settle()
  assert.equal(feed.total, 480); assert.equal(feed.at(310), 310)
  broken = true
  feed.want(120, 130)
  await settle()
  assert.equal(feed.state, 'ready'); assert.equal(feed.at(0), 0)
  const before = calls
  feed.want(120, 130)
  assert.equal(calls, before, 'a failed stretch waits before it is tried again')
  broken = false; now = 5_000
  feed.want(120, 130)
  await settle()
  assert.equal(feed.at(125), 125)
  const dead = new LibraryFeed<number>(async () => { throw Object.assign(Error('x'), { indexing: true }) }, () => {})
  await dead.start()
  assert.equal(dead.state, 'indexing')
})

test('the grid fills its width, finds the tile under a point and draws only what is near', () => {
  const grid = gridFor(4_000, 1_200, { aim: 210, shape: 'poster', caption: 48, gap: 16, pad: 16 })
  assert.equal(grid.columns, 5)
  assert.ok(Math.abs(grid.pad * 2 + grid.columns * grid.tile + 4 * grid.gap - 1_200) < 1e-6)
  for (const index of [0, 7, 3_999]) { const { x, y } = tileAt(grid, index); assert.equal(tileUnder(grid, x + 3, y + 3), index) }
  assert.equal(tileUnder(grid, grid.pad + grid.tile + 5, 50), -1, 'a gap')
  const { first, last } = tilesNear(grid, 20_000, 900, 1)
  assert.ok(last - first < 40 && tileAt(grid, first).y < 20_000 && tileAt(grid, last).y + grid.row > 20_900)
  assert.deepEqual(tilesNear(gridFor(0, 500, { aim: 100, shape: 'square', caption: 0, gap: 4, pad: 4 }), 0, 400), { first: 0, last: -1 })
})

test('scrolling glides after a flick, stops at both ends and can jump', () => {
  const scroll = new Scroll()
  scroll.fit(10_000, 1_000)
  scroll.drag(-50); assert.equal(scroll.at, 0)
  scroll.flick(3_000)
  for (let i = 0; i < 20; i++) scroll.step(1 / 72)
  const rolling = scroll.at
  assert.ok(rolling > 300)
  for (let i = 0; i < 600; i++) scroll.step(1 / 72)
  assert.ok(scroll.at > rolling && scroll.at < 1_200 && scroll.speed === 0)
  scroll.jump(99_999)
  for (let i = 0; i < 200; i++) scroll.step(1 / 72)
  assert.equal(scroll.at, 9_000)
  scroll.fit(2_000, 1_000); assert.equal(scroll.at, 1_000)
})

test('the front page has one stop per category, and Mature only with a mature library to show', () => {
  const library = (id: string, label: string, category: CategoryId) => ({ id, label, category })
  const shelves = categoriesOf([library('pictures', 'Photos', 'photos'), library('movies', 'Movies', 'movies'), library('artwork', 'Kind Robots art', 'photos'), library('tv', 'Television', 'tv')])
  assert.deepEqual(shelves.map(shelf => [shelf.label, shelf.libraries.length]), [['Movies', 1], ['Television', 1], ['Photos', 2]])
  assert.equal(categoriesOf([library('x', 'Vids', 'mature')])[0]!.id, 'mature')
})
