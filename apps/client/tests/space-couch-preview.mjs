import assert from 'node:assert/strict'

export async function verifySpaceCouch(context, origin) {
  const page=await context.newPage()
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  try {
    await page.emulateMedia({reducedMotion:'reduce'})
    await page.goto(origin+'/?preview=space-couch')
    const canvas=page.locator('#couch-world')
    await page.waitForSelector('#couch-world[data-couch-rendered=true]')
    assert.equal(await page.locator('#join-room').count(),0)
    for(const [width,height] of [[390,844],[768,1024],[1440,900],[1280,720]]){
      await page.setViewportSize({width,height})
      await page.waitForFunction(()=>{
        const c=document.querySelector('#couch-world')
        return Math.abs(c.width-c.clientWidth)<2 && Math.abs(c.height-c.clientHeight)<2
      })
      assert.ok(await page.evaluate(()=>document.body.scrollHeight<=innerHeight+1&&document.body.scrollWidth<=innerWidth))
      assert.ok((await canvas.boundingBox()).height>=220)
    }
    assert.equal(await canvas.getAttribute('data-couch-motion'),'false')
    assert.equal(await canvas.getAttribute('data-couch-mode'),'classic')
    assert.equal(await canvas.getAttribute('data-couch-seats'),'1')
    const overview=await canvas.screenshot()
    await page.locator('#couch-seat').click()
    assert.equal(await canvas.getAttribute('data-couch-view'),'seat')
    assert.notDeepEqual(await canvas.screenshot(),overview)
    await page.locator('#couch-mode').selectOption('expedition')
    await page.locator('#couch-cue').selectOption('encounter')
    assert.match(await page.locator('#couch-status').innerText(),/Expedition · synthetic encounter · 4 fixture seats/)
    assert.equal(await canvas.getAttribute('data-couch-seats'),'4')
    const encounter=await canvas.screenshot()
    await page.locator('#couch-cue').selectOption('outfit')
    assert.equal(await canvas.getAttribute('data-couch-cue'),'outfit')
    assert.notDeepEqual(await canvas.screenshot(),encounter)
    await canvas.press('Escape')
    assert.equal(await canvas.getAttribute('data-couch-view'),'overview')
    await canvas.press('Enter')
    assert.equal(await canvas.getAttribute('data-couch-view'),'seat')
    await page.locator('#couch-motion').uncheck()
    assert.equal(await canvas.getAttribute('data-couch-motion'),'true')
    assert.deepEqual(errors,[])
  } finally {await page.close()}
}
