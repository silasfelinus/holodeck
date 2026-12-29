import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import test from 'node:test'
import { placeGroups, placePicture, MUSIC_WORLDS } from '../apps/client/src/placesList.ts'
import { placesAt, placesLayout, placesPages, placesSpots } from '../apps/client/src/placesTablet.ts'

test('all real tablet Places and previews have art, with clickable destinations unique', () => {
  const places = placeGroups().flatMap(group => group.places)
  assert.equal(new Set(places.map(place => place.id)).size, places.length)
  for (const place of places) {
    const art = placePicture(place)
    assert(art, place.id)
    if (art.startsWith('/place-art/')) assert(existsSync('apps/client/public' + art), art)
  }
  assert(MUSIC_WORLDS.some(place => place.id === 'sunset'))
  const page = placesPages(placeGroups()).find(current => current.places.some(place => place.id === 'sunset'))!
  const tile = placesLayout(page.places).find(({ place }) => place.id === 'sunset')!.rect
  assert.deepEqual(placesAt(page, tile.x + 1, tile.y + 1), {go:'sunset'})
})

test('unreleased preview artwork does not create a fake teleport or leak the admin row to visitors', () => {
  for (const admin of [false, true]) {
    const pages = placesPages(placeGroups(admin))
    const page = pages.find(p => p.title === 'Coming to Holodeck')!
    assert.deepEqual(page.places.map(p => p.id), admin ? ['bog-witch','critical-garden'] : ['bog-witch'])
    for (const { place, rect } of placesLayout(page.places)) {
      assert(place.preview)
      assert.equal(placesAt(page, rect.x + 10, rect.y + 10), null)
      assert(!placesSpots(page).some(spot => spot.key === place.id))
    }
  }
})
