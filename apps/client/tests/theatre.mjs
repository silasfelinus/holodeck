import { stickTwice } from './stick-twice.mjs'
// The theatre screen in the Abyssal Symphony (Conductor resonance-worlds t-020): switched on,
// hung three wide and off again from the tablet; a film on it that a press pauses and that a
// music video follows; and the trigger in an emulated headset.
import assert from 'node:assert/strict'
import { ABYSSAL } from '../../../packages/resonance/profiles.ts'
import { hangScreens } from '../../../packages/resonance/screens.ts'
import { ground } from '../../../packages/abyssal/plan.ts'
import { EffectProfiles } from '../src/effectProfiles.ts'
import { EffectsTablet } from '../src/effectsTablet.ts'
import { down } from './abyssal.mjs'
import { until } from './city-town.mjs'
import { openTab, pageOf, press, settle, tablet } from './page-tools.mjs'

const look = page => page.evaluate(() => JSON.parse(document.querySelector('#world').dataset.theatre))
const shows = (page, wanted, timeout) => until(page, 'the screen: ' + JSON.stringify(wanted), wanted => { const now = JSON.parse(document.querySelector('#world').dataset.theatre); return Object.entries(wanted).every(([key, value]) => now[key] === value) }, wanted, timeout)
  .catch(async error => { console.error('The screen is', await look(page)); throw error })
/** The page's own switch, which is there in a headset too. */
const turn = page => page.locator('#theatre-panel input[type=checkbox]').evaluate(box => box.click())
const pressIt = async (page, modifiers = []) => {
  await settle(page, 6)
  const { point } = await look(page), [x, y] = point.split(',').map(Number)
  const canvas = page.locator('#world')
  const pointOnScreen = await canvas.evaluate((el, { x, y }) => {
    const rect = el.getBoundingClientRect()
    const point = { x: rect.left + x, y: rect.top + y }
    return document.elementFromPoint(point.x, point.y) === el ? point : null
  }, { x, y })
  assert.ok(pointOnScreen, 'the theater control is on the unobstructed canvas')
  // Send real input without the locator's action/navigation waits; the
  // playback assertions below, not click completion, prove it worked.
  const held = []
  try {
    for (const key of modifiers) { await page.keyboard.down(key); held.push(key) }
    await page.mouse.click(pointOnScreen.x, pointOnScreen.y)
  } finally {
    for (const key of held.reverse()) await page.keyboard.up(key)
  }
}

export async function screenByTablet(page, shots) {
  const profiles = new EffectProfiles(undefined)
  assert.equal((await look(page)).up, false, 'nobody finds a screen they did not ask for')
  profiles.enter(ABYSSAL)
  const drawn = new EffectsTablet(profiles, { snapshot: () => ({ enabled: true, offsetMs: 0 }), activate() {} }), spot = (on, id) => drawn.view(on).buttons.find(b => b.id === id)
  await tablet(page, true)
  await press(page, await openTab(page, 'comfort')); await press(page, { x: 392, y: 400, width: 344, height: 58 }); await press(page, { x: 392, y: 452, width: 344, height: 38 })
  // The sky's page comes first everywhere since the sky has a game of its own (#514); the sea's effects are a button on it.
  assert.equal(await pageOf(page), 'sky'); await press(page, { x: 392, y: 318, width: 344, height: 60 })
  assert.equal(await pageOf(page), 'effects', 'the sea has effects of its own')
  await press(page, spot('effects', 'go|effects-screen')); assert.equal(await pageOf(page), 'effects-screen')
  await press(page, spot('effects-screen', 'screen|shape-three'))
  await shows(page, { up: true, screens: 3, effects: 2 })
  assert.equal((await look(page)).broken, '', 'it can be drawn')
  if (shots) { await page.waitForTimeout(1500); await page.screenshot({ path: shots + '/holodeck-theatre-three.png' }) }
  await press(page, spot('effects-screen', 'turn|screen')); await shows(page, { on: false, up: false })
  await press(page, await openTab(page, 'powers')); await tablet(page, false)
  console.log('PASS the theatre screen is hung and taken down from the tablet')
}

/** For somebody in a room whose film is playing. Return to the authored cinema viewpoint. */
export async function filmOnTheScreen(page, shots) {
  // Slow pictures here take longer than the film does.
  const goesRound = on => page.locator('#shared-media-video').evaluate((video, on) => { video.loop = on }, on)
  await goesRound(true); await down(page)
  await shows(page, { world: 'abyssal', on: false, up: false })
  // A temporary gap in decoded frames (as when the looping film seeks) is not
  // a new selection. Exercise that gap after arriving with the same film.
  const video = page.locator('#shared-media-video')
  await video.evaluate(el => Object.defineProperty(el, 'readyState', { configurable: true, get: () => 1 }))
  try { await settle(page, 6) } finally { await video.evaluate(el => { delete el.readyState }) }
  await settle(page, 6)
  assert.equal(await page.locator('#theatre-panel input[type=checkbox]').isChecked(), false, 'buffering an existing film does not open the screen')
  assert.equal((await look(page)).up, false, 'a film that was on already opens no screen')
  await turn(page); await shows(page, { up: true, showing: 'film', screens: 1 })
  await until(page, 'the film’s light', () => JSON.parse(document.querySelector('#world').dataset.theatre).tone.some(v => v > 0.1))
  assert.equal((await look(page)).broken, '')
  assert.equal(await page.locator('#world').getAttribute('data-cinema-visible'), 'false', 'it is drawn once')
  if (shots) { await page.waitForTimeout(1500); await page.screenshot({ path: shots + '/holodeck-theatre-film.png' }) }
  const paused = wanted => until(page, wanted ? 'paused' : 'playing', wanted => document.querySelector('#shared-media-video').paused === wanted, wanted)
  await paused(false)
  // Pressed in such a gap it is still the film that pauses, and not the library that opens.
  await video.evaluate(el => Object.defineProperty(el, 'readyState', { configurable: true, get: () => 1 }))
  try { await pressIt(page, ['Shift']); await paused(true) } finally { await video.evaluate(el => { delete el.readyState }) }
  await pressIt(page); await paused(false)
  // It was short: the next one of its folder follows, and off is off.
  const title = await page.locator('#media-browser-now-title').textContent()
  // It ends in such a gap too, as on a slow headset: that is still the end of a film.
  await video.evaluate(el => Object.defineProperty(el, 'readyState', { configurable: true, get: () => 1 }))
  await settle(page, 6); assert.equal((await look(page)).showing, 'film', 'its last picture stays up')
  await until(page, 'the current film is seekable before advancing', title => {
    const video = document.querySelector('#shared-media-video')
    const now = document.querySelector('#media-browser-now-title').textContent
    if (now !== title || !video || video.readyState < 1 || !Number.isFinite(video.duration) || video.duration <= 0.4) return false
    const end = video.duration - 0.4
    if (!Array.from({ length: video.seekable.length }, (_, i) => i).some(i => video.seekable.start(i) <= end && video.seekable.end(i) >= end)) return false
    // Seek and release the loop together: an ended event must not replace the
    // source between two browser calls and leave us seeking the next fixture.
    video.currentTime = end
    video.loop = false
    return true
  }, title, 30000)
  try { await until(page, 'the one that follows', title => { const now = document.querySelector('#media-browser-now-title').textContent; return !!now && now !== title }, title, 60000) } finally { await video.evaluate(el => { delete el.readyState }) }
  await until(page, 'the next one', title => { const now = document.querySelector('#media-browser-now-title').textContent, video = document.querySelector('#shared-media-video'); return !!now && now !== title && video.currentTime > 0.2 && !video.paused }, title, 60000)
  await shows(page, { up: true, showing: 'film' })
  await turn(page); await shows(page, { on: false, up: false })
  // The joined room's cinema is not at the hub spawn. Restore the authored
  // viewpoint before the remaining browser checks sample that cinema's pixels.
  const canvas = page.locator('#world')
  const reset = Number(await canvas.getAttribute('data-reset-count') ?? 0)
  const roomRevision = await canvas.getAttribute('data-room-revision')
  assert.ok(roomRevision, 'the theatre visit stayed in the joined room')
  await page.locator('#reset').evaluate(button => button.click())
  await until(page, 'the joined Media Room spawn after theatre', (before) => {
    const { resetCount, zone } = document.querySelector('#world').dataset
    return Number(resetCount ?? 0) > before && zone === 'media-room'
  }, reset)
  assert.equal(await canvas.getAttribute('data-room-revision'), roomRevision)
  console.log('PASS a film shows on the theatre screen, a press pauses it, and the next video of its folder follows')
}

/** In a headset: a trigger on the screen. `eyes`: where they are in the sea. */
export async function screenInXR(page, eyes) {
  const alreadyHeld = await page.locator('#world').getAttribute('data-xr-tool') === 'tablet'
  await turn(page); await shows(page, { up: true, effects: 2 })
  const { pressed, showing, aspect, broken } = await look(page), [big] = hangScreens(ABYSSAL.screens.spots[0], { screenShape: 'one', screenSize: 0.6 }, aspect, ground)
  assert.equal(broken, '')
  await page.evaluate(async way => {
    const device = window.__holodeckTestDevice, { right } = device.controllers, session = window.__holodeckTestSession, was = right.position.clone?.() ?? { ...right.position }
    const frames = async n => { for (let i = 0; i < n; i++) await new Promise(resolve => session.requestAnimationFrame(resolve)) }
    const hand = [0, -0.15, 0.3], from = way.map((v, i) => v - hand[i]), far = Math.hypot(...from), [x, y, z] = [from[0] / far, from[1] / far, -from[2] / far], long = Math.hypot(y, x, 1 - z)
    // Before the chest: a hand exactly where the eyes are has no place on the picture, and Babylon's pointer then stops the frames.
    right.position.set(device.position.x + hand[0], device.position.y + hand[1], device.position.z - hand[2]); right.quaternion.set(y / long, -x / long, 0, (1 - z) / long)
    await frames(3); right.updateButtonValue('trigger', 1); await frames(3); right.updateButtonValue('trigger', 0); await frames(3)
    right.quaternion.set(0, 0, 0, 1); right.position.set(was.x, was.y, was.z)
  }, big.position.map((v, i) => v - eyes[i]))
  await shows(page, { pressed: pressed + 1 })
  if (showing === 'card') {
    await until(page, 'the library', () => document.querySelector('#world').dataset.xrTabletPage === 'library')
    if (!alreadyHeld) {
      await stickTwice(page)
      await until(page, 'the theatre tablet stowed again', () => document.querySelector('#world').dataset.xrTool === 'none')
    }
  }
  // Its light goes out over twenty frames at least, and a slow runner can take seconds over each of them here.
  await turn(page); await shows(page, { on: false }); await shows(page, { up: false }, 180000)
  console.log('PASS emulated Quest answers a trigger on the theatre screen, with ' + showing + ' on it')
}
