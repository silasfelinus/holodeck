import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LibrarySurface } from '../apps/client/src/librarySurface.ts'
import { LIBRARY_BOOK, libraryBookAt, LIBRARY_MODEL, LIBRARY_STYLE, LIBRARY_VIEW, libraryBar, libraryBarAt, libraryModelAt, onRemoveCorner } from '../apps/client/src/libraryTabletLayout.ts'
import type { TileSource } from '../apps/client/src/mediaBrowser.ts'

const source = (key: string, total: number, extra: Partial<TileSource> = {}): TileSource => ({ key, total, shape: 'poster', layout: 'grid', letters: [], at: () => undefined, want: () => {}, ...extra })
const surface = (total = 1000, extra: Partial<TileSource> = {}) => { const s = new LibrarySurface(LIBRARY_VIEW, LIBRARY_STYLE); s.sync(source('films', total, extra)); return s }
const centre = (s: LibrarySurface, index: number) => { const r = s.rect(index); return [r.x + r.width / 2, r.y + r.height / 2] as const }

test('the tablet shows large pictures, only the ones in view, and asks for a little further', () => {
  const wanted: number[][] = []
  const s = surface(13_000, { want: (first, last) => { wanted.push([first, last]) } })
  const { first, last } = s.near()
  assert.equal(first, 0)
  assert.ok(last < 12, 'a dozen tiles for thirteen thousand films')
  assert.ok(wanted.at(-1)![1] > last)
  const tile = s.rect(0)
  assert.ok(tile.width * tile.height * 4 > LIBRARY_VIEW.width * LIBRARY_VIEW.height * .4, 'four posters take a good part of the page')
  for (let index = first; index <= last; index++) { const r = s.rect(index); assert.ok(r.x >= 0 && r.x + r.width <= LIBRARY_VIEW.width - LIBRARY_STYLE.strip) }
})

test('a short shelf gets larger tiles, never taller than the page', () => {
  const two = surface(2, { shape: 'square' }), many = surface(200, { shape: 'square' })
  assert.ok(two.rect(0).width > many.rect(0).width * 1.2)
  assert.ok(two.grid.height <= LIBRARY_VIEW.height)
  assert.equal(two.strip, undefined, 'nothing to scroll, no strip')
})

test('a press opens the tile under it; a pull scrolls and opens nothing', () => {
  const s = surface()
  const [x, y] = centre(s, 1)
  s.press(x, y, 0)
  assert.equal(s.move(x + 6, y - 6, 20), false, 'a small wobble of the hand is still a press')
  assert.equal(s.release(100)?.tile, 1)
  assert.equal(s.scroll.at, 0)
  s.press(x, 400, 1000)
  for (let i = 1; i <= 10; i++) s.move(x, 400 - i * 20, 1000 + i * 14)
  const at = s.scroll.at
  assert.ok(at > 100 && at < 210, 'the pictures follow the hand: ' + at)
  assert.equal(s.release(1150), null)
  assert.equal(s.step(0.05), true, 'let go while moving, it glides on')
  assert.ok(s.scroll.at > at)
  // A press while it glides only stops it.
  s.press(x, 300, 1300)
  assert.equal(s.release(1350), null)
  assert.equal(s.step(0.05), false)
})

test('a hand that stops before letting go leaves the list where it is', () => {
  const s = surface()
  s.press(200, 400, 0)
  for (let i = 1; i <= 5; i++) s.move(200, 400 - i * 20, i * 14)
  s.release(600)
  assert.equal(s.step(0.05), false)
})

test('the strip jumps through a long list and names the letter', () => {
  const letters = [{ label: 'A', at: 0 }, { label: 'M', at: 500 }, { label: 'Z', at: 990 }]
  const s = surface(1000, { letters })
  const strip = s.strip!
  s.press(strip.x + 10, strip.y + strip.height * .6, 0)
  assert.ok(s.jumping)
  assert.ok(Math.abs(s.scroll.at / s.scroll.limit - .6) < .01)
  assert.equal(s.letter, 'M')
  s.move(strip.x + 10, strip.y + strip.height + 50, 20)
  assert.equal(s.scroll.at, s.scroll.limit)
  assert.equal(s.release(30), null)
  assert.deepEqual(s.letters(20).map(row => row.label), ['A', 'M', 'Z'])
})

test('going back up lands where you left, even while the list is still loading', () => {
  const s = surface()
  s.scroll.drag(5000)
  s.sync(source('film', 3))
  assert.equal(s.scroll.at, 0)
  s.sync(source('films', 24))
  assert.ok(s.scroll.at < 5000, 'a placeholder page is not that long')
  s.sync(source('films', 1000))
  assert.equal(s.scroll.at, 5000)
})

test('a thumbstick scrolls both ways, faster the further it is pushed, and rests in the middle', () => {
  const s = surface()
  assert.equal(s.stick(.1, .014), false)
  s.stick(.5, .014); const slow = s.scroll.at
  s.stick(1, .014)
  assert.ok(s.scroll.at - slow > slow * 2)
  s.stick(-1, 1)
  assert.equal(s.scroll.at, 0)
  assert.equal(surface(2).stick(1, .014), false, 'nothing to scroll leaves the stick to walking and teleport')
})

test('the bar over the pictures answers where it is drawn, with or without a way back to Holodeck', () => {
  for (const returning of [false, true]) for (const up of [false, true]) {
    const bar = libraryBar(returning, up)
    assert.equal(bar.some(row => row.action === 'back'), up)
    assert.equal(bar.some(row => row.action === 'return'), returning)
    assert.ok(bar.some(row => row.action === 'menu'))
    for (const { action, rect } of bar) {
      assert.equal(libraryBarAt(rect.x + rect.width / 2, rect.y + rect.height / 2, returning, up), action)
      assert.ok(rect.y + rect.height <= LIBRARY_VIEW.y)
    }
  }
  assert.equal(libraryBarAt(300, 30, false, true), null)
})

test('a chosen 3D model: a large picture, Place and Remove; the picture is not a button', () => {
  const { picture, place, remove } = LIBRARY_MODEL
  assert.equal(libraryModelAt(place.x + 5, place.y + 5), 'lib-model-place')
  assert.equal(libraryModelAt(remove.x + 5, remove.y + 5), 'lib-model-remove')
  assert.equal(libraryModelAt(picture.x + 10, picture.y + 10), null)
  // An animal's animations are switched on the foot of its picture, and only then.
  const { clip } = LIBRARY_MODEL
  assert.equal(libraryModelAt(clip.x + 5, clip.y + 5), null)
  assert.equal(libraryModelAt(clip.x + 5, clip.y + 5, true), 'lib-model-clip')
  assert.equal(libraryModelAt(remove.x + 5, remove.y + 5, true), 'lib-model-remove')
  assert.ok(picture.width >= 200 && picture.width === picture.height && picture.y >= LIBRARY_VIEW.y)
})

test('the open audiobook: large buttons that never overlap, and a line to scrub along', () => {
  const { buttons, line, picture, text } = LIBRARY_BOOK
  const rects = [...buttons.map(([, rect]) => rect), line, picture]
  for (const [i, a] of rects.entries()) {
    assert.ok(a.x >= 0 && a.x + a.width <= LIBRARY_VIEW.width && a.y >= LIBRARY_VIEW.y && a.y + a.height <= 512, 'on the page')
    for (const b of rects.slice(i + 1)) assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, 'apart')
  }
  assert.ok(text.x + text.width <= LIBRARY_VIEW.width)
  for (const [action, rect] of buttons) assert.equal(libraryBookAt(rect.x + rect.width / 2, rect.y + rect.height / 2), action)
  assert.equal(libraryBookAt(line.x + line.width / 4, line.y + 5), .25)
  assert.equal(libraryBookAt(picture.x + 9, picture.y + 9), null)
})

test('only the corner of a Recent tile takes it off the list', () => {
  const tile = { x: 10, y: 80, width: 200, height: 200 }
  assert.equal(onRemoveCorner(tile, 200, 90), true)
  assert.equal(onRemoveCorner(tile, 100, 180), false)
})

test('private model dance has a distinct optional tablet hit target', () => {
  const { dance, clip, place } = LIBRARY_MODEL
  assert.equal(libraryModelAt(dance.x + 5, dance.y + 5, true), null)
  assert.equal(libraryModelAt(dance.x + 5, dance.y + 5, true, true), 'lib-model-dance')
  assert.equal(libraryModelAt(clip.x + 5, clip.y + 5, true, true), 'lib-model-clip')
  assert.equal(libraryModelAt(place.x + 5, place.y + 5, true, true), 'lib-model-place')
})
