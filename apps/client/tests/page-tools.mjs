import { stickTwice } from './stick-twice.mjs'
// What the browser smoke does with the page round the picture: its side panels, its
// list of places, and the tablet beside the picture, which is the headset's own.
import assert from 'node:assert/strict'
import { ACT_ORDER, SLOT_OF } from '../../../packages/superfamous/slots.ts'
import { MOVE_ORDER } from '../../../packages/superfamous/moves.ts'
import { powerLayout, powersSpots, tabOf } from '../src/powersTablet.ts'
import { GALLERY_EXIT } from '../src/galleryTabletView.ts'
import { libraryBar } from '../src/libraryTabletLayout.ts'
import { placeGroups } from '../src/placesList.ts'
import { EffectProfiles } from '../src/effectProfiles.ts'
import { EffectsTablet } from '../src/effectsTablet.ts'
import { placesLayout, placesPages } from '../src/placesTablet.ts'
import { cornerSpots } from '../src/tabletCorner.ts'
import { TAB_X, tabWidth } from '../src/toolkitState.ts'

export const settle = (page, frames = 3) => page.evaluate(frames => new Promise(resolve => { const tick = () => --frames > 0 ? requestAnimationFrame(tick) : resolve(); requestAnimationFrame(tick) }), frames)
/** Pages whose tablet only came out for a sheet that a check opened. */
const lent = new WeakSet()
/** Opens or closes one of the tablet's sheets, and waits for the picture beside it to have its new shape. A sheet brings the tablet out; one that was away goes away again with it. */
export async function show(page, id, open = true) {
  const button = page.locator('#flat-tablet-toggle'), out = await button.getAttribute('aria-expanded') === 'true'
  if (open && !out) lent.add(page)
  // Moving a shared object is no longer offered on the page; its controls are still how these checks do it.
  await page.locator(id).evaluate((panel, open) => { if (panel.id === 'flat-arrange') panel.hidden = !open; panel.open = open }, open)
  await settle(page)
  // A sheet that was open when its tablet went away is still open there.
  if (open && await button.getAttribute('aria-expanded') !== 'true') { await button.evaluate(button => button.click()); await settle(page) }
  if (!open && lent.delete(page) && out) { await button.evaluate(button => button.click()); await settle(page) }
}
/** Presses a button of the page wherever it lies: most of them are on a page of the tablet's now, one of which is open at a time. */
export async function tap(page, selector) {
  await page.waitForFunction(selector => { const button = document.querySelector(selector); return !!button && !button.disabled }, selector)
  await page.locator(selector).evaluate(button => button.click())
}
export const goTo = (page, id) => page.locator(`[data-go="${id}"]`).evaluate(tile => tile.click())
/** These pages begin with the tablet put away, and so with a wide picture. A check that wants the tablet gets it out. */
export const tabletAway = context => context.addInitScript(() => { try { if (!localStorage.getItem('holodeck-tablet')) localStorage.setItem('holodeck-tablet', 'away') } catch { /* a blank page has none */ } })
export async function tablet(page, out) {
  const button = page.locator('#flat-tablet-toggle')
  if ((await button.getAttribute('aria-expanded') === 'true') !== out) await button.evaluate(button => button.click())
  assert.equal(await page.locator('#tablet-face').isVisible(), out)
  // Its first screen asks somebody who is not signed in; these checks look round without.
  if (out && await page.locator('#look-round').isVisible()) await tap(page, '#look-round')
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
/** A key of the Media tab, where it is drawn now. */
export const mediaKey = async (page, id) => { const [x, y, width, height] = await page.evaluate(id => JSON.parse(document.querySelector('#world').dataset.tabletMedia).keys[id] ?? [], id); assert.ok(width, 'the Media tab has ' + id); return { x, y, width, height } }
export const openTab = async (page, id) => { const tabs = await tabsOf(page); return { x: TAB_X(tabs.indexOf(id), tabs.length), y: 85, width: tabWidth(tabs.length), height: 64 } }
/** Through every tab, and out of the two pages that cover the tabs. */
export async function everyTab(page) {
  for (const id of await tabsOf(page)) {
    await press(page, await openTab(page, id))
    assert.equal(await pageOf(page), id, 'a press on the tablet beside the picture opens its tab')
  }
  await press(page, await openTab(page, 'powers'))
  assert.equal(await pageOf(page), 'powers')
}
const POWER_CARDS = [...MOVE_ORDER.map(id => ({ id, slot: 'mobility' })), ...ACT_ORDER.map(id => ({ id, slot: SLOT_OF[id] }))]
const powerTabSpot = tab => powersSpots({ cards: POWER_CARDS, works: true }, tab).find(spot => spot.key === 'tab:' + tab)
export async function pressPower(page, id) {
  const slot = tabOf(POWER_CARDS.find(card => card.id === id))
  await press(page, powerTabSpot(slot))
  await press(page, powerLayout(POWER_CARDS, slot).find(({ card }) => card.id === id).rect)
}

export async function verifyPowersTutorial(page) {
  await tablet(page, true)
  await press(page, await openTab(page, 'powers'))
  const before = await page.locator('#world').getAttribute('data-superfamous-act')
  for (const tab of ['speed', 'attack', 'utility', 'big', 'lab']) {
    await press(page, powerTabSpot(tab))
    assert.equal(await pageOf(page), 'powers')
    assert.equal(await page.locator('#world').getAttribute('data-superfamous-act'), before, 'switching tutorial tabs does not equip a power')
  }
  await pressPower(page, 'slow')
  assert.equal(await page.locator('#world').getAttribute('data-superfamous-act'), 'slow')
  await pressPower(page, 'grip')
  await pressPower(page, 'magic')
  await press(page, powerTabSpot('mobility'))
}

const placeSpot = id => placesLayout(placesPages(placeGroups())[0].places).find(({ place }) => place.id === id).rect
const stands = async (page, zone) => {
  try { await page.waitForFunction(zone => document.querySelector('#world').dataset.zone === zone, zone, { timeout: 30000 }) }
  catch (cause) { throw new Error('the tablet leads to ' + zone + ': ' + await page.evaluate(() => { const { zone, xrTabletPage, wentTo } = document.querySelector('#world').dataset; return JSON.stringify({ zone, xrTabletPage, wentTo }) }), { cause }) }
}
/** Looks, Sky, Music effects: a preset by the tablet, a slider on the page, and back with Undo and Reset (resonance-worlds t-004). */
export async function musicEffects(page, speed) {
  const pages = new EffectsTablet(new EffectProfiles(undefined), { snapshot: () => ({ enabled: true, offsetMs: 0 }), activate() {} })
  const spot = id => pages.view('effects').buttons.find(b => b.id === id)
  const now = () => page.locator('#world').evaluate(({ dataset: d }) => [d.xrTabletPage, d.effectWorld, d.effectPreset, d.effectStrength].join(' '))
  await press(page, await openTab(page, 'comfort')); await press(page, { x: 392, y: 400, width: 344, height: 58 }); await press(page, { x: 392, y: 452, width: 344, height: 38 }); await press(page, { x: 392, y: 318, width: 344, height: 60 })
  assert.equal(await now(), 'effects rooms none 0.6', 'as strong as the hub is set to')
  // The same strength stands on the Media tab, and the effects have a tab of their own.
  await press(page, await openTab(page, 'library-player')); await press(page, await mediaKey(page, 'strength-up')); assert.equal(await now(), 'library-player rooms none 0.65')
  await press(page, await mediaKey(page, 'strength-down')); assert.equal(await now(), 'library-player rooms none 0.6')
  await press(page, await openTab(page, 'comfort')); await press(page, { x: 32, y: 400, width: 344, height: 58 }); assert.equal(await now(), 'effects rooms none 0.6')
  await press(page, spot('preset|rave'))
  assert.equal(await now(), 'effects rooms rave 1')
  await page.locator('#effects-panel input[aria-label="Visual intensity"]').evaluate(slider => { slider.value = '40'; slider.dispatchEvent(new Event('input')) })
  assert.equal(await now(), 'effects rooms none 0.4', 'the page and the tablet are the same settings')
  await press(page, spot('undo')); assert.equal(await now(), 'effects rooms rave 1')
  await press(page, spot('reset')); assert.equal(await now(), 'effects rooms none 0.6')
  await press(page, spot('go|effects-hands')); assert.match(await now(), /^effects-hands /)
  await press(page, pages.view('effects-hands').buttons.find(b => b.id === 'go|effects'))
  await press(page, spot('go|effects-saved')); assert.match(await now(), /^effects-saved /)
  await speed?.(pages.view('effects-saved').buttons.find(b => b.id === 'speed'))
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
  await page.locator('#effects-panel').getByRole('button', { name: 'Undo', exact: true, includeHidden: true }).evaluate(button => button.click())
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
  const world = page.locator('#world')
  const holder = () => world.getAttribute('data-xr-tablet-holder')
  const wasHeld = await holder()
  if (!wasHeld) await stickTwice(page)
  assert.ok(await holder(), 'the headset tablet is out')
  await tablet(page, true)
  const tap = ({ x, y, width, height }) => page.locator('#tablet-face').evaluate((face, [x, y]) => {
    const box = face.getBoundingClientRect(), at = { button: 0, isPrimary: true, pointerId: 1, pointerType: 'mouse', clientX: box.left + x / 768 * box.width, clientY: box.top + y / 512 * box.height }
    for (const type of ['pointerdown', 'pointerup']) face.dispatchEvent(new PointerEvent(type, at))
  }, [x + width / 2, y + height / 2])
  // The theatre opens the full-screen Library. Stowing the tablet keeps that
  // page, and its way to Media must be used before the ordinary tabs can be pressed.
  if (await pageOf(page) === 'library') {
    await tap(libraryBar(false, false).find(row => row.action === 'menu').rect)
    assert.equal(await pageOf(page), 'library-player', 'Media brings back the ordinary tabs')
  }
  for (const [id, zone] of [['band-stage', 'band-stage'], ['infinite-gallery', 'infinite-gallery'], ['cube-world', 'cube-world'], ['city', 'superfamous'], ['hall', 'hub']]) {
    await tap(await openTab(page, 'places'))
    assert.equal(await pageOf(page), 'places', 'the headset Places tab is open before going to ' + id)
    await tap(placeSpot(id)); await stands(page, zone)
    if (id === 'infinite-gallery' && await pageOf(page) === 'gallery-tablet') await tap(GALLERY_EXIT)
  }
  assert.equal(await page.locator('#enter').textContent(), 'Exit VR', 'going from place to place never ends the session')
  await tablet(page, false)
  if (!wasHeld) {
    await stickTwice(page)
    assert.equal(await world.getAttribute('data-xr-tool'), 'none', 'the headset tablet is stowed again')
  }
  console.log('PASS the tablet\'s Places tab takes an emulated Quest to five places without leaving VR')
}

const SIZES = [['ipad', 1194, 834, 'side'], ['ipad-tall', 834, 1194, 'stack'], ['phone', 390, 844, 'stack'], ['desktop report', 1262, 822, 'side'], ['computer', 1440, 900, 'side']]
const corner = action => cornerSpots(true).find(spot => spot.action === action).rect
const shapeOf = page => page.locator('.work').getAttribute('data-shape')
/** The page at four sizes: a bar of five buttons, nothing on the picture, and the tablet beside it or under it as the window has room. */
export async function layoutOfThePage(page, shots) {
  const before = page.viewportSize(), world = page.locator('#world')
  const shoot = async name => { if (shots) await page.screenshot({ path: shots + '/holodeck-page-' + name + '.png' }) }
  const seen = id => page.locator(id).isVisible()
  assert.deepEqual(await page.locator('.topbar button').evaluateAll(buttons => buttons.map(button => button.id)), ['flat-tablet-toggle', 'flat-screen-toggle', 'arrange-choice', 'enter', 'fill'], 'the bar has what is outside the two screens and nothing else')
  // Nobody is signed in: the tablet comes out asking who it is.
  await page.setViewportSize({ width: 1194, height: 834 })
  await tap(page, '#flat-tablet-toggle'); await settle(page, 6)
  for (const id of ['#kr-login', '#look-round']) assert.equal(await seen(id), true, 'the first screen: ' + id)
  assert.equal(await pageOf(page), 'sheet')
  await shoot('sign-in')
  await page.locator('#look-round').click()
  assert.equal(await pageOf(page), 'powers', 'and then the powers')
  // The corner has it, and the rest of the page's own controls; a press on it again or on a tab puts them away.
  await press(page, corner('account')); assert.equal(await seen('#kr-login'), true)
  await press(page, corner('more')); assert.equal(await seen('#more-panel'), true); assert.equal(await seen('#kr-login'), false)
  await settle(page); await shoot('more')
  await page.locator('[data-panel="move-panel"]').click()
  for (const id of ['[data-move="forward"]', '#tap-to-go', '#reset']) assert.equal(await seen(id), true, 'moving about is on the tablet: ' + id)
  // The real regression: putting away the tablet with a sheet open must hide
  // every sheet and return its space to the picture, then restore that same page.
  for (const [selector, sheet] of [['move-panel', '#move-panel'], ['flat-chat', '#flat-chat'], ['flat-music', '#flat-music'], ['places-panel', '#places-panel']]) {
    if (selector !== 'move-panel') {
      await press(page, corner('more'))
      await page.locator(`[data-panel="${selector}"]`).click()
    }
    const split = await world.boundingBox()
    assert.equal(await seen(sheet), true)
    await page.locator('#flat-tablet-toggle').click(); await settle(page, 6)
    assert.equal(await seen('#tablet'), false)
    assert.equal(await seen(sheet), false)
    const only = await world.boundingBox()
    assert.ok(only.width * only.height > split.width * split.height * 1.2, 'the world reclaims the entire tablet area')
    await page.locator('#flat-tablet-toggle').click(); await settle(page, 6)
    assert.equal(await seen(sheet), true, 'the same tablet page returns')
    assert.equal(await page.locator('#sheets > details[open]').count(), 1)
  }
  await press(page, corner('more'))
  await page.locator('[data-panel="move-panel"]').click()
  await press(page, await openTab(page, 'places')); await settle(page)
  assert.equal(await seen('#move-panel'), false); assert.equal(await pageOf(page), 'places')
  await press(page, await openTab(page, 'powers'))
  for (const [name, width, height, shape] of SIZES) {
    await page.setViewportSize({ width, height })
    await settle(page, 6)
    assert.equal(await shapeOf(page), shape, name)
    const picture = await world.boundingBox(), face = await page.locator('#tablet').boundingBox(), bar = await page.locator('.topbar').boundingBox()
    if (shape === 'side') assert.ok(face.x >= picture.x + picture.width && picture.width > width / 2, name + ': the tablet stands beside the picture ' + JSON.stringify([picture, face]))
    else assert.ok(face.y >= picture.y + picture.height && picture.width > width * 0.9 && picture.height > height * 0.25, name + ': the tablet stands under the picture ' + JSON.stringify([picture, face]))
    if (name === 'desktop report') {
      const surface = await page.locator('#tablet-face').boundingBox(), side = await page.locator('#side').boundingBox()
      assert.ok(surface.width > width * .43 && Math.abs(surface.width / surface.height - 1.5) < .01, 'the enlarged face keeps its aspect ratio')
      assert.ok(Math.abs((face.y + face.height / 2) - (side.y + side.height / 2)) < 14, 'the face fits the desktop pane rather than clinging to its top')
      await press(page, await openTab(page, 'places'))
      assert.equal(await pageOf(page), 'places', 'hit targets follow the resized canvas')
      await press(page, await openTab(page, 'powers'))
    }
    assert.ok(bar.height < 48, name + ': the bar is slim, ' + bar.height)
    assert.deepEqual(await page.evaluate(() => {
      const box = document.querySelector('#world').getBoundingClientRect(), on = new Set()
      for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) { const top = document.elementFromPoint(box.left + box.width * i / 12, box.top + box.height * j / 12); if (top?.id !== 'world') on.add(top?.id || top?.className) }
      return { on: [...on], scrolls: document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight + 1 }
    }), { on: [], scrolls: false }, name + ': nothing lies on the picture, and the page does not scroll')
    await shoot(name)
    // Only the tablet goes, and the picture has its room.
    await tablet(page, false)
    assert.equal(await seen('.bar'), true)
    const wide = await world.boundingBox()
    assert.ok(wide.width * wide.height > picture.width * picture.height * 1.2, name + ': the picture grows')
    await tablet(page, true)
  }
  // Only the picture goes, and the tablet has its room. One of the two always stays.
  const small = await page.locator('#tablet').boundingBox()
  await page.locator('#flat-screen-toggle').click(); await settle(page)
  assert.equal(await seen('#world'), false)
  assert.ok((await page.locator('#tablet').boundingBox()).width > small.width * 1.5, 'the tablet grows')
  await shoot('tablet-only')
  await page.locator('#flat-tablet-toggle').click(); await settle(page)
  assert.deepEqual([await seen('#world'), await seen('#tablet-face')], [true, false])
  await tablet(page, true)
  // As they like it instead of by the window's shape.
  for (const shape of ['side', 'stack', 'side']) { await page.locator('#arrange-choice').click(); await settle(page); assert.equal(await shapeOf(page), shape) }
  assert.equal(await page.locator('#arrange-choice').getAttribute('data-choice'), 'auto')
  // Nothing but the two, and back.
  await page.locator('#fill').click(); await settle(page, 6)
  assert.deepEqual([await seen('.topbar'), await seen('#world'), await seen('#tablet-face'), await seen('#fill-end')], [false, true, true, true])
  await shoot('full')
  await page.locator('#fill-end').click(); await settle(page, 6)
  assert.deepEqual([await seen('.topbar'), await seen('#fill-end')], [true, false])
  await everyTab(page)
  await verifyPowersTutorial(page)
  await goByTablet(page)
  await settle(page)
  // A tap on the floor ahead is a step there.
  const { width, height } = await world.boundingBox(), gone = async () => Number(await world.getAttribute('data-taps-gone') ?? 0), at = await gone(), z = Number(await world.getAttribute('data-camera-z'))
  // Left of the round pool that the hall's middle has.
  await world.click({ position: { x: width * 0.21, y: height * 0.94 } })
  assert.equal(await gone(), at + 1, 'a tap on the floor goes there')
  await page.waitForFunction(z => Number(document.querySelector('#world').dataset.cameraZ) > z + 0.5, z)
  await tap(page, '#reset')
  await page.waitForFunction(z => Math.abs(Number(document.querySelector('#world').dataset.cameraZ) - z) < 0.08, z)
  await tablet(page, false)
  await page.setViewportSize(before)
  await settle(page, 6)
  console.log('PASS the page at iPad, phone and computer size: a bar of five, sign-in on the tablet\'s first screen, everything else on the tablet, full screen, and a tap to walk')
}

/** What the Familiar page says while one is out and doing as it likes. */
export const FAMILIAR_WORDS = ['Exploring', 'Curious', 'Resting', 'Playing', 'Performing', 'Following', 'Coming', 'Greeting', 'Happy', 'Dodging']
export const familiarRoams = (page, field = 'familiar') => page.waitForFunction(([key, words]) => words.includes(document.querySelector('#world')?.dataset[key]), [field, FAMILIAR_WORDS], { timeout: 45000 })
export const familiarSpot = ({ x, y, w, h }) => ({ x, y, width: w, height: h })
