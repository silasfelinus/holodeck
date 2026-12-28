import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const root = fileURLToPath(new URL('../', import.meta.url))
const vite = await createServer({ root, configFile: false, server: { host: '127.0.0.1', port: 0 } })
const site = 'https://room.fixture.test', id = 'a'.repeat(64), token = 'fixture'
const grant = '/media/playback/' + 'd'.repeat(32)
const movie = (seconds, size, audio) => {
  const out = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=' + size + ':rate=24',
    ...(audio ? ['-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000', '-c:a', 'aac'] : ['-an']),
    '-t', String(seconds), '-c:v', 'libx264', '-preset', 'ultrafast', '-threads', '1',
    '-movflags', 'frag_keyframe+empty_moov', '-f', 'mp4', 'pipe:1'], { maxBuffer: 12 * 1024 * 1024 })
  assert.equal(out.status, 0, out.stderr?.toString())
  return out.stdout
}
const original = movie(24, '160x90', true), sbs = movie(2, '1280x360', false)
let browser
try {
  await vite.listen()
  const origin = 'http://127.0.0.1:' + vite.httpServer.address().port
  browser = await chromium.launch({ ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}), args: ['--autoplay-policy=no-user-gesture-required'] })
  const page = await browser.newPage()
  page.setDefaultTimeout(10_000)
  let outcome = 'ready', requests = [], finish
  await page.route(origin + '/fixture', async route => {
    const html = (await readFile(root + '/index.html', 'utf8')).replace('<script type="module" src="/src/startup.ts"></script>', '')
    await route.fulfill({ contentType: 'text/html', body: html })
  })
  await page.route(site + '/**', async route => {
    const url = new URL(route.request().url())
    const headers = { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true',
      'access-control-allow-headers': 'authorization', 'access-control-allow-methods': 'OPTIONS,GET,POST' }
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    if (url.pathname === '/media/libraries') return route.fulfill({ headers, json: { actorId: 1, libraries: [{ id: 'movies', label: 'Movies', kinds: ['video'], mature: false }] } })
    if (url.pathname.endsWith('/' + id + '/playback'))
      return route.fulfill({ headers, json: { path: grant, mime: 'video/mp4', expiresAt: Date.now() + 240_000, depthMovieAvailable: true } })
    if (url.pathname === grant) {
      const range = /^bytes=(\d+)-(\d*)$/.exec(route.request().headers().range ?? '')
      if (range) {
        const start = Number(range[1]), end = Math.min(original.length - 1, Number(range[2] || original.length - 1))
        if (start > end) return route.fulfill({ headers, status: 416 })
        return route.fulfill({ status: 206, contentType: 'video/mp4', body: original.subarray(start, end + 1),
          headers: { ...headers, 'accept-ranges': 'bytes', 'content-range': 'bytes ' + start + '-' + end + '/' + original.length,
            'content-length': String(end - start + 1) } })
      }
      return route.fulfill({ headers: { ...headers, 'accept-ranges': 'bytes', 'content-length': String(original.length) }, contentType: 'video/mp4', body: original })
    }
    if (url.pathname === grant + '/depth-movie') {
      assert.equal(route.request().method(), 'POST'); assert.equal(route.request().headers().authorization, 'Bearer ' + token)
      requests.push(Number(url.searchParams.get('t')))
      // A slow first response teaches the player a lead longer than one clip.
      if (requests.length === 1) await new Promise(resolve => setTimeout(resolve, 1975))
      if (outcome === 'busy') return route.fulfill({ headers, status: 503 })
      if (outcome === 'late') await new Promise(resolve => { finish = resolve })
      return route.fulfill({ headers: { ...headers, 'content-length': String(sbs.length) }, contentType: 'video/mp4', body: sbs }).catch(() => {})
    }
    return route.fulfill({ headers, json: { items: [], folders: [], next: null } })
  })
  await page.goto(origin + '/fixture')
  await page.evaluate(async ({ site, token }) => {
    const { SharedMediaPanel } = await import('/src/sharedMediaPanel.ts')
    const { MatureMedia } = await import('/src/matureMedia.ts')
    const { MediaBrowser } = await import('/src/mediaBrowser.ts')
    const { MusicPlayer } = await import('/src/musicPlayer.ts')
    const maturity = new MatureMedia()
    const panel = new SharedMediaPanel(() => false, maturity)
    const player = new MusicPlayer({ elements: [new Audio(), new Audio()], gate: maturity, grant: () => { throw Error('Unused music fixture') } })
    const media = new MediaBrowser(panel, maturity, player)
    panel.configure(site, token)
    panel.receive({ type: 'media-self', peerId: 'fixture', canHost: true })
    media.setAvailable(true)
    for (let node = document.querySelector('#media-browser-live-depth').parentElement; node; node = node.parentElement) node.hidden = false
    const strip = document.querySelector('#strip')
    document.body.append(strip)
    Object.assign(strip.style, {position:'fixed', inset:'0 0 auto 0', zIndex:'99999'})
    document.querySelector('.work').style.pointerEvents = 'none'
    window.fixture = { panel, maturity, media, original: document.querySelector('#shared-media-video') }
    setInterval(() => { panel.cinemaFrame(); media.renderNow() }, 25)
  }, { site, token })
  await page.waitForFunction(() => fixture.maturity.allows('movies'))
  assert.equal(await page.evaluate(id => fixture.panel.openFromBrowser('movies', 'video', id), id), true)
  const button = page.locator('#media-browser-live-depth')
  await button.waitFor()
  await page.waitForFunction(() => fixture.original.readyState >= 3)
  assert.equal(requests.length, 0, 'off by default')
  await page.evaluate(() => fixture.original.play())
  await button.click()
  await page.waitForFunction(() => fixture.panel.cinemaFrame()?.stereo?.layout === 'sbs')
  for (let n = 0; requests.length < 3 && n < 100; n++) await new Promise(resolve => setTimeout(resolve, 25))
  assert.ok(requests.length >= 3, 'consecutive windows were prefetched')
  for (let i = 1; i <= 2; i++) {
    assert.ok(Math.abs(requests[i] - requests[i - 1] - 2) <= 0.005,
      'cold latency must not skip ahead of buffered stereo: ' + requests.slice(0, 3))
  }
  assert.equal(await page.evaluate(() => {
    const frame = fixture.panel.cinemaFrame()
    return frame?.source !== fixture.original && frame?.source.muted && !fixture.original.paused &&
      fixture.original.src.startsWith('https://room.fixture.test/')
  }), true, 'silent SBS decode while original continues')
  await button.click()
  await page.waitForFunction(() => fixture.panel.cinemaFrame()?.source === fixture.original)
  outcome = 'busy'
  await button.click()
  await page.waitForFunction(() => fixture.panel.depthView().note.includes('busy') && fixture.panel.cinemaFrame()?.source === fixture.original)
  await button.click()
  outcome = 'late'
  await button.click()
  for (let n = 0; !finish && n < 100; n++) await new Promise(resolve => setTimeout(resolve, 25))
  assert.ok(finish, 'late request reached service')
  await page.evaluate(async () => { fixture.original.pause(); fixture.original.currentTime = 10 })
  finish()
  await page.waitForFunction(() => Math.abs(fixture.original.currentTime - 10) < 0.1 && !fixture.panel.depthView().pending &&
    fixture.panel.cinemaFrame()?.source === fixture.original)
  const last = requests.at(-1)
  assert.ok(last < 10)
  outcome = 'ready'
  await page.evaluate(() => fixture.original.play())
  await page.waitForFunction(() => fixture.panel.cinemaFrame()?.stereo?.layout === 'sbs')
  assert.ok(requests.some(start => start >= 10))
  await page.evaluate(() => fixture.panel.disconnect())
  assert.equal(await page.evaluate(() => fixture.panel.cinemaFrame()), undefined)
  console.log('Guest-safe private movie Live 3D button: default off, silent SBS, 2D toggle/busy, late seek/pause discarded, resume and disconnect.')
} finally {
  await browser?.close()
  await vite.close()
}
