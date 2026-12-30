import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const root = fileURLToPath(new URL('../', import.meta.url))
const vite = await createServer({ root, configFile: false, server: { host: '127.0.0.1', port: 0 } })
const site = 'https://room.fixture.test'
const id = 'a'.repeat(64), next = 'b'.repeat(64), gifId = 'c'.repeat(64), blocked = 'f'.repeat(64), token = 'test-admin'
const first = '/media/playback/' + 'd'.repeat(32), second = '/media/playback/' + 'e'.repeat(32)
const seed = spawnSync('ffmpeg', ['-hide_banner','-loglevel','error','-f','lavfi','-i','testsrc2=size=80x40','-frames:v','1','-c:v','png','-threads','1','-f','image2pipe','pipe:1'])
assert.equal(seed.status, 0)
const png = seed.stdout
const gifPath = '/media/playback/' + 'f'.repeat(32)
const moving = spawnSync('ffmpeg', ['-hide_banner','-loglevel','error','-f','lavfi','-i','testsrc2=size=80x40:rate=4','-frames:v','4','-c:v','gif','-threads','1','-f','gif','pipe:1'])
assert.equal(moving.status, 0)
const gif = moving.stdout
let browser
try {
  await vite.listen()
  const origin = 'http://127.0.0.1:' + vite.httpServer.address().port
  browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {})
  const page = await browser.newPage()
  page.setDefaultTimeout(10000)
  let pauseDepth = false, slowDepth = false, busyDepth = false, requests = 0, finish
  await page.route(origin + '/live-depth-fixture', async route => {
    const html = (await readFile(root + '/index.html', 'utf8')).replace('<script type="module" src="/src/startup.ts"></script>', '')
    await route.fulfill({ contentType: 'text/html', body: html })
  })
  await page.route(site + '/**', async route => {
    const path = new URL(route.request().url()).pathname
    const headers = { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true',
      'access-control-allow-headers': 'authorization', 'access-control-allow-methods': 'OPTIONS,GET,POST' }
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    if (path === '/media/libraries') return route.fulfill({ headers, json: { actorId: 1, libraries: [{ id: 'photos', label: 'Photos', kinds: ['image'], mature: false }] } })
    if (path === '/media/libraries/photos/items/' + id + '/playback' || path === '/media/libraries/photos/items/' + next + '/playback') {
      const chosen = path.includes('/' + id + '/') ? first : second
      return route.fulfill({ headers, json: { path: chosen, mime: 'image/png', expiresAt: Date.now() + 240_000, depthPhotoAvailable: true } })
    }
    if (path === '/media/libraries/photos/items/' + gifId + '/playback')
      return route.fulfill({ headers, json: { path: gifPath, mime: 'image/gif', expiresAt: Date.now() + 240_000, previewAvailable: true } })
    if (path === '/media/libraries/photos/items/' + blocked + '/playback')
      return route.fulfill({ headers, status: 404, json: {} })
    if (path === gifPath) return route.fulfill({ headers, contentType: 'image/gif', body: gif })
    if (path === gifPath + '/preview') throw Error('Animated GIF must not request a still preview')
    if (path === first || path === second) return route.fulfill({ headers, contentType: 'image/png', body: png })
    if (path.endsWith('/revoke')) return route.fulfill({ headers, json: { revoked: true } })
    if (path === first + '/depth-photo' || path === second + '/depth-photo') {
      assert.equal(route.request().headers().authorization, 'Bearer ' + token)
      requests++
      if (busyDepth) return route.fulfill({ headers, status: 503, body: '' })
      if (slowDepth && path === first + '/depth-photo') await new Promise(resolve => setTimeout(resolve, 12_000))
      if (pauseDepth) await new Promise(resolve => { finish = resolve })
      return route.fulfill({ headers: { ...headers, 'content-length': String(png.length) }, contentType: 'image/png', body: png }).catch(() => {})
    }
    return route.fulfill({ headers, json: { items: [], folders: [], next: null } })
  })
  await page.goto(origin + '/live-depth-fixture')
  await page.evaluate(async ({ site, token }) => {
    const { SharedMediaPanel } = await import('/src/sharedMediaPanel.ts')
    const { MatureMedia } = await import('/src/matureMedia.ts')
    const { MediaBrowser } = await import('/src/mediaBrowser.ts')
    const { MusicPlayer } = await import('/src/musicPlayer.ts')
    const maturity = new MatureMedia()
    const panel = new SharedMediaPanel(() => false, maturity)
    const player = new MusicPlayer({ elements: [new Audio(), new Audio()], gate: maturity, grant: () => { throw Error('No audio in fixture') } })
    const media = new MediaBrowser(panel, maturity, player)
    panel.configure(site, token)
    panel.receive({ type: 'media-self', peerId: 'fixture', canHost: true })
    media.setAvailable(true)
    for (let node = document.querySelector('#media-browser-live-depth').parentElement; node; node = node.parentElement) node.hidden = false
    const strip = document.querySelector('#strip')
    document.body.append(strip)
    Object.assign(strip.style, {position:'fixed', inset:'0 0 auto 0', zIndex:'99999'})
    document.querySelector('.work').style.pointerEvents = 'none'
    window.__liveDepth = { panel, media, maturity }
  }, { site, token })
  const open = async () => {
    await page.waitForFunction(() => window.__liveDepth.maturity.allows('photos'))
    assert.equal(await page.evaluate(([id, next]) => window.__liveDepth.panel.openFromBrowser('photos', 'image', id, [id,next]), [id,next]), true)
    await page.waitForFunction(() => window.__liveDepth.panel.cinemaFrame()?.width > 0)
  }
  await open()
  const button = page.locator('#media-browser-live-depth')
  assert.equal(await button.textContent(), 'Play in 3D')
  assert.equal(await page.locator('button', { hasText: 'Convert to 3D' }).count(), 0)
  await button.click()
  await page.waitForFunction(() => window.__liveDepth.panel.cinemaFrame()?.stereo?.layout === 'sbs')
  assert.equal(await button.getAttribute('aria-pressed'), 'true')
  assert.equal(await page.evaluate(() => window.__liveDepth.panel.privateNow().running), true, '3D preserves slideshow autoplay')
  await button.click()
  await page.waitForFunction(() => !window.__liveDepth.panel.cinemaFrame()?.stereo)
  pauseDepth = true
  await button.click()
  await page.waitForFunction(() => window.__liveDepth.panel.depthView().pending)
  for (let retries = 0; !finish && retries < 100; retries++) await new Promise(resolve => setTimeout(resolve, 25))
  assert.ok(finish, 'pending request reached the room service')
  pauseDepth = false
  await page.setViewportSize({ width: 390, height: 844 })
  await page.evaluate(() => window.__liveDepth.media.tabletActivate('lib-next'))
  await page.waitForFunction(next => window.__liveDepth.panel.privateNow()?.item === next &&
    window.__liveDepth.panel.cinemaFrame()?.stereo?.layout === 'sbs', next)
  finish?.()
  assert.equal(requests, 3)
  await page.waitForFunction(() => document.querySelector('#media-browser-live-depth')?.textContent === 'Back to 2D')
  await button.click()
  await page.waitForFunction(() => !window.__liveDepth.panel.cinemaFrame()?.stereo)
  await open()
  assert.equal(await button.textContent(), 'Play in 3D', 'opening another item starts flat')
  slowDepth = true
  assert.equal(await page.evaluate(([id, gifId, next, blocked]) =>
    window.__liveDepth.panel.openFromBrowser('photos', 'image', id, [id, gifId, next, blocked]),
  [id, gifId, next, blocked]), true)
  await page.waitForFunction(() => window.__liveDepth.panel.cinemaFrame()?.width > 0)
  await button.click()
  await page.waitForFunction(() => window.__liveDepth.panel.cinemaFrame()?.stereo?.layout === 'sbs', undefined, { timeout: 18_000 })
  assert.equal(await page.evaluate(() => window.__liveDepth.panel.privateNow()?.item), id, 'cold stereo result arrived before the slide advanced')
  await page.evaluate(() => window.__liveDepth.media.tabletActivate('lib-next'))
  await page.waitForFunction(() => window.__liveDepth.panel.cinemaFrame()?.bitmap)
  await page.evaluate(() => { window.fixtureGifFrame = window.__liveDepth.panel.cinemaFrame().bitmap })
  await page.waitForFunction(() => window.__liveDepth.panel.cinemaFrame()?.bitmap !== window.fixtureGifFrame)
  assert.equal(await page.evaluate(() => window.__liveDepth.panel.cinemaFrame()?.stereo), undefined, 'GIF stays in moving 2D')
  await page.evaluate(async () => {
    const { Theatre } = await import('/src/theatre.ts')
    const babylon = performance.getEntriesByType('resource').find(entry => entry.name.includes('/deps/@babylonjs_core.js'))
    window.fixtureBabylon = babylon.name
    const { NullEngine, Scene } = await import(babylon.name)
    const engine = new NullEngine(), scene = new Scene(engine)
    const screen = new Theatre(scene, document.createElement('canvas'), {})
    const panel = window.__liveDepth.panel
    const original = panel.cinemaFrame()
    screen.still_(original, null, true)
    if (screen.slateBitmap !== original.bitmap) throw Error('Theatre did not consume the original decoded frame.')
    window.fixtureTheatre = { screen, engine, scene, original }
  })
  await page.waitForFunction(() => {
    const { screen, original } = window.fixtureTheatre
    const frame = window.__liveDepth.panel.cinemaFrame()
    if (!frame?.bitmap || frame.bitmap === original.bitmap) return false
    screen.still_(frame, null, true)
    return screen.slateBitmap === frame.bitmap
  })
  await page.evaluate(() => {
    const { screen, engine, scene } = window.fixtureTheatre
    screen.dispose(); scene.dispose(); engine.dispose()
  })
  await page.evaluate(() => window.__liveDepth.media.tabletActivate('lib-next'))
  await page.waitForFunction(next => window.__liveDepth.panel.privateNow()?.item === next &&
    window.__liveDepth.panel.cinemaFrame()?.stereo?.layout === 'sbs', next)
  await page.evaluate(() => window.__liveDepth.media.tabletActivate('lib-next'))
  await page.waitForFunction(next => window.__liveDepth.panel.privateNow()?.item === next &&
    !window.__liveDepth.panel.privateNow()?.running, next)
  assert.ok(await page.evaluate(() => window.__liveDepth.panel.cinemaFrame()), 'denied slide does not close the previous photo')
  // Starting 3D just before auto-advance must keep the same flat picture, even
  // after the old timer's maximum. Use the real browser controls and route.
  slowDepth = false
  await page.clock.install()
  await open()
  await page.clock.runFor(9_000)
  finish = undefined; pauseDepth = true
  await button.click()
  for (let retries = 0; !finish && retries < 100; retries++) await new Promise(resolve => setTimeout(resolve, 25))
  assert.ok(finish, 'late request reached the room service')
  assert.equal(await button.textContent(), 'Cancel 3D')
  await page.evaluate(() => {
    const panel = window.__liveDepth.panel
    window.flatBeforeDepth = panel.cinemaFrame()?.source
    if (!window.flatBeforeDepth) throw Error('flat frame missing at request start')
  })
  await page.clock.runFor(20_000)
  assert.deepEqual(await page.evaluate(() => {
    const { panel } = window.__liveDepth
    return { item: panel.privateNow()?.item, flat: panel.cinemaFrame()?.source === window.flatBeforeDepth,
      stereo: Boolean(panel.cinemaFrame()?.stereo), pending: panel.depthView().pending }
  }), { item: id, flat: true, stereo: false, pending: true })
  assert.equal(await button.getAttribute('aria-pressed'), 'false', 'still in flat mode while waiting')
  pauseDepth = false; finish()
  await page.waitForFunction(() => window.__liveDepth.panel.cinemaFrame()?.stereo?.layout === 'sbs')
  await page.clock.runFor(9_000)
  assert.equal(await page.evaluate(() => window.__liveDepth.panel.privateNow()?.item), id, 'ready 3D gets a fresh viewing interval')
  await button.click()
  busyDepth = true
  await button.click()
  await page.waitForFunction(() => window.__liveDepth.panel.depthView().note.includes('busy'))
  assert.equal(await button.textContent(), 'Play in 3D', 'busy failure returns to retryable 2D')
  assert.equal(await page.evaluate(() => window.__liveDepth.panel.cinemaFrame()?.source === window.flatBeforeDepth), true)
  busyDepth = false
  await button.click()
  await page.waitForFunction(() => window.__liveDepth.panel.cinemaFrame()?.stereo?.layout === 'sbs')
  assert.equal(await page.evaluate(() => window.__liveDepth.panel.privateNow()?.item), id)

  await page.evaluate(async () => {
    const { attachXRHelp } = await import('/src/xrHelpPanel.ts')
    const { NullEngine, Scene, Observable, FreeCamera, Vector3, WebXRState } = await import(window.fixtureBabylon)
    const engine = new NullEngine(), scene = new Scene(engine)
    const camera = new FreeCamera('head', new Vector3(0, 1.6, 0), scene)
    const states = new Observable(), frames = new Observable()
    const experience = { input: { controllers: [] }, baseExperience: { camera, state: WebXRState.IN_XR,
      onStateChangedObservable: states, sessionManager: { onXRFrameObservable: frames } } }
    const canvas = document.createElement('canvas'), panel = window.__liveDepth.panel
    let clicked = false, requested = 0
    attachXRHelp(scene, experience, canvas, () => clicked, () => ({ stale: false, build: '', room: null }),
      { here: () => true, near: () => false, call: () => { requested++ }, hide: () => {}, stay: () => {} },
      () => panel.presentingDepthPhoto)
    states.notifyObservers(WebXRState.IN_XR)
    window.depthHelp = { shown: () => canvas.dataset.xrHelp === 'shown',
      request: () => { clicked = true; frames.notifyObservers(); clicked = false; return requested },
      dispose: () => { scene.dispose(); engine.dispose() } }
  })
  await page.clock.runFor(800)
  assert.equal(await page.evaluate(() => window.depthHelp.shown()), false, 'photo depth prevents the unsolicited headset tutorial')
  assert.equal(await page.evaluate(() => window.depthHelp.request()), 1, 'explicit gallery help is still available')
  await page.evaluate(() => window.depthHelp.dispose())
  console.log('Private 2D stayed visible past the former slide deadline, swapped in place, and retried after Busy. Headset help stayed request-only during photo depth.')

} finally {
  await browser?.close()
  await vite.close()
}
