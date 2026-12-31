import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const browser=await chromium.launch({executablePath:process.env.PLUNGER_CHROMIUM_PATH||undefined,args:['--no-sandbox']})
const base=(process.argv[2]??'http://127.0.0.1:5247')+'/plunger.html'
try {
  for(const touch of [false,true]){
    const page=await browser.newPage({viewport:touch?{width:390,height:740}:{width:1200,height:850},hasTouch:touch,isMobile:touch})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto(base)
    const booth=page.locator('#booth'), label=locator=>page.locator(locator).textContent()
    await page.locator('#equip').click()
    await page.waitForFunction(()=>document.querySelector('#targets')?.textContent==='3')
    const old=await booth.getAttribute('data-target-ids')
    const box=await booth.boundingBox()
    assert.ok(box)
    const f=Math.min(box.width*.82,box.height*1.08)
    const fire=async (x,y)=>{
      if(touch)await page.touchscreen.tap(box.x+x,box.y+y)
      else await booth.click({position:{x,y}})
    }
    await fire(box.width/2-.54*f/1.28,box.height/2-.12*f/1.28)
    await page.waitForFunction(()=>document.querySelector('#score')?.textContent==='1')
    const next=await booth.getAttribute('data-target-ids')
    assert.equal(next.split(',').length,3)
    assert.ok(!next.split(',').includes(old.split(',')[0]))
    assert.equal(await label('#plungers'),'0 / 20')
    await fire(box.width/2+1.03*f/2.65,box.height/2)
    await page.waitForFunction(()=>document.querySelector('#booth')?.dataset.stuck==='1')
    assert.equal(await label('#score'),'1')
    await page.locator('#clear').click()
    await page.waitForFunction(()=>document.querySelector('#plungers')?.textContent==='0 / 20')
    assert.equal(await label('#targets'),'3')
    if(!touch){
      await booth.focus()
      await page.keyboard.press('ArrowRight')
      await page.keyboard.press('Space')
      await page.waitForFunction(()=>document.querySelector('#plungers')?.textContent!=='0 / 20' ||
        document.querySelector('#score')?.textContent!=='1')
    }
    await page.locator('#equip').click()
    await page.waitForFunction(()=>document.querySelector('#targets')?.textContent==='0')
    assert.equal(await label('#score'),'0')
    assert.equal(await label('#plungers'),'0 / 20')
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
    assert.deepEqual(errors,[])
    await page.close()
  }
  console.log('Plunger Pop browser: desktop pointer/keyboard and mobile touch scored, replaced a target, stuck a miss, cleared and dropped.')
}finally{await browser.close()}
