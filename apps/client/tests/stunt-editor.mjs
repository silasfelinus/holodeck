// Optional focused browser smoke on the built Movement Studio.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base=process.argv[2] ?? 'http://127.0.0.1:5190'
const browser=await chromium.launch({ executablePath:process.env.PLUMBER_CHROMIUM_PATH || undefined,
  args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox'] })
try {
  const page=await browser.newPage({viewport:{width:1280,height:850}})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto(base+'/plumber.html')
  await page.locator('#stunt-designer summary').click()
  await page.locator('#maker-edit').click()
  await page.locator('#maker-name').fill('Matinee')
  await page.locator('#maker-add').click()
  await page.waitForFunction(()=>document.querySelector('#maker-count').textContent==='1 piece')
  await page.locator('#maker-kind').selectOption('ramp')
  await page.locator('#maker-x').fill('.65')
  await page.locator('#maker-turn').selectOption('1')
  await page.locator('#maker-add').click()
  await page.waitForFunction(()=>document.querySelector('#maker-count').textContent==='2 pieces')
  await page.locator('#maker-kind').selectOption('crash')
  await page.locator('#maker-place').click()
  const stage=page.locator('#stage')
  await stage.scrollIntoViewIfNeeded()
  const box=await stage.boundingBox()
  await stage.click({position:{x:box.width*.49,y:box.height*.69}})
  await page.waitForFunction(()=>document.querySelector('#maker-count').textContent==='3 pieces')
  await page.locator('#maker-remove').click()
  await page.waitForFunction(()=>document.querySelector('#maker-count').textContent==='2 pieces')
  await page.locator('#maker-save').click()
  await page.waitForFunction(()=>document.querySelector('#maker-status').textContent.includes('Saved'))
  await page.reload()
  await page.locator('#stunt-designer summary').click()
  await page.locator('#maker-slots').selectOption({label:'Matinee'})
  await page.locator('#maker-load').click()
  await page.waitForFunction(()=>document.querySelector('#maker-count').textContent==='2 pieces')
  await page.locator('#maker-play').click()
  await page.keyboard.down('Space')
  await page.waitForFunction(()=>document.querySelector('#motion').textContent.includes('Jump'))
  await page.keyboard.up('Space')
  await page.waitForFunction(()=>document.querySelector('#stage').dataset.actorHeight==='0.180')
  const download=page.waitForEvent('download')
  await page.locator('#maker-export').click()
  const dl=await download
  assert.equal(dl.suggestedFilename(),'break-a-leg-layout.json')
  await page.locator('#maker-import').setInputFiles(await dl.path())
  await page.waitForFunction(()=>document.querySelector('#maker-status').textContent.includes('Imported Matinee'))
  await page.setViewportSize({width:390,height:844})
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  assert.deepEqual(errors,[])
  console.log('Level designer: real platform landing, named reload, JSON export/import and mobile width verified.')
} finally { await browser.close() }
