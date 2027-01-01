import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const origin=new URL(process.argv[2]??'http://127.0.0.1:5292')
assert.ok(['127.0.0.1','localhost'].includes(origin.hostname))
const browser=await chromium.launch({executablePath:process.env.PLUMBER_CHROMIUM_PATH,
  args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']})
try {
  const page=await browser.newPage({viewport:{width:1260,height:810}})
  const errors=[]
  page.on('pageerror', e=>errors.push(e.message))
  await page.goto(new URL('/plumber.html?start=cat-room&course=cat-room-playground',origin).href,{waitUntil:'domcontentloaded'})
  assert.match(await page.locator('#return-to-holodeck').getAttribute('href'),/start=cat-room/)
  const stage=page.locator('#stage'), text=page.locator('#cat-apparatus-status')
  const ready=()=>page.waitForFunction(()=>document.querySelector('#stage').dataset.avatarClip==='Idle')
  await ready()
  assert.equal(await page.locator('#maker-cat-room-playground').getAttribute('aria-pressed'),'true')
  assert.match(await page.locator('#maker-count').textContent(),/8 pieces/)
  await page.locator('#cannon-enter').click()
  await page.locator('#cannon-launch').click()
  await page.waitForFunction(()=>document.querySelector('#maker-course-hint').textContent.includes('Crash pad landing!'))
  await page.locator('#maker-retry').click()
  await ready()
  const move=async (key,axis,coordinate)=>{
    const start=Number(await stage.getAttribute('data-actor-'+axis))
    await page.keyboard.down(key)
    await page.waitForFunction(({axis,coordinate,sign})=>
      sign*(Number(document.querySelector('#stage').dataset[axis])-coordinate)>=0,
      {axis:'actor'+axis.toUpperCase(),coordinate,sign:Math.sign(coordinate-start)})
    await page.keyboard.up(key)
  }
  const near=async (target)=>{
    try { await page.waitForFunction(target=>document.querySelector('#cat-apparatus-status').textContent===target+' is ready.',target,{timeout:6000}) }
    catch (e) { throw new Error(target+' approach: '+JSON.stringify(await stage.evaluate(c=>({...c.dataset})))+'; '+await text.innerText(),{cause:e}) }
    assert.equal(await text.innerText(),target+' is ready.')
  }
  const motion=names=>page.waitForFunction(names=>names.includes(document.querySelector('#motion').textContent),names)
  await move('KeyD','x',-.07); await move('KeyW','z',.44)
  await near('Trapeze')
  await page.locator('#cat-apparatus-action').click()
  await motion(['Trapeze Swing'])
  assert.equal(await stage.getAttribute('data-avatar'),'debbie')
  await page.keyboard.down('Space')
  await motion(['Trapeze Release'])
  await page.keyboard.up('Space')
  await ready()
  assert.equal(await stage.getAttribute('data-apparatus'),null)

  await page.locator('#maker-retry').click()
  await ready()
  await move('KeyD','x',1.00); await move('KeyW','z',.37)
  await near('Climbing pole')
  await page.locator('#cat-apparatus-action').click()
  await motion(['Pole Grab'])
  await page.keyboard.down('KeyW')
  await motion(['Pole Climb'])
  await page.keyboard.up('KeyW')
  await page.keyboard.down('Space')
  await motion(['Pole Dismount','Land'])
  await page.keyboard.up('Space')
  await ready()

  await page.locator('#maker-retry').click()
  await ready()
  await move('KeyD','x',.73); await move('KeyS','z',-.29)
  await near('Splash pool')
  await page.locator('#cat-apparatus-action').click()
  await motion(['Swim'])
  await page.keyboard.down('Space'); await motion(['Dive']); await page.keyboard.up('Space')
  await page.getByRole('button',{name:'Climb out'}).click()
  await ready()
  assert.equal(await stage.getAttribute('data-apparatus'),null)
  await page.locator('#stunt-designer summary').click()
  await page.locator('#maker-save').click()
  assert.match(await page.locator('#maker-status').innerText(),/Saved a copy/)
  await page.locator('#maker-warmup').click()
  await page.locator('#maker-load').click()
  await ready()
  assert.equal(await page.locator('#cat-apparatus-controls').isVisible(),true)
  assert.deepEqual(errors,[])
  console.log('Cat Room Playground: cannon run, skinned trapeze/pole/pool, same-room return, retry and saved theme passed.')
} finally { await browser.close() }
