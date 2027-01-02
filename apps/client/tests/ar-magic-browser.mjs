/** Simulated Quest AR stage magic through the actual shared tablet. */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { AR_BUTTON } from '../src/arControl.ts'
import { SHELVES, shelfOf } from '../../../packages/toys/items.ts'
import { stickTwice } from './stick-twice.mjs'
import { toySpots } from '../src/toyTablet.ts'
import { openTab, press, tablet, tabletAway } from './page-tools.mjs'

const origin = new URL(process.env.HOLODECK_AR_TEST_ORIGIN ?? 'http://127.0.0.1:5276')
assert.ok(['127.0.0.1', 'localhost'].includes(origin.hostname))
assert.ok(process.env.HOLODECK_IWER_BUNDLE)
const iwer = await readFile(process.env.HOLODECK_IWER_BUNDLE, 'utf8')
const browser = await chromium.launch({ executablePath:process.env.HOLODECK_TEST_CHROMIUM,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--no-sandbox'] })
try {
  const context = await browser.newContext({ viewport: { width:800, height:500 } })
  await tabletAway(context)
  await context.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin.origin) return route.abort()
    if (url.pathname.startsWith('/api/art/') || url.pathname.startsWith('/holodeck/sets/'))
      return route.fulfill({ status: 404, body:'Not part of this unauthenticated local test' })
    return route.continue()
  })
  await context.addInitScript({ content: iwer + `
    ;(() => {
      const device = new IWER.XRDevice(IWER.metaQuest3)
      window.magicDevice = window.__holodeckTestDevice = device
      device.installRuntime({ forceInstall:true })
      const request = navigator.xr.requestSession.bind(navigator.xr)
      navigator.xr.requestSession = async (mode, options) => {
        const session = await request(mode, options)
        if (mode === 'immersive-ar') window.magicSession = window.__holodeckTestSession = session
        return session
      }
    })()
  ` })
  const page = await context.newPage(), errors = []
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message) })
  page.setDefaultTimeout(45000)
  await page.goto(new URL('/?start=hall', origin).href, { waitUntil: 'load', timeout: 100000 })
  await page.waitForFunction(() => Number(document.querySelector('#world')?.dataset.renderedFrames) >= 10, null, { timeout: 95000 })
    .catch(async err => { console.error('Local startup failed:', errors, await page.locator('#world').getAttribute('data-rendered-frames')); throw err })
  await tablet(page, true)
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.tabletAr === 'ready')
  await press(page, AR_BUTTON)
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.xrPresentation === 'ar')
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.arToyContact === 'floor-only')
  console.log('Simulated immersive AR with tracked floor ready.')
  const tap = rect => page.locator('#tablet-face').evaluate((face, { x, y, width, height }) => {
    const box = face.getBoundingClientRect(), at = { button: 0, isPrimary: true, pointerId: 1, pointerType: 'mouse',
      clientX: box.left + (x + width / 2) / 768 * box.width, clientY: box.top + (y + height / 2) / 512 * box.height }
    for (const type of ['pointerdown', 'pointerup']) face.dispatchEvent(new PointerEvent(type, at))
  }, rect)

  const slots = toySpots({ shelves: SHELVES, cards: shelfOf('toys', true).map(id => ({ id })), out: 1 }, false)
  const key = name => { const slot = slots.find(s => s.key === name); assert.ok(slot, name); return tap(slot) }

  const expect = (predicate, args = []) => page.waitForFunction(
    new Function('args','const d=JSON.parse(document.querySelector("#world")?.dataset.toys ?? "{}"); return ('+predicate+')(d,args)'),
    args, { polling:100, timeout:60000 }
  ).catch(async e=>{ console.error('Expected',predicate,args,'saw',await page.locator('#world').getAttribute('data-toys'));throw e })
  const button=(side,name,value)=>page.evaluate(([side,name,value])=>window.magicDevice.controllers[side].updateButtonValue(name,value),[side,name,value])
  const move=(side,x,y,z)=>page.evaluate(([side,x,y,z])=>{
    const d=window.magicDevice
    d.controllers[side].quaternion.set(0,0,0,1)
    d.controllers[side].position.set(d.position.x+x,y,d.position.z+z)
  },[side,x,y,z])
  const frames = n => page.evaluate(async n=>{
    for(let i=0;i<n;i++) await new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(Error('No XR frame')),12000)
      window.magicSession.requestAnimationFrame(()=>{clearTimeout(timeout);resolve()})
    })
  },n)
  const pick=async id=>{
    await tap(await openTab(page,'items')); await key('shelf-toys');await key('right');await key('item-'+id)
    await expect('(d,[id])=>d.right===id',[id])
  }
  const still=(name,count)=>expect('(d,[kind,count])=>(kind==="hat"?d.magic?.hat?.pulls:d.magic?.puffer?.puffs)===count',[name,count])
  await pick('magic-hat')
  const holder=await page.locator('#world').getAttribute('data-xr-tablet-holder')
  if(holder) await stickTwice(page,holder)
  await move('right',.27,1.04,-.44)
  await move('left',-.28,1.16,-.44);await frames(3)
  await button('left','squeeze',1);await frames(2);await button('left','squeeze',0)
  await still('hat',0)
  const reach = async () => { await move('left',.27,1.195,-.542); await frames(3) }
  const lift = async () => { await move('left',.27,1.37,-.542); await frames(3) }
  await reach()
  await still('hat',0)
  await button('right','trigger',1);await frames(4);await button('right','trigger',0)
  await still('hat',0)
  // Release before withdrawing: nothing leaves the hat.
  await button('left','squeeze',1);await frames(2)
  await still('hat',0)
  await button('left','squeeze',0);await frames(2);await lift()
  await still('hat',0)
  // Pulling sideways through the crown should cancel, not reveal a surprise from thin air.
  await reach();await button('left','squeeze',1);await frames(2)
  await move('left',-.25,1.195,-.542);await frames(3)
  await lift();await still('hat',0);await button('left','squeeze',0);await frames(2)
  const pull = async n => {
    await reach()
    await button('left','squeeze',1);await frames(2)
    await still('hat',n-1)
    await lift();await still('hat',n)
    await expect('d=>d.left==="hat-surprise" && d.magic.hat.held.length===1')
  }
  await pull(1)
  await move('left',-.25,1.3,-.5);await frames(6)
  await expect('d=>d.magic.hat.held.length===1')
  console.log('PASS reach and trigger alone are inert; release cancels; grip plus lift attaches to the pulling hand')
  await button('left','trigger',1);await frames(3);await button('left','trigger',0);await frames(2)
  await button('left','squeeze',0)
  await expect('d=>d.left==="none" && d.magic.hat.held.length===0 && d.magic.hat.out.length===1')
  for(let n=2;n<=8;n++){
    // Space the pulls apart for the existing hat cooldown; release well outside the brim.
    await page.waitForTimeout(400)
    await pull(n)
    await move('left',-.25,1.3,-.5);await frames(2)
    await button('left','squeeze',0);await expect('d=>d.left==="none"')
  }
  await expect('d=>d.magic.hat.out.length===6')
  console.log('PASS manual releases stay, and no more than six surprises are out')
  // Put that toy away: what came out of it stays.
  await key('item-magic-hat')
  await expect('d=>d.right==="none" && d.magic.hat.out.length>=5')
  await pick('stage-puffer')
  await button('right','trigger',1);await still('stage-puffer',1);await frames(9);await still('stage-puffer',1);await button('right','trigger',0);await frames(4)
  await key('item-stage-puffer')
  await expect('d=>d.right==="none" && d.magic?.puffer?.clouds===0')
  await pick('magic-hat')
  await page.waitForTimeout(400);await pull(9)
  await page.evaluate(()=>window.magicSession.end())
  await expect('d=>d.right==="none" && d.magic?.hat?.out?.length===0 && d.magic?.puffer?.clouds===0')
  console.log('PASS virtual hat stow, one-shot stage cloud, and XR exit cleanup')
  await pick('magic-hat')
  const box = await page.locator('#world').boundingBox()
  await page.mouse.move(box.x + box.width * .44, box.y + box.height * .43)
  await page.mouse.down()
  await still('hat',1)
  await page.mouse.up()
  await expect('d=>d.magic.hat.out.length===1')
  assert.deepEqual(errors,[])
  console.log('PASS a desktop click still produces a surprise without a tracked controller')
} finally { await browser.close() }
