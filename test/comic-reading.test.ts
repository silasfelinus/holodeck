import { test } from 'node:test'
import assert from 'node:assert/strict'
import { comicOrder, readComicName } from '../packages/media-catalog/gallery.ts'
import { comicTitle, RecentMedia, resumePage } from '../apps/client/src/mediaLibrary.ts'
import { COMIC, FOOT, FOOT_BUTTONS, GRAB, carriedPose, comicHold, comicPose, foldFor, footAction, goesOver, pageMetres, pagePixels, pageSide, PageStick, rolled, rollRadius, TURN, turnFold } from '../apps/client/src/comicLayout.ts'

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

test('a hand takes a page by its outer edge and the comic by its middle', () => {
  const both = { previous: true, next: true }
  assert.deepEqual([.05, .5, .95].map(u => comicHold(u, both)), ['previous', 'carry', 'next'])
  assert.equal(comicHold(.05, { previous: false, next: true }), 'carry', 'the first page has none before it')
  assert.equal(comicHold(.95, { previous: true, next: false }), 'carry', 'nor the last one after it')
})

test('a pulled page rolls over with the paper staying in the hand', () => {
  const width = 1.14, radius = rollRadius(width), held = 1.05
  for (const hand of [1, .8, .5, .2, 0]) {
    const fold = foldFor(held, hand, radius)
    assert.ok(Math.abs(rolled(held, fold, radius).across - hand) < 1e-3, 'at ' + hand)
    assert.ok(rolled(held, fold, radius).lift > 0)
  }
  assert.equal(foldFor(held, 1.2, radius), held, 'pushed outwards it stays flat')
  assert.deepEqual(rolled(.4, .6, radius), { across: .4, lift: 0, facing: 1 })
  // The sheet keeps its length: neighbouring points stay as far apart as they are on the paper.
  for (let at = .02; at <= width; at += .02) {
    const a = rolled(at - .02, .5, radius), b = rolled(at, .5, radius)
    assert.ok(Math.abs(Math.hypot(a.across - b.across, a.lift - b.lift) - .02) < 5e-4)
    assert.ok(b.lift <= 2 * radius + 1e-9 && b.lift < .3, 'it never swings into the face of the reader')
  }
})

test('a page goes over when pulled far enough or flicked, and otherwise falls back', () => {
  assert.equal(goesOver(GRAB.over + .05, 0), true)
  assert.equal(goesOver(.2, 0), false)
  assert.equal(goesOver(.15, 1.5), true, 'a flick')
  assert.equal(goesOver(.03, 3), false, 'a twitch')
  assert.equal(goesOver(.6, -1.5), false, 'thrown back')
})

test('a carried comic stays in the hand, faces the reader and never sinks into the floor', () => {
  const head = [0, 1.7, 0] as const
  let yaw = 0
  for (const hand of [[.2, 1.5, 1.75], [1.2, 1.6, 1.2], [1.8, 1.4, 0], [.3, 1.5, .9]] as const) {
    const pose = carriedPose(hand, [.2, -.1], head, 0, yaw)
    yaw = pose.yaw
    const [x, y, z] = pose.position
    assert.ok(Math.abs(Math.atan2(x, z) - yaw) < .05, 'faces the reader')
    assert.ok(Math.hypot(x + Math.cos(yaw) * .2 - hand[0], z - Math.sin(yaw) * .2 - hand[2]) < .02, 'the point stays in the hand')
    assert.ok(Math.abs(y - .1 - hand[1]) < 1e-9)
  }
  assert.ok(carriedPose([0, .1, 1.5], [0, 0], head, 0, 0).position[1] - COMIC.tall / 2 - COMIC.gap - COMIC.foot > 0)
  const close = carriedPose([0, 1.6, .1], [0, 0], head, 0, 0).position
  assert.ok(Math.hypot(close[0], close[2]) >= GRAB.near - 1e-9)
})

test('a page turned without a hand on it goes over by itself, in a moment', () => {
  const width = 1.2, folds = Array.from({ length: 41 }, (_, i) => turnFold(width, TURN.seconds * i / 40))
  assert.equal(folds[0], width, 'it starts flat')
  assert.ok(folds.every((fold, i) => !i || fold < folds[i - 1]), 'it only goes one way')
  assert.equal(folds[40], -width * TURN.past, 'it ends past the spine, where it has faded')
  assert.equal(turnFold(width, 9), folds[40]); assert.equal(turnFold(width, -1), width)
  assert.ok(folds[10] > width * .85, 'it is picked up slowly')
  assert.ok(TURN.seconds >= .4 && TURN.seconds <= .8, 'long enough to see, short enough to read on')
})

test('a file name says which series and which issue it is', () => {
  const says = (name: string) => { const { series } = readComicName(name); return [series, comicOrder({ name })] }
  assert.deepEqual(says('Kind Tales (2020) Issue 003 (digital).cbz'), ['Kind Tales', 3])
  assert.deepEqual(says('Kind.Tales.v2.012.cbr'), ['Kind Tales', 12])
  assert.deepEqual(says('Kind Tales Vol. 4.cbz'), ['Kind Tales', 4])
  assert.deepEqual(says('Robot Days.cbz'), ['Robot Days', undefined])
  assert.equal(comicOrder({ name: 'x 9.cbz', comic: { series: 'X', order: .5 } }), .5, 'Kapowarr knows better')
})
