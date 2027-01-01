import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import { stickTwice } from './stick-twice.mjs'
import { press, openTab, tablet, tabletAway } from './page-tools.mjs'
import { CAT_EDIT_ENTRY } from '../src/catRoomEditorTablet.ts'
import { CAT_LAYOUT_KEY } from '../../../packages/hidden-worlds/cat-room-layout.ts'

const origin=new URL(process.env.HOLODECK_CAT_EDITOR_ORIGIN??'http://127.0.0.1:5199')
assert.ok(['127.0.0.1','localhost'].includes(origin.hostname))
const scenarios=process.env.HOLODECK_CAT_EDITOR_SCENARIO?[process.env.HOLODECK_CAT_EDITOR_SCENARIO]:['desktop','quest']
for (const scenario of scenarios){
  const browser=await chromium.launch({executablePath:process.env.HOLODECK_TEST_CHROMIUM,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
  try{
    const context=await browser.newContext({viewport:{width:1280,height:760}})
    await tabletAway(context)
    await context.route('**/*',r=>new URL(r.request().url()).origin===origin.origin?r.continue():r.abort())
    if(scenario==='quest')await context.addInitScript({content:await readFile(process.env.HOLODECK_IWER_BUNDLE,'utf8')+`
;(() => {
      const device=window.__holodeckTestDevice=new IWER.XRDevice(IWER.metaQuest3)
      device.installRuntime({forceInstall:true})
      const request=navigator.xr.requestSession.bind(navigator.xr)
      navigator.xr.requestSession=async (...args)=>{
        const session=await request(...args)
        if(args[0]!=='inline')window.__holodeckTestSession=session
        return session
      }
    })()`})
    const page=await context.newPage(),errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    const see=(field,value)=>page.waitForFunction(([k,v])=>document.querySelector('#world')?.dataset[k]===v,[field,value],{timeout:45000}).catch(async error=>{console.error(field,value,await page.locator('#world').evaluate((node,key)=>node.dataset[key],field),errors);throw error})
    await page.goto(new URL('/?start=cat-room',origin).href,{timeout:90000})
    await see('zone','cat-room-starter')
    await tablet(page,true)
    let tap=rect=>press(page,rect)
    if(scenario==='quest'){
      await page.locator('#enter').click()
      await see('xrPresentation','vr')
      await stickTwice(page)
      await see('xrTool','tablet')
      await tablet(page,true)
      tap=({x,y,width,height})=>page.locator('#tablet-face').evaluate((face,{x,y,width,height})=>{
        const box=face.getBoundingClientRect()
        const event={button:0,isPrimary:true,pointerId:1,pointerType:'mouse',clientX:box.left+(x+width/2)/768*box.width,clientY:box.top+(y+height/2)/512*box.height}
        for(const type of ['pointerdown','pointerup'])face.dispatchEvent(new PointerEvent(type,event))
      },{x,y,width,height})
    }
    const box=(x,y,width,height)=>({x,y,width,height})
    await tap(await openTab(page,'places'))
    await tap(CAT_EDIT_ENTRY)
    await see('xrTabletPage','cat-edit')
    await tap(box(513,454,223,48))
    await see('catEditStatus','Save a layout before exporting')
    await tap(box(280,157,106,43))
    await see('catEditCount','1')
    await tap(box(314,268,62,43)) // wider
    await tap(box(420,214,316,40)) // solid
    await tap(box(280,157,106,43)) // a second, open piece
    await tap(box(142,157,124,43)) // rooms
    await tap(box(674,268,62,43)) // move right wall out
    await tap(box(314,374,62,43)) // raise ceiling
    await tap(box(32,454,223,48))
    await see('catEditStatus','Saved in this browser')
    const saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)), CAT_LAYOUT_KEY)
    assert.equal(saved.boxes.length,2)
    assert.equal(saved.boxes[0].width,.7)
    assert.equal(saved.boxes[0].solid,true)
    assert.equal(saved.boxes[1].solid,false)
    assert.equal(saved.walls.right,3)
    assert.equal(saved.walls.ceiling,2.65)
    await tap(box(674,268,62,43))
    await see('catEditStatus','Unsaved changes')
    if(scenario==='quest'){
      await tap(box(513,454,223,48))
      await see('catEditStatus','Exit VR, then tap Export saved on the browser tablet')
    }else{
      // The exported file should describe the saved layout, not the unsaved wall move.
      // Inject an unrelated property as a fixture to ensure it cannot leak into the download.
      await page.evaluate(({key,saved})=>localStorage.setItem(key,JSON.stringify({...saved,unrelated:'not geometry'})),{key:CAT_LAYOUT_KEY,saved})
      const [download]=await Promise.all([page.waitForEvent('download'),tap(box(513,454,223,48))])
      assert.equal(download.suggestedFilename(),'holodeck-cat-room-layout.json')
      assert.deepEqual(JSON.parse(await readFile(await download.path(),'utf8')),saved)
    }
    await tap(box(272,454,224,48))
    await see('catEditStatus','Saved layout loaded')
    if(scenario==='desktop'){
      await page.reload({timeout:90000})
      await see('catEditCount','2')
      await see('catEditStatus','Saved layout loaded')
    }
    if(scenario==='quest'){
      await page.evaluate(()=>window.__holodeckTestSession.end())
      await see('xrPresentation',undefined)
      await tablet(page,true)
      await press(page,await openTab(page,'places'))
      await press(page,CAT_EDIT_ENTRY)
      const [download]=await Promise.all([page.waitForEvent('download'),press(page,box(513,454,223,48))])
      assert.deepEqual(JSON.parse(await readFile(await download.path(),'utf8')),saved)
    }
    assert.deepEqual(errors,[])
    console.log('PASS Cat Room editor:',scenario)
  }finally{await browser.close()}
}
