import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const origin=new URL(process.argv[2]??'http://127.0.0.1:5297')
assert.ok(['127.0.0.1','localhost'].includes(origin.hostname))
const browser=await chromium.launch({executablePath:process.env.PLUMBER_CHROMIUM_PATH,
  args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']})
try {
  const page=await browser.newPage({viewport:{width:1024,height:700},reducedMotion:'reduce'})
  page.setDefaultTimeout(90000) // Allow software WebGL while Stage Cam is off.
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(new URL('/plumber.html?start=cat-room&course=cat-room-playground',origin).href)
  await page.waitForFunction(()=>document.querySelector('#stage').dataset.avatar==='debbie')
  await page.evaluate(()=>{
    let target
    window.steerDive=(x,z)=>{target=[x,z]}
    window.stopDive=()=>{target=undefined}
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>{
      if(!target)return []
      const d=document.querySelector('#stage').dataset
      const stick=n=>Math.max(-1,Math.min(1,n*4))
      return [{connected:true,axes:[stick(target[0]-Number(d.actorX)),-stick(target[1]-Number(d.actorZ))],buttons:[]}]
    }})
  })
  const move=async (x,z)=>{
    await page.evaluate(([x,z])=>window.steerDive(x,z),[x,z])
    await page.waitForFunction(([x,z])=>{
      const d=document.querySelector('#stage').dataset
      return Math.hypot(x-Number(d.actorX),z-Number(d.actorZ))<.11
    },[x,z])
    await page.evaluate(()=>window.stopDive())
  }
  const phase=name=>page.waitForFunction(name=>document.querySelector('#stage').dataset.divePhase===name,name)
  for(const style of ['clean','tuck','pike','flop']){
    await move(.79,.11)
    await move(.81,.27)
    await page.locator('#high-dive-climb').click()
    await phase('board')
    assert.equal(await page.locator('#stage').getAttribute('data-avatar'),'debbie')
    assert.ok(Number(await page.locator('#stage').getAttribute('data-actor-height'))>2)
    if(style==='clean'){
      await page.locator('#high-dive-large').click()
      await phase('bounce')
      await page.waitForFunction(()=>Number(document.querySelector('#stage').dataset.actorHeight)>2.24)
      await phase('board')
      await page.locator('#high-dive-board-flip').click()
      await phase('bounce')
      await phase('board')
      assert.equal(await page.locator('#stage').getAttribute('data-dive-outcome'),null)
    }
    if(style==='tuck'||style==='pike'){
      await page.locator('#high-dive-rotation').selectOption(style==='tuck'?'forward':'backward')
    }
    await page.locator('#high-dive-'+style).click()
    await phase('flight')
    await page.waitForFunction(outcome=>document.querySelector('#stage').dataset.diveOutcome===outcome,style==='flop'?'flop':'clean')
    await page.getByRole('button',{name:'Climb out',exact:true}).click()
    await page.waitForFunction(()=>document.querySelector('#stage').dataset.apparatus===undefined)
    assert.equal(await page.locator('#stage').getAttribute('data-avatar'),'debbie')
    await page.locator('#maker-retry').click()
    await page.waitForFunction(()=>document.querySelector('#stage').dataset.diveOutcome===undefined)
  }
  await page.goto(new URL('/plumber.html?start=cat-room&course=cat-room-playground&rehearsal=high-dive',origin).href)
  await phase('board')
  assert.ok(Number(await page.locator('#stage').getAttribute('data-actor-height'))>2)
  await page.waitForFunction(()=>document.querySelector('#stage').dataset.avatar==='debbie')
  await page.waitForFunction(()=>document.querySelector('#stage').dataset.avatarClip==='Idle')
  await page.waitForTimeout(1200)
  assert.equal(await page.locator('#stage').getAttribute('data-dive-phase'),'board')
  assert.equal(await page.locator('#stage').getAttribute('data-dive-outcome'),null)
  await page.getByRole('button',{name:'Pike dive',exact:true}).click()
  await page.waitForFunction(()=>document.querySelector('#stage').dataset.diveOutcome==='clean')
  await page.locator('#maker-retry').click()
  await phase('board')
  assert.equal(await page.locator('#stage').getAttribute('data-dive-outcome'),null)
  assert.deepEqual(errors,[])
  console.log('Built Chromium: skinned Debbie approaches the ladder, mounts, does a large rebound and board flip, dives straight or with forward tuck/backward pike, or flops, climbs out and retries.')
}finally{await browser.close()}
