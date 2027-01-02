import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const origin=new URL(process.argv[2]??'http://127.0.0.1:4701')
assert.ok(['127.0.0.1','localhost'].includes(origin.hostname))
const iwer=await readFile(process.env.HOLODECK_IWER_BUNDLE,'utf8')
const browser=await chromium.launch({executablePath:process.env.PLUMBER_CHROMIUM_PATH,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']})
try {
 const page=await browser.newPage({viewport:{width:1050,height:740}})
 const errors=[]
 const withTimeout=(promise,label,ms=40000)=>{let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(label+' stalled')),ms)})]).finally(()=>clearTimeout(timer))}
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript({content:iwer+`
 (() => {
   const device=window.studioDevice=new IWER.XRDevice(IWER.metaQuest3)
   device.stereoEnabled=false
   device.installRuntime({forceInstall:true})
   const request=navigator.xr.requestSession.bind(navigator.xr)
   navigator.xr.requestSession=async (mode,opts)=>window.studioSession=await request(mode,opts)
 })()
 `})
 await page.goto(new URL('/plumber.html?start=cat-room&course=cat-room-playground',origin).href)
 const stage=page.locator('#stage')
 const data=(key,value)=>page.waitForFunction(([key,value])=>document.querySelector('#stage').dataset[key]===value,[key,value],{timeout:45000})
 const motion=(names)=>page.waitForFunction(names=>names.includes(document.querySelector('#motion').textContent),names,{timeout:45000})
 const input=(name,pressed,hand='right')=>withTimeout(page.evaluate(([name,pressed,hand])=>window.studioDevice.controllers[hand].updateButtonValue(name,Number(pressed)),[name,pressed,hand]),'Input '+hand+' '+name)
 const use=()=>input('trigger',true,'left')
 const release=()=>input('trigger',false,'left')
 const moveTo=async(x,z)=>{
   await withTimeout(page.evaluate(([x,z])=>{
     const steer=n=>Math.max(-1,Math.min(1,n*5))
     const canvas=document.querySelector('#stage'), stick=window.studioDevice.controllers.right
     window.studioTarget=[x,z]
     function move(){
       if (!window.studioTarget) {stick.updateAxes('thumbstick',0,0);return}
       const {actorX,actorZ}=canvas.dataset, [x,z]=window.studioTarget
       const dx=x-Number(actorX), dz=z-Number(actorZ)
       if (Math.hypot(dx,dz)<.085){ window.studioTarget=null; stick.updateAxes('thumbstick',0,0);return }
       stick.updateAxes('thumbstick',steer(dx),-steer(dz));window.studioSession.requestAnimationFrame(move)
     }
     move()
   },[x,z]),'Starting movement to '+x+','+z)
   await page.waitForFunction(()=>window.studioTarget===null,undefined,{timeout:100000})
 }
 const retry=async()=>{
   await input('x-button',true,'left')
   await page.waitForFunction(()=>Number(document.querySelector('#stage').dataset.actorX)<-1.10,undefined,{timeout:45000})
   await input('x-button',false,'left')
 }
 await data('avatarClip','Idle')
 await page.getByRole('button',{name:'Enter VR'}).click()
 await data('studioXR','vr')
 await data('studioXRControllers','2')
 await use()
 await page.waitForFunction(()=>document.querySelector('#cannon-status').textContent.includes('Debbie is in'),undefined,{timeout:45000})
 await release()
 await page.waitForTimeout(350)
 await use()
 await page.waitForFunction(()=>document.querySelector('#cannon-status').textContent.includes('Debbie is airborne'),undefined,{timeout:45000})
 await release()
 await page.waitForFunction(()=>document.querySelector('#maker-course-hint').textContent.includes('Crash pad landing'),undefined,{timeout:45000})
 console.log('Tracked controllers loaded and launched real Debbie, landed on the crash pad.')
 await retry()
 console.log('Retry returned to the authored start.')
 await moveTo(0,0)
 await moveTo(0,.54)
 await use(); await data('apparatus','trapeze'); await release()
 await motion(['Trapeze Swing'])
 console.log('Tracked stick and use reached trapeze swing.')
 await input('trigger',true); await motion(['Trapeze Release']); await input('trigger',false)
 await data('avatarClip','Idle')
 await retry()
 await moveTo(.81,0)
 await moveTo(.81,-.35)
 await use(); await data('apparatus','pool'); await release()
 await motion(['Swim'])
 console.log('Tracked stick and use reached the pool.')
 await input('trigger',true); await motion(['Dive']); await input('trigger',false)
 assert.equal(await stage.getAttribute('data-avatar'),'debbie')
 await input('y-button',true,'left'); await data('studioXR','flat')
 assert.equal(await page.getByRole('button',{name:'Enter VR'}).count(),1)
 assert.match(await page.locator('#return-to-holodeck').getAttribute('href'),/start=cat-room/)
 assert.deepEqual(errors,[])
 console.log('Tracked input: alternate trapeze and pool routes, retries, real rig and leave to flat.')
} finally {await browser.close()}
