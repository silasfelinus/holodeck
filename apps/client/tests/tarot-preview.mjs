import assert from 'node:assert/strict'

export async function verifyTarot(context, origin) {
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  try {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(origin + '/?preview=tarot')
    const table = page.locator('#tarot-world')
    const status = page.locator('#tarot-status')
    await page.waitForSelector('#tarot-world[data-tarot-rendered=true]')
    assert.equal(await page.locator('#join-room').count(), 0)
    assert.equal(await table.getAttribute('data-tarot-motion'), 'false')
    for (const [width, height] of [[390,844], [768,1024], [1440,900], [1280,720]]) {
      await page.setViewportSize({ width, height })
      await page.waitForFunction(() => {
        const canvas = document.querySelector('#tarot-world')
        return Math.abs(canvas.width - canvas.clientWidth) < 2 && Math.abs(canvas.height - canvas.clientHeight) < 2
      })
      assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth && document.body.scrollHeight <= innerHeight + 1))
      assert.ok((await table.boundingBox()).height > 300)
    }
    const concealed = await table.screenshot()
    await table.press('Enter')
    assert.match(await status.innerText(), /moon · upright/)
    assert.ok(!concealed.equals(await table.screenshot()))
    await table.press('ArrowRight')
    assert.equal(await table.getAttribute('data-tarot-face'), 'back')
    await table.press('Enter')
    assert.match(await status.innerText(), /sun · reversed/)
    await table.press('i')
    assert.equal(await table.getAttribute('data-tarot-inspect'), 'true')
    await table.evaluate(c => c.blur())
    assert.equal(await table.getAttribute('data-tarot-face'), 'back')
    assert.equal(await table.getAttribute('data-tarot-inspect'), 'false')
    await page.locator('#tarot-prev').click()
    assert.doesNotMatch(await status.innerText(), /moon|sun|star/i)
    await page.locator('#tarot-reveal').click()
    await page.locator('#tarot-inspect').click()
    assert.equal(await table.getAttribute('data-tarot-inspect'), 'true')
    await page.locator('#tarot-available').uncheck()
    assert.match(await status.innerText(), /unavailable/)
    await page.locator('#tarot-available').check()
    assert.equal(await table.getAttribute('data-tarot-face'), 'back')
    await page.locator('#tarot-reveal').click()
    await page.evaluate(() => window.dispatchEvent(new Event('blur')))
    assert.doesNotMatch(await status.innerText(), /moon|sun|star/i)
    assert.deepEqual(errors, [])
  } finally {
    await page.close()
  }
}
