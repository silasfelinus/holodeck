import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ComicPages, pagesAround } from '../apps/client/src/comicPages.ts'
import type { ComicPicture } from '../apps/client/src/comicPages.ts'

test('the pages either side are wanted first, then further on and back, and the next issue follows the last page', () => {
  const pages = [...'abcdefghi']
  assert.deepEqual(pagesAround(pages, 3), ['d', 'e', 'c', 'f', 'g', 'h', 'b', 'i'])
  assert.deepEqual(pagesAround(pages, 0), ['a', 'b', 'c', 'd', 'e', 'f'])
  assert.deepEqual(pagesAround(pages, 8), ['i', 'h', 'g'])
  assert.deepEqual(pagesAround(pages, 8, 'next'), ['i', 'next', 'h', 'g'])
  assert.deepEqual(pagesAround(pages, 6, 'next'), ['g', 'h', 'f', 'i', 'next', 'e'])
})

const settle = (ms = 5) => new Promise(done => setTimeout(done, ms))
function shelf(broken = new Set<string>(), refused = new Set<string>()) {
  const asked: string[] = [], closed: string[] = [], arrived: string[] = [], late: [string, boolean][] = []
  let running = 0, most = 0, gated = false
  const gates = new Map<string, () => void>()
  const pages = new ComicPages(async (_library, id, signal) => {
    asked.push(id); most = Math.max(most, ++running)
    try {
      if (gated) await new Promise<void>((done, stop) => { gates.set(id, done); signal.addEventListener('abort', () => stop(Error('stopped'))) })
      else await Promise.resolve()
      if (broken.has(id) || refused.has(id)) throw Object.assign(Error('broken'), { refused: refused.has(id) })
      return new Blob([id])
    } finally { running-- }
  }, async (id, blob) => ({ id, source: { close: () => closed.push(id) }, width: 10, height: 20, blob } as unknown as ComicPicture),
  picture => arrived.push(picture.id), (id, no) => late.push([id, no]))
  return { pages, asked, closed, arrived, late, gates, gate: (on: boolean) => { gated = on }, most: () => most }
}

test('a few pages load at once, the nearest are ready as pictures, and a turn finds the next one there both ways', async () => {
  const { pages, asked, closed, most } = shelf(), all = [...'abcdefghij']
  pages.want('comics', pagesAround(all, 0)); await settle()
  assert.deepEqual(asked, [...'abcdef'])
  assert.equal(most(), 3)
  assert.ok(pages.get('a') && pages.get('b') && pages.get('d') && !pages.get('e'), 'further ones wait as files')
  for (let at = 1; at < 5; at++) {
    pages.want('comics', pagesAround(all, at))
    assert.ok(pages.get(all[at]) && pages.get(all[at - 1]), 'page ' + at + ' is there at once, and so is the way back')
    await settle()
    assert.ok(pages.get(all[at + 1]))
  }
  assert.equal(new Set(asked).size, asked.length, 'nothing near is fetched twice')
  assert.ok(closed.includes('a') && !closed.includes('e'))
  // The next issue opens in the same moment: nothing it needs is dropped.
  pages.leave(); pages.want('comics', ['f', 'z']); await settle()
  assert.ok(pages.get('f') && pages.get('z') && !pages.get('d'))
  pages.leave(); await settle()
  assert.equal(pages.get('f'), undefined)
})

test('the page being read never waits for those ahead of it, and pages no longer near are let go', async () => {
  const { pages, asked, gates, gate } = shelf()
  gate(true)
  pages.want('comics', ['a', 'b', 'c', 'd'])
  assert.deepEqual(asked, ['a', 'b', 'c'])
  pages.want('comics', ['z', 'a', 'b', 'c'])
  assert.deepEqual(asked, ['a', 'b', 'c', 'z'])
  pages.want('comics', ['z', 'y']); await settle()
  assert.deepEqual(asked, ['a', 'b', 'c', 'z', 'y'])
  gates.get('z')!(); await settle()
  assert.ok(pages.get('z'))
  pages.clear()
})

test('a late page is asked for again until it comes, and only the one being read is reported', async () => {
  const broken = new Set(['a', 'b']), { pages, asked, late, arrived } = shelf(broken)
  pages.want('comics', ['a', 'b', 'c'])
  await settle(1900)
  assert.deepEqual(late, [['a', false]], 'said once, and not a refusal')
  assert.deepEqual(arrived, ['c'])
  broken.clear(); await settle(2200)
  assert.deepEqual(arrived.sort(), ['a', 'b', 'c'])
  assert.ok(asked.filter(id => id === 'a').length >= 4)
  pages.clear()
})

test('a refused page is told apart from a late one', async () => {
  const { pages, late } = shelf(new Set(), new Set(['a']))
  pages.want('comics', ['a']); await settle(1900)
  assert.deepEqual(late[0], ['a', true])
  pages.clear()
})
