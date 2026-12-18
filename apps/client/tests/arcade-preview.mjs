import assert from 'node:assert/strict'

export async function verifyArcade(context,origin){
  const page=await context.newPage()
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  try{
    await page.goto(origin+'/?preview=arcade')
    const canvas=page.locator('#arcade-world')
    await page.waitForSelector('#arcade-world[data-arcade-rendered=true]')
    assert.equal(await page.locator('#join-room').count(),0)
    for(const [width,height] of [[390,844],[768,1024],[1440,900],[1280,720]]){
      await page.setViewportSize({width,height})
      await page.waitForFunction(()=>{const c=document.querySelector('#arcade-world'); return Math.abs(c.width-c.clientWidth)<2&&Math.abs(c.height-c.clientHeight)<2})
      assert.ok(await page.evaluate(()=>document.body.scrollHeight<=innerHeight+1&&document.body.scrollWidth<=innerWidth))
    }
    await page.locator('#arcade-walk').click()
    assert.equal(await canvas.getAttribute('data-arcade-view'),'walk')
    const original=await canvas.getAttribute('data-arcade-position')
    await page.locator('[data-walk=forward]').click()
    assert.notEqual(await canvas.getAttribute('data-arcade-position'),original)
    await canvas.press('w')
    assert.equal(await canvas.getAttribute('data-arcade-view'),'walk')
    for(let i=0;i<35;i++)await canvas.press('w')
    assert.equal(await canvas.getAttribute('data-arcade-blocked'),'true')
    const blocked=await canvas.getAttribute('data-arcade-position')
    await canvas.press('w')
    assert.equal(await canvas.getAttribute('data-arcade-position'),blocked)
    await canvas.press('Escape')
    assert.equal(await canvas.getAttribute('data-arcade-view'),'overview')
    await canvas.press('Enter')
    assert.equal(await canvas.getAttribute('data-arcade-view'),'inspect')
    await page.locator('#arcade-online').uncheck()
    assert.equal(await canvas.getAttribute('data-arcade-status'),'source-unavailable')
    await page.locator('#arcade-online').check()
    await page.locator('#arcade-next').click()
    await page.locator('#arcade-next').click()
    assert.equal(await canvas.getAttribute('data-arcade-status'),'unsupported')
    assert.equal(await page.locator('#arcade-inspect').isEnabled(),false)
    assert.deepEqual(errors,[])
  }finally{await page.close()}
}
