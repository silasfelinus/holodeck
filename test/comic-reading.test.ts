import { test } from 'node:test'
import assert from 'node:assert/strict'
import { comicTitle, RecentMedia, resumePage } from '../apps/client/src/mediaLibrary.ts'
import { COMIC, FOOT, FOOT_BUTTONS, comicPose, footAction, pageMetres, pagePixels, pageSide, PageStick } from '../apps/client/src/comicLayout.ts'

test('comic file names become a series, an issue and a year', () => {
  for (const [file, title, detail] of [
    ['Kind Tales (2020) Volume 01 Issue 003 (digital) (Someone).cbz', 'Kind Tales #3', '2020'],
    ['Kind Tales 012 (2020) (Digital).cbr', 'Kind Tales #12', '2020'],
    ['Kind Tales #4.cbz', 'Kind Tales #4', ''],
    ['Kind_Tales_v02_(2019).cbz', 'Kind Tales · Volume 2', '2019'],
    ['Kind Tales 001 - The Long Way Home (2020).cbz', 'Kind Tales #1', 'The Long Way Home · 2020'],
    ['Area 51 003 (of 6) (Mar 2021).cbz', 'Area 51 #3', '2021'],
    ['Blackbird.cbz', 'Blackbird', ''],
    ['Summer 1999.cbz', 'Summer 1999', ''],
    ['(2020).cbz', '(2020)', '2020'],
  ] as const) assert.deepEqual(comicTitle(file), { title, detail }, file)
})

test('a comic opens where it was left, and from the start once it was finished', () => {
  const kept = new Map<string, string>()
  const recent = new RecentMedia({ getItem: key => kept.get(key) ?? null, setItem: (key, value) => { kept.set(key, value) }, removeItem: key => { kept.delete(key) } }, '1')
  const library = 'comics', item = 'a'.repeat(64)
  recent.touch({ libraryId: library, itemId: item, kind: 'comic', name: 'One.cbz' })
  assert.equal(resumePage(recent.get(library, item)), 0)
  recent.progress(library, item, 7, 23)
  assert.equal(resumePage(recent.get(library, item)), 7)
  recent.progress(library, item, 23, 23)
  assert.equal(resumePage(recent.get(library, item)), 0)
})

test('a page stands upright ahead of the reader at a readable size, clear of the floor', () => {
  const tall = pageMetres(1988, 3056), spread = pageMetres(3976, 3056)
  assert.ok(Math.abs(tall.height - COMIC.tall) < 1e-9)
  assert.ok(spread.width <= COMIC.wide + 1e-9 && spread.width > tall.width)
  assert.deepEqual(pagePixels(1560, 2400), { width: 1331, height: 2048 })
  assert.deepEqual(pagePixels(600, 900), { width: 600, height: 900 })
  const standing = comicPose([1, 1.7, 2], [0, 5], 0), seated = comicPose([0, 1.1, 0], [1, 0], 0)
  assert.deepEqual(standing.position.map(n => +n.toFixed(2)), [1, 1.6, 3.75])
  assert.ok(seated.position[1] - COMIC.tall / 2 - COMIC.gap - COMIC.foot > 0)
  assert.equal(seated.yaw, Math.PI / 2)
})

test('pages turn by side, by the bar under them, and once for each push of the stick', () => {
  assert.deepEqual([pageSide(.1), pageSide(.9)], ['previous', 'next'])
  for (const action of ['previous', 'next', 'close'] as const) assert.equal(footAction((FOOT_BUTTONS[action].x + 5) / FOOT.width), action)
  assert.equal(footAction(.55), undefined)
  const stick = new PageStick()
  assert.deepEqual([.2, .8, 1, .5, .1, -.9, -.9, 0, .75].map(x => stick.turn(x)), [0, 1, 0, 0, 0, -1, 0, 0, 1])
})
