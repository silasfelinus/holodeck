// Alchemy Lab, in the page and in an emulated headset: in by the list of places, two globes into the cauldron by a real mouse,
// two more by the keyboard alone, a riddle and its hint, one broken and grown back, and all of it there again on the next visit;
// then a headset takes one off the bench, drops it in, calls another from across the room and throws a third at the wall.
import assert from 'node:assert/strict'
import { goTo } from './page-tools.mjs'

/** Runs in the page with the room itself. */
const peek = (page, run, given) => page.evaluate(([run, given]) => { const told = []; document.querySelector('#world').dispatchEvent(new CustomEvent('holodeck:lab-peek', { detail: told })); return new Function('room', 'given', 'return (' + run + ')(room, given)')(told[0], given) }, [String(run), given])
const waits = async (page, run, what, given, timeout = 60000) => {
  try { await page.waitForFunction(([run, given]) => { const told = []; document.querySelector('#world').dispatchEvent(new CustomEvent('holodeck:lab-peek', { detail: told })); return new Function('room', 'given', 'return (' + run + ')(room, given)')(told[0], given) }, [String(run), given], { timeout }) } catch {
    assert.fail('Alchemy Lab, waiting for ' + what + ': ' + await peek(page, room => JSON.stringify({ sound: { state: room.sounds.context?.state, tapes: room.sounds.tapes.size, making: !!room.sounds.making, levels: room.sounds.levels, touched: navigator.userActivation?.hasBeenActive }, pot: room.lab.pot.now, loose: room.lab.globes.loose, found: [...room.keeper.found], drawn: room.isIn && room.built ? room.drawn : null, hands: room.hands.map(h => [h.side, h.at.asArray(), h.ahead.asArray(), h.grip, h.trigger, h.busy]) })))
  }
}
const stage = (page, want) => waits(page, (room, want) => room.lab.pot.now.stage === want, 'the cauldron to be ' + want, want)
const found = page => peek(page, room => room.lab.count())
/** Where the workbench's globe of an element is on the screen, or the middle of the brew. */
const spot = async (page, element) => {
  const at = await peek(page, (room, element) => { const { globes } = room.lab, i = element ? globes.standing.findIndex((id, n) => n >= 300 && id === element) : -1; return room.onScreen(element ? globes.places[i].at.map((v, k) => k === 1 ? v + 0.13 : v) : [0, 0.74, 0]) }, element), box = await page.locator('#world').boundingBox()
  assert.ok(at && at.x > 0.02 && at.x < 0.98 && at.y > 0.02 && at.y < 0.98, (element ?? 'the brew') + ' is in the picture: ' + JSON.stringify(at)); return { x: box.x + at.x * box.width, y: box.y + at.y * box.height }
}
const comeIn = async page => { await goTo(page, 'alchemy-lab'); await page.waitForFunction(() => document.querySelector('#world').dataset.zone === 'alchemy-lab' && document.querySelector('#world').dataset.labStage === 'empty', undefined, { timeout: 60000 }); await waits(page, room => room.wordsLeft === 0 && room.drawn.feet > 0, 'the shelves to be drawn') }
const goOut = async (page, click = selector => page.locator(selector).click()) => { await click('#go-back'); await page.waitForFunction(() => document.querySelector('#world').dataset.zone === 'hub', undefined, { timeout: 10000 }) }

/** What the room costs to draw as it stands, for one eye. */
const cost = page => peek(page, room => { const { scene } = room, own = mesh => mesh.name.startsWith('alchemy-lab-'); return new Promise(done => scene.onAfterRenderObservable.addOnce(() => { const drawn = scene.getActiveMeshes().data.slice(0, scene.getActiveMeshes().length).filter(m => own(m) && m.isEnabled() && m.visibility > 0 && (!m.hasThinInstances || m.thinInstanceCount > 0)); done({ ...room.drawn, draws: drawn.length, triangles: Math.round(drawn.reduce((n, m) => n + m.getTotalIndices() / 3 * (m.hasThinInstances ? m.thinInstanceCount : 1), 0)), others: scene.getActiveMeshes().length - drawn.length }) })) })
/** docs/alchemy-lab.md: with every shelf full, wherever somebody looks. */
async function costsLittle(page) {
  await peek(page, room => { const all = structuredClone(room.keeper.progress); for (let i = 0; i < 300; i++) all.found[room.lab.elementAt(i).id] ??= { at: 1, by: '' }; room.keeper.take(all) })
  await waits(page, room => room.lab.count() === 300 && room.wordsLeft === 0 && room.drawn.feet > 100, 'every shelf to be full'); let most = { draws: 0, triangles: 0 }
  for (let turn = 0; turn < 6; turn++) { await peek(page, (room, turn) => { room.scene.activeCamera.rotation.set(0.1, turn * Math.PI / 3, 0) }, turn); await page.waitForTimeout(400); const now = await cost(page); assert.ok(now.draws <= 24 && now.triangles <= 190000, 'over the budget: ' + JSON.stringify(now)); most = { draws: Math.max(most.draws, now.draws), triangles: Math.max(most.triangles, now.triangles) } }
  console.log('PASS Alchemy Lab with all three hundred: at most ' + JSON.stringify(most))
}

/** With every shelf full: the music plays and is muted, the ceiling and the company are there, and every hidden thing answers the keyboard. */
async function wondersOnThePage(page, picture) {
  // Heard, not only asked for: what the player itself puts out, for a few seconds.
  const loudest = ms => peek(page, async (room, ms) => { const { sounds } = room, ear = sounds.context.createAnalyser(), data = new Float32Array(ear.fftSize = 2048); sounds.music.connect(ear); let most = 0; const end = performance.now() + ms; while (performance.now() < end) { ear.getFloatTimeDomainData(data); for (const v of data) most = Math.max(most, Math.abs(v)); await new Promise(done => setTimeout(done, 40)) } sounds.music.disconnect(ear); return most }, ms)
  await waits(page, room => room.sounds.context?.state === 'running' && room.sounds.tapes.size > 10 && !room.sounds.making, 'the instruments to be ready', null, 120000); const loud = await loudest(6000); assert.ok(loud > 0.01 && loud < 1.5, 'the music plays: ' + loud)
  const press = async selector => { await page.locator(selector).first().focus(); await page.keyboard.press('Enter') }
  await press('.lab-turn [aria-label="Mute the laboratory"]'); await page.waitForTimeout(3500); const hush = await loudest(1500); assert.ok(hush < 0.002, 'and is quiet when muted: ' + hush); assert.equal(await page.locator('.lab-turn [aria-pressed="true"]').textContent(), 'Mute'); await press('.lab-turn [aria-label="Mute the laboratory"]')
  assert.deepEqual(await peek(page, room => ({ pets: room.wonders.company.length, sky: room.wonders.sky.length, full: room.filled.size })), { pets: 4, sky: 14, full: 10 })
  const pages = () => peek(page, room => Object.keys(room.keeper.progress.secrets).length), look = (at, to, wait = 1200) => peek(page, (room, [at, to]) => { const c = room.scene.activeCamera, o = room.origin, d = to.map((v, i) => v - at[i]); c.position.set(o[0] + at[0], o[1] + at[1], o[2] + at[2]); c.rotation.set(-Math.atan2(d[1], Math.hypot(d[0], d[2])), Math.atan2(d[0], d[2]), 0) }, [at, to]).then(() => page.waitForTimeout(wait))
  await press('.lab-turn .lab-key[aria-expanded]'); await press('.lab-book [data-key="tab:notes"]'); const before = await pages()
  for (let i = 0; i < 7; i++) await press('.lab-book [data-key="stir"]'); assert.equal(await pages(), before + 1)
  for (const pet of ['cat', 'frog', 'bat', 'bird']) await press(`.lab-book [data-key="touch:${pet}"]`); await waits(page, room => 'company' in room.keeper.progress.secrets, 'a page for good company')
  await press('.lab-book [data-key="touch:portrait"]'); await peek(page, room => { room.wonders.pose = (room.wonders.pose + 2) % 5 }); await press('.lab-book [data-key="touch:portrait"]'); await press('.lab-book [data-key="touch:portrait"]'); await waits(page, room => room.wonders.open === 1, 'the portrait to open')
  await page.keyboard.press('Escape'); await look([0.15, 1.6, -1.35], [0, 2.3, -3.1], 600); await picture('behind')
  await waits(page, room => room.wonders.open === 0, 'the portrait to close'); await picture('portrait')
  await look([0.2, 1.6, 0.35], [2.9, 1.25, 1.65]); await picture('full-shelf'); await look([0, 1.5, -1.9], [0, 3.6, 0.9]); await picture('sky')
  await look([0.05, 1.45, -1.5], [0.8, 0.25, 0.5]); await picture('cat'); await look([0, 1.45, -1.35], [-0.58, 0.2, -0.33]); await picture('frog'); await look([0.3, 1.5, -0.9], [1.18, 2.3, 0.32]); await picture('bat'); await look([-0.1, 1.55, -1.5], [-1, 1.25, -0.85]); await picture('bird')
  for (const [name, run] of [['gold', room => room.lab.smashByName('philosophers-stone')], ['snow', room => room.wonders.shake('snow-globe')], ['mirrors', room => room.wonders.shake('disco-ball')]]) {
    await peek(page, run); await look([-0.3, 1.6, -2.3], [0.1, 1.2, 1.5], 100); await waits(page, (room, name) => room.wonders.strength(name === 'mirrors' ? 'disco' : name) === 1 && (name !== 'gold' || room.spread.w > 5), name + ' at its height', name); await picture(name); const now = await cost(page); assert.ok(now.draws <= 24 && now.triangles <= 190000, name + ' is over the budget: ' + JSON.stringify(now))
    await peek(page, room => { room.wonders.cast.clear() })
  }
  console.log('PASS Alchemy Lab: music heard at ' + loud.toFixed(3) + ' and muted, company, ceiling, portrait and three spells, all by keyboard, ' + await pages() + ' pages found')
}

export async function brewOnThePage(page, shots) {
  const picture = async name => { if (shots) await page.screenshot({ path: shots + '/holodeck-alchemy-lab-' + name + '.png' }) }
  await comeIn(page); assert.equal(await found(page), 4); assert.equal(await page.locator('#go-back').textContent(), '← Leave the laboratory')
  // The book, the pot and the four of them are in sight from where somebody comes in.
  await picture('bench')
  const fire = await spot(page, 'fire'); await page.mouse.move(fire.x, fire.y); await page.mouse.down(); await page.mouse.up(); await stage(page, 'one')
  // The second one is carried there.
  const water = await spot(page, 'water'), pot = await spot(page, null); await page.mouse.move(water.x, water.y, { steps: 3 }); await page.mouse.down(); await page.mouse.move((water.x + pot.x) / 2, (water.y + pot.y) / 2, { steps: 8 })
  await waits(page, room => room.lab.globes.heldBy('right')?.element === 'water', 'a globe held by the mouse'); await page.mouse.move(pot.x, pot.y, { steps: 8 }); await page.waitForTimeout(200); await page.mouse.up()
  await stage(page, 'showing'); assert.equal(await found(page), 5); assert.match(await page.locator('.lab-words').textContent(), /^Steam!/); await picture('steam')
  // From here on without a mouse.
  const press = async selector => { await page.locator(selector).first().focus(); await page.keyboard.press('Enter') }
  await stage(page, 'empty'); await press('.lab-turn .lab-key[aria-expanded]'); await page.locator('.lab-book').waitFor({ state: 'visible' })
  for (const id of ['earth', 'water']) { await press(`.lab-book [data-key="open:${id}"]`); await press(`.lab-book [data-key="pot:${id}"]`); await stage(page, id === 'earth' ? 'one' : 'brewing') }
  await stage(page, 'showing'); assert.equal(await found(page), 6); assert.match(await page.locator('.lab-words').textContent(), /^Mud!/)
  await page.locator('.lab-find').fill('eart'); assert.equal(await page.locator('.lab-entry').first().textContent(), 'Earth'); await page.locator('.lab-find').fill('')
  await press('.lab-book [data-key="open:earth"]'); await press('.lab-book [data-key="smash:earth"]'); await waits(page, room => Object.values(room.keeper.progress.counters).some(c => c.smashes === 1), 'one to break'); await waits(page, room => room.lab.globes.has(0), 'it to grow back')
  const first = await page.locator('.lab-entry').first().textContent(); await press('.lab-book [data-key="tab:riddles"]'); await page.waitForFunction(first => { const now = document.querySelector('.lab-entry')?.textContent; return now && now !== first }, first); await press('.lab-entry'); await press('.lab-book [data-key^="hint:"]'); assert.match(await page.locator('.lab-recipe').first().textContent(), /^One /); await picture('riddle')
  await page.keyboard.press('Escape'); await page.locator('.lab-book').waitFor({ state: 'hidden' })
  await goOut(page); assert.equal(await page.locator('.lab-hud').isVisible(), false)
  assert.equal(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('holodeck.alchemy-lab.v1')).found).length), 6, 'kept on this device')
  // Outside its gate, back turned to it: about face, and in again on foot.
  await peek(page, room => { room.scene.activeCamera.rotation.y += Math.PI }); await page.waitForTimeout(400); await picture('gate'); await page.locator('#world').focus(); await page.keyboard.down('w')
  try { await page.waitForFunction(() => document.querySelector('#world').dataset.zone === 'alchemy-lab', undefined, { timeout: 15000 }) } finally { await page.keyboard.up('w') }
  await waits(page, room => room.isIn && room.wordsLeft === 0, 'the shelves to be drawn'); assert.equal(await found(page), 6); await costsLittle(page); await wondersOnThePage(page, picture); await goOut(page)
  console.log('PASS Alchemy Lab: brewed by mouse and by keyboard, a riddle and its hint, one broken and grown back, in by its gate on foot, and all of it kept')
}

/** `click` presses a button of the page without leaving the headset. */
export async function brewByHand(page, click, shots) {
  await comeIn(page)
  const settle = () => peek(page, room => new Promise(done => { let n = 5; const last = [room.time]; const look = () => { if (room.time !== last[0]) { last[0] = room.time; n-- } if (n > 0) requestAnimationFrame(look); else done() }; look() }))
  await page.evaluate(() => { const d = window.__holodeckTestDevice; d.controllers.left.position.set(d.position.x - 0.3, d.position.y - 0.5, d.position.z - 0.1); d.controllers.right.quaternion.set(0, 0, 0, 1); d.controllers.right.position.set(d.position.x + 0.2, d.position.y - 0.4, d.position.z - 0.3) })
  await waits(page, room => room.hands.length === 2, 'two hands'); await settle()
  const hand = () => peek(page, room => { const h = room.hands.find(h => h.side === 'right'); return { at: h.at.asArray(), from: h.from.asArray(), ahead: h.ahead.asArray() } }), shift = by => page.evaluate(([x, y, z]) => { const { right } = window.__holodeckTestDevice.controllers; right.position.set(right.position.x + x, right.position.y + y, right.position.z + z) }, by)
  // Which way the headset's own x lies in this room, by moving a little.
  const a = await hand(); await shift([0.1, 0, 0]); await settle(); const b = await hand(), turn = Math.atan2(-(b.at[2] - a.at[2]), b.at[0] - a.at[0]); assert.ok(Math.hypot(b.at[0] - a.at[0], b.at[2] - a.at[2]) > 0.08, 'the hand follows its controller')
  /** Moves the hand so that its palm, or the line it points along, is where it should be. */
  const bring = async (to, along = 0) => { for (let i = 0; i < 2; i++) { const h = await hand(), from = along ? h.from : h.at, d = to.map((v, k) => v - h.ahead[k] * along - from[k]), c = Math.cos(turn), s = Math.sin(turn); await shift([d[0] * c - d[2] * s, d[1], -(d[0] * s + d[2] * c)]); await settle() } }
  const button = (name, value) => page.evaluate(([name, value]) => window.__holodeckTestDevice.controllers.right.updateButtonValue(name, value), [name, value]), place = (element, from = 0) => peek(page, (room, [element, from]) => { const { globes } = room.lab, i = globes.standing.findIndex((id, n) => n >= from && id === element); return globes.places[i].at }, [element, from])
  const fire = await place('fire', 300); await bring([fire[0], fire[1] + 0.1, fire[2]]); await button('squeeze', 1); await waits(page, room => room.lab.globes.heldBy('right')?.element === 'fire', 'fire in the hand'); await settle()
  await bring([0, 1.05, 0]); if (shots) await page.screenshot({ path: shots + '/holodeck-alchemy-lab-quest.png' }); await button('squeeze', 0); await stage(page, 'one')
  // From across the room, by pointing at its place on the shelf.
  const water = await place('water'); await bring([water[0], water[1] + 0.12, water[2]], 1.1); await waits(page, room => room.lab.elementAt(room.aims.right.target?.place ?? 999)?.id === 'water', 'the hand to point at water'); await button('trigger', 1); await settle(); await button('trigger', 0); await stage(page, 'showing'); assert.ok(await found(page) >= 5)
  // Taken, and thrown at the shelves.
  await stage(page, 'empty'); await button('squeeze', 1); await waits(page, room => room.lab.globes.heldBy('right')?.going === 'hand', 'water in the hand')
  const broken = () => peek(page, room => Object.values(room.keeper.progress.counters).reduce((n, c) => n + c.smashes, 0)), before = await broken(), h = await hand()
  await peek(page, (room, ahead) => { const g = room.lab.globes, let_ = g.letGo.bind(g); g.letGo = side => { const globe = g.heldBy(side); let_(side); if (globe) { globe.going = 'fall'; globe.v = ahead.map(v => v * 5) } g.letGo = let_ } }, h.ahead)
  await button('squeeze', 0); await page.waitForFunction(before => { const told = []; document.querySelector('#world').dispatchEvent(new CustomEvent('holodeck:lab-peek', { detail: told })); return Object.values(told[0].keeper.progress.counters).reduce((n, c) => n + c.smashes, 0) > before }, before, { timeout: 30000 }); await waits(page, room => room.lab.globes.has(3), 'it to grow back on its shelf')
  await goOut(page, click)
  console.log('PASS an emulated headset takes a globe off the bench, drops it in, calls another from its shelf, throws a third and leaves')
}

/** Both of these and nothing else, with the room's own files and paintings where they can be had. */
export async function alchemyLabAlone(browser, { origin, bundle, shots }) {
  const failed = [], open = async headset => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
    await context.addInitScript(() => { try { localStorage.setItem('holodeck-tablet', 'away') } catch { /* a blank page has none */ } })
    if (headset) await context.addInitScript({ content: bundle + `;(() => { const device = new IWER.XRDevice(IWER.metaQuest2); device.stereoEnabled = true; device.installRuntime({ forceInstall: true }); window.__holodeckTestDevice = device })()` })
    const page = await context.newPage(); page.on('pageerror', error => failed.push(error.message)); await page.goto(origin + '/?start=hall', { waitUntil: 'load' })
    await page.waitForFunction(() => document.querySelector('#world')?.dataset.infiniteGallery === 'ready', undefined, { timeout: 90000 }); return page
  }
  const page = await open(false); await brewOnThePage(page, shots); await comeIn(page); await waits(page, room => room.state !== 'fetching', 'the room itself to come or not'); console.log('Alchemy Lab on the page: ' + JSON.stringify(await cost(page))); await page.context().close()
  const xr = await open(true); await xr.waitForFunction(() => !document.querySelector('#enter')?.disabled); await xr.locator('#enter').click(); await xr.waitForFunction(() => document.querySelector('#world')?.dataset.xrHands === '2', undefined, { timeout: 60000 })
  await brewByHand(xr, id => xr.locator(id).evaluate(button => button.click()), shots); await comeIn(xr); console.log('Alchemy Lab in a Quest 2: ' + JSON.stringify(await cost(xr))); await xr.context().close()
  assert.deepEqual(failed, [])
}
