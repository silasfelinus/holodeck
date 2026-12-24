// What the browser smoke does with the page round the picture: its side panels, its
// list of places, and the tablet beside the picture, which is the headset's own.
import assert from 'node:assert/strict'
import { ACT_ORDER, SLOT_OF } from '../../../packages/superfamous/slots.ts'
import { MOVE_ORDER } from '../../../packages/superfamous/moves.ts'
import { powerLayout } from '../src/powersTablet.ts'
import { GALLERY_EXIT } from '../src/galleryTabletView.ts'
import { libraryBar } from '../src/libraryTabletLayout.ts'
import { placeGroups } from '../src/placesList.ts'
import { EffectProfiles } from '../src/effectProfiles.ts'
import { EffectsTablet } from '../src/effectsTablet.ts'
import { placesLayout, placesPages } from '../src/placesTablet.ts'
import { TAB_X, tabWidth } from '../src/toolkitState.ts'

export const settle = (page, frames = 3) => page.evaluate(frames => new Promise(resolve => { const tick = () => --frames > 0 ? requestAnimationFrame(tick) : resolve(); requestAnimationFrame(tick) }), frames)
/** Opens or closes one of the page's side panels, and waits for the picture beside it to have its new shape. */
export async function show(page, id, open = true) {
  // Moving a shared object is no longer offered on the page; its controls are still how these checks do it.
  await page.locator(id).evaluate((panel, open) => { if (panel.id === 'flat-arrange') panel.hidden = !open; panel.open = open }, open)
  await settle(page)
}
export const goTo = (page, id) => page.locator(`[data-go="${id}"]`).evaluate(tile => tile.click())
/** These pages begin with the tablet put away, and so with a wide picture. A check that wants the tablet gets it out. */
export const tabletAway = context => context.addInitScript(() => { try { if (!localStorage.getItem('holodeck-tablet')) localStorage.setItem('holodeck-tablet', 'away') } catch { /* a blank page has none */ } })
export async function tablet(page, out) {
  const button = page.locator('#flat-tablet-toggle')
  if ((await button.getAttribute('aria-expanded') === 'true') !== out) await button.evaluate(button => button.click())
  assert.equal(await page.locator('#tablet').isVisible(), out)
  await settle(page)
}
/** Presses the tablet beside the picture where its own drawing has something. */
export async function press(page, { x, y, width = 0, height = 0 }) {
  const face = page.locator('#tablet-face'), box = await face.boundingBox()
  await face.click({ position: { x: (x + width / 2) / 768 * box.width, y: (y + height / 2) / 512 * box.height } })
}
export const pageOf = page => page.locator('#world').getAttribute('data-xr-tablet-page')
/** The tabs there are now: an administrator has Messages too. */
export const tabsOf = async page => (await page.locator('#world').getAttribute('data-tablet-tabs')).split(',')
export const openTab = async (page, id) => { const tabs = await tabsOf(page); return { x: TAB_X(tabs.indexOf(id), tabs.length), y: 85, width: tabWidth(tabs.length), height: 64 } }
/** Through every tab, and out of the two pages that cover the tabs. */
export async function everyTab(page) {
  for (const id of await tabsOf(page)) {
    await press(page, await openTab(page, id))
    assert.equal(await pageOf(page), id, 'a press on the tablet beside the picture opens its tab')
    if (id === 'library') await press(page, libraryBar(false, false).find(row => row.action === 'menu').rect)
    if (id === 'gallery-tablet') await press(page, GALLERY_EXIT)
  }
  await press(page, await openTab(page, 'powers'))
  assert.equal(await pageOf(page), 'powers')
}
const POWERS = powerLayout([...MOVE_ORDER.map(id => ({ id, slot: 'mobility' })), ...ACT_ORDER.map(id => ({ id, slot: SLOT_OF[id] }))]).cards
export const pressPower = (page, id) => press(page, POWERS.find(({ card }) => card.id === id).rect)

const placeSpot = id => placesLayout(placesPages(placeGroups())[0].places).find(({ place }) => place.id === id).rect
const stands = async (page, zone) => {
  try { await page.waitForFunction(zone => document.querySelector('#world').dataset.zone === zone, zone, { timeout: 30000 }) }
  catch (cause) { throw new Error('the tablet leads to ' + zone + ': ' + await page.evaluate(() => { const { zone, xrTabletPage, wentTo } = document.querySelector('#world').dataset; return JSON.stringify({ zone, xrTabletPage, wentTo }) }), { cause }) }
}
/** Looks, Sky, Music effects: a preset by the tablet, a slider on the page, and back with Undo and Reset (resonance-worlds t-004). */
export async function musicEffects(page) {
  const pages = new EffectsTablet(new EffectProfiles(undefined), { snapshot: () => ({ enabled: true, offsetMs: 0 }), activate() {} })
  const spot = id => pages.view('effects').buttons.find(b => b.id === id)
  const now = () => page.locator('#world').evaluate(({ dataset: d }) => [d.xrTabletPage, d.effectWorld, d.effectPreset, d.effectStrength].join(' '))
  await press(page, await openTab(page, 'looks')); await press(page, { x: 392, y: 452, width: 344, height: 38 }); await press(page, { x: 392, y: 318, width: 344, height: 60 })
  assert.equal(await now(), 'effects rooms none 0.6', 'as strong as the hub is set to')
  await press(page, spot('preset|rave'))
  assert.equal(await now(), 'effects rooms rave 1')
  await page.locator('#effects-panel input[aria-label="Visual intensity"]').evaluate(slider => { slider.value = '40'; slider.dispatchEvent(new Event('input')) })
  assert.equal(await now(), 'effects rooms none 0.4', 'the page and the tablet are the same settings')
  await press(page, spot('undo')); assert.equal(await now(), 'effects rooms rave 1')
  await press(page, spot('reset')); assert.equal(await now(), 'effects rooms none 0.6')
  await press(page, spot('go|effects-hands')); assert.match(await now(), /^effects-hands /)
  await press(page, pages.view('effects-hands').buttons.find(b => b.id === 'go|effects'))
  await press(page, spot('go|effects-saved')); assert.match(await now(), /^effects-saved /)
  await press(page, await openTab(page, 'powers'))
}
/** Hands on the page (resonance-worlds t-006): both together, thrown apart, and a sweep, drawn by shaders that this browser takes; and the sandbox preset. */
export async function motionLight(page) {
  const world = page.locator('#world'), box = await world.boundingBox(), said = [], hear = message => { if (/motion-|Unable to compile|shader/i.test(message.text())) said.push(message.text()) }
  const done = async (at, least) => {
    try { await page.waitForFunction(([at, least]) => Number((document.querySelector('#world').dataset.motionDone ?? '').split(',')[at]) >= least, [at, least], { timeout: 30000 }) }
    catch (cause) { throw new Error('hands did ' + at + ': ' + await page.evaluate(() => { const { zone, motionDone, sky, effectPreset } = document.querySelector('#world').dataset; return JSON.stringify({ zone, motionDone, sky, effectPreset, focus: document.activeElement?.id, fps: document.querySelector('#fps')?.textContent }) }) + ' ' + said.join(' | '), { cause }) }
  }
  page.on('console', hear)
  await world.focus()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.keyboard.down('b'); await done(0, 1); await page.keyboard.up('b'); await done(1, 1)
  await page.keyboard.down('v')
  for (let i = 0; i < 16; i++) { await page.mouse.move(box.x + box.width * (0.5 + 0.3 * Math.sin(i)), box.y + box.height * 0.45); await settle(page, 1) }
  await page.keyboard.up('v')
  for (let i = 0; i < 5; i++) { await page.keyboard.press('n'); await settle(page, 2) }
  await settle(page, 6)
  page.off('console', hear)
  assert.deepEqual(said, [], 'the light of hands is drawn')
  await page.locator('#effects-panel [data-preset=sandbox]').evaluate(button => button.click())
  assert.equal(await world.getAttribute('data-effect-preset'), 'sandbox')
  await page.locator('#effects-panel button', { hasText: 'Undo' }).evaluate(button => button.click())
  assert.equal(await world.getAttribute('data-effect-preset'), 'none')
  console.log('PASS hands on the page gather light, throw it apart and draw with it; the motion sandbox can be chosen')
}
/** To main places and back by the tablet's Places tab. */
export async function goByTablet(page) {
  await press(page, await openTab(page, 'places'))
  assert.equal(await pageOf(page), 'places')
  for (const [id, zone] of [['media-room', 'media-room'], ['zuzu-wasteland', 'wasteland'], ['hall', 'hub']]) { await press(page, placeSpot(id)); await stands(page, zone) }
  await press(page, await openTab(page, 'powers'))
}
/** The same with a headset on. The emulator lies over the page, so the presses are made on the face itself. */
export async function goByTabletInXR(page) {
  await tablet(page, true)
  const tap = ({ x, y, width, height }) => page.locator('#tablet-face').evaluate((face, [x, y]) => {
    const box = face.getBoundingClientRect(), at = { button: 0, isPrimary: true, pointerId: 1, pointerType: 'mouse', clientX: box.left + x / 768 * box.width, clientY: box.top + y / 512 * box.height }
    for (const type of ['pointerdown', 'pointerup']) face.dispatchEvent(new PointerEvent(type, at))
  }, [x + width / 2, y + height / 2])
  for (const [id, zone] of [['space-couch', 'space-couch'], ['infinite-gallery', 'infinite-gallery'], ['cube-world', 'cube-world'], ['city', 'superfamous'], ['hall', 'hub']]) {
    await tap(await openTab(page, 'places'))
    await tap(placeSpot(id)); await stands(page, zone)
    // A tablet that is not in the hand comes up on the gallery's own controls in there: back from those.
    if (id === 'infinite-gallery') await tap(GALLERY_EXIT)
  }
  assert.equal(await page.locator('#enter').textContent(), 'Exit VR', 'going from place to place never ends the session')
  await tablet(page, false)
  console.log('PASS the tablet\'s Places tab takes an emulated Quest to five places without leaving VR')
}

const SIZES = [['ipad', 1194, 834, true], ['phone', 390, 844, false], ['computer', 1440, 900, true]]
/** The page at three sizes: nothing on the picture, the tablet beside it (below it on a phone), and put away it takes nothing else along. */
export async function layoutOfThePage(page, shots) {
  const before = page.viewportSize(), world = page.locator('#world')
  await tablet(page, true)
  for (const [name, width, height, beside] of SIZES) {
    await page.setViewportSize({ width, height })
    await settle(page, 6)
    const picture = await world.boundingBox(), face = await page.locator('#tablet').boundingBox()
    if (beside) assert.ok(face.x >= picture.x + picture.width && picture.width > width / 2, name + ': the tablet stands beside the picture ' + JSON.stringify([picture, face]))
    else assert.ok(face.y >= picture.y + picture.height && picture.width > width * 0.9 && picture.height > height * 0.25, name + ': the tablet stands under the picture ' + JSON.stringify([picture, face]))
    assert.deepEqual(await page.evaluate(() => {
      const box = document.querySelector('#world').getBoundingClientRect(), on = new Set()
      for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) { const top = document.elementFromPoint(box.left + box.width * i / 12, box.top + box.height * j / 12); if (top?.id !== 'world') on.add(top?.id || top?.className) }
      return { on: [...on], scrolls: document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight + 1 }
    }), { on: [], scrolls: false }, name + ': nothing lies on the picture, and the page does not scroll')
    if (shots) await page.screenshot({ path: `${shots}/holodeck-page-${name}.png` })
    await show(page, '#places-panel')
    if (shots) await page.screenshot({ path: `${shots}/holodeck-page-${name}-places.png` })
    await show(page, '#places-panel', false)
    if (name === 'ipad') {
      await page.locator('#more-menu > summary').click()
      assert.equal(await page.locator('#more-menu').evaluate(menu => menu.open), true)
      if (shots) await page.screenshot({ path: shots + '/holodeck-page-more.png' })
      await page.keyboard.press('Escape')
    }
    // Only the tablet goes, and the picture has its room.
    await tablet(page, false)
    for (const id of ['.tools', '#more-menu', '#connection', '#dock']) assert.equal(await page.locator(id).isVisible(), true, name + ': ' + id + ' stays when the tablet goes')
    const wide = await world.boundingBox()
    assert.ok(wide.width * wide.height > picture.width * picture.height * 1.2, name + ': the picture grows')
    await tablet(page, true)
  }
  await everyTab(page)
  await goByTablet(page)
  await settle(page)
  // A tap on the floor ahead is a step there.
  const { width, height } = await world.boundingBox(), gone = async () => Number(await world.getAttribute('data-taps-gone') ?? 0), at = await gone(), z = Number(await world.getAttribute('data-camera-z'))
  // Left of the round pool that the hall's middle has.
  await world.click({ position: { x: width * 0.21, y: height * 0.94 } })
  assert.equal(await gone(), at + 1, 'a tap on the floor goes there')
  await page.waitForFunction(z => Number(document.querySelector('#world').dataset.cameraZ) > z + 0.5, z)
  await page.locator('#reset').click()
  await page.waitForFunction(z => Math.abs(Number(document.querySelector('#world').dataset.cameraZ) - z) < 0.08, z)
  await tablet(page, false)
  await page.setViewportSize(before)
  await settle(page, 6)
  console.log('PASS the page at iPad, phone and computer size: nothing on the picture, the headset\'s tablet beside it with every tab, and a tap to walk')
}
