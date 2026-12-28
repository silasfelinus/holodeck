import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { chromium } from 'playwright'

const client = fileURLToPath(new URL('..', import.meta.url))
const repo = fileURLToPath(new URL('../../..', import.meta.url))
const pageCode = `<main id="effects"></main><button id="audio">Start signal</button><script type="module">
  import { EffectProfiles } from '/src/effectProfiles.ts'
  import { EffectsTablet } from '/src/effectsTablet.ts'
  import { createStudioPanel } from '/src/studioPanel.ts'
  import { ResonanceEngine, SILENCE } from '/@fs/${repo.replaceAll(String.fromCharCode(92), '/')}packages/resonance/engine.ts'
  let admin = false, heard = SILENCE
  const profiles = new EffectProfiles(undefined), tablet = new EffectsTablet(profiles, {})
  tablet.studioAllowed = () => admin; tablet.studioSignals = () => heard
  const noAudio = document.getElementById('audio')
  noAudio.onclick = async () => {
    const context = new AudioContext(), analyzer = context.createAnalyser(), oscillator = context.createOscillator()
    const silent = context.createGain(); silent.gain.value = 0; analyzer.fftSize = 2048
    oscillator.frequency.value = 220
    oscillator.connect(analyzer).connect(silent).connect(context.destination)
    await context.resume(); oscillator.start()
    const spectrum = new Uint8Array(analyzer.frequencyBinCount), engine = new ResonanceEngine()
    setInterval(() => {
      analyzer.getByteFrequencyData(spectrum)
      heard = engine.update({ quick: spectrum, nowMs: performance.now(), position: context.currentTime, sampleRate: context.sampleRate })
    }, 30)
  }
  createStudioPanel(document.getElementById('effects'), profiles, tablet.studioSignals, tablet.studioAllowed)
  window.fixture = { admin: v => { admin = v }, profiles, tablet }
</script>`;

const server = await createServer({ root: client, server: { host: '127.0.0.1', port: 0, fs: { allow: [repo, client] } }, plugins: [{
  name: 'studio-browser-fixture',
  configureServer(s) { s.middlewares.use('/test-studio', (_req, res) => { res.setHeader('Content-Type', 'text/html'); res.end(pageCode) }) },
}] })
let browser
try {
  await server.listen()
  const { port } = server.httpServer.address()
  browser = await chromium.launch({ headless: true, ...(process.env.CHROME_EXE ? { executablePath: process.env.CHROME_EXE } : {}) })
  const page = await browser.newPage({ viewport: {width: 390, height: 844} })
  page.on('response', res => { if(res.status() >= 400 && !res.url().endsWith('favicon.ico')) console.error(res.status(), res.url()) })
  page.on('pageerror', console.error)
  await page.goto('http://127.0.0.1:' + port + '/test-studio?studio=1')
  await page.waitForFunction(() => !!window.fixture)
  const bench = page.locator('#effects details')
  assert.equal(await bench.isVisible(), false)
  assert.equal(await page.evaluate(() => window.fixture.tablet.activate('go|effects-studio')), 'stay')
  await page.evaluate(() => window.fixture.admin(true))
  await bench.locator('summary').waitFor()
  await page.getByText('Start music to see live signals').waitFor()
  await page.getByText('Start signal').click()
  await page.waitForFunction(() => /energy (?!0%)\d+%/.test(document.querySelector('#effects details p').textContent))
  await page.getByLabel('Effect', { exact: true }).selectOption('glowing-trim')
  await page.getByLabel('Signal', { exact: true }).selectOption('intensity')
  assert.deepEqual(await page.evaluate(() => window.fixture.profiles.settings().studio), { version:1, target:'glowing-trim', signal:'intensity', gain:1, smoothMs:600 })
  assert(await page.evaluate(() => window.fixture.tablet.view('effects-studio').texts.some(t => t.text === 'Listening to this track')))
  const limit = page.getByLabel('Maximum swing', { exact: true })
  await limit.evaluate(input => { input.value = '0.25'; input.dispatchEvent(new Event('input', { bubbles: true })) })
  await page.getByLabel('Effect', { exact: true }).selectOption('dream-cloud-sea')
  assert.equal(await page.evaluate(() => window.fixture.profiles.settings().studio.others[0].limit), 0.25)
  await page.getByRole('button', {name:'Use original binding'}).click()
  assert.equal(await page.evaluate(() => window.fixture.profiles.settings().studio.target), 'glowing-trim')
  assert.equal(await limit.inputValue(), '0.25')
  await page.getByRole('button', {name:'Use original binding'}).click()
  assert.equal(await page.evaluate(() => window.fixture.profiles.settings().studio), null)
  await page.getByRole('button', {name:'Create effect'}).click()
  await page.getByLabel('Figure', { exact: true }).selectOption('heart')
  await page.getByLabel('Motion', { exact: true }).selectOption('orbit')
  await page.getByRole('button', {name:'Add layer'}).click()
  await page.getByLabel('Particle', { exact: true }).selectOption('pixel')
  assert.equal(await page.evaluate(() => window.fixture.profiles.settings().recipe.layers.length), 2)
  await page.getByRole('button', {name:'Export share text'}).click()
  const share = await page.getByLabel('Recipe share text').inputValue()
  assert.equal(JSON.parse(share).layers[0].figure, 'heart')
  await page.getByRole('button', {name:'Clear effect'}).click()
  assert.equal(await page.evaluate(() => window.fixture.profiles.settings().recipe), null)
  await page.getByRole('button', {name:'Import share text'}).click()
  assert.equal(await page.evaluate(() => window.fixture.profiles.settings().recipe.layers[1].particle), 'pixel')
  assert(await page.evaluate(() => window.fixture.tablet.view('effects-compose').buttons.some(b => b.id === 'compose|motion')))
  await page.evaluate(() => window.fixture.admin(false))
  await bench.waitFor({state:'hidden'})
  console.log('Studio browser workbench: role visibility, actual analyzer, binding edit, reset and tablet view passed')
} finally {
  await browser?.close()
  await server.close()
}

