import assert from 'node:assert/strict'
import test from 'node:test'
import { placeGroups } from '../apps/client/src/placesList.ts'
import { inPlacesCatalog, placesAt, placesCatalog, placesSpots } from '../apps/client/src/placesTablet.ts'

test('continuous catalog reaches every section while requesting pictures only for intersecting cards', () => {
  const groups = placeGroups()
  const found = new Set<string>()
  const end = placesCatalog(groups, Infinity).catalog!.max
  assert(end > 300)
  for (let offset = 0; offset <= end + 72; offset += 72) {
    const page = placesCatalog(groups, offset)
    assert(page.places.length <= 16)
    for (const p of page.places) found.add(p.id)
    for (const spot of placesSpots(page).filter(spot => spot.key !== 'back' && spot.key !== 'next')) {
      const x = spot.x + 1, y = spot.y + spot.height / 2
      assert(inPlacesCatalog({ x, y }))
      assert.deepEqual(placesAt(page, x, y), { go: spot.key })
    }
  }
  assert.deepEqual(found, new Set(groups.flatMap(group => group.places.map(place => place.id))))
  assert.equal(placesCatalog(groups, -10).catalog!.offset, 0)
  assert.equal(placesCatalog(groups, end + 100).catalog!.offset, end)
})

test('clipped rows cannot launch outside their viewing area; preview gates remain enforced', () => {
  const page = placesCatalog(placeGroups(), 55), first = page.catalog!.tiles[0].rect
  assert(!inPlacesCatalog({ x: first.x + 2, y: first.y + 2 }))
  assert.equal(placesAt(page, first.x + 2, first.y + 2), null)
  for (const admin of [true, false]) {
    const groups = placeGroups(admin), max = placesCatalog(groups, 0).catalog!.max
    const last = Array.from({ length: Math.ceil(max / 32) + 1 }, (_, i) => placesCatalog(groups, i * 32)).find(page => page.places.some(place => place.id === 'bog-witch'))!
    assert.equal(last.places.some(place => place.id === 'critical-garden'), admin)
    assert(last.places.some(place => place.id === 'bog-witch'))
    for (const { place, rect } of last.catalog!.tiles.filter(tile => tile.place.preview)) {
      assert.equal(placesAt(last, rect.x + 2, rect.y + 2), null)
      assert(!placesSpots(last).some(spot => spot.key === place.id))
    }
  }
})
