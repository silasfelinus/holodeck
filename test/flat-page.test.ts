import assert from 'node:assert/strict'
import test from 'node:test'
import { PLACES_BACK, PLACES_NEXT, placesAt, placesLayout, placesPages } from '../apps/client/src/placesTablet.ts'
import { HERE, ROOMS, matches, placeGroups } from '../apps/client/src/placesList.ts'
import { PLACES } from '../packages/superfamous/town.ts'

const listed = placeGroups().flatMap(group => group.places)

test('the Places list has every place in the city once, and the main ones first', () => {
  const ids = listed.map(place => place.id)
  assert.equal(new Set(ids).size, ids.length, 'nothing twice')
  for (const { id } of PLACES) assert.ok(ids.includes(id), id + ' is on the list')
  assert.deepEqual(ids.slice(0, 2), ['city', 'hall'])
  for (const id of [...ROOMS, ...Object.values(HERE)]) assert.ok(ids.includes(id), id)
})

test('Find a place looks at the name, the line and the street, every word of it', () => {
  const [group] = placeGroups(), place = group!.places.find(p => p.id === 'finders-keepers')!
  assert.ok(matches(place, group!.title, 'keepers HAY'))
  assert.ok(matches(place, group!.title, ''))
  assert.ok(!matches(place, group!.title, 'keepers spaceship'))
})

test('the Places tab reaches every place on the list, on the face, under the tabs and with nothing over another', () => {
  const pages = placesPages(placeGroups())
  assert.deepEqual(pages.flatMap(page => page.places.map(place => place.id)).sort(), listed.map(place => place.id).sort())
  for (const page of pages) {
    const placed = placesLayout(page.places)
    placed.forEach(({ place, rect: a }, i) => {
      assert.ok(a.x >= 32 && a.x + a.width <= 736.01 && a.y >= 149 && a.y + a.height < PLACES_BACK.y && a.height > 80, JSON.stringify(a))
      for (const { rect: b } of placed.slice(i + 1)) assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y)
      assert.deepEqual(placesAt(page, a.x + a.width / 2, a.y + a.height / 2), place.preview ? null : { go: place.id })
    })
    assert.deepEqual(placesAt(page, PLACES_NEXT.x + 5, PLACES_NEXT.y + 5), { turn: 1 })
    assert.deepEqual(placesAt(page, PLACES_BACK.x + 5, PLACES_BACK.y + 5), { turn: -1 })
    assert.equal(placesAt(page, 384, 480), null)
  }
})
