import assert from 'node:assert/strict'

// Use the real browser UI, storage, room connection and account route.
// The room service identity and account store are synthetic and disposable.
export async function verifyAvatarWardrobe(browser, origin, joinRoom, ownerAvatar) {
  const first = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const second = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  try {
    const a = await first.newPage(), b = await second.newPage()
    await Promise.all([a.goto(origin), b.goto(origin)])
    const open = async (page, scope) => {
      await page.getByRole('button', { name: 'My avatar', exact: true }).click()
      await page.getByRole('dialog', { name: 'Make it yours' }).waitFor()
      await page.getByText(scope, { exact: true }).waitFor()
      await page.waitForFunction(() => !document.querySelector('#wardrobe-outfit')?.disabled)
    }
    const close = page => page.getByRole('button', { name: 'Close avatar wardrobe' }).click()
    const choose = (page, preset) => page.getByRole('button', { name: preset, exact: true }).click()
    await open(a, 'This browser only')
    await choose(a, 'Stargazer')
    assert.equal(await a.getByLabel('Outfit', { exact: true }).inputValue(), '#454b89')
    await a.getByRole('button', { name: 'Save in this browser' }).click()
    await a.getByText('Saved in this browser.', { exact: true }).waitFor()
    await a.reload()
    await open(a, 'This browser only')
    assert.equal(await a.getByLabel('Outfit', { exact: true }).inputValue(), '#454b89')
    await close(a)
    await open(b, 'This browser only')
    assert.equal(await b.getByLabel('Outfit', { exact: true }).inputValue(), '#34795f')
    await close(b)
    await joinRoom(a, 'mock.jwt.owner')
    await open(a, 'Kind Robots account')
    assert.equal(await a.getByLabel('Outfit', { exact: true }).inputValue(), ownerAvatar().appearance.outfit)
    await choose(a, 'Ember courier')
    await a.getByRole('button', { name: 'Save to account', exact: true }).click()
    await a.getByText('Saved to your Kind Robots account.', { exact: true }).waitFor()
    assert.equal(ownerAvatar().appearance.outfit, '#af553f')
    await close(a)
    await joinRoom(b, 'mock.jwt.owner')
    await open(b, 'Kind Robots account')
    assert.equal(await b.getByLabel('Outfit', { exact: true }).inputValue(), '#af553f')
    await close(b)
    await a.locator('.connection > summary').click()
    await a.locator('#leave-room').click()
    await open(a, 'This browser only')
    assert.equal(await a.getByLabel('Outfit', { exact: true }).inputValue(), '#454b89')
    console.log('PASS wardrobe browser save/reload, isolated guest profiles, authorized account save across profiles and guest recovery')
  } finally { await Promise.all([first.close(), second.close()]) }
}
