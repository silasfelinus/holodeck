// Space Princess VR, in the page and in an emulated headset: in by the list of places, the desk's Launch pressed with a real mouse,
// a picket let out of its collar, a look back at the crew, the whole flight to the Pearl Seahorse and home again through its own gate;
// then a headset sits down, launches by pointing at the desk, and fires, saves up and shields with its own buttons.
import assert from 'node:assert/strict'
import { goTo } from './page-tools.mjs'

/** Runs in the page with the flight, the page's own pointer and the bridge. */
const peek = (page, run, given) => page.evaluate(([run, given]) => { const told = []; document.querySelector('#world').dispatchEvent(new CustomEvent('holodeck:princess-peek', { detail: told })); return new Function('told', 'given', 'return (' + run + ')(...told, given)')(told, given) }, [String(run), given])
const waits = async (page, run, what, timeout = 60000) => {
  try { await page.waitForFunction(run => { const told = []; document.querySelector('#world').dispatchEvent(new CustomEvent('holodeck:princess-peek', { detail: told })); return new Function('told', 'return (' + run + ')(...told)')(told) }, String(run), { timeout }) } catch {
    assert.fail('Space Princess, waiting for ' + what + ': ' + await peek(page, (flight, flat, bridge) => JSON.stringify({ stage: flight.stage, tick: flight.state.pathTick, phase: flight.state.phase, lives: flight.state.lives, freed: flight.freed, charge: flight.state.charge, aim: flight.aim, over: bridge.deskOver, hands: bridge.hands.map(h => [h.side, h.from.asArray(), h.ahead.asArray(), h.grip, h.trigger, h.busy]) })))
  }
}
const stage = (page, want) => page.waitForFunction(want => document.querySelector('#world').dataset.princessStage === want, want, { timeout: 60000 })
/** Where a way from the captain's eyes is on the screen, as the page's own eyes look now. */
const onScreen = async (page, way) => { const at = await peek(page, (flight, flat, bridge, d) => { const [sy, cy, sp, cp] = [Math.sin(flat.yaw), Math.cos(flat.yaw), Math.sin(flat.pitch), Math.cos(flat.pitch)], x = d[0] * cy - d[2] * sy, z = d[0] * sy + d[2] * cy, ahead = z * cp + d[1] * sp, t = Math.tan(flat.fov / 2); return { x: x / ahead / t, y: (d[1] * cp - z * sp) / ahead / t } }, way), box = await page.locator('#world').boundingBox(); return { x: box.x + box.width / 2 + at.x * box.height / 2, y: box.y + box.height / 2 - at.y * box.height / 2 } }
const point = async (page, way) => { for (let i = 0; i < 4; i++) { const to = await onScreen(page, way); await page.mouse.move(to.x, to.y); await page.waitForTimeout(180) } }
/** The middle of the desk's Launch, as a way from the eyes: 18 degrees to the left and two thirds of the way down the slope. */
const LAUNCH = [-0.26, -0.475, 0.80]
/** A practice captain flies so many seconds of it, without the drawing. */
const fly = (page, seconds, until) => peek(page, (flight, flat, bridge, { seconds, until }) => {
  const unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l) }, done = new Function('flight', 'return ' + until)
  for (let t = 0; t < seconds && !done(flight); t += 1 / 60) { const s = flight.state, rank = t => s.phase === 'boss' ? s.bossPhase === 3 ? t.kind === 'boss-collar' : t.kind === 'boss' || t.kind === 'pod' && s.bossPhase === 2 && 2 : t.kind === 'picket' || t.kind === 'collar', [at] = s.targets.filter(t => t.alive && rank(t)).sort((a, b) => rank(b) - rank(a) || a.z - b.z); flight.step(1 / 60, { aim: at ? unit([at.x - s.ship.x, at.y - s.ship.y, at.z - s.ship.z]) : [0, 0, 1], fire: !!at, charge: false, shield: flight.warned }); s.lives = Math.max(s.lives, 2) }
  return done(flight)
}, { seconds, until })
/** What the place costs to draw as it stands, for one eye. */
const cost = page => peek(page, (flight, flat, bridge) => new Promise(done => bridge.scene.onAfterRenderObservable.addOnce(() => { const { scene } = bridge, all = scene.getActiveMeshes(), drawn = all.data.slice(0, all.length).filter(m => m.name.startsWith('princess-') && m.isEnabled() && (!m.hasThinInstances || m.thinInstanceCount > 0)); done({ draws: drawn.length, triangles: Math.round(drawn.reduce((n, m) => n + m.getTotalIndices() / 3 * (m.hasThinInstances ? m.thinInstanceCount : 1), 0)), others: all.length - drawn.length }) })))
export const MOST = { draws: 40, triangles: 200000 }
const cheap = (now, when) => { assert.ok(now.draws <= MOST.draws && now.triangles <= MOST.triangles, 'over the budget ' + when + ': ' + JSON.stringify(now)); console.log('Space Princess VR ' + when + ': ' + JSON.stringify(now)) }
/** The finished pieces come from Kind Robots' public files. Where those can't be reached, the bridge built in code is what is tested, and it says so. */
const dressed = async page => {
  const there = await page.evaluate(() => fetch('https://raw.githubusercontent.com/silasfelinus/kind_robots/main/public/holodeck/sets/space-princess/manifest.json', { credentials: 'omit' }).then(r => r.ok ? r.text() : '', () => '')); if (!there) { console.log('Space Princess VR: NOT TESTED in its finished look, whose files could not be reached'); return }
  await waits(page, (flight, flat, bridge) => bridge.fine !== null, 'the finished pieces to be worn', 120000); await page.waitForTimeout(800); if (there.includes('pilot-vivi.glb')) assert.equal(await peek(page, (flight, flat, bridge) => bridge.fine.pilots.filter(p => p.mesh.isEnabled()).length), 4, 'the crew stands there in the round')
  const broken = await peek(page, (flight, flat, bridge) => bridge.scene.meshes.filter(m => m.name.startsWith('princess-') && m.isEnabled() && (!m.hasThinInstances || m.thinInstanceCount > 0) && !m.isReady(true)).map(m => m.name + ': ' + (m.material?.getEffect()?.getCompilationError?.() ?? 'no effect'))); assert.deepEqual(broken, [], 'everything worn can be drawn')
  console.log('Space Princess VR: the finished look is worn')
}
const goOut = async (page, click = id => page.locator(id).click()) => { await click('#go-back'); await page.waitForFunction(() => document.querySelector('#world').dataset.zone === 'hub', undefined, { timeout: 10000 }) }

export async function flyOnThePage(page, shots) {
  const picture = async name => { if (shots) await page.screenshot({ path: shots + '/holodeck-space-princess-' + name + '.png' }) }
  await goTo(page, 'princess-bridge'); await stage(page, 'ready'); assert.equal(await page.locator('#go-back').textContent(), '← Leave the bridge'); await dressed(page); await picture('ready'); cheap(await cost(page), 'on the page')
  await point(page, LAUNCH); await waits(page, (flight, flat, bridge) => bridge.deskOver === 'go', 'the pointer to be over Launch'); await page.mouse.down(); await page.mouse.up(); await stage(page, 'flight')
  assert.equal(await peek(page, flight => flight.state.shots.length), 0, 'a press on the desk fires nothing')
  // The first picket comes: pointed at with a real mouse, until its collar breaks.
  await fly(page, 6, 'flight.state.targets.length > 0'); await point(page, [0, 0.1, 1]); await page.mouse.down()
  for (let i = 0; i < 60 && !await peek(page, flight => flight.freed); i++) { const way = await peek(page, ({ state }) => { const t = state.targets.find(t => t.alive); return t ? [t.x - state.ship.x, t.y - state.ship.y, t.z - state.ship.z] : [0, 0, 1] }), to = await onScreen(page, way); await page.mouse.move(to.x, to.y); await page.waitForTimeout(90) }
  await page.mouse.up(); assert.ok(await peek(page, flight => flight.freed) >= 1, 'a picket swims free'); await picture('freed')
  const back = page.getByRole('button', { name: 'See the crew' }); await back.click(); await waits(page, (flight, flat) => Math.abs(flat.yaw) > 2.9, 'the captain to look round'); await picture('crew'); cheap(await cost(page), 'looking at the crew'); await page.keyboard.press('b'); await waits(page, (flight, flat) => Math.abs(flat.yaw) < 0.5, 'the captain to look ahead')
  assert.equal(await fly(page, 60, "flight.state.phase === 'boss'"), true, 'the flight comes to the seahorse'); await fly(page, 4, 'false'); await page.waitForTimeout(400); await picture('seahorse'); cheap(await cost(page), 'with the seahorse')
  assert.equal(await fly(page, 120, "flight.stage === 'freed'"), true, 'the seahorse is freed'); await stage(page, 'freed'); await page.waitForTimeout(2500); await picture('won')
  await goOut(page); assert.equal(await page.locator('.princess-hud').isVisible(), false); assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('rainbow-bullet-hell-space-princess-guided3d')).cleared), true, 'kept where the game keeps it')
  // Outside its gate, back turned to it: about face, and in again on foot.
  await peek(page, (flight, flat, bridge) => { bridge.scene.activeCamera.rotation.y += Math.PI }); await page.waitForTimeout(400); await picture('gate'); await page.locator('#world').focus(); await page.keyboard.down('w')
  try { await page.waitForFunction(() => document.querySelector('#world').dataset.zone === 'princess-bridge', undefined, { timeout: 15000 }) } finally { await page.keyboard.up('w') }
  await stage(page, 'freed'); await goOut(page)
  console.log('PASS Space Princess VR: launched with a real mouse, a picket freed, the crew looked at, the seahorse freed, kept, and in again by its gate on foot')
}

/** `click` presses a button of the page without leaving the headset. */
export async function flyByHand(page, click, shots) {
  // Somebody who sits: the bridge comes down to their eyes.
  await page.evaluate(() => { const d = window.__holodeckTestDevice; d.position.y = 1.02 }); await goTo(page, 'princess-bridge'); await stage(page, 'ready')
  await page.evaluate(() => { const d = window.__holodeckTestDevice; for (const [side, x] of [['left', -0.2], ['right', 0.2]]) { d.controllers[side].position.set(d.position.x + x, d.position.y - 0.25, d.position.z - 0.2); d.controllers[side].quaternion.set(0, 0, 0, 1) } })
  await waits(page, (flight, flat, bridge) => bridge.hands.length === 2 && bridge.settled >= 1.2, 'two hands and a seat')
  const seat = await peek(page, (flight, flat, bridge) => { const at = bridge.scene.activeCamera.globalPosition, p = bridge.root.position; return [at.x - p.x, at.y - p.y - 1.2, at.z - p.z] }); assert.ok(Math.hypot(...seat) < 0.04, 'the chair is where they sit: ' + seat); await dressed(page)
  const button = (name, value) => page.evaluate(([name, value]) => window.__holodeckTestDevice.controllers.right.updateButtonValue(name, value), [name, value])
  /** Turns the hand, a little at a time, until it points along a way of the bridge's. */
  const aim = async run => { for (let i = 0; i < 9; i++) {
    const { ahead, want } = await peek(page, (flight, flat, bridge, run) => { const h = bridge.hands.find(h => h.side === 'right'), p = bridge.root.position, to = new Function('told', 'return (' + run + ')(...told)')([flight, flat, bridge]), d = [to[0] + p.x - h.from.x, to[1] + p.y - h.from.y, to[2] + p.z - h.from.z], l = Math.hypot(...d); return { ahead: h.ahead.asArray(), want: d.map(v => v / l) } }, String(run))
    const yaw = Math.atan2(want[0], want[2]) - Math.atan2(ahead[0], ahead[2]), tilt = Math.asin(want[1]) - Math.asin(ahead[1]); if (Math.hypot(yaw, tilt) < 0.012) return
    await page.evaluate(([yaw, tilt]) => { const q = window.__holodeckTestDevice.controllers.right.quaternion, a = window.__aim ??= { yaw: 0, tilt: 0 }; a.yaw -= yaw; a.tilt += tilt; const [sy, cy, sx, cx] = [Math.sin(a.yaw / 2), Math.cos(a.yaw / 2), Math.sin(a.tilt / 2), Math.cos(a.tilt / 2)]; q.set(cy * sx, sy * cx, -sy * sx, cy * cx) }, [yaw, tilt]); await page.waitForTimeout(160)
  } }
  await aim(() => [-0.28, 0.727, 0.82]); await waits(page, (flight, flat, bridge) => bridge.deskOver === 'go', 'the hand to point at Launch'); await button('trigger', 1); await stage(page, 'flight'); await page.waitForTimeout(300); assert.equal(await peek(page, flight => flight.state.shots.length), 0, 'the press that launches fires nothing'); await button('trigger', 0)
  // Out through the window: held, it fires; the grip saves up and lets go of a big one; the lower button shields.
  await aim(() => [0, 6, 60]); await button('trigger', 1); await waits(page, flight => flight.state.shots.some(s => s.fromPlayer), 'hearts to fly'); await button('trigger', 0)
  await button('squeeze', 1); await waits(page, flight => flight.state.charge >= 40, 'a charge'); await button('squeeze', 0); await waits(page, flight => flight.state.shots.some(s => s.fromPlayer && s.cue === 'ring'), 'a big heart')
  await button('a-button', 1); await waits(page, flight => flight.rest > 0, 'the shield'); await button('a-button', 0)
  await fly(page, 90, "flight.state.phase === 'boss'"); await fly(page, 3, 'false'); await page.waitForTimeout(600); if (shots) await page.screenshot({ path: shots + '/holodeck-space-princess-quest.png' }); cheap(await cost(page), 'in an emulated Quest 2, with the seahorse')
  await aim(() => [0.33, 0.727, 0.80]); await waits(page, (flight, flat, bridge) => bridge.deskOver === 'leave', 'the hand to point at Leave'); await button('trigger', 1); await waits(page, (flight, flat, bridge) => bridge.sure?.id === 'leave', 'the desk to ask'); await button('trigger', 0); await page.waitForTimeout(300); await button('trigger', 1); await page.waitForFunction(() => document.querySelector('#world').dataset.zone === 'hub', undefined, { timeout: 10000 }); await button('trigger', 0)
  await page.evaluate(() => { window.__holodeckTestDevice.position.y = 1.6 }); void click
  console.log('PASS an emulated headset sits down, launches from the desk, fires, saves up, shields, and leaves by the desk')
}

/** Both of these and nothing else. */
export async function spacePrincessAlone(browser, { origin, bundle, shots }) {
  const failed = [], open = async headset => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
    await context.addInitScript(() => { try { localStorage.setItem('holodeck-tablet', 'away') } catch { /* a blank page has none */ } })
    if (headset) await context.addInitScript({ content: bundle + `;(() => { const device = new IWER.XRDevice(IWER.metaQuest2); device.stereoEnabled = true; device.installRuntime({ forceInstall: true }); window.__holodeckTestDevice = device })()` })
    const page = await context.newPage(); page.on('pageerror', error => failed.push(error.message)); await page.goto(origin + '/?start=hall', { waitUntil: 'load' })
    await page.waitForFunction(() => document.querySelector('#world')?.dataset.infiniteGallery === 'ready', undefined, { timeout: 90000 }); return page
  }
  await Promise.all([(async () => { const page = await open(false); await flyOnThePage(page, shots); await page.context().close() })(), (async () => {
    const xr = await open(true); await xr.waitForFunction(() => !document.querySelector('#enter')?.disabled); await xr.locator('#enter').click(); await xr.waitForFunction(() => document.querySelector('#world')?.dataset.xrHands === '2', undefined, { timeout: 60000 })
    await flyByHand(xr, id => xr.locator(id).evaluate(button => button.click()), shots); await xr.context().close()
  })()])
  assert.deepEqual(failed, [])
}
