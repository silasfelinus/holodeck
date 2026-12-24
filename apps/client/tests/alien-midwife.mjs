// Alien Midwife, in the page and in an emulated headset: in by the list of places, a wave back, a tickle in the right place with a
// real mouse, and out again; then a headset stands in the ward with both hands in it.
import assert from 'node:assert/strict'
import { goTo } from './page-tools.mjs'

const step = page => page.evaluate(() => document.querySelector('#world').dataset.midwifeStep ?? null)
const becomes = async (page, want, timeout = 60000) => { try { await page.waitForFunction(want => document.querySelector('#world').dataset.midwifeStep === want, want, { timeout }) } catch (error) { console.error('Alien Midwife: waiting for ' + want + ', at ' + await step(page)); const seen = await page.evaluate(() => { const told = [], w = document.querySelector('#world'); w.dispatchEvent(new CustomEvent('holodeck:midwife-peek', { detail: told })); const [g, f] = told, b = w.getBoundingClientRect(), x = b.left + (f.x + 1) / 2 * b.width, y = b.top + (1 - f.y) / 2 * b.height, e = document.elementFromPoint(x, y); return JSON.stringify({ x: f.x, y: f.y, over: f.over, down: f.down, tap: f.tap, awake: f.awake, near: g.mouse.near?.on, hint: g.hintSpot(), time: g.time, under: e?.id || e?.className, look: f.look, fov: f.fov, box: [b.width, b.height], fps: document.querySelector('#fps')?.textContent }) }); console.error('Alien Midwife sees ' + seen); throw error } }
/** Where the next thing to do is on the screen, by the ward's own hint, and what it is done with. */
const next = page => page.evaluate(() => {
  const told = [], world = document.querySelector('#world'); world.dispatchEvent(new CustomEvent('holodeck:midwife-peek', { detail: told })); const [game, flat] = told
  const hint = game.hintSpot(), tool = hint?.tool ? game.tools.find(t => t.tool === hint.tool) : null, take = !!tool && !game.holding(hint.tool), at = take ? tool.at : hint.at
  const d = at.map((v, i) => v - flat.eyes[i]), sy = Math.sin(flat.yaw), cy = Math.cos(flat.yaw), sp = Math.sin(flat.pitch), cp = Math.cos(flat.pitch), box = world.getBoundingClientRect(), t = Math.tan(flat.fov / 2)
  const x = d[0] * cy - d[2] * sy, ahead = d[0] * sy + d[2] * cy, z = ahead * cp + d[1] * sp, y = d[1] * cp - ahead * sp
  return { x: box.left + box.width * (0.5 + x / z / t * box.height / box.width / 2), y: box.top + box.height * (0.5 - y / z / t / 2), seen: z > 0.1 && Math.abs(x / z / t * box.height / box.width) < 0.78 && Math.abs(y / z / t) < 0.8, side: x, take, how: hint.how, tool: hint.tool, step: game.shift.step }
})
/** Lets the ward draw this many more pictures of itself, however long this machine takes over each. */
const pictures = (page, n) => page.evaluate(n => new Promise(done => { const told = []; document.querySelector('#world').dispatchEvent(new CustomEvent('holodeck:midwife-peek', { detail: told })); let last = told[0].time; const look = () => { if (told[0].time !== last) { last = told[0].time; n-- } if (n > 0) requestAnimationFrame(look); else done() }; look() }), n)
/** Points at something, sees it noticed, and clicks it where it is by then. */
async function click(page) { let to = await face(page); await page.mouse.move(to.x, to.y, { steps: 3 }); await pictures(page, 12); to = await next(page); await page.mouse.move(to.x, to.y); await page.mouse.down(); await pictures(page, 3); await page.mouse.up(); await pictures(page, 4) }
/** Turns, as a hand on the arrow keys would, until it is in the picture. */
async function face(page) {
  for (let i = 0; i < 60; i++) { const to = await next(page); if (to.seen) return to; const key = to.side > 0 ? 'ArrowRight' : 'ArrowLeft'; await page.keyboard.down(key); await pictures(page, 3); await page.keyboard.up(key); await pictures(page, 8) }
  throw new Error('the next thing to do never came into sight: ' + JSON.stringify(await next(page)))
}

export async function workAShift(page, shots) {
  const picture = async name => { if (shots) await page.screenshot({ path: shots + '/holodeck-alien-midwife-' + name + '.png' }); }
  await goTo(page, 'alien-midwife'); await becomes(page, 'hello'); await page.waitForTimeout(600); await picture('hello')
  await click(page)
  await becomes(page, 'open');
  // Off its hook, and held to the thing that dangles until she cannot stop laughing.
  for (let i = 0; i < 6 && (await next(page)).take; i++) await click(page)
  const lobe = await face(page); assert.equal(lobe.take, false, 'the Tickle Stick is in hand'); await page.mouse.move(lobe.x, lobe.y, { steps: 3 }); await page.mouse.down(); await pictures(page, 10); await picture('tickle')
  await page.waitForFunction(() => { const told = []; document.querySelector('#world').dispatchEvent(new CustomEvent('holodeck:midwife-peek', { detail: told })); return told[0].state.loose > 0 }, undefined, { timeout: 60000 }); await page.mouse.up()
  assert.equal(await page.locator('.midwife-hud').isVisible(), true)
  assert.equal(await page.locator('#go-back').textContent(), '← Leave the ward'); await page.locator('#go-back').click(); await page.waitForFunction(() => document.querySelector('#world').dataset.zone === 'hub', undefined, { timeout: 10000 }); assert.equal(await step(page), null)
  assert.ok(await page.evaluate(() => JSON.parse(localStorage.getItem('holodeck.alien-midwife.v1')).shift.hello), 'the shift is kept'); assert.equal(await page.locator('.midwife-hud').isVisible(), false)
  console.log('PASS Alien Midwife is entered from the list of places, waved at, tickled with a real mouse, left, and kept')
}
/** `click` presses a button of the page without leaving the headset. */
export async function wearTheGloves(page, click) {
  await goTo(page, 'alien-midwife'); await becomes(page, 'hello')
  // The rest of the test walked the headset about and left the controllers where they were: bring them along.
  await page.evaluate(() => { const device = window.__holodeckTestDevice; for (const [side, x] of [['left', -0.2], ['right', 0.2]]) device.controllers[side].position.set(device.position.x + x, device.position.y - 0.35, device.position.z - 0.3) })
  await page.waitForFunction(() => { const told = []; document.querySelector('#world').dispatchEvent(new CustomEvent('holodeck:midwife-peek', { detail: told })); const g = told[0]; return g.left.seen === 1 && g.right.seen === 1 && Math.hypot(g.left.at[0], g.left.at[2]) < 2 && g.left.at[1] > 0.2 && g.left.at[1] < 2.4 }, undefined, { timeout: 30000 })
    .catch(async () => assert.fail('No gloves: ' + await page.evaluate(() => { const told = []; document.querySelector('#world').dispatchEvent(new CustomEvent('holodeck:midwife-peek', { detail: told })); const { left, right } = told[0]; return JSON.stringify({ left: [left.seen, left.at], right: [right.seen, right.at], hands: document.querySelector('#world').dataset.xrHands }) })))
  await page.waitForFunction(() => document.querySelector('#world').dataset.xrHands === '0', undefined, { timeout: 10000 })
  await click('#go-back'); await page.waitForFunction(() => document.querySelector('#world').dataset.zone === 'hub', undefined, { timeout: 10000 })
  await page.waitForFunction(() => document.querySelector('#world').dataset.xrHands === '2', undefined, { timeout: 10000 })
  console.log('PASS an emulated headset stands in the ward with both gloves of its own, and comes back out through the gate')
}
