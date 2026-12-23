import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ComicPages, pagesAround } from '../apps/client/src/comicPages.ts'
import type { ComicPicture } from '../apps/client/src/comicPages.ts'

test('the pages either side are wanted, the one being read first, and the next issue at the end', () => {
  const pages = ['a', 'b', 'c', 'd', 'e']
  assert.deepEqual(pagesAround(pages, 2), ['c', 'd', 'b', 'e'])
  assert.deepEqual(pagesAround(pages, 0), ['a', 'b', 'c'])
  assert.deepEqual(pagesAround(pages, 4), ['e', 'd'])
  assert.deepEqual(pagesAround(pages, 4, 'next'), ['e', 'next', 'd'])
  assert.deepEqual(pagesAround(pages, 3, 'next'), ['d', 'e', 'c', 'next'])
})

const settle = () => new Promise(done => setTimeout(done, 5))
function shelf(broken = new Set<string>()) {
  const asked: string[] = [], closed: string[] = [], arrived: string[] = [], failed: string[] = []
  let running = 0, most = 0
  const gates = new Map<string, () => void>()
  let gated = false
  const pages = new ComicPages(async (_library, id, signal) => {
    asked.push(id); most = Math.max(most, ++running)
    try {
      if (gated) await new Promise<void>((done, stop) => { gates.set(id, done); signal.addEventListener('abort', () => stop(Error('stopped'))) })
      else await Promise.resolve()
      if (broken.has(id)) throw Error('broken')
      return { id, source: { close: () => closed.push(id) }, width: 10, height: 20 } as unknown as ComicPicture
    } finally { running-- }
  }, picture => arrived.push(picture.id), id => failed.push(id))
  return { pages, asked, closed, arrived, failed, gates, gate: (on: boolean) => { gated = on }, most: () => most }
}

test('pages load one at a time in order, stay while they are near and are let go after', async () => {
  const { pages, asked, closed, most } = shelf()
  pages.want('comics', ['a', 'b', 'c'])
  await settle()
  assert.deepEqual(asked, ['a', 'b', 'c'])
  assert.equal(most(), 1)
  pages.want('comics', ['b', 'c', 'a', 'd'])
  assert.ok(pages.get('b') && pages.get('a'), 'the page turned to is there at once, and so is the way back')
  await settle()
  assert.deepEqual(asked, ['a', 'b', 'c', 'd'])
  pages.want('comics', ['c', 'd', 'b', 'e'])
  await settle()
  assert.deepEqual(closed, ['a'])
  // The next issue opens in the same moment: nothing it needs is dropped.
  pages.leave(); pages.want('comics', ['e', 'f'])
  await settle()
  assert.ok(pages.get('e') && pages.get('f') && !pages.get('d'))
  pages.leave()
  await settle()
  assert.equal(pages.get('e'), undefined)
  assert.deepEqual([...closed].sort(), ['a', 'b', 'c', 'd', 'e', 'f'])
})

test('a page being read goes ahead of one loading for later', async () => {
  const { pages, asked, gates, gate } = shelf()
  gate(true)
  pages.want('comics', ['a', 'b'])
  gates.get('a')!()
  await settle()
  assert.deepEqual(asked, ['a', 'b'])
  pages.want('comics', ['z', 'b'])
  await settle()
  assert.deepEqual(asked, ['a', 'b', 'z'], 'the other one stops for it')
  gates.get('z')!()
  await settle()
  assert.deepEqual(asked, ['a', 'b', 'z', 'b'], 'and is taken up again after')
  pages.clear()
})

test('a page that will not load is tried again, and only the one being read is reported', async () => {
  const { pages, asked, failed, arrived } = shelf(new Set(['b']))
  pages.want('comics', ['a', 'b', 'c'])
  await new Promise(done => setTimeout(done, 2400))
  assert.equal(asked.filter(id => id === 'b').length, 3)
  assert.deepEqual(arrived, ['a', 'c'])
  assert.deepEqual(failed, [])
  pages.want('comics', ['b', 'c', 'a'])
  await new Promise(done => setTimeout(done, 1600))
  assert.deepEqual(failed, ['b'])
  pages.clear()
})
