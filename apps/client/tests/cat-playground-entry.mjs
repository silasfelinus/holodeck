import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { placeGroups } from '../src/placesList.ts'
import { placesCatalog } from '../src/placesTablet.ts'
import { openTab, press, tablet, tabletAway } from './page-tools.mjs'

const origin = new URL(process.env.HOLODECK_CAT_PLAYGROUND_ORIGIN ?? 'http://127.0.0.1:5202')
assert.ok(['127.0.0.1','localhost'].includes(origin.hostname))
const browser = await chromium.launch({executablePath:process.env.HOLODECK_TEST_CHROMIUM, args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try {
  const context = await browser.newContext({viewport:{width:1080,height:740}})
  await tabletAway(context)
  await context.route('**/*', route => new URL(route.request().url()).origin === origin.origin ? route.continue() : route.abort())
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const zone = value => page.waitForFunction(z => document.querySelector('#world')?.dataset.zone === z, value, {timeout:45000})
  const button = page.getByRole('button', {name:/Cat Room Playground/})
  await page.goto(new URL('/?start=cat-room',origin).href)
  await page.locator('#room-opening').waitFor({state:'hidden',timeout:90000})
  await page.locator('#start-mode-browser').click()
  await zone('cat-room-starter')

  const go = async from => {
    const savedPose = () => page.locator('#world').evaluate(world => [Number(world.dataset.cameraX),Number(world.dataset.cameraZ)])
    const [x,z] = await savedPose()
    await from()
    await page.waitForURL(url => url.pathname.endsWith('/plumber.html'), {timeout:90000,waitUntil:'commit'})
    assert.equal(new URL(page.url()).search,'?start=cat-room&course=cat-room-playground')
    await page.locator('#return-to-holodeck[href*="start=cat-room"]').click()
    await page.waitForURL(url => url.pathname === '/' && url.searchParams.get('start') === 'cat-room', {timeout:90000, waitUntil:'commit'})
    await zone('cat-room-starter')
    const [rx,rz] = await savedPose()
    assert(Math.hypot(rx-x,rz-z) < .2, 'restores the originating Cat Room map pose')
    console.log('PASS Cat Room round trip:', x, z)
  }

  await go(() => button.click())
  await page.locator('#room-opening').waitFor({state:'hidden',timeout:90000})
  if (await page.locator('#start-mode-browser').isVisible()) await page.locator('#start-mode-browser').click()
  await tablet(page,true)
  await press(page,await openTab(page,'places'))
  await page.waitForFunction(()=>document.querySelector('#world')?.dataset.xrTabletPage==='places',null,{timeout:12000})
  const spot = placesCatalog(placeGroups(false,true,true),0).catalog.tiles.find(({place}) => place.id === 'cat-room-playground').rect
  await go(() => press(page,spot))
  await page.locator('#room-opening').waitFor({state:'hidden',timeout:90000})
  if (await page.locator('#start-mode-browser').isVisible()) await page.locator('#start-mode-browser').click()
  await page.locator('#go-back').click({force:true})
  await zone('superfamous')
  assert(!await button.isVisible(), 'the city does not get the Cat Room launch button')
  assert.deepEqual(errors,[])
  console.log('PASS Cat Room Playground launch, return and room-only scope')
} finally { await browser.close() }
