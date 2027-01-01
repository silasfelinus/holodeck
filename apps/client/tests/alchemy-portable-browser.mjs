import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { AR_BUTTON } from '../src/arControl.ts'
import { goTo, openTab, press, tablet, tabletAway } from './page-tools.mjs'

const home = new URL(process.env.HOLODECK_ALCHEMY_PORTABLE_ORIGIN ?? 'http://127.0.0.1:5215')
assert.ok(['127.0.0.1','localhost'].includes(home.hostname))
const entrance={x:214,y:456,width:174,height:46}
const party={x:214,y:158,width:174,height:42}
const frames=(p,until)=>p.waitForFunction(until,undefined,{timeout:90000})
const browser=await chromium.launch({executablePath:process.env.HOLODECK_TEST_CHROMIUM,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
const peek=(p,read)=>p.evaluate(read=> {
  const rooms=[]
  document.querySelector('#world').dispatchEvent(new CustomEvent('holodeck:lab-peek',{detail:rooms}))
  return new Function('room','return ('+read+')(room)')(rooms[0])
},String(read))
try {
  for(const mode of process.env.HOLODECK_IWER_BUNDLE ? ['desktop','ar'] : ['desktop']) {
    const scene=await browser.newContext({viewport:{width:1280,height:760}})
    await tabletAway(scene)
    await scene.route('**/*', r => {
      const url=new URL(r.request().url())
      return url.origin===home.origin&&!url.pathname.startsWith('/api/')&&!url.pathname.startsWith('/holodeck/sets/') ? r.continue():r.abort()
    })
    if(mode==='ar') await scene.addInitScript({content:await readFile(process.env.HOLODECK_IWER_BUNDLE,'utf8')+`
      ;(() => {
        const device=new IWER.XRDevice(IWER.metaQuest3)
        device.installRuntime({forceInstall:true})
        const request=navigator.xr.requestSession.bind(navigator.xr)
        navigator.xr.requestSession=async(mode,options)=>{
          const session=await request(mode,options)
          if(mode==='immersive-ar')window.portableLabSession=session
          return session
        }
      })()
    `})
    const page=await scene.newPage(), errors=[]
    page.on('pageerror', e=>errors.push(e.message))
    page.setDefaultTimeout(90000)
    await page.goto(new URL('/?start=hall',home).href,{waitUntil:'domcontentloaded'})
    await frames(page,()=>Number(document.querySelector('#world')?.dataset.renderedFrames)>=10)
    await tablet(page,true)
    const xy=async rect=>mode==='desktop' ? press(page,rect) : page.locator('#tablet-face').evaluate((face,[u,v])=>{
      const box=face.getBoundingClientRect()
      const at={button:0,isPrimary:true,pointerId:1,pointerType:'mouse',clientX:box.left+u/768*box.width,clientY:box.top+v/512*box.height}
      for(const action of ['pointerdown','pointerup'])face.dispatchEvent(new PointerEvent(action,at))
    },[rect.x+rect.width/2,rect.y+rect.height/2])
    if(mode==='ar') {
      await frames(page,()=>document.querySelector('#world')?.dataset.tabletAr==='ready')
      await press(page,AR_BUTTON)
      await frames(page,()=>document.querySelector('#world')?.dataset.tabletAr==='active'&&document.querySelector('#world')?.dataset.xrTool==='tablet')
    }
    await xy(await openTab(page,'items')); await xy(party); await xy(entrance)
    await page.waitForFunction(mode=>document.querySelector('#world')?.dataset.portableAlchemy===mode,mode)
    assert.equal(await peek(page,room=>room.scene.getMeshByName('portable-box-panel').isEnabled()),true)
    if(mode==='desktop') {
      const panel=page.getByRole('region',{name:'Portable Alchemy Lab'})
      await panel.getByRole('button',{name:'Add Water'}).click()
      await panel.getByRole('button',{name:'Add Fire'}).click()
      await panel.getByText(/^Steam!/).waitFor()
      await panel.getByRole('button',{name:'Dismiss cauldron'}).click()
      await goTo(page,'alchemy-lab')
      await frames(page,()=>document.querySelector('#world')?.dataset.zone==='alchemy-lab')
      assert.equal(await peek(page,room=>room.lab.known('steam')),true)
    } else {
      assert.equal(await peek(page,room=>!!(room.scene.getMeshByName('portable-box-panel').layerMask & 0x10000000)),true)
      await page.evaluate(()=>window.portableLabSession.end())
      await frames(page,()=>!document.querySelector('#world')?.dataset.portableAlchemy)
      assert.equal(await peek(page,room=>room.scene.getMeshByName('portable-box-panel').isEnabled()),false)
    }
    assert.deepEqual(errors,[])
    console.log('PASS portable cauldron: '+mode)
    await scene.close()
  }
} finally { await browser.close() }
