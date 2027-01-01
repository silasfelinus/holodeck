// Finding one's way in the music worlds (Conductor resonance-worlds t-029): on the page and by the trigger of an
// emulated headset, from each world to the next by its picture on the guide board, the theatre screen
// opened by the sign that hangs where it will be and worked by the bar under it, and the mark over the
// music player, which takes somebody there.
import assert from 'node:assert/strict'
import { WAY_WORLDS, otherWorlds } from '../../../packages/resonance/wayfinding.ts'
import { MUSIC_WORLDS } from '../src/placesList.ts'
import { PLACES_MAP, placesLayout } from '../src/placesTablet.ts'
import { mapSpots } from '../src/wayDraw.ts'
import { until } from './city-town.mjs'
import { goTo, openTab, pageOf, press, settle, tablet } from './page-tools.mjs'
import { pullAt } from './trigger.mjs'

const isIn = (page, zone) => until(page, 'zone ' + zone, zone => { const { zone: now, way } = document.querySelector('#world').dataset; return now === zone && JSON.parse(way ?? '{}').world === zone }, zone, 120000)
const said = page => page.evaluate(() => JSON.parse(document.querySelector('#world').dataset.way))
const screen = (page, wanted) => until(page, 'the screen: ' + JSON.stringify(wanted), wanted => { const now = JSON.parse(document.querySelector('#world').dataset.theatre); return Object.entries(wanted).every(([key, value]) => now[key] === value) }, wanted, 60000)
const wide = page => page.evaluate(() => JSON.parse(document.querySelector('#world').dataset.theatre).wide)
const eyes = page => page.evaluate(() => { const { xrPoseX, xrPoseY, xrPoseZ } = document.querySelector('#world').dataset; return [xrPoseX, xrPoseY, xrPoseZ].map(Number) })
/** Somewhere the guide says something is, once it is there. */
async function find(page, name, kind = 'places') {
  await until(page, name + ' is there', ([name, kind]) => !!JSON.parse(document.querySelector('#world').dataset.way)[kind]?.[name], [name, kind], 60000)
  return (await said(page))[kind][name].split(',').map(Number)
}
const answered = (page, did, count) => until(page, 'an answer from ' + did, ([did, count]) => { const now = JSON.parse(document.querySelector('#world').dataset.way ?? '{}'); return now.count > count || (now.world === null && did.startsWith('go-')) }, [did, count], 60000)

/** One pull of the trigger at something of the guide's. They look north, as everybody does who has just come in. */
async function pull(page, name) {
  const at = await find(page, name), from = await eyes(page), { count } = await said(page)
  await pullAt(page, at.map((v, i) => v - from[i]))
  await answered(page, name.replace(/^(board|map)-/, ''), count)
}
/** In one world: its screen opens and shuts by trigger, with every button of the bar that changes how it hangs. */
async function screenByTrigger(page, world, every) {
  if (world.id === 'dream-theatre') { await screen(page, { up: true }); await pull(page, 'strip-close'); await screen(page, { on: false, up: false }) }
  await pull(page, 'shut'); await screen(page, { on: true, up: true, world: world.effects, broken: '' })
  const before = await wide(page); await pull(page, 'strip-smaller'); await until(page, 'a smaller screen', before => JSON.parse(document.querySelector('#world').dataset.theatre).wide < before, before)
  await pull(page, 'strip-larger'); await until(page, 'the size it was', before => Math.abs(JSON.parse(document.querySelector('#world').dataset.theatre).wide - before) < 0.11, before)
  // Before them, and back to the world's own place for it.
  const far = async () => { const at = await find(page, 'strip-close'), from = await eyes(page); return Math.hypot(...at.map((v, i) => v - from[i])) }, hung = await far()
  await pull(page, 'strip-here'); await settle(page, 12); await page.waitForTimeout(400); const near = await far()
  // The Dream Theatre's picture belongs to its stage and stays there (#502).
  if (world.id === 'dream-theatre') assert.ok(Math.abs(near - hung) < 0.6, `it stays on its stage, from ${hung} m to ${near} m`)
  else assert.ok(near < 10 && near < hung, `it came to them, from ${hung} m to ${near} m`)
  await pull(page, 'strip-place'); await settle(page, 12); await page.waitForTimeout(400); assert.ok(Math.abs(await far() - hung) < 0.6, 'and went back')
  if (every) for (const name of ['strip-toggle', 'strip-next']) await pull(page, name)
  await pull(page, 'board-screen'); await screen(page, { on: false, up: false })
  if (world.id === 'dream-theatre') { await pull(page, 'board-screen'); await screen(page, { on: true, up: true }) }
}
/** `every`: each of the twelve pictures and every button of the bar, and not only what changes something with nothing playing. */
export async function findTheWayInXR(page, every = false, worlds = WAY_WORLDS) {
  await page.evaluate(() => window.__holodeckTestDevice.quaternion.set(0, 0, 0, 1))
  await goTo(page, worlds[0].id); await isIn(page, worlds[0].id); await settle(page, 6)
  for (const world of worlds) {
    await screenByTrigger(page, world, every)
    if (every) for (const to of otherWorlds(world.id)) { await pull(page, 'board-go-' + to.id); await isIn(page, to.id); await settle(page, 4); await goTo(page, world.id); await isIn(page, world.id); await settle(page, 4) }
    // The mark over the player is there for whoever has just come in, and gone for whoever stands there.
    await pull(page, 'sign')
    await until(page, 'before the player', ([x, z]) => { const { xrPoseX, xrPoseZ } = document.querySelector('#world').dataset; return Math.hypot(Number(xrPoseX) - x, Number(xrPoseZ) - z) < 0.6 }, [world.origin[0] + world.player.feet[0], world.origin[2] + world.player.feet[2]], 60000)
    await until(page, 'no mark over their heads', () => !('sign' in JSON.parse(document.querySelector('#world').dataset.way).places))
    await goTo(page, world.id); await isIn(page, world.id); await settle(page, 6)
    const next = WAY_WORLDS[(WAY_WORLDS.indexOf(world) + 1) % WAY_WORLDS.length]
    await pull(page, 'board-go-' + next.id); await isIn(page, next.id); await settle(page, 6)
  }
  await goTo(page, 'hall'); await until(page, 'the hall', () => document.querySelector('#world').dataset.zone === 'hub', undefined, 60000)
  console.log('PASS emulated Quest goes from each music world to the next by the picture on its guide board, opens and shuts every theatre screen, and is taken to every music player, all by trigger')
}

/** On the page: a click on the sign, on the bar and on the mark, and the map on the tablet's Places tab. */
export async function findTheWay(page, shots) {
  const [sea, glen] = WAY_WORLDS, canvas = page.locator('#world')
  const click = async name => {
    const [x, y] = await find(page, name, 'points'), { count } = await said(page), box = await canvas.boundingBox()
    await page.mouse.click(box.x + x, box.y + y); await answered(page, name.replace(/^(board|map)-/, ''), count)
  }
  await goTo(page, sea.id); await isIn(page, sea.id); await settle(page, 6)
  if (shots) { await page.waitForTimeout(2500); await page.screenshot({ path: shots + '/holodeck-guide-board.png' }) }
  await click('shut'); await screen(page, { on: true, up: true, showing: 'card', broken: '' }); await click('strip-close'); await screen(page, { on: false, up: false })
  await click('sign'); await until(page, 'before the seashell', ([x, z]) => { const { cameraX, cameraZ } = document.querySelector('#world').dataset; return Math.hypot(Number(cameraX) - x, Number(cameraZ) - z) < 0.6 }, [sea.origin[0] + sea.player.feet[0], sea.origin[2] + sea.player.feet[2]])
  // The tablet has the same map, and the other three beside it.
  await tablet(page, true); await press(page, await openTab(page, 'places')); assert.equal(await pageOf(page), 'places')
  const now = { screen: { at: [0, 9.5], on: false } }
  await press(page, mapSpots(sea, now, PLACES_MAP).find(s => s.key === 'screen')); await screen(page, { on: true, up: true })
  await press(page, mapSpots(sea, now, PLACES_MAP).find(s => s.key === 'screen')); await screen(page, { on: false, up: false })
  if (shots) await page.screenshot({ path: shots + '/holodeck-places-map.png' })
  await press(page, placesLayout(MUSIC_WORLDS.filter(p => p.id !== sea.id), true).find(({ place }) => place.id === glen.id).rect); await isIn(page, glen.id)
  await press(page, await openTab(page, 'powers')); await tablet(page, false); await goTo(page, 'city')
  await until(page, 'the city', () => document.querySelector('#world').dataset.zone === 'superfamous', undefined, 60000)
  console.log('PASS the way round a music world: its screen by the sign where it hangs, its player by the mark over it, and its map on the tablet')
}
