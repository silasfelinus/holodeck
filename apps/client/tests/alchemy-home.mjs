// Alchemy Lab in somebody's own room: an emulated Quest 3 in an invented room of flat surfaces with names, as a headset
// reports one. The cauldron has to come to the table and the shelves to a clear wall; a globe goes from the table into it,
// another comes from the wall when it is pointed at, one breaks on that wall and grows back; the box beside it feeds the
// same cauldron; things are put somewhere else; and Clear all, the end of the session and the save leave nothing behind.
// The room's own surfaces are drawn by this test alone, where its own sums say they are, so that a picture shows both.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { AR_BUTTON } from '../src/arControl.ts'
import { DESKTOP_TABLET_ENTRY } from '../src/desktopLayout.ts'
import { goTo, openTab, press, settle, tablet, tabletAway } from './page-tools.mjs'

const home = new URL(process.env.HOLODECK_ALCHEMY_PORTABLE_ORIGIN ?? 'http://127.0.0.1:5215'), shots = process.env.HOLODECK_SCREENSHOT_DIR
assert.ok(['127.0.0.1', 'localhost'].includes(home.hostname)); const only = process.env.HOLODECK_HOME_PART, part = name => !only || only === name; assert.ok(process.env.HOLODECK_IWER_BUNDLE, 'HOLODECK_IWER_BUNDLE is the pinned emulator')
const SEAT = [0, 1.18, 0], party = { x: 214, y: 158, width: 174, height: 42 }, entrance = { x: 214, y: 456, width: 174, height: 46 }
/** An invented living room in the headset's own metres: you sit looking along -z. `turn` is where a wall faces, in quarter turns. */
const ROOM = [
  { label: 'floor', at: [0, 0, -0.6], size: [4.4, 4.2] }, { label: 'ceiling', at: [0, 2.5, -0.6], size: [4.4, 4.2], down: true },
  { label: 'wall', at: [0, 1.25, -2.7], size: [4.4, 2.5], turn: 0 }, { label: 'wall', at: [0, 1.25, 1.5], size: [4.4, 2.5], turn: 2 },
  { label: 'wall', at: [2.2, 1.25, -0.6], size: [4.2, 2.5], turn: 3 }, { label: 'wall', at: [-2.2, 1.25, -0.6], size: [4.2, 2.5], turn: 1 },
  { label: 'window', at: [-2.19, 1.45, -1.1], size: [1.3, 1.1], turn: 1 }, { label: 'door', at: [1.5, 1.02, 1.49], size: [0.85, 2.04], turn: 2 },
  { label: 'table', at: [0, 0.62, -0.85], size: [1.25, 0.7] }, { label: 'couch', at: [-1.65, 0.45, -1.5], size: [0.9, 1.5] }, { label: 'shelf', at: [1.2, 0.85, -2.5], size: [0.9, 0.36] },
]
const browser = await chromium.launch({ executablePath: process.env.HOLODECK_TEST_CHROMIUM, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] })
const frames = (page, until, given) => page.waitForFunction(until, given, { timeout: 90000 })
const look = (page, run, given) => page.evaluate(([run, given]) => { const told = []; document.querySelector('#world').dispatchEvent(new CustomEvent('holodeck:home-lab-peek', { detail: told })); return new Function('room', 'given', 'return (' + run + ')(room, given)')(told[0], given) }, [String(run), given])
const waits = async (page, run, what, given, timeout = 60000) => {
  try { await page.waitForFunction(([run, given]) => { const told = []; document.querySelector('#world').dispatchEvent(new CustomEvent('holodeck:home-lab-peek', { detail: told })); return told[0] && new Function('room', 'given', 'return (' + run + ')(room, given)')(told[0], given) }, [String(run), given], { timeout }) } catch {
    assert.fail('the laboratory at home, waiting for ' + what + ': ' + JSON.stringify(await page.evaluate(() => ({ ...document.querySelector('#world').dataset }))))
  }
}
const stage = (page, want) => waits(page, (room, want) => room.lab.pot.now.stage === want, 'the cauldron to be ' + want, want)

async function visit({ room, full = false, start = 'hall', yaw = 0 }) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } }); await tabletAway(context)
  await context.route('**/*', r => { const url = new URL(r.request().url()); return url.origin === home.origin && !url.pathname.startsWith('/api/') ? r.continue() : r.abort() })
  await context.addInitScript({ content: await readFile(process.env.HOLODECK_IWER_BUNDLE, 'utf8') + `;(() => {
    const ROOM = ${JSON.stringify(room)}, device = new IWER.XRDevice(IWER.metaQuest3); device.stereoEnabled = false; device.installRuntime({ forceInstall: true }); window.__device = device; device.position.set(${SEAT.join(',')}); device.quaternion.set(0, ${Math.sin(yaw / 2)}, 0, ${Math.cos(yaw / 2)})
    const request = navigator.xr.requestSession.bind(navigator.xr), spin = { 0: [0, 0, 1], 1: [1, 0, 0], 2: [0, 0, -1], 3: [-1, 0, 0] }
    // Columns: the surface's own x along its width, y out of it, z along its height.
    const planes = ROOM.map(r => { const [x, y, z] = r.at, [nx, , nz] = spin[r.turn ?? 0], flat = r.turn === undefined, k = r.down ? -1 : 1, [w, h] = r.size.map(v => v / 2)
      const m = flat ? [1, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0, x, y, z, 1] : [nz, 0, -nx, 0, nx, 0, nz, 0, 0, -1, 0, 0, x, y, z, 1]
      return { planeSpace: {}, semanticLabel: r.label, lastChangedTime: 1, polygon: [{ x: -w, y: 0, z: -h }, { x: w, y: 0, z: -h }, { x: w, y: 0, z: h }, { x: -w, y: 0, z: h }], m } }), by = new Map(planes.map(p => [p.planeSpace, p]))
    const times = (a, b) => { const o = []; for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o.push([0, 1, 2, 3].reduce((n, i) => n + a[i * 4 + r] * b[c * 4 + i], 0)); return o }
    window.__planes = planes
    navigator.xr.requestSession = async (mode, options) => {
      const session = await request(mode, options); if (mode !== 'immersive-ar') return session
      window.__session = session; const ground = await session.requestReferenceSpace('local-floor'), draw = session.requestAnimationFrame.bind(session)
      session.requestAnimationFrame = callback => draw((time, frame) => {
        const real = frame.getPose.bind(frame); Object.defineProperty(frame, 'detectedPlanes', { value: new Set(window.__late ? [] : planes) })
        frame.getPose = (space, ref) => { const plane = by.get(space); if (!plane) return real(space, ref); const base = real(ground, ref); if (!base) return null; plane.now = times(base.transform.matrix, plane.m); return { transform: { matrix: plane.now } } }
        callback(time, frame)
      })
      return session
    }
  })()` })
  const page = await context.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message)); page.setDefaultTimeout(90000)
  if (full) await page.addInitScript(full => { try { localStorage.setItem('holodeck.alchemy-lab.v1', full) } catch { /* a blank page has none */ } }, full)
  await page.goto(new URL('/?start=hall', home).href, { waitUntil: 'domcontentloaded' }); await frames(page, () => Number(document.querySelector('#world')?.dataset.renderedFrames) >= 10)
  if (start === 'lab') { await goTo(page, 'alchemy-lab'); await frames(page, () => document.querySelector('#world').dataset.zone === 'alchemy-lab') }
  await tablet(page, true); await frames(page, () => document.querySelector('#world')?.dataset.tabletAr === 'ready'); await press(page, AR_BUTTON); await frames(page, () => document.querySelector('#world')?.dataset.tabletAr === 'active')
  const touch = rect => page.locator('#tablet-face').evaluate((face, [u, v]) => { const box = face.getBoundingClientRect(), at = { button: 0, isPrimary: true, pointerId: 1, pointerType: 'mouse', clientX: box.left + u / 768 * box.width, clientY: box.top + v / 512 * box.height }; for (const action of ['pointerdown', 'pointerup']) face.dispatchEvent(new PointerEvent(action, at)) }, [rect.x + rect.width / 2, rect.y + rect.height / 2])
  const bring = async () => { await touch(await openTab(page, 'items')); await touch(party); await touch(entrance) }
  if (start !== 'lab') await bring()
  await frames(page, () => document.querySelector('#world')?.dataset.homeLab?.startsWith('{')); await waits(page, room => room.isIn && room.built, 'it to be there')
  return { page, errors, context, bring, touch, laid: JSON.parse(await page.locator('#world').getAttribute('data-home-lab')) }
}
/** The invented room, painted plainly where it is, and where the test says that is in the scene. */
const paint = page => look(page, room => {
  const { scene } = room, any = scene.getMeshByName('portable-box-panel'), Mesh = any.constructor, Material = scene.getMeshByName('alchemy-home-plate').material.constructor, tint = { floor: [0.42, 0.31, 0.22], ceiling: [0.78, 0.77, 0.74], wall: [0.62, 0.66, 0.62], window: [0.75, 0.86, 0.95], door: [0.5, 0.42, 0.34], table: [0.55, 0.36, 0.2], couch: [0.3, 0.42, 0.55], shelf: [0.5, 0.34, 0.2] }
  for (const mesh of scene.meshes.filter(m => m.name.startsWith('made-up-'))) mesh.dispose()
  window.__planes.forEach((p, i) => {
    const m = p.now, mesh = new Mesh('made-up-' + i, scene), at = (x, z) => [m[0] * x + m[8] * z + m[12], m[1] * x + m[9] * z + m[13], -(m[2] * x + m[10] * z + m[14])], corners = p.polygon.map(q => at(q.x, q.z)), out = [m[4], m[5], -m[6]], nudge = ['window', 'door'].includes(p.semanticLabel) ? 0.004 : -0.004
    mesh.setVerticesData('position', corners.flatMap(c => c.map((v, k) => v + out[k] * nudge))); mesh.setVerticesData('normal', corners.flatMap(() => out)); mesh.setIndices([0, 1, 2, 0, 2, 3]); const ink = new Material('made-up-ink-' + i, scene); ink.disableLighting = true; ink.backFaceCulling = false
    const [r, g, b] = tint[p.semanticLabel], dim = [1, 0.9, 0.8, 0.95][i % 4]; ink.emissiveColor = any.material.emissiveColor.clone().set(r * dim, g * dim, b * dim); mesh.material = ink; mesh.layerMask = 0x1fffffff; mesh.isPickable = false
  })
  return window.__planes.map(p => ({ label: p.semanticLabel, at: [p.now[12], p.now[13], -p.now[14]] }))
})
const near = (a, b, by, what) => assert.ok(Math.hypot(...a.map((v, i) => v - b[i])) < by, what + ': ' + JSON.stringify([a, b]))
/** What it costs to draw just now, for the eye that looks. */
const cost = page => look(page, room => { const { scene } = room, own = mesh => /^(alchemy-|portable-)/.test(mesh.name); return new Promise(done => scene.onAfterRenderObservable.addOnce(() => { const drawn = scene.getActiveMeshes().data.slice(0, scene.getActiveMeshes().length).filter(own); done({ draws: drawn.length, triangles: Math.round(drawn.reduce((n, m) => n + m.getTotalIndices() / 3 * Math.max(1, m.hasThinInstances ? m.thinInstanceCount : m.forcedInstanceCount || 1), 0)) }) })) })

try {
  const everything = JSON.stringify(await (async () => { const { ELEMENTS } = await import('../../../packages/alchemy-lab/rules/catalog/index.ts'), { freshProgress } = await import('../../../packages/alchemy-lab/rules/progress.ts'), p = freshProgress(); for (const e of ELEMENTS) p.found[e.id] ??= { at: 5, by: e.recipes[0] ? [...e.recipes[0]].sort().join('+') : null }; return p })())
  if (part('hand')) { // ---- Four globes, by hand
    const { page, errors, context, laid, bring, touch } = await visit({ room: ROOM }); assert.deepEqual([laid.pot, laid.shelf, laid.portrait], ['table', 'wall', true]); const room = await paint(page), table = room.find(r => r.label === 'table').at
    const at = await look(page, room => ({ pot: room.root.position.asArray(), box: room.scene.getMeshByName('portable-box-panel').getAbsolutePosition().asArray(), shelf: room.lab.stage.racks[0], alone: !room.scene.meshes.some(m => m.isEnabled() && (m.layerMask & 0x10000000) && /^alchemy-lab-(floor|dome|window)/.test(m.name)) }))
    assert.ok(Math.abs(at.pot[1] - table[1]) < 0.02, 'it stands on the table'); near([at.pot[0], 0, at.pot[2]], [table[0], 0, table[2]], 0.5, 'and not beside it'); assert.ok(at.alone, 'the tower is not in the room')
    const turnTo = (yaw, pitch = 0) => page.evaluate(([y, p]) => { const q = window.__device.quaternion, [cy, sy, cp, sp] = [Math.cos(y / 2), Math.sin(y / 2), Math.cos(p / 2), Math.sin(p / 2)]; q.set(cy * sp, sy * cp, -sy * sp, cy * cp) }, [yaw, pitch])
    const picture = async (name, yaw = 0, pitch = -0.2) => { if (!shots) return; await turnTo(yaw, pitch); await page.waitForTimeout(900); await page.screenshot({ path: shots + '/alchemy-home-' + name + '.png' }) }
    const calm = () => look(page, room => new Promise(done => { let n = 3, last = room.time; const go = () => { if (room.time !== last) { last = room.time; n-- } if (n > 0) setTimeout(go, 15); else done() }; go() }))
    await page.evaluate(([x, y, z]) => { const d = window.__device; d.controllers.left.position.set(x - 0.35, y - 0.55, z); d.controllers.left.quaternion.set(-0.5, 0, 0, 0.866); d.controllers.right.quaternion.set(0, 0, 0, 1); d.controllers.right.position.set(x + 0.2, y - 0.3, z - 0.25) }, SEAT)
    await waits(page, room => room.hands.some(h => h.side === 'right'), 'a hand'); await calm(); await picture('chair'); await picture('right', -1.15); await picture('left', 1.05)
    const hand = () => look(page, room => { const h = room.hands.find(h => h.side === 'right'); return { at: h.at.asArray(), from: h.from.asArray(), ahead: h.ahead.asArray(), busy: h.busy } }), shift = by => page.evaluate(([x, y, z]) => { const { right } = window.__device.controllers; right.position.set(right.position.x + x, right.position.y + y, right.position.z + z) }, by)
    // The headset's x is the scene's, turned by wherever the hall had them stand.
    const a = await hand(); await shift([0.1, 0, 0]); await calm(); const b = await hand(), turn = Math.atan2(-(b.at[2] - a.at[2]), b.at[0] - a.at[0]); assert.ok(Math.hypot(b.at[0] - a.at[0], b.at[2] - a.at[2]) > 0.08, 'the hand follows its controller')
    /** The hand where it should be, pointing from there at something. */
    const point = async (from, to) => {
      for (let i = 0; i < 3; i++) { const h = await hand(), d = from.map((v, k) => v - h.from[k]), c = Math.cos(turn), s = Math.sin(turn); await shift([d[0] * c - d[2] * s, d[1], -(d[0] * s + d[2] * c)]); await calm() }
      for (let i = 0; i < 4; i++) { const h = await hand(), w = to.map((v, k) => v - h.from[k]), yaw = Math.atan2(w[0], w[2]) - Math.atan2(h.ahead[0], h.ahead[2]), pitch = Math.atan2(w[1], Math.hypot(w[0], w[2])) - Math.asin(h.ahead[1]); await page.evaluate(([y, p]) => { const q = window.__device.controllers.right.quaternion, mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]], now = mul(mul([0, Math.sin(-y / 2), 0, Math.cos(y / 2)], [q.x, q.y, q.z, q.w]), [Math.sin(p / 2), 0, 0, Math.cos(p / 2)]); q.set(...now) }, [yaw, pitch]); await calm() }
    }
    const bring_ = async to => { for (let i = 0; i < 3; i++) { const h = await hand(), d = to.map((v, k) => v - h.at[k]), c = Math.cos(turn), s = Math.sin(turn); await shift([d[0] * c - d[2] * s, d[1], -(d[0] * s + d[2] * c)]); await calm() } }
    const button = (name, value) => page.evaluate(([name, value]) => window.__device.controllers.right.updateButtonValue(name, value), [name, value]), pull = async () => { await button('trigger', 1); await calm(); await button('trigger', 0); await calm() }
    const place = (element, from = 0) => look(page, (room, [element, from]) => { const { globes } = room.lab, i = globes.standing.findIndex((id, n) => n >= from && id === element); return i < 0 ? null : globes.places[i].at }, [element, from])
    assert.equal((await hand()).busy, false, 'the hand is free')
    // Off the table and in.
    const fire = await place('fire', 300); assert.ok(fire, 'fire lies on the table'); await bring_([fire[0], fire[1] + 0.1, fire[2]]); await button('squeeze', 1); await waits(page, room => room.lab.globes.heldBy('right')?.element === 'fire', 'fire in the hand'); await calm(); await bring_([0, 0.42, 0]); await picture('held', 0, -0.35); await button('squeeze', 0); await stage(page, 'one')
    // From the wall, by pointing at it: once into the hand.
    const seat = await look(page, room => { const e = room.scene.activeCamera.globalPosition, o = room.root.position; return [e.x - o.x, e.y - o.y, e.z - o.z] })
    const reach = [seat[0] * 0.8, seat[1] - 0.25, seat[2] * 0.8], water = await place('water'); await point(reach, [water[0], water[1] + 0.05, water[2]]); await waits(page, room => room.lab.elementAt(room.aims.right.target?.place ?? 999)?.id === 'water', 'the hand to point at water on the wall'); await button('squeeze', 1); await waits(page, room => room.lab.globes.heldBy('right')?.going === 'hand', 'water to come into the hand'); await pull(); await button('squeeze', 0)
<<<<<<< HEAD
    await stage(page, 'showing'); assert.equal(await look(page, room => room.lab.count()), 5); await calm(); await picture('steam', 0, -0.15); await stage(page, 'empty')
=======
    await stage(page, 'showing'); assert.equal(await look(page, room => room.lab.count()), 5); await calm(); assert.equal(await look(page, room => room.cards.right.mesh.isEnabled()), false, 'nothing is written across its name'); await picture('steam', 0, -0.15); await stage(page, 'empty')
>>>>>>> worker/alchemy-lab-words-apart
    // The box: its first two things, and they are in this same cauldron.
    const panel = await look(page, room => { const { at, yaw } = room.laid.box; return { at, right: [Math.cos(yaw), 0, -Math.sin(yaw)] } }), on = (u, v) => panel.at.map((p, i) => p + panel.right[i] * (u - 0.5) * 0.605 + (i === 1 ? (0.5 - v) * 0.49 : 0))
    await point(reach, on(0.3, 0.42)); await waits(page, room => room.aims.right.target?.kind === 'aside', 'the hand to point at the box'); await pull(); await stage(page, 'one'); await point(reach, on(0.5, 0.92)); await pull(); await stage(page, 'empty')
    await point(reach, on(0.7, 0.92)); await pull(); assert.equal(await look(page, room => room.keeper.settings.muted), true, 'the box mutes it'); await pull(); assert.equal(await look(page, room => room.keeper.settings.muted), false)
    // Thrown at the wall, and back again.
    const smashes = () => look(page, room => Object.values(room.keeper.progress.counters).reduce((n, c) => n + c.smashes, 0)), before = await smashes(); await look(page, room => { const g = room.lab.globes; g.take(g.standing.indexOf('earth'), 'right') }); await button('squeeze', 1)
    await look(page, room => { const g = room.lab.globes.heldBy('right'); if (g) { const [x, , z] = room.lab.stage.racks[0].at, l = Math.hypot(x, z); g.going = 'fall'; g.side = null; g.v = [x / l * 6, 2, z / l * 6] } }); await button('squeeze', 0)
    for (let i = 0; i < 200 && await smashes() === before; i++) await page.waitForTimeout(100); assert.equal(await smashes(), before + 1); await picture('broken', -1.0, -0.2); await waits(page, room => room.lab.globes.has(room.lab.globes.standing.indexOf('earth')), 'it to grow back')
    // Somewhere else: the shelves on the wall to the right, then the cauldron on the floor.
    const key = u => [panel.at[0] + panel.right[0] * (u - 0.5) * 0.605, panel.at[1] - 0.245 - 0.034 - 0.039, panel.at[2] + panel.right[2] * (u - 0.5) * 0.605]
    const was = await look(page, room => room.lab.stage.racks[0].yaw); await point(reach, key(0.75)); await pull(); const wall = room.filter(r => r.label === 'wall')[2].at; await point(reach, wall.map((v, i) => v - at.pot[i])); await waits(page, room => room.marked?.fits && room.marked.lights.length > 30, 'an outline on the wall'); await picture('placing', -1.3, 0); await pull()
    await waits(page, (room, was) => Math.abs(room.lab.stage.racks[0].yaw - was) > 1, 'the shelves on the other wall', was); await picture('moved', -1.15, -0.1)
    await point(reach, key(0.25)); await pull(); await point(reach, [-0.95, -table[1], -0.35]); await waits(page, room => room.marked?.fits, 'a place on the floor'); await pull(); await waits(page, (room, top) => room.root.position.y < top - 0.3, 'the cauldron on the floor', table[1]); await picture('floor', 0.5, -0.5)
    // Clear all takes it away, whatever it was doing, and it can come again.
    await look(page, room => { room.lab.brewByName('air') }); await touch(DESKTOP_TABLET_ENTRY); await frames(page, () => !document.querySelector('#world').dataset.homeLab); assert.equal(await look(page, room => room.root.isEnabled()), false)
    await bring(); await frames(page, () => document.querySelector('#world').dataset.homeLab?.startsWith('{')); await page.evaluate(() => window.__session.end()); await frames(page, () => !document.querySelector('#world').dataset.portableAlchemy && !document.querySelector('#world').dataset.homeLab)
    assert.deepEqual(await look(page, room => ({ shown: room.root.isEnabled(), box: room.scene.getMeshByName('portable-box-panel').isEnabled(), plate: room.scene.getMeshByName('alchemy-home-plate').isEnabled() })), { shown: false, box: false, plate: false })
    const kept = await page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => k.includes('alchemy')))); assert.ok(kept.includes('steam')); assert.ok(!/wall|couch|table|racks/.test(kept), 'the save knows nothing of the room'); assert.deepEqual(errors, []); await context.close()
    console.log('PASS the laboratory at home: on the table and the wall, by hand, by pointing and by its box, one broken and grown back, moved, cleared and left')
  }
  if (part('full')) { // ---- All three hundred
    const { page, errors, context } = await visit({ room: ROOM, full: everything }); await paint(page); await waits(page, room => room.lab.count() === 300 && room.wordsLeft === 0, 'every shelf to be full'); let most = { draws: 0, triangles: 0 }
    for (const [name, yaw, pitch] of [['full', 0, -0.2], ['full-right', -1.15, -0.1], ['full-left', 1.05, -0.1], ['full-up', 0.3, 0.9], ['full-down', 0.1, -0.85]]) {
      await page.evaluate(([y, p]) => { const q = window.__device.quaternion, [cy, sy, cp, sp] = [Math.cos(y / 2), Math.sin(y / 2), Math.cos(p / 2), Math.sin(p / 2)]; q.set(cy * sp, sy * cp, -sy * sp, cy * cp) }, [yaw, pitch]); await page.waitForTimeout(1200); const now = await cost(page); most = { draws: Math.max(most.draws, now.draws), triangles: Math.max(most.triangles, now.triangles) }; if (shots) await page.screenshot({ path: shots + '/alchemy-home-' + name + '.png' })
    }
    console.log('The laboratory at home with all three hundred: at most ' + JSON.stringify(most)); assert.ok(most.draws <= 40 && most.triangles < 120000, JSON.stringify(most)); assert.deepEqual(errors, []); await context.close()
  }
  if (part('air')) { // ---- No room to speak of, looking somewhere else, and from the laboratory itself
    const { page, errors, context, laid } = await visit({ room: ROOM.slice(0, 1), start: 'lab', yaw: 0.8 }); assert.deepEqual([laid.pot, laid.shelf], ['air', 'air']); await paint(page); if (shots) { await page.waitForTimeout(1000); await page.screenshot({ path: shots + '/alchemy-home-air.png' }) }
    await look(page, room => { room.lab.brewByName('earth') }); await stage(page, 'one'); await page.evaluate(() => window.__session.end()); await frames(page, () => !document.querySelector('#world').dataset.homeLab && document.querySelector('#world').dataset.zone === 'alchemy-lab'); await settle(page, 10); assert.deepEqual(errors, []); await context.close()
    console.log('PASS the laboratory in the air, straight from the tower and back to it')
  }
} finally { await browser.close() }
