// WizBattle, in the page and in an emulated headset: up Splice Avenue to Cube World's door, past the doorman, out of one round,
// one mutation, into the next, and out again; then a headset steps into the gate, opens a match, and the page comes to it from
// elsewhere in the room: two people in one arena, through the room service.
import { stickTwice } from './stick-twice.mjs'
import assert from 'node:assert/strict'
import { goTo, tap } from './page-tools.mjs'
import { ringSigns } from '../../../packages/superfamous/town.ts'
import { WIZ_SPACE, wizGatePoint } from '../src/spaceLayout.ts'
import { BOX, boxSpot } from '../src/wizArena.ts'
import { RACK, rackButtons } from '../src/wizRack.ts'
import { arenaOf } from '../../../packages/wizbattle/arena.ts'
import { codeOf } from '../../../packages/wizbattle/builds.ts'
import { click, stepInto } from './city-town.mjs'
import { copied, keepCopies } from './friends.mjs'

const told = page => page.evaluate(() => { const { zone, town, superfamousPlace, wizbattle, xrPoseX, xrPoseY, xrPoseZ } = document.querySelector('#world').dataset; return { zone, town, superfamousPlace, wizbattle: wizbattle ? JSON.parse(wizbattle) : null, xr: [xrPoseX, xrPoseY, xrPoseZ].map(Number) } })
async function until(page, what, test, arg, timeout = 60000) {
  try { await page.waitForFunction(test, arg, { timeout }) } catch (error) { console.error('WizBattle: waiting for ' + what, JSON.stringify(await told(page))); throw error }
}
const isIn = (page, zone) => until(page, 'zone ' + zone, zone => document.querySelector('#world').dataset.zone === zone, zone)
/** Waits for what the match says about itself: every key of `want` as given. */
const says = (page, want, timeout) => until(page, JSON.stringify(want), want => { const now = JSON.parse(document.querySelector('#world').dataset.wizbattle ?? 'null'); return !!now && Object.entries(want).every(([key, value]) => JSON.stringify(now[key]) === JSON.stringify(value)) }, want, timeout)
/** The console hangs this far ahead of whoever has just come in; a button's middle, in metres right of and over the console's own. */
const CONSOLE_AHEAD = 3.3, CONSOLE_UP = 1.68, button = (x, y) => [(x / 1280 - 0.5) * 2.75, (0.5 - y / 860) * 2.75 * 860 / 1280]
const PEOPLE = button(631, 764), LAB = button(921, 764), OPEN = button(340, 764), NO_BOTS = button(463, 270), ONE = button(470, 326), EASY = button(545, 418), EVERYBODY_IN = button(315, 772), INVITE = button(748, 772), SEVEN = button(420 + 6 * 114 + 50, 326), HARD = button(420 + 2 * 268 + 125, 418), FIRST = button(612, 602), THIRD = button(1014, 602)
/** The same for what the Laboratory says about itself, while somebody is in it. */
const lab = (page, want, timeout) => until(page, 'the Laboratory: ' + JSON.stringify(want), want => { const now = JSON.parse(document.querySelector('#world').dataset.wizbattle ?? 'null')?.lab; return !!now && Object.entries(want).every(([key, value]) => JSON.stringify(now[key]) === JSON.stringify(value)) }, want, timeout)

/** In a battle there is the picture and nothing of the page round it, wherever somebody looks or tabs to. */
async function onlyTheBattle(page) {
  await says(page, { view: 'battle' })
  await until(page, 'the picture over the whole window', () => { const { left, top, width, height } = document.querySelector('#world').getBoundingClientRect(); return left === 0 && top === 0 && Math.abs(width - innerWidth) < 1 && Math.abs(height - innerHeight) < 1 })
  const strays = await page.evaluate(() => {
    const out = new Set(), name = node => node.id || node.className || node.tagName
    for (let x = 1; x < 40; x++) for (let y = 1; y < 24; y++) { const node = document.elementFromPoint(x / 40 * innerWidth, y / 24 * innerHeight); if (node && node.id !== 'world' && !node.closest('.wiz-ui')) out.add(name(node)) }
    for (const node of document.querySelectorAll('button, a, input, select, summary, dialog')) if (!node.closest('.wiz-ui') && node.checkVisibility({ visibilityProperty: true })) out.add(name(node))
    return [...out]
  })
  assert.deepEqual(strays, [], 'nothing of the page shows in a battle')
}
/** A phone on its side: two thumbs walk, look and shoot, no button is off the glass or under another, and a pause brings the page back. */
async function playByThumb(page, picture) {
  const size = page.viewportSize()
  await page.setViewportSize({ width: 844, height: 390 })
  await page.locator('#world').focus(); await page.keyboard.press('Enter')
  await says(page, { mode: 'fight', box: false, phase: 'live', fighters: 2 })
  const touch = (type, selector, [x, y], id) => page.evaluate(([type, selector, x, y, id]) => { document.querySelector(selector).dispatchEvent(new PointerEvent(type, { pointerType: 'touch', pointerId: id, clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true, cancelable: true })) }, [type, selector, x, y, id])
  await touch('pointerdown', '#world', [420, 200], 11); await touch('pointerup', '#world', [420, 200], 11)
  await says(page, { hold: 'touch' }); await page.locator('.wiz-touch').waitFor({ state: 'visible' })
  await onlyTheBattle(page)
  const boxes = await page.evaluate(() => [...document.querySelectorAll('.wiz-touch__button, .wiz-touch__pause')].filter(b => b.checkVisibility()).map(b => { const { left, top, width, height } = b.getBoundingClientRect(); return { name: b.className, x: left + width / 2, y: top + height / 2, r: width / 2 } }))
  assert.ok(boxes.length >= 4, JSON.stringify(boxes))
  for (const b of boxes) { assert.ok(b.r >= 22 && b.x - b.r >= -1 && b.y - b.r >= -1 && b.x + b.r <= 845 && b.y + b.r <= 391, 'on the glass: ' + JSON.stringify(b)); for (const o of boxes) if (o !== b) assert.ok(Math.hypot(o.x - b.x, o.y - b.y) > (o.r + b.r) * 0.94, JSON.stringify([b, o])) }
  const before = (await told(page)).wizbattle
  await touch('pointerdown', '.wiz-touch', [130, 290], 12); await touch('pointermove', '.wiz-touch', [130, 230], 12)
  await touch('pointerdown', '.wiz-touch', [560, 150], 13); await touch('pointermove', '.wiz-touch', [640, 150], 13)
  await until(page, 'two thumbs', was => { const { at, yaw } = JSON.parse(document.querySelector('#world').dataset.wizbattle); return Math.hypot(at[0] - was.at[0], at[2] - was.at[2]) > 0.8 && yaw !== was.yaw }, before)
  await touch('pointerdown', '.is-fire', [boxes[0].x, boxes[0].y], 14); await picture('thumbs')
  for (const id of [12, 13, 14]) await touch('pointerup', '.wiz-touch', [400, 200], id)
  // Behind their mutant and back, by the button for it.
  await page.locator('.wiz-touch__pause.is-view').click(); await says(page, { third: true }); await page.locator('.wiz-touch__pause.is-view').click(); await says(page, { third: false })
  await page.locator('.wiz-touch__pause:not(.is-view)').click()
  await says(page, { paused: true, view: 'paused' })
  await page.locator('.wiz-pause').waitFor({ state: 'visible' }); await page.locator('.topbar').waitFor({ state: 'visible' })
  await page.getByRole('button', { name: 'Settings', exact: true }).click(); await page.locator('input[name=wiz-fov]').waitFor({ state: 'visible' }); await picture('settings')
  const slime = page.getByLabel('Slime effects', { exact: true })
  assert.equal(await slime.locator('option:checked').textContent(), 'Low')
  await slime.selectOption({ label: 'Off' })
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('holodeck.wizbattle.options.v1')).slime), 'off')
  await slime.selectOption({ label: 'Low' })
  await page.getByRole('button', { name: 'End the match', exact: true }).click()
  await says(page, { mode: 'result', view: 'between' })
  await page.setViewportSize(size)
  await page.locator('#world').focus(); await page.keyboard.press('ArrowDown'); await says(page, { hold: 'keys' })
}
/** What somebody's own body is up to: every key of `want` as given, or as large. */
const moves = (page, want, timeout) => until(page, 'moving: ' + JSON.stringify(want), want => { const now = JSON.parse(document.querySelector('#world').dataset.wizbattle ?? 'null')?.move; return !!now && Object.entries(want).every(([key, value]) => typeof value === 'number' ? now[key] >= value : now[key] === value) }, want, timeout)
/** Every way of getting about that is not done on legs, by its key: a tongue on a dummy, a crouch and a leap, a jet, a blink and what it leaves, and a tunnel. */
async function getAbout(page, picture, wear) {
  await wear(['grapple-tongue', 'grapple-tongue', 'rocket-butt', 'blink'])
  await page.keyboard.down('c')
  try { await moves(page, { licks: true, licked: true }) } finally { await page.keyboard.up('c') }
  await picture('tongue')
  await page.keyboard.down('Space')
  try { await moves(page, { jet: true }); await picture('jetpack') } finally { await page.keyboard.up('Space') }
  await moves(page, { jet: false })
  await page.keyboard.press('Shift'); await until(page, 'something left behind', () => JSON.parse(document.querySelector('#world').dataset.wizbattle).echoes > 0)
  await wear(['frog-legs', 'frog-legs', 'burrow', 'burrow'])
  await page.keyboard.down('Space')
  try { await moves(page, { charge: 1 }); await picture('crouch') } finally { await page.keyboard.up('Space') }
  await moves(page, { leap: 0 })
  // Back on its feet by itself, however often it bounces first.
  await until(page, 'a floor', () => JSON.parse(document.querySelector('#world').dataset.wizbattle).move.leap === -1)
  await page.keyboard.down('Shift')
  try { await moves(page, { under: true }); await picture('tunnel') } finally { await page.keyboard.up('Shift') }
  await moves(page, { under: false })
}
/** The Laboratory by its button on the console: a build out of a friend's code, a dummy shot with it, the room put straight, and out. */
async function experiment(page, picture) {
  await click(page, [LAB[0], LAB[1] + CONSOLE_UP - 1.65, CONSOLE_AHEAD], -0.04)
  await says(page, { mode: 'fight', box: false, taken: [] }); await lab(page, { open: true, manner: 'still' })
  await page.locator('#world').focus()
  // By the arrow keys, as somebody without a mouse has it: to the builds, and there to where a code goes in.
  const to = async (id, way) => {
    for (let step = 0, now = (await told(page)).wizbattle.focus; step < 12 && now !== id; step++) {
      await page.keyboard.press(way)
      await until(page, 'a step from ' + now, now => JSON.parse(document.querySelector('#world').dataset.wizbattle).focus !== now, now)
      now = (await told(page)).wizbattle.focus
    }
    assert.equal((await told(page)).wizbattle.focus, id)
  }
  await to('tab:builds', 'ArrowDown'); await page.keyboard.press('Enter'); await lab(page, { page: 'builds' }); await picture('laboratory')
  await to('copy', 'ArrowDown'); await to('type', 'ArrowRight'); await page.keyboard.press('Enter')
  const code = page.locator('.wiz-code'), field = code.locator('input'), build = ['rubber-riot', 'multiball', 'hot-potato'], use = code.getByRole('button', { name: 'Put it on', exact: true })
  await code.waitFor({ state: 'visible' })
  await field.fill(codeOf(build).slice(0, -1)); await use.click(); assert.match(await code.locator('[role=status]').textContent(), /\w/); await says(page, { taken: [] })
  await field.fill(codeOf(build)); await use.click(); await code.waitFor({ state: 'hidden' })
  await until(page, 'the whole build', all => { const { taken } = JSON.parse(document.querySelector('#world').dataset.wizbattle); return all.every(id => taken.includes(id)) && taken.length === all.length }, build)
  // The rack away, a dummy straight ahead, and everything as it was at one key.
  // A test's mouse jumps when it is taken, and with it the eyes: here it is not.
  await page.evaluate(() => { document.querySelector('#world').requestPointerLock = () => Promise.reject(Error('Not here')) })
  await page.locator('#world').focus(); await page.keyboard.press('Tab'); await lab(page, { open: false }); await onlyTheBattle(page)
  await page.mouse.down()
  try { await until(page, 'a dummy hit', () => JSON.parse(document.querySelector('#world').dataset.wizbattle).lab.best > 0) } finally { await page.mouse.up() }
  await picture('dummies')
  await page.keyboard.press('t'); await lab(page, { best: 0 }); assert.equal((await told(page)).wizbattle.taken.length, build.length)
  await getAbout(page, picture, async build => {
    await page.keyboard.press('Tab'); await lab(page, { open: true }); await to('copy', 'ArrowDown'); await to('type', 'ArrowRight'); await page.keyboard.press('Enter'); await code.waitFor({ state: 'visible' })
    await field.fill(codeOf(build)); await use.click(); await code.waitFor({ state: 'hidden' }); await page.locator('#world').focus(); await page.keyboard.press('Tab'); await lab(page, { open: false }); await page.keyboard.press('t'); await lab(page, { best: 0 })
  })
  await page.keyboard.press('g'); await says(page, { mode: 'setup', box: true }); assert.equal((await told(page)).wizbattle.lab, null)
  await page.evaluate(() => { delete document.querySelector('#world').requestPointerLock })
}

export async function playWizBattle(page, shots) {
  const picture = async name => { if (shots) await page.screenshot({ path: shots + '/holodeck-wizbattle-' + name + '.png' }) }
  // From the middle of the city, by Cube World's own sign.
  await page.locator('#world').focus()
  const sign = ringSigns().find(s => s.place.id === 'cube-world')
  await click(page, [sign.at[0], sign.at[1] - 1.75, sign.at[2]], Math.atan2(0.95, 20))
  await until(page, 'Cube World\'s front', () => document.querySelector('#world').dataset.superfamousPlace === 'cube-world')
  await page.waitForTimeout(500)
  await stepInto(page, 'w', 'cube-world')
  await page.waitForTimeout(700); await picture('studio')
  // Approach the real gate with the supported unlocked mouse fallback.
  const { x, y, width, height } = await page.locator('#world').boundingBox(), middle = [x + width / 2, y + height / 2]
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
  const eyes = () => page.evaluate(() => { const d = document.querySelector('#world').dataset; return { x: Number(d.cameraX), y: Number(d.cameraY), z: Number(d.cameraZ), yaw: Number(d.cameraYaw), pitch: -Number(d.cameraPitch) } })
  const turned = before => page.waitForFunction(yaw => {
    const angle = Number(document.querySelector('#world').dataset.cameraYaw) - yaw
    return Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) > 0.002
  }, before, { timeout: 15000 })
  // An absolute CDP mouse sweep under native lock can jump the view. Use the
  // supported unlocked fallback, measuring actual camera heading instead of
  // blindly clicking the floor (which can teleport away from the gate).
  await page.evaluate(() => { document.querySelector('#world').requestPointerLock = () => Promise.reject(Error('Not here')) })
  const target = wizGatePoint([0, 1.4, 0.3]), focal = height / (2 * Math.tan(0.4))
  const drag = async (pixels) => {
    const before = (await eyes()).yaw
    await page.mouse.move(...middle); await page.mouse.down()
    try { await page.mouse.move(middle[0] + pixels, middle[1], { steps: 4 }) } finally { await page.mouse.up() }
    await turned(before); await page.waitForTimeout(700)
    return wrap((await eyes()).yaw - before)
  }
  try {
    // The first drag establishes that normal mouse looking still works after
    // release, including the sign of the actual camera turn.
    const sense = Math.sign(await drag(50))
    for (let turn = 0; turn < 40 && await page.locator('#world').getAttribute('data-zone') === 'cube-world'; turn++) {
      const { x, y, z, yaw, pitch } = await eyes(), dx = target[0] - x, dy = target[1] - y, dz = target[2] - z
      const right = dx * Math.cos(yaw) - dz * Math.sin(yaw), ahead = dx * Math.sin(yaw) + dz * Math.cos(yaw)
      const vertical = dy * Math.cos(pitch) - ahead * Math.sin(pitch), depth = ahead * Math.cos(pitch) + dy * Math.sin(pitch)
      if (depth > 0 && Math.abs(right / depth * focal) < width / 2 - 12 && Math.abs(vertical / depth * focal) < height / 2 - 12) {
        await click(page, [right, dy, ahead], pitch); await page.waitForTimeout(700)
        if (await page.locator('#world').getAttribute('data-zone') !== 'cube-world') break
      } else {
        const error = wrap(Math.atan2(dx, dz) - yaw)
        await drag(sense * Math.sign(error || 1) * Math.max(16, Math.min(100, Math.abs(error) * 75)))
      }
    }
  } finally { await page.evaluate(() => { delete document.querySelector('#world').requestPointerLock }) }
  await isIn(page, 'wizbattle'); await says(page, { mode: 'setup', box: true })
  await picture('console')
  for (const [x, y] of [ONE, EASY]) await click(page, [x, y + CONSOLE_UP - 1.65, CONSOLE_AHEAD], -0.04)
  await until(page, 'one easy bot', () => { const { bots, skill } = JSON.parse(document.querySelector('#world').dataset.wizbattle).setup; return bots === 1 && skill === 'easy' })
  await playByThumb(page, picture)
  // Back to the console by its own button, and in again with a mouse and keys.
  await page.keyboard.press('ArrowRight'); await until(page, 'the way to the settings of a match', () => JSON.parse(document.querySelector('#world').dataset.wizbattle).focus === 'setup')
  await page.keyboard.press('Enter'); await says(page, { mode: 'setup', box: true })
  await experiment(page, picture)
  for (const [x, y] of [SEVEN, HARD, THIRD]) await click(page, [x, y + CONSOLE_UP - 1.65, CONSOLE_AHEAD], -0.04)
  await until(page, 'seven hard bots', () => { const { bots, skill } = JSON.parse(document.querySelector('#world').dataset.wizbattle).setup; return bots === 7 && skill === 'hard' }); await says(page, { sees: 'third' })
  await page.keyboard.press('Enter')
  await says(page, { mode: 'fight', box: false, phase: 'live', fighters: 8 })
  await onlyTheBattle(page)
  // In third person, as was set; one key goes through their own eyes and back.
  await says(page, { third: true }); await picture('third-person')
  await page.keyboard.press('v'); await says(page, { third: false, sees: 'first' }); await picture('fight')
  // Which way is chosen, not whose back is in view: a slow computer gives the seven time to knock them out in between, and then there is none.
  await page.keyboard.press('v'); await says(page, { sees: 'third' })
  // Letting go stops it and brings the page back; one press and there is only the battle again.
  await page.keyboard.press('Escape'); await says(page, { paused: true, view: 'paused' }); await page.locator('.topbar').waitFor({ state: 'visible' })
  // The browser may only now hand over the mouse that was asked for before: a pause stays one all the same.
  await page.waitForTimeout(1500); await says(page, { paused: true, view: 'paused' })
  await page.getByRole('button', { name: 'Back to the battle', exact: true }).click(); await says(page, { paused: false, view: 'battle' })
  // Standing still against seven of them ends one way, and that is where the game starts. Now and then the seven see to each other first, and it takes another round: on a slow computer one alone can last three minutes.
  await until(page, 'a fall and three mutations', () => { const { box, offer } = JSON.parse(document.querySelector('#world').dataset.wizbattle); return box && offer.length === 3 }, undefined, 480000)
  await picture('mutations')
  const { offer: [, second], round: fell } = (await told(page)).wizbattle
  await page.keyboard.press('2')
  await says(page, { taken: [second], offer: [], falls: 1 })
  // The others fight it out, everybody but the winner grows something, and all eight go in again.
  await until(page, 'the next round', ([second, fell]) => { const { box, round, left, taken, health, phase } = JSON.parse(document.querySelector('#world').dataset.wizbattle); return !box && round === fell + 1 && left === 8 && health > 0 && taken[0] === second && phase !== 'won' }, [second, fell], 240000)
  await page.keyboard.press('g')
  await says(page, { mode: 'result', box: true, phase: 'over', view: 'between' })
  await page.locator('.topbar').waitFor({ state: 'visible' })
  await picture('result')
  await page.keyboard.press('v'); await says(page, { sees: 'first' })
  await page.keyboard.press('x')
  await isIn(page, 'cube-world')
  assert.equal((await told(page)).wizbattle, null)
  // Cube World was entered from the street, and still leads back out to it.
  await goTo(page, 'city'); await isIn(page, 'superfamous')
  console.log('PASS WizBattle: in by Cube World\'s door on Splice Avenue, a round by thumb on a phone\'s screen with nothing round it, a match against seven bots in third person, a pause and back, a build tried in the Laboratory by a code, out of a round, the second of three mutations, the next round, the result and out')
}

/** Last in a session: a match turns the wearer's world to face where they were put. `friend` is a page in the same room, and `bring` has somebody without an account open a link. */
export async function fightInXR(page, friend, bring) {
  // The emulator catches what goes wrong in a headset's frame and only writes it down.
  const logged = []
  page.on('console', message => { if (message.type() === 'error') logged.push(message.text().slice(0, 300)) })
  const frames = count => page.evaluate(count => new Promise(resolve => { const session = window.__holodeckTestSession, tick = () => --count > 0 ? session.requestAnimationFrame(tick) : resolve(); session.requestAnimationFrame(tick) }), count)
  const pose = async () => (await told(page)).xr
  const shift = async (x, z) => { await page.evaluate(([x, z]) => { const { position } = window.__holodeckTestDevice; position.x += x; position.z -= z }, [x, z]); await frames(4) }
  await page.evaluate(() => { window.__holodeckTestDevice.quaternion.set(0, 0, 0, 1); document.querySelector('[data-go="city"]').click() }); await isIn(page, 'superfamous')
  await goTo(page, 'hall'); await isIn(page, 'hub'); await frames(4)
  // What came before may have turned the tracking space: a short step says by how much.
  const a = await pose(); await shift(0.5, 0); const b = await pose(), c = (b[0] - a[0]) / 0.5, s = (b[2] - a[2]) / 0.5
  assert.ok(Math.abs(Math.hypot(c, s) - 1) < 0.05, 'the step was seen: ' + JSON.stringify([a, b]))
  const go = async ([x, , z]) => { const at = await pose(), dx = x - at[0], dz = z - at[2]; await shift(c * dx + s * dz, -s * dx + c * dz) }
  await go(wizGatePoint([0, 0, -1])); await isIn(page, 'cube-world'); await frames(4)
  await go(wizGatePoint([0, 0, -0.05]))
  await isIn(page, 'wizbattle'); await says(page, { mode: 'setup', box: true }); await frames(6)
  // The wearer faces the console: point the right hand at one of its buttons and pull.
  let eyes = await pose(); const spot = boxSpot(arenaOf('undergloop')), at = spot.map((v, i) => v + WIZ_SPACE.origin[i])
  assert.ok(Math.hypot(eyes[0] - at[0], eyes[2] - at[2]) < 0.4 && eyes[1] > at[1] + 1.2 && eyes[1] < at[1] + 2.1, 'on the floor of the box: ' + JSON.stringify([eyes, at]))
  // A little ahead of the eyes and under them: a hand exactly in the eyes has no place on the picture, and Babylon's pointer stops the headset on that.
  const HAND = [-0.15, 0.3]
  /** The right hand at something so far right of, above and ahead of the eyes, and its trigger once the game says it points there. */
  const reach = async (way, aimed, done) => {
    await page.evaluate(([right, up, ahead, below, before]) => {
      const { position, controllers } = window.__holodeckTestDevice, hand = controllers.right, yaw = -Math.atan2(right, ahead) / 2, pitch = Math.atan2(up, Math.hypot(right, ahead)) / 2
      hand.position.set(position.x, position.y + below, position.z - before)
      hand.quaternion.set(Math.cos(yaw) * Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch), -Math.sin(yaw) * Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
    }, [way[0], way[1] - HAND[0], way[2] - HAND[1], ...HAND])
    await aimed()
    await page.evaluate(() => window.__holodeckTestDevice.controllers.right.updateButtonValue('trigger', 1)); await frames(3)
    try { await done() } finally { await page.evaluate(() => window.__holodeckTestDevice.controllers.right.updateButtonValue('trigger', 0)); await frames(4) }
  }
  const pull = (id, [x, y], want) => reach([at[0] + x - eyes[0], at[1] + BOX.floor - spot[1] + CONSOLE_UP + y - eyes[1], at[2] + CONSOLE_AHEAD - eyes[2]], () => says(page, { pointed: id }), () => says(page, want))
  // The Laboratory: its rack hangs straight ahead of whoever steps in, a little under the eyes.
  const mix = async (id, want) => {
    const { taken, lab: { page: hung, place } } = (await told(page)).wizbattle, b = rackButtons({ page: hung, sheet: 0, taken, kept: [], offer: [] }).find(b => b.id === id), scale = place.wide / RACK.width
    await reach([(b.x + b.w / 2 - RACK.width / 2) * scale * place.size, (place.tall / 2 - (b.y + b.h / 2) * scale) * place.size - 0.08 * place.far, place.far], () => lab(page, { pointed: id }), () => says(page, want))
  }
  // In third person that is a table: whoever stands at it is not moved by anything, and their mutant walks on it.
  await pull('view-third', THIRD, { sees: 'third' }); eyes = await pose()
  await pull('lab', LAB, { mode: 'fight', box: false, taken: [], table: true }); await lab(page, { open: true }); await frames(6)
  await mix('grow:multiball', { taken: ['multiball'] })
  // A tongue is B's, once there is one, and B still opens nothing.
  await mix('tab:move', {}); await lab(page, { page: 'move' }); await mix('grow:grapple-tongue', { taken: ['multiball', 'grapple-tongue'] });
  await page.evaluate(() => window.__holodeckTestDevice.controllers.right.updateButtonValue('b-button', 1))
  try { await moves(page, { licks: true, licked: true }) } finally { await page.evaluate(() => window.__holodeckTestDevice.controllers.right.updateButtonValue('b-button', 0)) }
  assert.equal(await page.locator('#world').getAttribute('data-xr-tool'), 'none', 'B opens nothing where it is a tongue')
  const stood = (await told(page)).wizbattle.at, walk = (x, y) => page.evaluate(([x, y]) => window.__holodeckTestDevice.controllers.left.updateAxes('thumbstick', x, y), [x, y])
  await walk(0, -1)
  try { await until(page, 'a walk on the table', from => { const { at } = JSON.parse(document.querySelector('#world').dataset.wizbattle); return Math.hypot(at[0] - from[0], at[2] - from[2]) > 2 }, stood) } finally { await walk(0, 0) }
  const still = await pose(); assert.ok(Math.hypot(...still.map((v, i) => v - eyes[i])) < 0.02, 'the wearer stands where they stood: ' + JSON.stringify([eyes, still]))
  await mix('leave', { mode: 'setup', box: true, lab: null, table: false }); await frames(6)
  await pull('view-first', FIRST, { sees: 'first' })
  eyes = await pose()
  await pull('people', PEOPLE, { page: 'hall', line: 'on', tables: 0 })
  await pull('open', OPEN, { page: 'lobby', tables: 1, people: 1 })
  await pull('bots-0', NO_BOTS, { page: 'lobby', pointed: 'bots-0' })
  // A friend with no account, asked over from the console: the link leads straight to this match.
  await keepCopies(page)
  await pull('invite', INVITE, { page: 'lobby', pointed: 'invite' })
  const sam = await bring(await copied(page, /\?match=[a-z2-7]{8}#invite=/))
  await isIn(sam.page, 'wizbattle')
  for (const p of [page, sam.page]) await says(p, { page: 'lobby', people: 2 })
  await sam.page.locator('#world').focus(); await sam.page.keyboard.press('x'); await isIn(sam.page, 'cube-world')
  await says(page, { people: 1 }); assert.deepEqual(sam.errors, []); await sam.close()
  console.log('PASS an emulated Quest asks a friend to its match by a link, who comes without an account and stands in the lobby')
  // Two pages draw the arena on one processor from here on: the other one is kept small, and leaves the one mouse alone.
  const size = friend.viewportSize(), errors = []
  for (const [name, p] of [['headset', page], ['page', friend]]) p.on('pageerror', error => errors.push(name + ': ' + error.message))
  await friend.setViewportSize({ width: 900, height: 560 })
  await friend.evaluate(() => { document.querySelector('#world').requestPointerLock = () => Promise.reject(Error('Not here')) })
  /** Both pages at once, and whether they still draw. */
  const both = async () => JSON.stringify(await Promise.all([page, friend].map(async p => ({ ...(await told(p)).wizbattle, ...await p.evaluate(async () => {
    let drawn = 0, on = true
    const count = () => { drawn++; if (on) requestAnimationFrame(count) }
    requestAnimationFrame(count); await new Promise(resolve => setTimeout(resolve, 3000)); on = false
    return { drawn, seen: document.visibilityState, focus: document.hasFocus(), xr: window.__holodeckTestSession?.visibilityState }
  }) }))))
  const together = async act => { try { return await act() } catch (error) { console.error('WizBattle among people:', await both(), errors, logged.slice(-6)); throw error } }
  // Elsewhere in the room somebody hears of it, and one press takes them there.
  const invite = friend.locator('#wiz-invite')
  await invite.waitFor({ state: 'visible' })
  assert.equal(await invite.textContent(), 'Robin opened a WizBattle match. Join')
  await invite.click()
  await isIn(friend, 'wizbattle')
  for (const p of [page, friend]) await says(p, { page: 'lobby', people: 2 })
  await together(async () => {
    await pull('start', EVERYBODY_IN, { mode: 'fight', among: true, box: false, phase: 'live' })
    await says(friend, { mode: 'fight', among: true, box: false, phase: 'live', fighters: 2, hold: 'keys' })
    await onlyTheBattle(friend); await says(page, { hold: 'headset', view: 'off' })
    const seen = async () => (await told(friend)).wizbattle.seen[0], before = await seen()
    assert.equal(before[0], 'Robin')
    // One of the places a round begins in is a corner: whoever runs into it turns round and runs the other way.
    const from = (await told(page)).wizbattle.at, steer = (x, y, trigger) => page.evaluate(([x, y, trigger]) => { const { left, right } = window.__holodeckTestDevice.controllers; left.updateAxes('thumbstick', x, y); right.updateButtonValue('trigger', trigger) }, [x, y, trigger])
    const ran = (what, timeout) => until(page, what, from => { const { at } = JSON.parse(document.querySelector('#world').dataset.wizbattle); return Math.hypot(at[0] - from[0], at[2] - from[2]) > 1.5 }, from, timeout)
    try {
      await steer(0.7, -0.7, 1)
      try { await ran('a few steps', 15000) } catch { await steer(-0.7, 0.7, 1); await ran('a few steps the other way') }
    } finally { await steer(0, 0, 0) }
    // X is the button that plants, and nothing else's: with nothing to plant it says so, and no tablet opens.
    const tablet = () => page.evaluate(() => document.querySelector('#world').dataset.xrTabletHolder ?? 'none'), held = await tablet()
    await page.evaluate(() => window.__holodeckTestDevice.controllers.left.updateButtonValue('x-button', 1))
    try { await says(page, { said: 'NOTHING TO PLANT YET', plants: null, box: false }) } finally { await page.evaluate(() => window.__holodeckTestDevice.controllers.left.updateButtonValue('x-button', 0)) }
    await frames(6); assert.equal(await tablet(), held, 'X leaves the tablet alone')
    await until(friend, 'the other one running', before => { const [, x, , z] = JSON.parse(document.querySelector('#world').dataset.wizbattle).seen[0]; return Math.hypot(x - before[1], z - before[3]) > 1 }, before)
  })
  assert.equal(await page.locator('#enter').textContent(), 'Exit VR')
  // In a match two clicks of either stick are the tablet, in that hand. Y, and one click, do not open it.
  const world = page.locator('#world'), tool = () => world.getAttribute('data-xr-tool')
  const press = async (...buttons) => {
    const set = value => page.evaluate(([buttons, value]) => { for (const [hand, button] of buttons) window.__holodeckTestDevice.controllers[hand].updateButtonValue(button, value) }, [buttons, value])
    await set(1); await frames(2); await set(0); await frames(4)
  }
  const Y = ['left', 'y-button'], X = ['left', 'x-button'], L3 = ['left', 'thumbstick']
  await until(page, 'the sticks open the tablet', () => document.querySelector('#world').dataset.xrTabletBy === 'sticks')
  await press(X); assert.equal(await tool(), 'none', 'X opens nothing')
  const hints = Number(await world.getAttribute('data-xr-hints'))
  await press(Y); assert.equal(await tool(), 'none', 'Y opens nothing in a match')
  assert.equal(Number(await world.getAttribute('data-xr-hints')), hints + 1, 'and the wearer is told what does')
  const card = await world.getAttribute('data-xr-help')
  // A round that begins puts the tablet away by itself. When one began during a double tap, what was seen says nothing and that one is done again: only it, since a slow machine sees a round begin during nearly any five.
  const round = async () => (await told(page)).wizbattle.round, held = async () => await tool() === 'tablet' ? await world.getAttribute('data-xr-tablet-holder') : 'none'
  for (const [from, hand, to] of [['none', 'left', 'left'], ['left', 'left', 'none'], ['none', 'right', 'right'], ['right', 'left', 'left'], ['left', 'left', 'none']]) {
    for (let go = 0; ; go++) {
      const now = await held(); if (now !== from) await stickTwice(page, from === 'none' ? now : from)
      const began = await round(), before = await held(), after = await stickTwice(page, hand)
      await page.waitForTimeout(400)
      if (go < 12 && (before !== from || await round() !== began)) continue
      assert.deepEqual([before, after], [from, to], 'each stick has it in its own hand, and puts it away from there')
      break
    }
  }
  if (card !== 'shown') assert.notEqual(await world.getAttribute('data-xr-help'), 'shown', 'two clicks are not one click of the left stick')
  await press(L3); assert.equal(await tool(), 'none', 'one click is not the tablet')
  // The dock still takes anybody out, in the middle of whatever it is.
  await goTo(page, 'city'); await isIn(page, 'superfamous')
  assert.equal((await told(page)).wizbattle, null)
  // Nobody is left to fight: the match is over for the one who stayed, and theirs to begin again or leave.
  await says(friend, { mode: 'result', people: 1, phase: 'over' })
  await friend.locator('#world').focus(); await friend.keyboard.press('x')
  await isIn(friend, 'cube-world')
  await friend.evaluate(() => { delete document.querySelector('#world').requestPointerLock })
  if (size) await friend.setViewportSize(size)
  await tap(friend, '#reset')
  await goTo(page, 'hall'); await isIn(page, 'hub')
  await until(page, 'the sticks open it back in the hall', () => document.querySelector('#world').dataset.xrTabletBy === 'sticks')
  assert.equal(await stickTwice(page), 'left', 'two clicks work out of the game'); await stickTwice(page)
  console.log('PASS emulated Quest walks into WizBattle, grows something and walks at the table of the Laboratory without being moved, opens a match with the trigger, runs, shoots, has the tablet by two clicks of either stick and not by one or by Y, and leaves, without leaving VR')
  console.log('PASS WizBattle among people: an emulated Quest opens a match with the trigger, a page elsewhere in the room joins it, both are in one arena and see each other, and one leaves without leaving VR')
}
