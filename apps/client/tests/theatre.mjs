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
const shows = (page, wanted) => until(page, 'the screen: ' + JSON.stringify(wanted), wanted => { const now = JSON.parse(document.querySelector('#world').dataset.theatre); return Object.entries(wanted).every(([key, value]) => now[key] === value) }, wanted)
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
  await press(page, await openTab(page, 'looks')); await press(page, { x: 392, y: 452, width: 344, height: 38 })
  assert.equal(await pageOf(page), 'effects', 'the sea has effects of its own, not skies')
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
  // TEMPORARY: which presses reach the film, and what stands in the way of the others.
  await page.evaluate(() => { const video = document.querySelector('#shared-media-video'), canvas = document.querySelector('#world'), said = window.__said = [], say = what => said.push(Math.round(performance.now()) + ' ' + what)
    for (const type of ['play', 'pause', 'seeking', 'ended', 'waiting', 'emptied']) video.addEventListener(type, () => say(type))
    for (const type of ['pointerdown', 'pointerup', 'pointermove', 'keydown', 'keyup']) window.addEventListener(type, event => { if (type !== 'pointermove' || event.buttons) say([type, event.isTrusted ? 'real' : 'made', event.target.id || event.target.tagName, event.code ?? event.pointerId, Math.round(event.clientX ?? 0), Math.round(event.clientY ?? 0), event.shiftKey].join(':')) }, true) })
  let missed = 0
  for (let i = 0; i < 8; i++) {
    const was = await page.locator('#shared-media-video').evaluate(video => video.paused), before = await look(page)
    await page.evaluate(() => { window.__said.length = 0 })
    await pressIt(page, i % 2 ? [] : ['Shift'])
    const changed = await page.waitForFunction(was => document.querySelector('#shared-media-video').paused !== was, was, { timeout: 15000 }).then(() => true, () => false)
    if (!changed) missed++
    console.log('DIAG', i, changed, JSON.stringify({ was, before: before.point, pressed: before.pressed, now: await look(page), at: await page.evaluate(() => { const { abyssalAt, cameraX, cameraZ, playedBy, abyssalPlayer } = document.querySelector('#world').dataset; return { abyssalAt, cameraX, cameraZ, playedBy, abyssalPlayer, focus: document.activeElement.id || document.activeElement.tagName, said: window.__said.slice(0, 40) } }) }))
  }
  console.log('DIAG missed', missed)
  await new Promise(done => setTimeout(done, 500)); process.exit(1)
  // It was short: the next one of its folder follows, and off is off.
  const title = await page.locator('#media-browser-now-title').textContent()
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
    const far = Math.hypot(...way), [x, y, z] = [way[0] / far, way[1] / far, -way[2] / far], long = Math.hypot(y, x, 1 - z)
    right.position.set(device.position.x, device.position.y, device.position.z); right.quaternion.set(y / long, -x / long, 0, (1 - z) / long)
    await frames(3); right.updateButtonValue('trigger', 1); await frames(3); right.updateButtonValue('trigger', 0); await frames(3)
    right.quaternion.set(0, 0, 0, 1); right.position.set(was.x, was.y, was.z)
  }, big.position.map((v, i) => v - eyes[i]))
  await shows(page, { pressed: pressed + 1 })
  if (showing === 'card') {
    await until(page, 'the library', () => document.querySelector('#world').dataset.xrTabletPage === 'library')
    if (!alreadyHeld) {
      await page.evaluate(async () => {
        const side = document.querySelector('#world').dataset.xrTabletHolder
        if (side !== 'left' && side !== 'right') throw new Error('The Library tablet has no controller holder')
        const controller = window.__holodeckTestDevice.controllers[side]
        const session = window.__holodeckTestSession
        const button = side === 'left' ? 'y-button' : 'b-button'
        const frames = async () => { for (let i = 0; i < 3; i++) await new Promise(resolve => session.requestAnimationFrame(resolve)) }
        controller.updateButtonValue(button, 1)
        try { await frames() } finally { controller.updateButtonValue(button, 0) }
        await frames()
      })
      await until(page, 'the theatre tablet stowed again', () => document.querySelector('#world').dataset.xrTool === 'none')
    }
  }
  await turn(page); await shows(page, { on: false, up: false })
  console.log('PASS emulated Quest answers a trigger on the theatre screen, with ' + showing + ' on it')
}
