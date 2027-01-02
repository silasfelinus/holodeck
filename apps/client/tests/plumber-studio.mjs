// Run against a local dev or built preview server, e.g.
// node apps/client/tests/plumber-studio.mjs http://localhost:5173
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { GALLERY } from '../../../packages/hidden-worlds/plumber-motion.ts'
const origin = new URL(process.argv[2] ?? 'http://localhost:5173')
const browser = await chromium.launch({
  executablePath: process.env.PLUMBER_CHROMIUM_PATH || undefined,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--no-sandbox'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(new URL('/plumber.html', origin).href)
  await page.waitForFunction(count => document.querySelector('#clip').options.length === count,GALLERY.length)
  assert.equal(await page.locator('#error').isVisible(), false)
  await page.keyboard.down('KeyW')
  await page.waitForFunction(() => document.querySelector('#motion').textContent === 'Run')
  await page.keyboard.up('KeyW')
  await page.locator('#rope').click()
  await page.keyboard.down('ArrowRight')
  await page.waitForFunction(() => document.querySelector('#motion').textContent === 'Rope Balance')
  await page.keyboard.up('ArrowRight')
  await page.keyboard.down('Space')
  await page.waitForFunction(() => document.querySelector('#motion').textContent === 'Rope Transfer Flip')
  await page.keyboard.up('Space')
  await page.waitForFunction(() => document.querySelector('#motion').textContent === 'Rope Idle')
  await page.locator('#free').click()
  await page.keyboard.down('KeyC')
  await page.waitForFunction(() => document.querySelector('#motion').textContent === 'Crouch')
  await page.keyboard.down('Space')
  await page.waitForFunction(() => document.querySelector('#motion').textContent === 'Backflip')
  await page.keyboard.up('Space')
  await page.keyboard.up('KeyC')
  await page.locator('#free').click()
  await page.keyboard.down('KeyD')
  await page.waitForTimeout(2200)
  await page.keyboard.down('Space')
  await page.waitForFunction(() => document.querySelector('#motion').textContent === 'Wall Bounce')
  await page.keyboard.up('Space')
  await page.keyboard.up('KeyD')
  await page.waitForTimeout(100)
  await page.keyboard.down('Space')
  await page.waitForFunction(() => ['Double Jump','Flip'].includes(document.querySelector('#motion').textContent))
  await page.keyboard.up('Space')
  await page.locator('#trapeze').click()
  await page.keyboard.down('Space')
  await page.waitForFunction(() => document.querySelector('#motion').textContent === 'Trapeze Grab')
  await page.keyboard.up('Space')
  await page.waitForFunction(() => document.querySelector('#motion').textContent === 'Trapeze Swing')
  await page.keyboard.down('Space')
  await page.waitForFunction(() => document.querySelector('#motion').textContent === 'Trapeze Release')
  await page.keyboard.up('Space')
  await page.locator('#pole').click()
  await page.keyboard.down('Space')
  await page.waitForFunction(() => document.querySelector('#motion').textContent === 'Pole Grab')
  await page.keyboard.up('Space')
  await page.keyboard.down('ArrowUp')
  await page.waitForFunction(() => document.querySelector('#motion').textContent === 'Pole Climb')
  await page.keyboard.up('ArrowUp')
  await page.keyboard.down('ArrowDown')
  await page.waitForFunction(() => document.querySelector('#motion').textContent === 'Pole Slide')
  await page.keyboard.up('ArrowDown')
  await page.locator('#pool').click()
  await page.waitForFunction(() => document.querySelector('#motion').textContent === 'Swim')
  await page.keyboard.down('Space')
  await page.waitForFunction(() => document.querySelector('#motion').textContent === 'Dive')
  await page.keyboard.up('Space')
  await page.locator('#clip').selectOption('ceilingEnter')
  await page.waitForFunction(() => document.querySelector('#motion').textContent === 'Ceiling Enter')
  await page.locator('#pause').click()
  assert.equal(await page.locator('#pause').getAttribute('aria-pressed'), 'true')
  await page.locator('#gallery').click()
  assert.equal(await page.locator('#mode').textContent(), 'Transition gallery')
  await page.locator('#reset').click()
  assert.equal(await page.locator('#mode').textContent(), 'Free play')
  if (process.env.PLUMBER_DEBBIE_BUNDLED) {
    await page.goto(new URL('/plumber.html', origin).href)
    const stage = page.locator('#stage')
    await page.waitForFunction(() => document.querySelector('#stage').dataset.avatarClip === 'Idle')
    const seen = await page.evaluateHandle(() => {
      const result = new Set()
      const stage = document.querySelector('#stage')
      new MutationObserver(() => result.add(stage.dataset.avatarClip)).observe(stage,{attributes:true,attributeFilter:['data-avatar-clip']})
      return result
    })
    const waitRig = clip => page.waitForFunction(expected => {
      const { avatar, avatarClip } = document.querySelector('#stage').dataset
      return avatar === 'debbie' && avatarClip === expected
    }, clip)
    const reloaded = []
    page.on('request', req => {
      if (req.url().includes('/assets/debbie-78411ad3.glb')) reloaded.push(req.url())
    })
    const feed = page.locator('#stage-feed-toggle')
    if (await feed.getAttribute('aria-pressed') !== 'true') await feed.click()
    await page.locator('#rope').click()
    await waitRig('ropeIdle')
    const frames = Number(await stage.getAttribute('data-stage-feed-frames'))
    await page.waitForFunction(n => {
      const data = document.querySelector('#stage').dataset
      return data.stageFeed === 'live' && Number(data.stageFeedFrames) > n && data.stageFeedSubject === 'debbie'
    }, frames)
    await page.keyboard.down('ArrowRight')
    await waitRig('ropeBalance')
    await page.keyboard.up('ArrowRight')
    await page.keyboard.down('Space')
    await waitRig('ropeTransferFlip')
    await page.keyboard.up('Space')
    await waitRig('ropeIdle')
    await page.locator('#trapeze').click()
    await page.keyboard.down('Space')
    await waitRig('trapezeGrab')
    await page.keyboard.up('Space')
    await waitRig('trapezeSwing')
    await page.locator('#pole').click()
    await page.keyboard.down('Space')
    await waitRig('poleGrab')
    await page.keyboard.up('Space')
    await page.locator('#pool').click()
    await waitRig('swim')
    await page.locator('#free').click()
    await waitRig('Idle')
    await page.locator('#stage-feed-toggle').click()
    assert.equal(reloaded.length, 0, 'practice modes must not reload the pinned Debbie model')
    await page.locator('#gallery').click()
    await page.waitForFunction(() => document.querySelector('#stage').dataset.avatar === 'stand-in')
    await page.locator('#free').click()
    await waitRig('Idle')
    await page.keyboard.down('KeyW')
    await page.waitForFunction(() => document.querySelector('#stage').dataset.avatarClip === 'Run')
    assert.equal(await seen.evaluate(x => x.has('Walk')),true)
    await page.keyboard.down('Space')
    await page.waitForFunction(() => document.querySelector('#stage').dataset.avatarClip === 'RunningJump')
    await page.keyboard.up('Space')
    await page.keyboard.up('KeyW')
    await page.waitForFunction(() => document.querySelector('#stage').dataset.avatarClip === 'Idle')
    assert.ok(await seen.evaluate(x => x.has('fall')), 'normal jump descent used the skinned flail')
    await page.keyboard.down('Space')
    await page.waitForFunction(() => document.querySelector('#motion').textContent === 'Jump')
    await page.keyboard.up('Space')
    await page.keyboard.down('KeyE')
    await page.waitForFunction(() => {
      const stage = document.querySelector('#stage')
      return stage.dataset.avatar === 'debbie' && stage.dataset.avatarClip === 'airTurn'
    })
    await page.keyboard.up('KeyE')
    await page.waitForFunction(() => document.querySelector('#stage').dataset.avatarClip === 'Idle')
    await page.keyboard.down('KeyC')
    await page.waitForFunction(() => document.querySelector('#stage').dataset.avatarClip === 'Slide')
    await page.keyboard.down('Space')
    await page.waitForFunction(() => document.querySelector('#stage').dataset.avatarClip === 'Backflip')
    for (const [key,clip,label] of [
      ['KeyZ','somersault','Somersault'], ['KeyX','cartwheel','Cartwheel'],
      ['KeyV','frontHandspring','Front Handspring'], ['KeyB','backHandspring','Back Handspring'],
    ]) {
      await page.locator('#reset').click()
      await page.keyboard.down(key)
      await page.waitForFunction(({clip,label}) => {
        const stage = document.querySelector('#stage')
        return stage.dataset.avatar === 'debbie' && stage.dataset.avatarClip === clip &&
          document.querySelector('#motion').textContent === label
      },{clip,label})
      await page.keyboard.up(key)
      await page.waitForFunction(() => document.querySelector('#stage').dataset.avatarClip === 'Idle')
    }
    await page.locator('summary').filter({hasText:'Floor acrobatics'}).click()
    await page.locator('[data-move=cartwheel]').click()
    await page.waitForFunction(() => document.querySelector('#stage').dataset.avatarClip === 'cartwheel')
    await page.locator('#reset').click()
    await page.keyboard.down('KeyD')
    // Floor walls are inside 1.5 m; let Debbie reach the right rail before
    // applying the diagonal and jump. No model/collision state is scripted.
    await page.waitForTimeout(2400)
    await page.keyboard.down('KeyR')
    await page.keyboard.down('KeyS')
    await page.keyboard.down('Space')
    await page.waitForFunction(() => {
      const stage = document.querySelector('#stage')
      return stage.dataset.avatar === 'debbie' && stage.dataset.avatarClip?.startsWith('wallRun') &&
        document.querySelector('#motion').textContent === 'Wall run'
    })
    await page.keyboard.up('Space')
    await page.keyboard.up('KeyD')
    await page.keyboard.up('KeyS')
    await page.keyboard.up('KeyR')
    await page.waitForFunction(() => !document.querySelector('#stage').dataset.avatarClip?.startsWith('wallRun'))


    await page.keyboard.up('Space')
    await page.keyboard.up('KeyC')
    await page.locator('summary', { hasText: 'Debbie character preview' }).click()
    await page.locator('#debbie-remove').click()
    assert.equal(await stage.getAttribute('data-avatar'), 'stand-in')
    await page.locator('#debbie-bundled').click()
    await page.waitForFunction(() => document.querySelector('#stage').dataset.avatar === 'debbie')
    const offline = await browser.newPage()
    await offline.route('**/assets/debbie-78411ad3.glb', route => route.fulfill({ status: 503 }))
    await offline.goto(new URL('/plumber.html', origin).href)
    await offline.waitForFunction(() => document.querySelector('#debbie-status').textContent.includes('unavailable'))
    assert.equal(await offline.locator('#stage').getAttribute('data-avatar'), 'stand-in')
    await offline.keyboard.down('KeyW')
    await offline.waitForFunction(() => document.querySelector('#motion').textContent === 'Run')
    await offline.keyboard.up('KeyW')
    await offline.close()
  }
  if (process.env.PLUMBER_DEBBIE_TEST_GLB) {
    const section = page.locator('details').filter({ has: page.locator('#debbie-file') })
    if (await section.getAttribute('open') === null) await section.locator('summary').click()
    const picker = page.locator('#debbie-file')
    const stage = page.locator('#stage')
    const status = page.locator('#debbie-status')
    if (await page.locator('#debbie-remove').isEnabled()) await page.locator('#debbie-remove').click()
    await picker.setInputFiles({ name: 'not-debbie.glb', mimeType: 'model/gltf-binary', buffer: Buffer.alloc(7_220_084) })
    await page.waitForFunction(() => document.querySelector('#debbie-status').textContent.includes('Use the original'))
    assert.equal(await stage.getAttribute('data-avatar'), 'stand-in')
    const requests = []
    const log = request => requests.push({ url: request.url(), method: request.method() })
    page.on('request', log)
    await picker.setInputFiles(process.env.PLUMBER_DEBBIE_TEST_GLB)
    await page.waitForFunction(() => document.querySelector('#stage').dataset.avatarClip === 'Idle')
    assert.match(await status.textContent(), /Practice stations use poses on her rig/)
    // Cold Babylon material helpers may load same-origin JS chunks and decode
    // embedded textures through a page-local blob; neither sends GLB bytes.
    assert.deepEqual(requests.filter(({ url, method }) =>
      method !== 'GET' || !(url.startsWith('blob:' + origin.origin + '/')
        || (new URL(url).origin === origin.origin && new URL(url).pathname.startsWith('/assets/')
          && new URL(url).pathname.endsWith('.js')))), [])
    page.off('request', log)
    if (process.env.PLUMBER_DEBBIE_TEST_SCREENSHOT) {
      await page.screenshot({ path: process.env.PLUMBER_DEBBIE_TEST_SCREENSHOT })
    }
    await page.keyboard.down('KeyW')
    await page.waitForFunction(() => document.querySelector('#stage').dataset.avatarClip === 'Run')
    await page.keyboard.down('Space')
    await page.waitForFunction(() => document.querySelector('#stage').dataset.avatarClip === 'RunningJump')
    await page.keyboard.up('Space')
    await page.keyboard.up('KeyW')
    await page.locator('#rope').click()
    await page.waitForFunction(() => {
      const { avatar, avatarClip } = document.querySelector('#stage').dataset
      return avatar === 'debbie' && avatarClip === 'ropeIdle'
    })
    await page.locator('#free').click()
    await page.waitForFunction(() => document.querySelector('#stage').dataset.avatarClip === 'Idle')
    await page.locator('#debbie-remove').click()
    assert.equal(await stage.getAttribute('data-avatar'), 'stand-in')
    assert.equal(await stage.getAttribute('data-avatar-clip'), null)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  assert.deepEqual(errors, [])
  console.log('Plumber studio: desktop controls, clip preview, reset and mobile width passed.')
} finally {
  await browser.close()
}
