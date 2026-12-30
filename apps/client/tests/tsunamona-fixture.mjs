import { createServer } from 'vite'
import { chromium } from 'playwright'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

if (!process.argv[2]) throw new Error('Pass the private, locally authored Tsunamona GLB path')
const file = await readFile(process.argv[2])
assert.ok(file.byteLength <= 1024 * 1024)
const binary = Array.from(file)
const server = await createServer({ cacheDir: await mkdtemp(join(tmpdir(), 'tsunamona-vite-')), server: { port: 5188, strictPort: true, host: '127.0.0.1' }, plugins: [{
  name: 'private-test-seam', enforce: 'pre',
  transform(source, id) {
    if (id.replaceAll('\\','/').endsWith('/src/main.ts')) {
      return source.replace('  floors.push(sunset.floor)', '  Object.assign(window, { $tsunamonaTest: { sunset, scene, camera } })\n  floors.push(sunset.floor)')
    }
  },
}] })
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', args: ['--disable-background-networking', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 760 } })
  await page.route('**/*', route => route.request().url().startsWith('http://127.0.0.1:5188/') ? route.continue() : route.abort())
  page.on('pageerror', error => console.error(error.message))
  await page.goto('http://127.0.0.1:5188/?start=sunset')
  await page.waitForFunction(() => window.$tsunamonaTest &&
    document.querySelector('canvas')?.dataset.sunsetInside === 'true', null, { timeout: 90000 })
  // Warm up the real lazily built beach, without relying on software WebGL frame rate.
  await page.evaluate(() => {
    const { sunset } = window.$tsunamonaTest
    for (let i = 0; i < 300 && !sunset.built; i++) sunset.prepare()
    if (!sunset.built) throw new Error('Nuclear Sunset did not finish building')
  })
  const result = await page.evaluate(async bytes => {
    const { sunset, scene, camera } = window.$tsunamonaTest
    const old = scene.getMeshByName('sunset-tsunamona')
    const fallback = old.isEnabled()
    const grant = { access: { origin: location.origin, bearer: 'fixture-only-token' },
      item: { library: 'private-test', item: 'fake-asset-id', name: 'tsunamona.glb', bytes: bytes.length } }
    let correctGrant = false
    const transport = (url, options, status, corrupt = false) => {
      correctGrant = url === location.origin + '/media/libraries/private-test/items/fake-asset-id/content' &&
        options.headers.Authorization === 'Bearer fixture-only-token' &&
        options.headers.Range === 'bytes=0-' + (bytes.length - 1) &&
        options.cache === 'no-store' && options.redirect === 'error'
      if (status !== 206) return new Response(null,{status})
      const body = Uint8Array.from(bytes)
      if (corrupt) body[body.length - 1] ^= 1
      return new Response(body, { status, headers: { 'Content-Type':'model/gltf-binary' } })
    }
    const refused = !await sunset.selectPrivateTsunamona(grant,(...args) => transport(...args,403))
    const corrupt = !await sunset.selectPrivateTsunamona(grant,(...args) => transport(...args,206,true))
    const kept = old.isEnabled()
    const installed = await sunset.selectPrivateTsunamona(grant,(...args) => transport(...args,206))
    if (!installed) return { fallback, refused, kept, installed, names: scene.animationGroups.map(a=>a.name) }
    const joint = scene.getTransformNodeByName('upper.L')
    const mount = scene.getTransformNodeByName('sunset-tsunamona-rig-mount')
    const get = (music, sure, lively, figure, reduced) => {
      const d = { beats: 1, sure, lively, figure, before: 0, turn: 1 }
      Object.assign(sunset.heard.now.dance,d); sunset.heard.now.music=music
      sunset.reduced=reduced
      sunset.dance(1/60,[0,0,0],null)
      return joint.rotationQuaternion.asArray()
    }
    const quiet=get(0,0,0,0,false)
    const mellow=get(.5,.1,.6,0,false)
    const beat=get(.8,.9,.8,0,false)
    const phrase=get(.8,.9,.8,1,false)
    const low=get(.8,.9,.8,1,true)
    const d=(x,y)=>Math.hypot(...x.map((v,i)=>v-y[i]))
    sunset.dance(1/60,[0,0,0], { id:'tsunamona', left:0, right:0, lean:0, bob:0, yaw:0 })
    const kaijuFallback = old.isEnabled() && !mount.isEnabled()
    sunset.dance(1/60,[0,0,0], null)
    const view = { correctGrant, corrupt, kaijuFallback, fallback, refused, kept, installed, hidden:!old.isEnabled(), mesh:!!mount.getChildMeshes().find(m=> m.getTotalVertices() > 0 && m.isEnabled()), camera:camera.position.asArray(), at:mount.getAbsolutePosition().asArray(), mellow:d(quiet,mellow), beat:d(quiet,beat), phrase:d(beat,phrase), reduced:d(quiet,low), full:d(quiet,phrase) }
    await sunset.selectPrivateTsunamona(null)
    view.revoked = old.isEnabled() && mount.isDisposed() && !scene.getTransformNodeByName('upper.L')
    let resume
    const inFlight = sunset.selectPrivateTsunamona(grant,(...args) => new Promise(resolve => {
      resume = () => resolve(transport(...args,206))
    }))
    await sunset.selectPrivateTsunamona(null)
    resume()
    view.lateRevoked = !await inFlight && old.isEnabled()
    return view
  },binary)
  console.log(JSON.stringify(result))
  assert.ok(result.correctGrant && result.corrupt && result.revoked && result.lateRevoked && result.kaijuFallback && result.fallback && result.refused && result.kept && result.installed && result.hidden && result.mesh)
  assert.ok(result.mellow > .06 && result.beat > result.mellow && result.phrase > .025)
  assert.ok(result.reduced > 0 && result.reduced < result.full * .5)
} finally { await browser.close(); await server.close() }
