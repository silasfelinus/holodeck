// Alien Midwife, in the page and in an emulated headset: in by the dock, a wave back, a tickle in the right place with a
// real mouse, and out again; then a headset stands in the ward with both hands in it.
import assert from 'node:assert/strict'

const step = page => page.evaluate(() => document.querySelector('#world').dataset.midwifeStep ?? null)
const becomes = async (page, want, timeout = 60000) => { try { await page.waitForFunction(want => document.querySelector('#world').dataset.midwifeStep === want, want, { timeout }) } catch (error) { console.error('Alien Midwife: waiting for ' + want + ', at ' + await step(page)); throw error } }
/** Where the next thing to do is on the screen, by the ward's own hint, and what it is done with. */
const next = page => page.evaluate(() => {
  const told = [], world = document.querySelector('#world'); world.dispatchEvent(new CustomEvent('holodeck:midwife-peek', { detail: told })); const [game, flat] = told
  const hint = game.hintSpot(), tool = hint?.tool ? game.tools.find(t => t.tool === hint.tool) : null, take = !!tool && !game.holding(hint.tool), at = take ? tool.at : hint.at
  const d = at.map((v, i) => v - flat.eyes[i]), sy = Math.sin(flat.yaw), cy = Math.cos(flat.yaw), sp = Math.sin(flat.pitch), cp = Math.cos(flat.pitch), box = world.getBoundingClientRect(), t = Math.tan(flat.fov / 2)
  const x = d[0] * cy - d[2] * sy, ahead = d[0] * sy + d[2] * cy, z = ahead * cp + d[1] * sp, y = d[1] * cp - ahead * sp
  return { x: box.left + box.width * (0.5 + x / z / t * box.height / box.width / 2), y: box.top + box.height * (0.5 - y / z / t / 2), seen: z > 0.1 && Math.abs(x / z / t * box.height / box.width) < 0.78 && Math.abs(y / z / t) < 0.8, side: x, take, how: hint.how, tool: hint.tool, step: game.shift.step }
})
/** Turns, as a hand on the arrow keys would, until it is in the picture. */
async function face(page) {
  for (let i = 0; i < 60; i++) { const to = await next(page); if (to.seen) return to; const key = to.side > 0 ? 'ArrowRight' : 'ArrowLeft'; await page.keyboard.down(key); await page.waitForTimeout(140); await page.keyboard.up(key); await page.waitForTimeout(160) }
  throw new Error('the next thing to do never came into sight: ' + JSON.stringify(await next(page)))
}

export async function workAShift(page, shots) {
  const picture = async name => { if (shots) await page.screenshot({ path: shots + '/holodeck-alien-midwife-' + name + '.png' }); console.log('PICTURE ' + name + ' ' + (await page.locator('#world').screenshot({ type: 'jpeg', quality: 40 })).toString('base64')) }
  try {
    const { build } = await import('vite'), out = [await build({ configFile: false, logLevel: 'error', build: { write: false, lib: { entry: new URL('./tmp-painter.ts', import.meta.url).pathname, formats: ['iife'], name: 'p' } } })].flat()[0].output[0]
    const plain = await page.context().newPage(); await plain.setViewportSize({ width: 800, height: 450 }); await plain.setContent('<canvas style="position:fixed;inset:0;width:800px;height:450px"></canvas>'); await plain.addScriptTag({ content: out.code })
    for (const t of [3, 60, 97]) { console.log('PLAIN ' + t + ' ' + await plain.evaluate(t => window.shiftTo(t), t)); console.log('PICTURE plain' + t + ' ' + (await plain.screenshot({ type: 'jpeg', quality: 40 })).toString('base64')) }
    await plain.close()
  } catch (error) { console.log('PLAIN FAILED ' + error) }
  await page.locator('#midwife-enter').click(); await becomes(page, 'hello'); await page.waitForTimeout(600); await picture('hello')
  const wave = await face(page); await page.mouse.move(wave.x, wave.y, { steps: 3 }); await page.waitForTimeout(300); const now = await next(page); await page.mouse.click(now.x, now.y, { delay: 120 })
  await becomes(page, 'open')
  // Off its hook, and held to the thing that dangles until she cannot stop laughing.
  for (let i = 0; i < 6 && (await next(page)).tool === 'tickle' && (await next(page)).take; i++) { const to = await face(page); await page.mouse.move(to.x, to.y, { steps: 3 }); await page.waitForTimeout(250); await page.mouse.click(to.x, to.y, { delay: 120 }); await page.waitForTimeout(500) }
  const lobe = await face(page); assert.equal(lobe.take, false, 'the Tickle Stick is in hand'); await page.mouse.move(lobe.x, lobe.y, { steps: 3 }); await page.mouse.down(); await page.waitForTimeout(500); await picture('tickle')
  await page.waitForFunction(() => { const told = []; document.querySelector('#world').dispatchEvent(new CustomEvent('holodeck:midwife-peek', { detail: told })); return told[0].state.loose > 0 }, undefined, { timeout: 60000 }); await page.mouse.up()
  assert.equal(await page.locator('.midwife-hud').isVisible(), true)
  await page.locator('#midwife-enter').click(); await page.waitForFunction(() => document.querySelector('#world').dataset.zone === 'hub', undefined, { timeout: 10000 }); assert.equal(await step(page), null)
  assert.ok(await page.evaluate(() => JSON.parse(localStorage.getItem('holodeck.alien-midwife.v1')).shift.hello), 'the shift is kept'); assert.equal(await page.locator('.midwife-hud').isVisible(), false)
  console.log('PASS Alien Midwife is entered from the dock, waved at, tickled with a real mouse, left, and kept')
}
/** `click` presses a button of the page without leaving the headset. */
export async function wearTheGloves(page, click) {
  await click('#midwife-enter'); await becomes(page, 'hello')
  await page.waitForTimeout(1500); console.log('PICTURE worn ' + (await page.locator('#world').screenshot({ type: 'jpeg', quality: 40 })).toString('base64'))
  await page.waitForFunction(() => { const told = []; document.querySelector('#world').dispatchEvent(new CustomEvent('holodeck:midwife-peek', { detail: told })); const g = told[0]; return g.left.seen === 1 && g.right.seen === 1 && Math.hypot(g.left.at[0], g.left.at[2]) < 2 && g.left.at[1] > 0.2 && g.left.at[1] < 2.4 }, undefined, { timeout: 20000 })
  await page.waitForFunction(() => document.querySelector('#world').dataset.xrHands === '0', undefined, { timeout: 10000 })
  await click('#midwife-enter'); await page.waitForFunction(() => document.querySelector('#world').dataset.zone === 'hub', undefined, { timeout: 10000 })
  await page.waitForFunction(() => document.querySelector('#world').dataset.xrHands === '2', undefined, { timeout: 10000 })
  console.log('PASS an emulated headset stands in the ward with both gloves of its own, and comes back out through the gate')
}
