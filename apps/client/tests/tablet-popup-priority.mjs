import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import { tablet, tabletAway } from './page-tools.mjs'
import { stickTwice } from './stick-twice.mjs'

const home=new URL(process.env.HOLODECK_HINT_ORIGIN??'http://127.0.0.1:5200')
assert.ok(['127.0.0.1','localhost'].includes(home.hostname))
const browser=await chromium.launch({executablePath:process.env.HOLODECK_TEST_CHROMIUM,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try {
  for(const name of ['desktop','quest']){
    const context=await browser.newContext({viewport:{width:1280,height:760}})
    await tabletAway(context)
    await context.route('**/*',r=>new URL(r.request().url()).origin===home.origin?r.continue():r.abort())
    if(name==='quest')await context.addInitScript({content:await readFile(process.env.HOLODECK_IWER_BUNDLE,'utf8')+
      `;(()=>{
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
    const see=(key,value)=>page.waitForFunction(([k,v])=>document.querySelector('#world')?.dataset[k]===v,[key,value],{timeout:45000})
    await page.goto(home.href,{timeout:90000})
    await see('cityPopupLayer','over-world')
    if(name==='quest'){
      await page.locator('#enter').click()
      await see('xrPresentation','vr')
      await stickTwice(page)
      await see('xrTool','tablet')
      await see('cityPopupLayer','behind-tablet')
      await stickTwice(page)
      await see('cityPopupLayer','over-world')
    }else{
      await tablet(page,true)
      await see('cityPopupLayer','behind-tablet')
      await tablet(page,false)
      await see('cityPopupLayer','over-world')
    }
    assert.deepEqual(errors,[])
    await context.close()
    console.log('PASS tablet popup priority:',name)
  }
}finally{await browser.close()}
