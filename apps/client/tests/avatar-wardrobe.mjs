import assert from 'node:assert/strict'

// Use the real browser UI, storage, room connection and account route.
// The room service identity and account store are synthetic and disposable.
export async function verifyAvatarWardrobe(browser, origin, joinRoom, ownerAvatar, walk) {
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
    // The owner's test walkthrough: one press saves the answer, moves on and
    // tells Kind Robots the new step. Signed out again, the panel is gone.
    await a.waitForFunction(() => document.querySelector('#walkthrough-panel')?.dataset.status === 'ready')
    await a.locator('#walkthrough-panel > summary').click()
    await a.getByRole('heading', { name: 'Signed in and in your room' }).waitFor()
    await a.locator('#walkthrough-note').fill('Smoke note')
    await a.getByRole('button', { name: 'Works', exact: true }).click()
    await a.waitForFunction(() => {
      const panel = document.querySelector('#walkthrough-panel')
      return panel?.dataset.answered === '1' && panel.dataset.unsent === '0' && panel.dataset.step === 'serendipity-standing'
    })
    assert.deepEqual(walk.answers.map(answer => [answer.stepId, answer.verdict, answer.note, answer.device]), [['room-joined', 'pass', 'Smoke note', 'desktop']])
    const until = async check => {
      for (let tries = 0; tries < 100 && !check(); tries++) await new Promise(resolve => setTimeout(resolve, 50))
      assert.ok(check(), 'the walkthrough step reached Kind Robots')
    }
    await until(() => walk.stages.length >= 2)
    await a.locator('#walkthrough-reason').selectOption({ index: 1 })
    await a.getByRole('button', { name: 'Problem', exact: true }).click()
    await a.waitForFunction(() => document.querySelector('#walkthrough-panel')?.dataset.answered === '2' && document.querySelector('#walkthrough-panel')?.dataset.unsent === '0')
    assert.deepEqual([walk.answers[1].verdict, walk.answers[1].choice], ['problem', 'No name card'])
    await until(() => walk.stages.length >= 3)
    await a.getByRole('button', { name: 'Results', exact: true }).click()
    await a.getByText('1 work, 1 with a problem, 0 skipped', { exact: false }).waitFor()
    assert.deepEqual(walk.stages.slice(0, 3), ['room-joined', 'serendipity-standing', 'sabrina-standing'])
    await a.locator('#walkthrough-panel > summary').click()
    await a.locator('.connection > summary').click()
    await a.locator('#leave-room').click()
    await a.waitForFunction(() => document.querySelector('#walkthrough-panel')?.hidden === true)
    await open(a, 'This browser only')
    assert.equal(await a.getByLabel('Outfit', { exact: true }).inputValue(), '#454b89')
    console.log('PASS wardrobe browser save/reload, isolated guest profiles, authorized account save across profiles, owner walkthrough answers and guest recovery')
  } finally { await Promise.all([first.close(), second.close()]) }
}
