import assert from 'node:assert/strict'
import test from 'node:test'
import { HERE, ROOMS, matches, placeGroups } from '../apps/client/src/placesList.ts'
import { PLACES } from '../packages/superfamous/town.ts'

const listed = placeGroups().flatMap(group => group.places)

test('the Places list has every place in the city once, and the rooms first', () => {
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
