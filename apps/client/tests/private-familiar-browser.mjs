/** Local proof only; authentic model assets are selected from disk and never served. */
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
const browser = await chromium.launch({executablePath:process.env.HOLODECK_TEST_CHROMIUM,
  args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
const origin = new URL(process.env.HOLODECK_PRIVATE_FAMILIAR_ORIGIN ?? 'http://127.0.0.1:5225')
assert.ok(['127.0.0.1','localhost'].includes(origin.hostname))
const required = key=>{const value=process.env[key];assert.ok(value,key);return value}
try {
  const context=await browser.newContext({viewport:{width:480,height:320}})
  await context.route('**/*',r=>{
    const url=new URL(r.request().url())
    if(url.origin!==origin.origin)return r.abort()
    if(url.pathname==='/owner-probe.html')return r.fulfill({contentType:'text/html',body:
      '<canvas id="proof" width="320" height="220"></canvas><input id="selected" type="file" accept=".glb" multiple><script type="module" src="/tests/private-familiar-fixture.ts"></script>'})
    return r.continue()
  })
  const page=await context.newPage(), errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(new URL('/owner-probe.html',origin).href)
  await page.waitForFunction(()=>document.body.dataset.ready==='yes')
  await page.evaluate(clips=>{document.body.dataset.clips=JSON.stringify(clips)},{
    avatar:required('HOLODECK_FAMILIAR_AVATAR_CLIP'),cat:required('HOLODECK_FAMILIAR_CAT_CLIP'),
  })
  await page.locator('#selected').setInputFiles([required('HOLODECK_FAMILIAR_AVATAR_FILE'),required('HOLODECK_FAMILIAR_CAT_FILE')])
  await page.waitForFunction(()=>document.body.dataset.proof,{}, {timeout:90000})
  assert.equal(await page.locator('body').getAttribute('data-proof'),'passed',await page.locator('body').getAttribute('data-error'))
  assert.deepEqual(errors,[])
  console.log('PASS owner-local Familiar playback: real two-rig clips, independent toggles, re-grant/revoke, AR layer, and sign-out teardown.')
} finally { await browser.close() }
