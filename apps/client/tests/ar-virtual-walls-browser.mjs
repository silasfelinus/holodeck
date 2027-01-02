/** A manually measured virtual-only room, in simulated Quest AR. No headset planes. */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { arRoomSpots } from '../src/arRoomTablet.ts'
import { VIRTUAL_ROOM_DEFAULT } from '../../../packages/hidden-worlds/virtual-toy-room.ts'
import { AR_BUTTON } from '../src/arControl.ts'
import { SHELVES, shelfOf } from '../../../packages/toys/items.ts'
import { toySpots } from '../src/toyTablet.ts'
import { openTab, press, tablet, tabletAway } from './page-tools.mjs'

const origin = new URL(process.env.HOLODECK_AR_TEST_ORIGIN ?? 'http://127.0.0.1:5276'), shots = process.env.HOLODECK_SCREENSHOT_DIR
assert.ok(['127.0.0.1', 'localhost'].includes(origin.hostname)); assert.ok(process.env.HOLODECK_IWER_BUNDLE)
const iwer = await readFile(process.env.HOLODECK_IWER_BUNDLE, 'utf8')
const browser = await chromium.launch({ executablePath: process.env.HOLODECK_TEST_CHROMIUM, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--no-sandbox'] })
try {
  const context = await browser.newContext({ viewport: { width: 800, height: 500 } })
  await tabletAway(context)
  await context.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin.origin) return route.abort()
    return url.pathname.startsWith('/api/art/') || url.pathname.startsWith('/holodeck/sets/') ? route.fulfill({ status: 404, body: 'Not part of this local test' }) : route.continue()
  })
  await context.addInitScript({ content: iwer + `;(() => {
    const device = window.toyDevice = window.__holodeckTestDevice = new IWER.XRDevice(IWER.metaQuest3)
    device.installRuntime({ forceInstall: true })
    const request = navigator.xr.requestSession.bind(navigator.xr)
    navigator.xr.requestSession = async (mode, options) => {
      const session = await request(mode, options)
      if (mode === 'immersive-ar') window.toySession = window.__holodeckTestSession = session
      return session
    }
  })()` })

  const page=await context.newPage(),errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.setDefaultTimeout(70000)
  const originPage=new URL('/?start=hall',origin)
  await page.goto(originPage.href,{waitUntil:'load',timeout:120000})
  await page.waitForFunction(()=>Number(document.querySelector('#world')?.dataset.renderedFrames)>=10)
  await tablet(page,true)
  await page.waitForFunction(()=>document.querySelector('#world')?.dataset.tabletAr==='ready')
  await press(page,AR_BUTTON)
  const contact=expected=>page.waitForFunction(expected=>document.querySelector('#world')?.dataset.arToyContact===expected,expected)
  await contact('floor-only')
  const tap=({x,y,width,height})=>page.locator('#tablet-face').evaluate((face,r)=>{
    const b=face.getBoundingClientRect(),p={button:0,isPrimary:true,pointerId:1,pointerType:'mouse',clientX:b.left+(r.x+r.width/2)/768*b.width,clientY:b.top+(r.y+r.height/2)/512*b.height}
    for(const type of ['pointerdown','pointerup'])face.dispatchEvent(new PointerEvent(type,p))
  },{x,y,width,height})
  const virtual=predicate=>page.waitForFunction(new Function('const v=JSON.parse(document.querySelector("#world")?.dataset.arVirtualWalls??"{}");return ('+predicate+')(v)'))
  const spots=(state={})=>arRoomSpots({phase:'off',parts:[],line:'',practice:{page:true,phase:'off',canCapture:true,distances:VIRTUAL_ROOM_DEFAULT,...state}})
  const act=async(kind,phase='off',side,delta)=>{
    const button=spots({page:kind!=='open',phase}).find(spot=>spot.press.kind==='virtual'&&spot.press.action.kind===kind&&(kind!=='distance'||(spot.press.action.side===side&&spot.press.action.delta===delta)))
    assert.ok(button,kind)
    await tap(button)
  }
  await tap(await openTab(page,'comfort'))
  await tap({x:32,y:461,width:704,height:42})
  await tap({x:32,y:455,width:210,height:47})
  await act('open')
  await virtual('v=>v.page && v.canCapture && v.phase==="off"')
  await act('distance','off','front',+.25)
  await act('distance','off','left',-.25)
  await virtual('v=>v.distances.front===2.25 && v.distances.back===1.5 && v.distances.left===1.25 && v.distances.right===1.5')
  await act('capture')
  await virtual('v=>v.phase==="preview"')
  await contact('floor-only')
  await act('confirm','preview')
  await virtual('v=>v.phase==="active"')
  await contact('floor-and-virtual-walls')
  console.log('PASS four independent tablet distances, frozen preview and opt-in virtual contact without headset walls')
  if(shots)await page.locator('#world').screenshot({path:shots+'/virtual-practice-walls.png'})
  await tap(await openTab(page,'items'))
  const toys=toySpots({shelves:SHELVES,cards:shelfOf('toys',true).map(id=>({id})),out:0},false)
  const item=key=>tap(toys.find(s=>s.key===key))
  await item('shelf-toys');await item('right');await item('item-plunger')
  const plunger=predicate=>page.waitForFunction(new Function('const p=JSON.parse(document.querySelector("#world")?.dataset.toys??"{}").plunger;return ('+predicate+')(p)'))
  await plunger('p=>p?.active && !p.panel && p.shots===0')
  await page.evaluate(()=>{const d=window.toyDevice;d.controllers.right.quaternion.set(0,0,0,1);d.controllers.right.updateButtonValue('trigger',1)})
  await plunger('p=>p?.virtualHits>=1')
  await page.evaluate(()=>window.toyDevice.controllers.right.updateButtonValue('trigger',0))
  console.log('PASS actual plunger hit on the virtual practice wall, not a launcher-only ghost')
  await tap(await openTab(page,'comfort'))
  await tap({x:32,y:461,width:704,height:42})
  await tap({x:32,y:455,width:210,height:47})
  await act('remove','active')
  await virtual('v=>v.phase==="off"')
  await contact('floor-only')
  await plunger('p=>p?.active && p.panel && !p.virtualHits')
  await act('capture')
  await virtual('v=>v.phase==="preview"')
  await page.evaluate(()=>window.toySession.end())
  await page.waitForFunction(()=>!document.querySelector('#world')?.dataset.arVirtualWalls)
  assert.deepEqual(errors,[])
  console.log('PASS removing the virtual walls restores floor-only contact, clears cups, and AR exit clears preview')
}finally{await browser.close()}
