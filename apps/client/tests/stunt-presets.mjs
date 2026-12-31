// Run against a local built Movement Studio preview, not production.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
const base=process.argv[2] ?? 'http://127.0.0.1:5190'
const browser=await chromium.launch({executablePath:process.env.PLUMBER_CHROMIUM_PATH || undefined,
  args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']})
try {
  const page=await browser.newPage({viewport:{width:1280,height:850}})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto(base+'/plumber.html')
  const stage=page.locator('#stage')
  const hint=page.locator('#maker-course-hint')
  await page.waitForFunction(()=>document.querySelector('#stage').dataset.avatar==='debbie')
  await page.getByRole('button',{name:'Wall-to-Pad',exact:true}).click()
  await page.waitForFunction(()=>document.querySelector('#maker-warmup').getAttribute('aria-pressed')==='true')
  await page.keyboard.down('KeyD')
  await page.keyboard.down('Space')
  await page.waitForFunction(()=>document.querySelector('#motion').textContent.includes('Jump'))
  await page.keyboard.up('Space')
  await page.waitForFunction(()=>document.querySelector('#motion').textContent==='Wall Bounce')
  await page.keyboard.up('KeyD')
  await page.waitForFunction(()=>document.querySelector('#maker-course-hint').textContent.includes('Crash pad landing'))
  assert.equal(await stage.getAttribute('data-actor-height'),'0.100')
  assert.equal(await stage.getAttribute('data-avatar'),'debbie')
  await page.getByRole('button',{name:'Retry course'}).click()
  await page.waitForFunction(()=>document.querySelector('#stage').dataset.actorHeight==='0.000')
  assert.match(await hint.textContent(),/right wall/)
  await page.getByRole('button',{name:'Two-Wall Rebound',exact:true}).click()
  await page.evaluate(()=>{
    const stage=document.querySelector('#stage')
    const send=(type,...codes)=>{for(const code of codes)stage.dispatchEvent(new KeyboardEvent(type,{bubbles:true,code,cancelable:true}))}
    send('keydown','KeyD','KeyW','Space')
    let jumped=false
    const steer=()=>{
      const height=Number(stage.dataset.actorHeight)
      if(!jumped&&height>.01){jumped=true;send('keyup','Space')}
      // Reverse on the second kick, not on an arbitrary machine timing.
      if(height>.41){send('keyup','KeyD','KeyW');send('keydown','KeyA','KeyS')}
      else requestAnimationFrame(steer)
    }
    requestAnimationFrame(steer)
  })
  await page.waitForFunction(()=>document.querySelector('#maker-course-hint').textContent.includes('Crash pad landing'))
  await stage.evaluate(el=>{for(const code of ['KeyA','KeyS'])el.dispatchEvent(new KeyboardEvent('keyup',{bubbles:true,code}))})
  assert.equal(await stage.getAttribute('data-actor-height'),'0.100')
  assert.equal(await stage.getAttribute('data-avatar'),'debbie')
  await page.getByRole('button',{name:'Retry course'}).click()
  await page.keyboard.down('KeyS')
  await page.waitForFunction(()=>document.querySelector('#motion').textContent==='Run')
  await page.keyboard.up('KeyS')
  assert.equal(await stage.getAttribute('data-actor-height'),'0.000')
  await page.setViewportSize({width:390,height:844})
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  assert.deepEqual(errors,[])
  console.log('Both preset routes, Debbie’s crash-pad landings, quick retry, floor recovery and phone width verified.')
} finally { await browser.close() }
