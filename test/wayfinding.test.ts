// Finding one's way in the music worlds (Conductor resonance-worlds t-029): the guide board, the maps,
// the Places page and the bar under a screen.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { WAY_WORLDS, onMap, otherWorlds, wayWorld } from '../packages/resonance/wayfinding.ts'
import { EFFECT_WORLDS, spotFor } from '../packages/resonance/index.ts'
import { POSTS, SEATS as SEA_SEATS, ground } from '../packages/abyssal/plan.ts'
import { POSTS as SCENERY, SEATS as DREAM_SEATS, deckAt } from '../packages/dream-theatre/plan.ts'
import { CAPS, SEATS as GLEN_SEATS, TREES, ground as glenFloor } from '../packages/faerie/plan.ts'
import { BLANKETS, BOARDS, CABANAS, ROCKS, SEATS as BEACH_SEATS, TELEVISIONS, WAGON, ground as sand } from '../packages/sunset/plan.ts'
import { ARCH, RULES } from '../packages/sunset/signs.ts'
import { PODIUMS } from '../packages/neon/plan.ts'
import { BOARD, BOARD_MAP, STRIP, boardAt, boardSpots, inside, mapAt, mapSpots, stripSpots } from '../apps/client/src/wayDraw.ts'
import { MUSIC_WORLDS, placeGroups, placePicture } from '../apps/client/src/placesList.ts'
import { PLACES_MAP, placesAt, placesPages, placesSpots, worldPage } from '../apps/client/src/placesTablet.ts'

const middle = (r: { x: number; y: number; width: number; height: number }) => [r.x + r.width / 2, r.y + r.height / 2] as const
const nowOf = (id: string, joined = false) => {
  const { effects } = wayWorld(id)!, { screens } = EFFECT_WORLDS.find(w => w.id === effects)!, spot = spotFor(screens!, effects, screens!.spots[0]!.id)
  return { screen: { at: [spot.at[0], spot.at[2]] as [number, number], on: false }, joined, playing: '', film: false }
}
const HALF = 1.1
/** What a board's legs may not stand in, on, or before: posts and seats, and the ground under it. */
const ROOMS = {
  abyssal: { ground, posts: POSTS.map(p => ({ at: p.at, r: p.radius })), seats: SEA_SEATS },
  faerie: { ground: glenFloor, posts: [...TREES.map(t => ({ at: [t.at[0], t.at[2]] as const, r: 0.85 * t.size })), ...CAPS.map(c => ({ at: [c.at[0], c.at[2]] as const, r: 0.5 }))], seats: GLEN_SEATS },
  neon: { ground: () => 0, posts: PODIUMS.map(p => ({ at: [p.at[0], p.at[2]] as const, r: p.radius })), seats: [] },
  'dream-theatre': { ground: deckAt, posts: SCENERY.filter(p => p.from < 2).map(p => ({ at: p.at, r: p.radius })), seats: DREAM_SEATS },
  sunset: { ground: sand, posts: [...ROCKS.map(r => ({ at: [r.at[0], r.at[2]] as const, r: Math.max(r.size[0], r.size[2]) })), ...TELEVISIONS.map(t => ({ at: [t.at[0], t.at[2]] as const, r: 0.5 * t.size })), ...CABANAS.map(c => ({ at: [c.at[0], c.at[2]] as const, r: 1.2 })), ...BOARDS.map(b => ({ at: [b.at[0], b.at[2]] as const, r: 0.4 })), ...BLANKETS.map(b => ({ at: [b.at[0], b.at[2]] as const, r: 1 })), ...[-1, 1].map(s => ({ at: [s * ARCH.half, ARCH.z] as const, r: 0.2 })), { at: [RULES.at[0], RULES.at[2]] as const, r: 0.8 }, { at: [WAGON.at[0], WAGON.at[2]] as const, r: 2.4 }], seats: BEACH_SEATS },
}

test('every music world is on the guide with all the others, and shares its place with the world whose effects it plays', () => {
  assert.deepEqual(WAY_WORLDS.map(w => w.effects), EFFECT_WORLDS.filter(w => w.screens).map(w => w.id), 'a new world comes with its own guide board')
  for (const world of WAY_WORLDS) assert.deepEqual(otherWorlds(world.id).map(w => w.id), WAY_WORLDS.map(w => w.id).filter(id => id !== world.id))
})

test('each guide board stands beside the way in: near, turned to whoever arrives, on its floor and in nobody\'s way', () => {
  for (const { id, arrival, board, player } of WAY_WORLDS) {
    const { ground, posts, seats } = ROOMS[id], [x, , z] = board.at, far = Math.hypot(x - arrival[0], z - arrival[2])
    assert.ok(far > 2.5 && far < 10.5, id + ' is ' + far.toFixed(1) + ' m away')
    const aside = Math.abs(Math.atan2(x - arrival[0], z - arrival[2])); assert.ok(aside > 0.2 && aside < 0.85, id + ' is to one side and still in view: ' + aside.toFixed(2))
    const read = Math.abs(Math.atan2(x - arrival[0], z - arrival[2]) - board.yaw); assert.ok(read < 0.3, id + ' faces them')
    const ends = [-HALF, 0, HALF].map(u => [x + Math.cos(board.yaw) * u, z - Math.sin(board.yaw) * u] as const)
    if (!board.hangs) for (const [ex, ez] of ends) {
      assert.ok(Math.abs(ground(ex, ez) - board.at[1]) < 0.35, id + ' stands level')
      for (const p of posts) assert.ok(Math.hypot(ex - p.at[0]!, ez - p.at[1]!) > p.r + 0.1, id + ' stands clear')
      for (const s of seats) assert.ok(Math.hypot(ex - s.at[0], ez - s.at[2]) > 0.6, id + ' is not on a seat')
    } else assert.ok(board.hangs.high - 0.75 * board.hangs.size > 2, id + ' hangs over their heads')
    // From where they arrive to the player, a visitor walks past it.
    const way = [player.feet[0] - arrival[0], player.feet[2] - arrival[2]] as const, long = Math.hypot(...way)
    if (!board.hangs) for (const [ex, ez] of ends) { const t = Math.max(0, Math.min(1, ((ex - arrival[0]) * way[0] + (ez - arrival[2]) * way[1]) / long / long)); assert.ok(Math.hypot(arrival[0] + way[0] * t - ex, arrival[2] + way[1] * t - ez) > 0.6, id + ' leaves the way to the player open') }
  }
})

test('every part of a board answers where it is drawn, apart from every other, signed in or not', () => {
  for (const world of WAY_WORLDS) for (const joined of [false, true]) {
    const now = nowOf(world.id, joined), spots = boardSpots(world, now), keys = spots.map(s => s.key)
    assert.deepEqual(keys.filter(k => k.startsWith('go-')), otherWorlds(world.id).map(w => 'go-' + w.id)); assert.ok(keys.includes('player') && keys.includes('screen'))
    assert.ok(keys.includes(joined ? 'choose' : 'join'), 'whoever is not in a private room is told so'); assert.ok(!joined || !keys.includes('join'))
    for (const s of spots) {
      assert.equal(boardAt(world, now, ...middle(s)), s.key); assert.ok(s.x >= 0 && s.y >= 0 && s.x + s.width <= BOARD.width && s.y + s.height <= BOARD.height)
      for (const other of spots) if (other !== s) assert.ok(s.x + s.width <= other.x || other.x + other.width <= s.x || s.y + s.height <= other.y || other.y + other.height <= s.y, s.key + ' and ' + other.key + ' are apart')
    }
  }
})

test('every map shows its player, its screen and the way in, and both answer there', () => {
  for (const world of WAY_WORLDS) for (const rect of [BOARD_MAP, PLACES_MAP]) {
    const now = nowOf(world.id)
    for (const [x, , z] of [world.arrival, world.player.at, world.player.feet, world.board.at]) { const [u, v] = onMap(world, x, z, 1); assert.ok(u > 0.02 && u < 0.98 && v > 0.02 && v < 0.98, world.id + ' has it on the map') }
    const spots = mapSpots(world, now, rect); assert.deepEqual(spots.map(s => s.key).sort(), ['player', 'screen'])
    for (const s of spots) { assert.ok(inside(rect, ...middle(s))); assert.equal(mapAt(world, now, rect, ...middle(s)), s.key, world.id + ' ' + s.key) }
  }
})

test('the bar under a screen: every button answers, apart from the next, paused or not', () => {
  for (const paused of [false, true]) {
    const spots = stripSpots(paused); assert.deepEqual(spots.map(s => s.key), ['choose', 'toggle', 'next', 'smaller', 'larger', 'place', 'here', 'close'])
    for (const [i, s] of spots.entries()) { assert.ok(s.x >= 0 && s.x + s.width <= STRIP.width && s.y >= 0 && s.y + s.height <= STRIP.height); if (i) assert.ok(spots[i - 1]!.x + spots[i - 1]!.width <= s.x) }
  }
})

test('the music worlds are on the first Places page with a picture each, and beside the map of the one they are in', () => {
  const first = placesPages(placeGroups())[0]!
  for (const world of WAY_WORLDS) {
    const { id, name } = world, place = first.places.find(p => p.id === id); assert.ok(place, name + ' is on its first page'); assert.equal(placePicture(place), `/kr-play/holodeck-worlds/${id}.webp`)
    const page = worldPage({ world, now: nowOf(id), you: null }), spots = placesSpots(page); assert.deepEqual(page.places.map(p => p.id), MUSIC_WORLDS.map(p => p.id).filter(other => other !== id))
    for (const { key, ...rect } of spots) assert.deepEqual(placesAt(page, ...middle(rect)), key === 'back' ? { turn: -1 } : key === 'next' ? { turn: 1 } : key === 'player' || key === 'screen' ? { way: key } : { go: key }, id + ' ' + key)
  }
})

test('Debbie’s Places cards point to the same canonical artwork as the city studio', () => {
  const places = placeGroups(false, true, true).flatMap(group => group.places)
  for (const id of ['break-a-leg', 'cat-room-playground']) {
    const place = places.find(entry => entry.id === id)
    assert.ok(place, id)
    assert.equal(placePicture(place), '/kr-play/arcade/break-a-leg.webp')
  }
})
