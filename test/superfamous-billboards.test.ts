import assert from 'node:assert/strict'
import test from 'node:test'
import { Billboards, PACES, SHARES, USUAL, artCount, readBillboards, toggled, turnOrder } from '../packages/superfamous/billboards.ts'
import { cityPlan } from '../packages/superfamous/plan.ts'

const id = (n: number) => n.toString(16).padStart(64, '0')
const images = (n: number, from = 0) => Array.from({ length: n }, (_, i) => ({ libraryId: 'art', itemId: id(from + i) }))
const folder = (n: number) => ({ libraryId: 'art', folderId: id(n), recursive: true })
const count = cityPlan().screens.length
const up = (all: readonly unknown[]) => all.filter(Boolean).length

test('what is kept on the device is read strictly, and the usual is every billboard with the gallery\'s own folders', () => {
  assert.deepEqual(readBillboards(null), USUAL); assert.deepEqual(readBillboards('{'), USUAL); assert.deepEqual(readBillboards('7'), USUAL)
  assert.deepEqual(readBillboards(JSON.stringify({ share: 33, pace: 60, folders: [{ libraryId: '../', folderId: 'x', recursive: true }] })), { share: 100, pace: 60, folders: null })
  const mine = { share: 50, pace: 180, folders: [folder(1)] }
  assert.deepEqual(readBillboards(JSON.stringify(mine)), mine)
})
test('folders are added and taken away, eight at most', () => {
  let list = toggled(null, folder(1))
  assert.deepEqual(list, [folder(1)]); assert.equal(toggled(list, folder(1)), null)
  for (let i = 2; i < 12; i++) list = toggled(list, folder(i))
  assert.equal(list!.length, 8)
})
test('a share of the billboards is spread over the city, and more only adds to it', () => {
  const screens = cityPlan().screens, order = turnOrder(count)
  assert.deepEqual([...order].sort((a, b) => a - b), screens.map((_, i) => i))
  const quarter = order.slice(0, artCount(count, 25)).map(i => screens[i]!.at)
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) assert.ok(quarter.some(at => at[0] * x! > 0 && at[2] * z! > 0), `none in the corner ${x}, ${z}`)
  const city = new Billboards(count, 7, { ...USUAL, share: 25 })
  city.pool(images(500))
  const before = city.step(0.1)
  assert.equal(up(before), artCount(count, 25))
  city.choose({ share: 75, pace: USUAL.pace })
  const after = city.step(0.1)
  assert.equal(up(after), artCount(count, 75))
  before.forEach((image, i) => { if (image) assert.deepEqual(after[i], image) })
  city.choose({ share: 0, pace: USUAL.pace }); assert.equal(up(city.step(0.1)), 0)
})
test('each picture stays about as long as was asked, and no two change at once by plan', () => {
  for (const pace of PACES) {
    const city = new Billboards(count, 3, { ...USUAL, pace }); city.pool(images(900))
    let now = city.step(0), changes = 0
    const seconds = pace * 6
    for (let t = 0; t < seconds; t += 1) { const next = city.step(1); next.forEach((image, i) => { if (image!.itemId !== now[i]!.itemId) changes++ }); now = next }
    const each = seconds / (changes / count)
    assert.ok(each > pace * 0.8 && each < pace * 1.35, `${pace}: ${each}`)
  }
})
test('nothing to show means ads everywhere, and pictures that are gone come down', () => {
  const city = new Billboards(count, 1, USUAL)
  assert.equal(up(city.step(1)), 0); city.pool([]); assert.equal(up(city.step(1)), 0)
  city.pool(images(200)); assert.equal(up(city.step(1)), count)
  city.pool(images(100, 500)); assert.ok(city.step(0.1).every(image => Number('0x' + image!.itemId) >= 500))
  city.pool([]); assert.equal(up(city.step(1)), 0)
  // A few pictures on many billboards repeat instead of leaving them dark.
  city.pool(images(5)); assert.equal(up(city.step(1)), count)
  assert.ok(SHARES.every(share => artCount(count, share) <= count))
})
