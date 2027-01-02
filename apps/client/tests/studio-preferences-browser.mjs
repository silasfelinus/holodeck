import assert from 'node:assert/strict'
import { chromium } from 'playwright'
const origin = new URL(process.argv[2]??'http://127.0.0.1:4705')
assert.ok(['127.0.0.1','localhost'].includes(origin.hostname))
const url = new URL('/plumber.html?start=cat-room&course=cat-room-playground',origin).href
const browser = await chromium.launch({executablePath:process.env.PLUMBER_CHROMIUM_PATH,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']})
try {
 const context=await browser.newContext({viewport:{width:1024,height:740},reducedMotion:'reduce'})
 const desktop=await context.newPage(), errors=[]
 desktop.on('pageerror',error=>errors.push(error.message))
 await desktop.goto(url)
 const theme=async (page, motion, text, contrast)=>{
   await page.waitForFunction(([motion,text,contrast])=>{
     const d=document.documentElement.dataset
     return [d.studioMotion,d.studioText,d.studioContrast].join() === [motion,text,contrast].join()
   },[motion,text,contrast])
 }
 await theme(desktop,'reduced','standard','standard')
 assert.equal(await desktop.locator('#stage-feed-toggle').getAttribute('aria-pressed'),'false')
 const access=desktop.locator('#studio-access summary'), contrast=desktop.locator('#studio-contrast'), size=desktop.locator('#studio-text')
 await access.focus()
 await desktop.keyboard.press('Enter')
 assert.equal(await access.evaluate(el=>el.matches(':focus-visible')),true)
 const motion=desktop.locator('#studio-motion')
 await motion.focus()
 await desktop.keyboard.press('End')
 await theme(desktop,'standard','standard','standard')
 await size.focus(); await desktop.keyboard.press('Space')
 await contrast.focus(); await desktop.keyboard.press('Space')
 await theme(desktop,'standard','large','high')
 const { fg,bg,font,outline }=await desktop.evaluate(()=>{
   const style=getComputedStyle(document.querySelector('.controls')), focus=getComputedStyle(document.activeElement)
   return {fg:style.color,bg:style.backgroundColor,font:getComputedStyle(document.documentElement).fontSize,outline:focus.outlineWidth}
 })
 assert.deepEqual([fg,bg,font,outline],['rgb(255, 255, 255)','rgb(0, 0, 0)','20px','3px'])
 await desktop.locator('#studio-sound summary').click()
 const slider=desktop.locator('#stunt-volume'),mute=desktop.locator('#stunt-mute')
 await slider.press('Home');await slider.press('ArrowRight')
 await mute.press('Enter')
 assert.equal(await mute.getAttribute('aria-pressed'),'true')
 assert.equal(await slider.inputValue(),'1')
 await desktop.reload()
 await theme(desktop,'standard','large','high')
 assert.equal(await mute.getAttribute('aria-pressed'),'true')
 assert.equal(await slider.inputValue(),'1')
 // New page in the same browser profile has the same settings and no headset is required.
 const next=await context.newPage()
 await next.goto(url)
 await theme(next,'standard','large','high')
 await next.close()
 await access.focus();await desktop.keyboard.press('Enter')
 await desktop.locator('#studio-preferences-reset').press('Enter')
 await theme(desktop,'reduced','standard','standard')
 assert.equal(await mute.getAttribute('aria-pressed'),'false')
 assert.equal(await slider.inputValue(),'60')
 assert.deepEqual(errors,[])
 await context.close()

 const mobile=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
 const page=await mobile.newPage()
 await page.goto(url)
 await page.locator('#studio-access summary').tap()
 await page.locator('#studio-text').tap()
 await page.locator('#studio-contrast').tap()
 await theme(page,'standard','large','high')
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
 await page.reload()
 await theme(page,'standard','large','high')
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
 await mobile.close()
 console.log('Studio preferences: keyboard focus, system motion override, contrast/text, saved volume and mute, reload/reset, mobile touch and no sideways overflow.')
} finally {await browser.close()}
