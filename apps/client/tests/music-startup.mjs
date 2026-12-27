// Real Chromium, real media element, synthetic tone only. No library or account.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const vite = await createServer({ root, server: { host: '127.0.0.1', port: 0 } })
let browser
try {
  await vite.listen()
  const address = vite.httpServer.address()
  const origin = 'http://127.0.0.1:' + address.port
  browser = await chromium.launch({ executablePath: process.env.HOLODECK_TEST_CHROME || undefined })
  const page = await browser.newPage()
  await page.route(origin + '/music-startup-fixture', route => route.fulfill({
    contentType: 'text/html',
    body: '<button id="shuffle">Shuffle</button><button id="play">Play</button><button id="follow">Follow</button><output></output><audio></audio><audio></audio>',
  }))
  await page.goto(origin + '/music-startup-fixture')
  await page.evaluate(async () => {
    const { MusicPlayer } = await import('/src/musicPlayer.ts')
    const audio = [...document.querySelectorAll('audio')]
    const header = new ArrayBuffer(44), wav = new DataView(header)
    const write = (at, word) => [...word].forEach((c, i) => wav.setUint8(at + i, c.charCodeAt(0)))
    const samples = new Int16Array(16000)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.sin(i * Math.PI * 2 * 440 / 8000) * 3000
    write(0, 'RIFF'); wav.setUint32(4, 36 + samples.byteLength, true); write(8, 'WAVE')
    write(12, 'fmt '); wav.setUint32(16, 16, true); wav.setUint16(20, 1, true); wav.setUint16(22, 1, true)
    wav.setUint32(24, 8000, true); wav.setUint32(28, 16000, true); wav.setUint16(32, 2, true)
    wav.setUint16(34, 16, true); write(36, 'data'); wav.setUint32(40, samples.byteLength, true)
    const url = URL.createObjectURL(new Blob([header, samples], { type: 'audio/wav' }))
    const player = new MusicPlayer({ elements: audio, startTimeoutMs: 200, gate: { known: true, allows: () => true, isMature: () => false },
      grant: () => ({ open: async () => ({ url, mime: 'audio/wav', expiresAt: Date.now() + 300_000, fallbackAvailable: false }),
        renew: async () => Date.now() + 300_000, close: async () => {} }) })
    player.connect('https://test.invalid', 'fixture')
    player.welcome(1)
    player.keepGoing = false // Test the chosen track, not station prefetch.
    player.subscribe(() => {
      const view = player.view()
      document.querySelector('output').textContent = player.message
      document.body.dataset.playback = view.loading ? 'loading' : view.running ? 'playing' : view.track ? 'ready' : 'empty'
    })
    const realPlay = audio[0].play.bind(audio[0])
    let picks = 0, first = true
    audio[0].play = () => {
      if (first) { first = false; return new Promise(() => {}) }
      return realPlay()
    }
    document.querySelector('#shuffle').addEventListener('click', () => {
      void player.tune({ name: 'Fixture', pick: async () => {
        document.body.dataset.picks = String(++picks)
        return { library: 'tones', id: '1'.repeat(64), title: 'Test tone' }
      } })
    })
    document.querySelector('#play').addEventListener('click', () => { void player.play() })
    document.querySelector('#follow').addEventListener('click', () => {
      const base = { by: 'Host', next: null, playing: true, position: () => 0 }
      player.follow({ ...base, track: null })
      first = true
      player.follow({ ...base, track: { library: 'tones', id: '2'.repeat(64), title: 'Second tone' } })
    })
  })
  await page.locator('#shuffle').click()
  await page.waitForFunction(() => document.body.dataset.playback === 'ready')
  assert.equal(await page.locator('body').getAttribute('data-picks'), '1')
  await page.locator('#play').click()
  await page.waitForFunction(() => document.querySelector('audio').currentTime > 0.1)
  assert.equal(await page.locator('body').getAttribute('data-picks'), '1')
  console.log('The first Shuffle stalls; Play starts the same selection on a real browser media clock.')
  await page.locator('#follow').click()
  await page.waitForFunction(() => document.body.dataset.playback === 'playing' && document.querySelector('audio').currentTime > 0.1)
  assert.equal(await page.locator('body').getAttribute('data-picks'), '1')
  console.log('Room playback recovers a stalled authorized track without another click.')
} finally {
  await browser?.close()
  await vite.close()
}
