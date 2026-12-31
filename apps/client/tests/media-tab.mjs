// The tablet's Media tab in a music world of the emulated headset (Conductor resonance-worlds t-028):
// music, pictures and the effects of the place, worked by the trigger of either hand while it goes on.
import assert from 'node:assert/strict'
import { libraryBar } from '../src/libraryTabletLayout.ts'
import { until } from './city-town.mjs'
import { goTo, mediaKey, openTab } from './page-tools.mjs'
import { stickTwice } from './stick-twice.mjs'

const says = (page, words) => until(page, 'the Media tab: ' + words, words => { const { tabletMedia, xrTabletPage } = document.querySelector('#world').dataset; return xrTabletPage === 'library-player' && JSON.parse(tabletMedia).said.join(' | ').includes(words) }, words)
const has = (page, id) => until(page, 'the Media tab has ' + id, id => !!JSON.parse(document.querySelector('#world').dataset.tabletMedia).keys[id], id)
const opens = (page, id) => until(page, 'the ' + id + ' page', id => document.querySelector('#world').dataset.xrTabletPage === id, id)

/** The free hand points its ray at the middle of a key, from a hand's breadth before it, and pulls its trigger once. `tab` is the way to the Media tab, from the library or any other page. */
export async function pull(page, hand, id) {
  if (id !== 'tab') await has(page, id)
  const library = id === 'tab' && await page.evaluate(() => document.querySelector('#world').dataset.xrTabletPage === 'library')
  const { x, y, width, height } = library ? libraryBar(false, false).find(row => row.action === 'menu').rect : id === 'tab' ? await openTab(page, 'library-player') : await mediaKey(page, id)
  const pointed = await page.evaluate(async ([hand, px, py]) => {
    const device = window.__holodeckTestDevice, session = window.__holodeckTestSession, free = device.controllers[hand]
    const frames = async count => { while (count--) await new Promise(resolve => session.requestAnimationFrame(resolve)) }
    const unit = v => { const n = Math.hypot(...v); return v.map(a => a / n) }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
    // Where the tablet is: over the grip of the hand that has it, turned to the eyes.
    const floor = await session.requestReferenceSpace('local-floor'), grip = await new Promise(resolve => session.requestAnimationFrame((_, frame) => resolve(frame.getPose([...session.inputSources].find(s => s.handedness !== hand).gripSpace, floor).transform.matrix)))
    const { x, y, z } = device.position, c = [0, 1, 2].map(i => grip[12 + i] + grip[4 + i] * 0.115 - grip[8 + i] * 0.13), out = unit([x - c[0], y - c[1], z - c[2]]), across = unit(cross(out.map(v => -v), [0, 1, 0])), up = cross(across, out.map(v => -v))
    const at = [0, 1, 2].map(i => c[i] + across[i] * (px - 384) * 0.226 / 768 + up[i] * (256 - py) * 0.156 / 512 + out[i] * 0.22)
    const yaw = Math.atan2(out[0], out[2]) / 2, pitch = -Math.asin(out[1]) / 2
    free.position.set(...at); free.quaternion.set(Math.cos(yaw) * Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch), -Math.sin(yaw) * Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
    await frames(4)
    const { xrTabletFocus } = document.querySelector('#world').dataset
    free.updateButtonValue('trigger', 1); await frames(2); free.updateButtonValue('trigger', 0); await frames(3)
    free.position.set(x + (hand === 'left' ? -0.35 : 0.35), y - 0.3, z - 0.2); free.quaternion.set(0, 0, 0, 1); await frames(2)
    return xrTabletFocus
  }, [hand, x + width / 2, y + height / 2])
  // The library lights its tiles itself, and has no highlight.
  if (!library) assert.equal(pointed, id === 'tab' ? [x, y, width].join() : 'media-' + id, 'the ' + hand + ' hand points at it')
}
/** Both hands before the wearer. */
const ready = page => page.evaluate(() => {
  const device = window.__holodeckTestDevice, { x, y, z } = device.position
  device.quaternion.set(0, 0, 0, 1)
  for (const [hand, side] of [['left', -0.15], ['right', 0.15]]) { device.controllers[hand].position.set(x + side, y - 0.35, z - 0.35); device.controllers[hand].quaternion.set(0, 0, 0, 1) }
})

/** One push of a stick, or one press of a button, of the hand that has the tablet. */
const holding = (page, hand, what) => page.evaluate(async ([hand, what]) => {
  const session = window.__holodeckTestSession, held = window.__holodeckTestDevice.controllers[hand], set = on => { if (what === 'stick') held.updateAxes('thumbstick', 0, on); else held.updateButtonValue(what, on) }
  const frames = async count => { while (count--) await new Promise(resolve => session.requestAnimationFrame(resolve)) }
  set(1); await frames(1); set(0); await frames(3)
}, [hand, what])

/** For somebody in the hall in a headset, in a private room with music and photos of their own, and the tablet away. */
export async function mediaInXR(page, shots) {
  const world = key => page.evaluate(key => document.querySelector('#world').dataset[key] ?? '', key)
  const shot = async name => { if (shots) await page.screenshot({ path: shots + '/holodeck-media-tab-' + name + '.png' }) }
  const sounding = running => until(page, running ? 'music' : 'a pause', running => JSON.parse(document.querySelector('#world').dataset.tabletMedia).said.length > 1 && [...document.querySelectorAll('audio')].some(audio => audio.currentSrc && !audio.paused) === running, running)
  await ready(page)
  assert.equal(await stickTwice(page), 'left')
  if (await world('xrTabletPage') !== 'library-player') await pull(page, 'right', 'tab')
  await opens(page, 'library-player')
  // Music from one press, by the right hand; paused by it, and on again.
  await pull(page, 'right', 'shuffle-all'); await has(page, 'lib-toggle'); await sounding(true)
  await pull(page, 'right', 'lib-toggle'); await sounding(false)
  // Pictures: the hand that has it finds the first with its stick and opens it with its trigger. They go by themselves, and the music has keys of its own beside them.
  await pull(page, 'right', 'shelf-photos'); await opens(page, 'library')
  await until(page, 'the photos', () => JSON.parse(document.querySelector('#world').dataset.tabletLibrary).total > 1)
  // The shelves stand over the pictures since they share a tab (#491): the stick goes down past them.
  for (let step = 0; step < 6 && !/^tile-/.test(await world('xrTabletFocus')); step++) await holding(page, 'left', 'stick')
  assert.match(await world('xrTabletFocus'), /^tile-/)
  await holding(page, 'left', 'trigger'); await until(page, 'a photo', () => { const image = document.querySelector('#shared-media-image'); return image.complete && image.naturalWidth > 0 })
  // With the tablet in the right hand, all of it by the left.
  assert.equal(await stickTwice(page, 'right'), 'right')
  if (await world('xrTabletPage') !== 'library-player') await pull(page, 'left', 'tab')
  await says(page, 'a new one every'); await has(page, 'slide-interval')
  await pull(page, 'left', 'slide-interval'); await says(page, 'every 20 seconds')
  await pull(page, 'left', 'lib-beside-toggle'); await sounding(true)
  await shot('pictures')
  await pull(page, 'left', 'lib-stop'); await has(page, 'lib-queue')
  assert.equal(await world('xrTabletHolder'), 'right')
  // Into the sea with the music on: how strongly it answers is there, and a step of it shows at once.
  await goTo(page, 'abyssal'); await until(page, 'the sea', () => document.querySelector('#world').dataset.effectWorld === 'abyssal'); await ready(page)
  await opens(page, 'library-player')
  const before = Number(await world('effectStrength'))
  await pull(page, 'left', before > 0.5 ? 'strength-down' : 'strength-up'); assert.ok(Math.abs(Math.abs(Number(await world('effectStrength')) - before) - 0.05) < 0.001, 'one step from ' + before + ': ' + await world('effectStrength'))
  await shot('sea')
  // Out again: the song goes on, and its keys are where they were, in the hall and in the city.
  for (const [place, zone] of [['hall', 'hub'], ['city', 'superfamous']]) {
    await goTo(page, place); await until(page, 'the ' + place, zone => document.querySelector('#world').dataset.zone === zone, zone); await ready(page)
    await sounding(true); await opens(page, 'library-player')
    await pull(page, 'left', 'lib-toggle'); await sounding(false); await pull(page, 'left', 'lib-toggle'); await sounding(true)
  }
  await pull(page, 'left', 'lib-stop'); await says(page, 'Nothing is playing')
  await goTo(page, 'hall'); await until(page, 'the hall', () => document.querySelector('#world').dataset.zone === 'hub')
  assert.equal(await stickTwice(page, 'right'), 'none')
  console.log('PASS the Media tab in an emulated headset: the trigger of either hand starts and pauses music, opens a slideshow and sets its pace with music beside it, and turns the strength of the sea; the song and its keys stay on the way out')
}
