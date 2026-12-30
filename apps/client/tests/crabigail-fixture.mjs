import { build, preview } from 'vite'
import { chromium } from 'playwright'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

if (!process.argv[2]) throw new Error('Pass the reviewed private Crabigail GLB path')
const bytes = await readFile(process.argv[2])
const outDir = await mkdtemp(join(tmpdir(), 'crabigail-check-'))
await build({ build: { outDir }, plugins: [{
  name: 'crabigail-test-seam', enforce: 'pre',
  transform(source, id) {
    if (id.replaceAll('\\', '/').endsWith('/src/main.ts'))
      return source.replace('  floors.push(sunset.floor)', '  Object.assign(window, { $crabigailTest: { sunset, scene, camera } })\n  floors.push(sunset.floor)')
  },
}] })
const server = await preview({ build: { outDir }, preview: { port: 5197, strictPort: true, host: '127.0.0.1' } })
let browser
try {
  browser = await chromium.launch({ channel: 'chrome', args: ['--disable-background-networking', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1200, height: 760 } })
  const base = 'http://127.0.0.1:5197'
  const asset = base + '/media/libraries/private-test/items/reviewed-crab/content'
  let mode = 'reject', ranges = []
  await page.route('**/*', async route => {
    const req = route.request()
    if (req.url() === asset) {
      const [, start, end] = /^bytes=(\d+)-(\d+)$/.exec(req.headers().range)
      assert.equal(req.headers().authorization, 'Bearer local-fixture-only')
      ranges.push([Number(start), Number(end)])
      if (mode === 'reject') return route.fulfill({ status: 403 })
      const part = Buffer.from(bytes.subarray(Number(start), Number(end) + 1))
      if (mode === 'corrupt') part[0] ^= 1
      return route.fulfill({ status: 206, contentType: 'model/gltf-binary', body: part })
    }
    return req.url().startsWith(base + '/') ? route.continue() : route.abort()
  })
  page.on('pageerror', e => console.error('Page error:', e.message)); page.on('console', m => { if (m.type() === 'error') console.error(m.text()) });
  await page.goto(base + '/?start=sunset')
  await page.waitForFunction(() => window.$crabigailTest &&
    document.querySelector('canvas')?.dataset.sunsetInside === 'true', null, { timeout: 90000 }).catch(async error => { console.error(await page.evaluate(() => [!!window.$crabigailTest, document.querySelector('canvas')?.dataset.sunsetInside, document.body.innerText.slice(0, 400)])); throw error })
  await page.evaluate(() => {
    const { sunset } = window.$crabigailTest
    for (let n = 0; n < 300 && !sunset.built; n++) sunset.prepare()
    if (!sunset.built) throw Error('Nuclear Sunset did not finish building')
  })
  const select = () => page.evaluate(async length => window.$crabigailTest.sunset.selectPrivateCrabigail({
    access: { origin: location.origin, bearer: 'local-fixture-only' },
    item: { library: 'private-test', item: 'reviewed-crab', name: 'reviewed.glb', bytes: length },
  }), bytes.length)
  assert.equal(await select(), false)
  mode = 'corrupt'
  assert.equal(await select(), false)
  mode = 'ok'
  assert.equal(await select(), true)
  assert.deepEqual(ranges.slice(-2), [[0, 4194303], [4194304, bytes.length - 1]])
  const result = await page.evaluate(async () => {
    const { sunset, scene, camera } = window.$crabigailTest
    const old = scene.getMeshByName('sunset-crabigail')
    const mount = scene.getTransformNodeByName('sunset-crabigail-rig')
    const claw = mount.getChildTransformNodes().find(n => n.name === 'ArmUpper.L') ||
      mount.getChildTransformNodes().find(n => n.name.startsWith('Arm') && n.rotationQuaternion)
    const start = camera.position.asArray()
    const sample = (music, before, figure, turn, reduced) => {
      sunset.heard.now.music = music
      Object.assign(sunset.heard.now.dance, { beats: 1.7, sure: .9, lively: .9, before, figure, turn })
      sunset.reduced = reduced
      sunset.dance(1 / 60, [0, 0, 0], null)
      return claw.rotationQuaternion.asArray()
    }
    const quiet = sample(0, 0, 0, 1, false), beat = sample(.8, 0, 0, 1, false)
    const phrase = sample(.8, 0, 1, .5, false), reduced = sample(.8, 0, 1, .5, true)
    const distance = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]))
    const rendered = mount.getChildMeshes().find(m => m.getTotalIndices() === 7814 * 3 && m.isEnabled() && !m.isPickable)
    const visible = !!rendered && !old.isEnabled()
    sunset.dance(1 / 60, [0, 0, 0], { id: 'crabigail', left: 1, right: 0, lean: 0, bob: 0, yaw: 0 })
    const pilotFallback = old.isEnabled() && !mount.isEnabled()
    sample(.8, 0, 0, 1, false)
    const resumed = mount.isEnabled() && !old.isEnabled()
    await sunset.selectPrivateCrabigail(null)
    return { visible, pilotFallback, resumed, revoked: old.isEnabled() && mount.isDisposed(),
      cameraStill: distance(start, camera.position.asArray()) === 0, beat: distance(quiet, beat),
      phrase: distance(beat, phrase), low: distance(quiet, reduced), full: distance(quiet, phrase) }
  })
  console.log(JSON.stringify(result))
  assert.ok(result.visible && result.pilotFallback && result.resumed && result.revoked && result.cameraStill)
  assert.ok(result.beat > .04 && result.phrase > .005 && result.low < result.full * .6)
} finally { await browser?.close(); await new Promise((resolve, reject) => server.httpServer.close(error => error ? reject(error) : resolve())) }
