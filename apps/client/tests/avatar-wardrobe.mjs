import assert from 'node:assert/strict'
import { show, tap } from './page-tools.mjs'

// Use the real browser UI, storage, room connection and account route.
// The room service identity and account store are synthetic and disposable.
export async function verifyAvatarWardrobe(browser, origin, joinRoom, ownerAvatar, sister) {
  const first = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const second = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  try {
    const a = await first.newPage(), b = await second.newPage()
    // One city at a time: two loading together left a slow runner too few frames to click in 30 s.
    await a.goto(origin)
    const open = async (page, scope) => {
      await page.waitForFunction(() => document.querySelector('#wardrobe-open')?.disabled === false, undefined, { timeout: 60000 })
      await show(page, '#more-panel')
      await page.getByRole('button', { name: 'My avatar', exact: true }).click({ timeout: 60000 })
      await page.getByRole('dialog', { name: 'Make it yours' }).waitFor()
      await page.getByText(scope, { exact: true }).waitFor()
      await page.waitForFunction(() => !document.querySelector('#wardrobe-outfit')?.disabled)
    }
    const close = page => page.getByRole('button', { name: 'Close avatar wardrobe' }).click()
    const choose = (page, preset) => page.getByRole('button', { name: preset, exact: true }).click()
    await open(a, 'This browser only')
    const portrait = a.locator('#wardrobe-preview')
    const front = await portrait.evaluate(canvas => canvas.toDataURL())
    await a.getByRole('button', { name: 'Rotate preview' }).click()
    assert.notEqual(await portrait.evaluate(canvas => canvas.toDataURL()), front)
    const side = await portrait.evaluate(canvas => canvas.toDataURL())
    await a.getByRole('button', { name: 'headwear: none', exact: true }).click()
    assert.notEqual(await portrait.evaluate(canvas => canvas.toDataURL()), side)
    await a.getByRole('button', { name: 'Undo edits' }).click()
    await choose(a, 'Stargazer')
    assert.equal(await a.getByLabel('Outfit', { exact: true }).inputValue(), '#454b89')
    await a.getByRole('button', { name: 'Save in this browser' }).click()
    await a.getByText('Saved in this browser.', { exact: true }).waitFor()
    await a.reload()
    await open(a, 'This browser only')
    assert.equal(await a.getByLabel('Outfit', { exact: true }).inputValue(), '#454b89')
    await close(a)
    await b.goto(origin)
    await open(b, 'This browser only')
    assert.equal(await b.getByLabel('Outfit', { exact: true }).inputValue(), '#34795f')
    await close(b)
    await joinRoom(a, 'mock.jwt.owner')
    await open(a, 'Kind Robots account')
    assert.equal(await a.getByLabel('Outfit', { exact: true }).inputValue(), ownerAvatar().appearance.outfit)
    await choose(a, 'Ember courier')
    await a.locator('#head-hairstyle').selectOption('curls')
    await a.locator('#head-eyes').selectOption('round')
    await a.locator('#head-iris').selectOption('green')
    await a.locator('#head-beard').selectOption('goatee')
    await a.getByRole('button', { name: 'Save to account', exact: true }).click()
    await a.getByText('Saved to your Kind Robots account.', { exact: true }).waitFor()
    assert.equal(ownerAvatar().appearance.outfit, '#af553f')
    assert.equal(ownerAvatar().appearance.head.hairstyle, 'curls')
    assert.equal(ownerAvatar().appearance.head.eyes, 'round')
    assert.equal(ownerAvatar().appearance.head.iris, 'green')
    await close(a)
    await joinRoom(b, 'mock.jwt.owner')
    await open(b, 'Kind Robots account')
    assert.equal(await b.getByLabel('Outfit', { exact: true }).inputValue(), '#af553f')
    assert.equal(await b.locator('#head-hairstyle').inputValue(), 'curls')
    assert.equal(await b.locator('#head-iris').inputValue(), 'green')
    assert.equal(await b.locator('#head-beard').inputValue(), 'goatee')
    // A sister's makeover is kept with the account and is there on the next device.
    await open(a, 'Kind Robots account')
    await a.locator('#wardrobe-subjects [data-subject=serendipity]').click()
    await a.waitForFunction(() => document.querySelector('#makeup')?.disabled === false)
    assert.equal(await a.locator('#wardrobe-pieces').isVisible(), false)
    assert.equal(await a.locator('#head-eyes').isVisible(), false)
    // Only the exact, private delivery may enter the companion loader.
    const importModel = a.getByLabel('Import private Meshy preview GLB')
    assert.equal(await a.getByRole('button', { name: 'Use Meshy preview' }).isDisabled(), true)
    await importModel.setInputFiles({ name: 'serendipity.glb', mimeType: 'model/gltf-binary', buffer: Buffer.from('not the authorized GLB') })
    await a.getByText(/Choose the matching GLB/).waitFor()
    assert.equal(await a.getByRole('button', { name: 'Use Meshy preview' }).isDisabled(), true)

    // All in one go: each press would wait for a slow runner to draw the room again.
    await a.evaluate(() => {
      for (const [id, value] of [['shape-hips', '6'], ['head-hairstyle', 'victoryrolls'], ['makeup', 'neon'], ['extra-freckles', true]]) {
        const node = document.getElementById(id)
        if (value === true) node.checked = true; else node.value = value
        for (const kind of ['input', 'change']) node.dispatchEvent(new Event(kind, { bubbles: true }))
      }
    })
    await a.getByRole('button', { name: "Save Serendipity's look", exact: true }).click()
    await a.getByText("Saved Serendipity's look to your account.", { exact: true }).waitFor()
    const { head, makeover } = sister().appearance
    assert.deepEqual([head.hairstyle, makeover.makeup, makeover.freckles, makeover.shape.hips], ['victoryrolls', 'neon', true, 6])
    await close(a)
    await b.locator('#wardrobe-subjects [data-subject=serendipity]').click()
    await b.waitForFunction(() => document.querySelector('#makeup')?.disabled === false)
    await b.locator('#wardrobe-load').click()
    await b.waitForFunction(() => document.querySelector('#makeup')?.value === 'neon')
    assert.equal(await b.locator('#shape-hips').inputValue(), '6')
    await b.locator('#wardrobe-subjects [data-subject=me]').click()
    await close(b)
    await tap(a, '#leave-room')
    await a.waitForFunction(() => document.querySelector('#world')?.dataset.roomRevision === undefined)
    await open(a, 'This browser only')
    assert.equal(await a.getByLabel('Outfit', { exact: true }).inputValue(), '#454b89')
    console.log('PASS wardrobe browser save/reload, isolated guest profiles, authorized account save across profiles and guest recovery')
    console.log("PASS a sister's body, hair and makeup save to the account and return on another device")
  } finally { await Promise.all([first.close(), second.close()]) }
}
