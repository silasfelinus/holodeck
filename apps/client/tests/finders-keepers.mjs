// Finders Keepers for two: a page asks for a colleague, an emulated headset elsewhere in the room takes the card it is shown, takes a
// needle out of the page's hand and gives it to CHOMP, and both have found it. The page's hunt goes on alone when the headset has gone.
import assert from 'node:assert/strict'
import { goTo } from './page-tools.mjs'

const told = page => page.evaluate(() => Object.fromEntries(Object.entries(document.querySelector('#world').dataset).filter(([key]) => key === 'zone' || key.startsWith('hunt'))))
async function until(page, what, test, arg, timeout = +(process.env.HOLODECK_WAIT ?? 60000)) {
  try { await page.waitForFunction(test, arg, { timeout }) } catch (error) { console.error('Finders Keepers: waiting for ' + what, JSON.stringify(await told(page))); throw error }
}
const says = (page, want) => until(page, JSON.stringify(want), want => { const now = document.querySelector('#world').dataset; return Object.entries(want).every(([key, value]) => now[key] === value) }, want)
/** Where everything in the hunt is, in the world. `look`: a page turns its eyes that way first. */
const peek = (page, look) => page.evaluate(look => { const detail = []; if (look) detail.look = look; document.querySelector('#world').dispatchEvent(new CustomEvent('holodeck:hunt-peek', { detail })); return detail[0] }, look)
const drawn = (page, count = 3) => page.evaluate(count => new Promise(resolve => { const tick = () => --count > 0 ? requestAnimationFrame(tick) : resolve(); requestAnimationFrame(tick) }), count)
/** Turns a page to a point of the world and clicks what is there. */
async function click(page, point) {
  const { eyes } = await peek(page), [x, y, z] = point.map((v, i) => v - eyes[i])
  await peek(page, [Math.atan2(x, z), -Math.atan2(y, Math.hypot(x, z))]); await drawn(page)
  const box = await page.locator('#world').boundingBox()
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await drawn(page)
}
const has = (page, id) => until(page, 'the button ' + id, id => { const detail = []; document.querySelector('#world').dispatchEvent(new CustomEvent('holodeck:hunt-peek', { detail })); return Object.keys(detail[0].buttons).some(key => key.startsWith(id)) }, id)
const buttonOf = async (page, id) => { await has(page, id); return Object.entries((await peek(page)).buttons).find(([key]) => key.startsWith(id))[1] }
const press = async (page, id) => click(page, await buttonOf(page, id))

/** An emulated headset's hands in the world's own metres. Its tracking space may be turned: a short step says by how much. */
async function handsOf(page) {
  const frames = count => page.evaluate(count => new Promise(resolve => { const session = window.__holodeckTestSession, tick = () => --count > 0 ? session.requestAnimationFrame(tick) : resolve(); session.requestAnimationFrame(tick) }), count)
  const eyes = () => page.evaluate(() => { const { xrPoseX, xrPoseY, xrPoseZ } = document.querySelector('#world').dataset; return [xrPoseX, xrPoseY, xrPoseZ].map(Number) })
  const step = x => page.evaluate(x => { window.__holodeckTestDevice.position.x += x }, x)
  await page.evaluate(() => window.__holodeckTestDevice.quaternion.set(0, 0, 0, 1)); await frames(4)
  const a = await eyes(); await step(0.3); await frames(4); const b = await eyes(); await step(-0.3); await frames(4)
  const c = (b[0] - a[0]) / 0.3, s = (b[2] - a[2]) / 0.3
  assert.ok(Math.abs(Math.hypot(c, s) - 1) < 0.05, 'the step was seen: ' + JSON.stringify([a, b]))
  const turned = ([x, y, z]) => [c * x + s * z, y, s * x - c * z]
  /** The right hand at a place, pointing at another. */
  const put = async (at, to) => {
    const from = await eyes(), away = turned(at.map((v, i) => v - from[i])), [x, y, z] = turned(to.map((v, i) => v - at[i])), yaw = Math.atan2(-x, -z) / 2, pitch = Math.atan2(y, Math.hypot(x, z)) / 2
    await page.evaluate(([away, turn]) => { const { position, controllers: { right } } = window.__holodeckTestDevice; right.position.set(position.x + away[0], position.y + away[1], position.z + away[2]); right.quaternion.set(...turn) },
      [away, [Math.cos(yaw) * Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch), -Math.sin(yaw) * Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)]])
    await frames(3)
  }
  const hold = async (button, value) => { await page.evaluate(([button, value]) => window.__holodeckTestDevice.controllers.right.updateButtonValue(button, value), [button, value]); await frames(3) }
  /** Points at something from a little ahead of the chest, and pulls. */
  const pull = async to => {
    const from = await eyes(), [x, , z] = to.map((v, i) => v - from[i]), k = Math.min(0.3, Math.hypot(x, z) / 2) / Math.hypot(x, z)
    await put([from[0] + x * k, from[1] - 0.2, from[2] + z * k], to); await hold('trigger', 1); await hold('trigger', 0)
  }
  return { put, hold, pull, frames, eyes, ahead: [s, 0, c] }
}

/** `page` is in a headset and in the hub; `friend` is a page in the same room. Both are left in the hub. */
export async function huntTogether(page, friend, shots) {
  // Two pages draw on one processor: this one is kept small meanwhile.
  const size = friend.viewportSize()
  await friend.setViewportSize({ width: 900, height: 560 })
  await goTo(friend, 'finders-keepers'); await says(friend, { zone: 'finders-keepers', huntLine: 'on', huntWith: '' })
  // The first job, wherever this page was last: one needle, and no clock.
  await until(friend, 'a board', () => ['memo', 'bureau', 'report'].includes(document.querySelector('#world').dataset.huntPage)); if ((await told(friend)).huntPage !== 'bureau') await press(friend, 'bureau')
  await press(friend, 'site:haystack'); await says(friend, { huntRoom: 'haystack' }); await press(friend, 'open:orientation'); await says(friend, { huntPage: 'memo', huntRoom: 'haystack', huntJob: 'orientation' })
  const hands = await handsOf(page)
  await press(friend, 'crew'); await press(friend, 'together'); await has(friend, 'apart')
  // The card hangs ahead of whoever is asked, a little under their eyes, until it is taken or has been there a while.
  await hands.frames(6)
  const eyes = await hands.eyes()
  await hands.pull([eyes[0] + hands.ahead[0] * 1.15, eyes[1] - 0.52, eyes[2] + hands.ahead[2] * 1.15])
  await until(page, 'the hunt', () => document.querySelector('#world').dataset.zone === 'finders-keepers')
  // A headset that tells no boundary is asked for its floor before anything else.
  await until(page, 'a board', () => ['floor', 'memo'].includes(document.querySelector('#world').dataset.huntPage))
  const inside = await handsOf(page)
  if ((await told(page)).huntPage === 'floor') await inside.pull(await buttonOf(page, 'done'))
  const [one, two] = [await told(friend), await told(page)]
  assert.ok(one.huntWith && two.huntWith, 'each knows who the other is: ' + JSON.stringify([one, two]))
  if (!(await peek(friend)).buttons.start) await press(friend, 'job')
  await press(friend, 'start')
  for (const p of [page, friend]) await says(p, { huntPhase: 'running', huntFound: '0/1' })
  await until(page, 'the colleague', () => { const detail = []; document.querySelector('#world').dispatchEvent(new CustomEvent('holodeck:hunt-peek', { detail })); return !!detail[0].colleague })
  // The page picks the needle up; the headset takes it out of its hand.
  const needle = (await peek(friend)).wanted[0]
  await click(friend, needle.at)
  assert.equal((await peek(friend)).held[0]?.id, needle.id)
  // Wait for the receiver's interpolated copy to reach the sender's hand.
  // A fixed sleep is not enough when two browsers share a slow runner.
  let target
  const deadline = Date.now() + +(process.env.HOLODECK_WAIT ?? 60000)
  while (Date.now() < deadline) {
    const held = (await peek(friend)).held.find(item => item.id === needle.id)
    const remote = await peek(page), wanted = remote.wanted.find(item => item.id === needle.id)
    if (held && wanted && Math.hypot(...wanted.at.map((v, i) => v - held.at[i])) < 0.08) { target = { at: wanted.at, mouth: remote.mouth }; break }
    await friend.waitForTimeout(100)
  }
  assert.ok(target, 'the needle reaches the colleague’s hand before the transfer')
  const { mouth } = target
  await inside.put(target.at, mouth); await inside.hold('squeeze', 1)
  await until(page, 'the needle in the other hand', id => { const detail = []; document.querySelector('#world').dispatchEvent(new CustomEvent('holodeck:hunt-peek', { detail })); return detail[0].held[0]?.id === id }, needle.id)
  assert.deepEqual((await peek(friend)).held, [], 'a thing is in one hand at a time')
  if (shots) await page.screenshot({ path: shots + '/holodeck-finders-keepers-two.png' })
  await inside.put(mouth, [mouth[0], mouth[1], mouth[2] - 1]); await inside.hold('squeeze', 0)
  for (const p of [page, friend]) await says(p, { huntPhase: 'over', huntFound: '1/1', huntPage: 'report' })
  // One goes, and the other has the place to themselves.
  await goTo(page, 'hall'); await until(page, 'the hub', () => document.querySelector('#world').dataset.zone === 'hub')
  await says(friend, { huntWith: '' })
  await press(friend, 'bureau'); await press(friend, 'records:'); await has(friend, 'listed:')
  await goTo(friend, 'hall'); await until(friend, 'the hub', () => document.querySelector('#world').dataset.zone === 'hub')
  if (size) await friend.setViewportSize(size)
  await friend.locator('#reset').click()
  console.log('PASS Finders Keepers for two: a page asks for a colleague, an emulated Quest takes the card and then the needle out of its hand, both have found it, and the page goes on alone with the records at hand')
}
