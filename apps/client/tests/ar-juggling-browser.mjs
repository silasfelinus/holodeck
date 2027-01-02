/** Simulated Quest AR juggling through the actual shared tablet. */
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
  const context = await browser.newContext({ viewport: { width:384, height:270 } })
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
      window.juggleDevice = window.__holodeckTestDevice = device
      device.installRuntime({ forceInstall:true })
      const request = navigator.xr.requestSession.bind(navigator.xr)
      navigator.xr.requestSession = async (mode, options) => {
        const session = await request(mode, options)
        if (mode === 'immersive-ar') window.juggleSession = window.__holodeckTestSession = session
        return session
      }
    })()
  ` })
  const page = await context.newPage(), errors = []
  page.on('pageerror', e => errors.push(e.message))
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
  const tap = rect => page.evaluate(({ x, y, width, height }) => {
    const face = document.querySelector('#tablet-face')
    const box = face.getBoundingClientRect(), at = { button: 0, isPrimary: true, pointerId: 1, pointerType: 'mouse',
      clientX: box.left + (x + width / 2) / 768 * box.width, clientY: box.top + (y + height / 2) / 512 * box.height }
    for (const type of ['pointerdown', 'pointerup']) face.dispatchEvent(new PointerEvent(type, at))
  }, rect)

  const slots = toySpots({ shelves: SHELVES, cards: shelfOf('toys', true).map(id => ({ id })), out: 1 }, false)
  const state = (right, left, loose) => page.waitForFunction(expected => {
    const value = JSON.parse(document.querySelector('#world')?.dataset.toys ?? '{}')
    return [value.right, value.left, value.loose].every((entry, i) => entry === expected[i])
  }, [right, left, loose], { polling: 100, timeout: 45000 }).catch(async error => {
    console.error('Expected', right, left, loose, 'saw', await page.locator('#world').getAttribute('data-toys'))
    throw error
  })
  const frames = n => page.evaluate(async n => {
    for (let i = 0; i < n; i++) await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(Error('No simulated XR frame')), 9000)
      window.juggleSession.requestAnimationFrame(() => { clearTimeout(timeout); resolve() })
    })
  }, n)
  const squeeze = (side, value) => page.evaluate(([side, value]) => window.juggleDevice.controllers[side].updateButtonValue('squeeze', value), [side,value])
  const move = (side, x, y, z) => page.evaluate(([side, x, y, z]) => {
    const d = window.juggleDevice
    d.controllers[side].quaternion.set(0, 0, 0, 1)
    d.controllers[side].position.set(d.position.x + x, y, d.position.z + z)
  }, [side,x,y,z])
  // Aim the free controller's XR ray at the same Assets card rectangles the
  // real tablet draws; the index trigger inspects, the grip actually equips.
  const aim = async name => {
    const slot = slots.find(s => s.key === name); assert.ok(slot, name)
    await page.evaluate(async ({x,y,width,height}) => {
      const d = window.juggleDevice, {left,right}=d.controllers, h=d.position
      d.quaternion.set(0,0,0,1)
      left.position.set(h.x-.15,h.y-.35,h.z-.35); left.quaternion.set(0,0,0,1)
      // Quest's aim ray has a rotated, translated grip space. Match the
      // rendered tablet's grip-local mount rather than guessing that offset.
      const offset = await new Promise(resolve => {
        const session = window.juggleSession
        session.requestAnimationFrame((_time, frame) => {
          const source = Array.from(session.inputSources).find(source => source.handedness === 'left')
          resolve(frame.getPose(source.gripSpace, source.targetRaySpace).transform)
        })
      })
      const unit=v=>{const n=Math.hypot(...v);return v.map(a=>a/n)}, cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
      const qv=[offset.orientation.x,offset.orientation.y,offset.orientation.z], local=[0,.115,-.13]
      const t=cross(qv,local).map(a=>2*a), tt=cross(qv,t)
      const root=local.map((a,i)=>a+offset.orientation.w*t[i]+tt[i])
      const c=[left.position.x+offset.position.x+root[0],left.position.y+offset.position.y+root[1],left.position.z+offset.position.z+root[2]]
      const out=unit([h.x-c[0],h.y-c[1],h.z-c[2]]), across=unit(cross([0,1,0],out)), up=cross(out,across)
      const px=(x+width/2)/768-.5, py=.5-(y+height/2)/512
      const from=c.map((v,i)=>v+out[i]*.23+across[i]*(px*.226)+up[i]*(py*.156))
      right.position.set(...from)
      const ahead=out.map(v=>-v), axis=cross([0,0,-1],ahead), q=unit([...axis,1-ahead[2]])
      right.quaternion.set(...q)
    }, slot)
    await frames(4)
    await page.waitForFunction(key => document.querySelector('#world')?.dataset.xrTabletFocus === key, slot.key).catch(async err => {
      console.error('Controller focus at', await page.evaluate(() => document.querySelector('#world')?.dataset.xrTabletFocus), 'not', name)
      throw err
    })
  }
  const trigger = (side, value) => page.evaluate(([s,v]) => window.juggleDevice.controllers[s].updateButtonValue('trigger',v),[side,value])
  await tap(await openTab(page, 'items'))
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.xrTabletHolder === 'left')
  await aim('item-juggling-club')
  await trigger('right',1); await frames(2); await trigger('right',0); await frames(3)
  await state('none','none',0)
  await squeeze('right',1); await state('juggling-club','none',0)
  console.log('PASS actual tablet index inspection and grip-to-hold.')
  await move('right', .32, .92, -.44); await frames(6); await squeeze('right',0)
  await state('none','none',1)
  await page.waitForTimeout(1000)
  await aim('item-juggling-club'); await squeeze('right',1)
  await state('juggling-club', 'none', 1)
  assert.equal(await stickTwice(page,'left'),'none')
  await move('left', .32, .1, -.44); await frames(4); await squeeze('left',1)
  await state('juggling-club','juggling-club',0)
  await squeeze('right',0); await squeeze('left',0)
  await state('none','none',2)
  await page.evaluate(() => window.juggleSession.end())
  await state('none','none',0)
  assert.deepEqual(errors,[])
  console.log('PASS simulated Quest 3: grip instead of index trigger, repeated equip and catch, one club in each hand, release and exit cleanup.')
} finally { await browser.close() }
