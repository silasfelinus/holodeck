import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, mkdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'node:https'
import { once } from 'node:events'
import { chromium } from 'playwright'
import { WebSocket, WebSocketServer } from 'ws'

const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const scratch = await mkdtemp(join(tmpdir(), 'holodeck-smoke-'))
const keyPath = join(scratch, 'key.pem')
const certPath = join(scratch, 'cert.pem')
let browser
let server
let sockets
try {
  execFileSync('openssl', [
    'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
    '-subj', '/CN=Holodeck ephemeral test CA',
    '-addext', 'subjectAltName=IP:127.0.0.1',
    '-addext', 'basicConstraints=critical,CA:TRUE',
    '-keyout', keyPath, '-out', certPath,
  ], { stdio: 'ignore' })
  const cert = await readFile(certPath)
  const key = await readFile(keyPath)
  // A new, isolated Chromium trust database. Never disable certificate checks.
  const nss = join(scratch, '.pki', 'nssdb')
  await mkdir(nss, { recursive: true })
  execFileSync('certutil', ['-N', '-d', 'sql:' + nss, '--empty-password'])
  execFileSync('certutil', [
    '-A', '-d', 'sql:' + nss, '-n', 'Holodeck ephemeral test CA',
    '-t', 'C,,', '-i', certPath,
  ])

  const types = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
  }
  server = createServer({ key, cert }, async (request, response) => {
    const pathname = new URL(request.url, 'https://127.0.0.1').pathname
    const file = resolve(dist, pathname === '/' ? 'index.html' : '.' + pathname)
    if (!file.startsWith(resolve(dist) + sep)) {
      response.writeHead(403).end()
      return
    }
    try {
      const suffix = file.slice(file.lastIndexOf('.'))
      const body = await readFile(file)
      response.writeHead(200, {
        'Content-Type': types[suffix] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      }).end(body)
    } catch {
      response.writeHead(404).end()
    }
  })
  sockets = new WebSocketServer({ noServer: true, maxPayload: 1024 })
  server.on('upgrade', (request, socket, head) => {
    if (request.url !== '/probe' || request.headers.origin !== origin) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
      return
    }
    sockets.handleUpgrade(request, socket, head, (client) => {
      client.on('error', () => client.terminate())
      client.on('message', (message, binary) => {
        if (!binary && message.toString() === 'holodeck-probe-v1') {
          client.send('holodeck-ack-v1')
        } else {
          client.close(1008, 'Unsupported probe')
        }
      })
    })
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = 'https://127.0.0.1:' + server.address().port
  const endpoint = origin.replace('https:', 'wss:') + '/probe'

  browser = await chromium.launch({
    env: { ...process.env, HOME: scratch },
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  })
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(origin, { waitUntil: 'load' })
  assert.equal(await page.evaluate(() => window.isSecureContext), true)
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.renderedFrames === '10')
  assert.match(await page.locator('#status').textContent(), /Local scene/)
  await page.waitForFunction(() => /desktop is available|desktop remains available/.test(document.querySelector('#xr-status')?.textContent ?? ''))
  assert.equal(await page.locator('#enter').isDisabled(), true)
  const canvas = page.locator('#world')
  const initial = await canvas.screenshot()
  assert.ok(initial.length > 1000, 'Rendered canvas must not be empty')
  await canvas.click()
  await page.keyboard.down('w')
  try {
    await page.waitForFunction(() => Number(document.querySelector('#world')?.dataset.cameraZ) > -5.7)
  } finally {
    await page.keyboard.up('w')
  }
  const moved = await canvas.screenshot()
  assert.notDeepEqual(moved, initial, 'Movement should change the rendered scene')
  await page.locator('#reset').click()
  await page.waitForFunction(() => Math.abs(Number(document.querySelector('#world')?.dataset.cameraZ) + 6) < 0.08)
  console.log('PASS desktop WebGL scene, camera motion/reset and unavailable-XR fallback')

  // Both first connection and reconnect exercise real browser TLS/WebSocket.
  for (let attempt = 0; attempt < 2; attempt++) {
    const reply = await page.evaluate((url) => new Promise((resolve, reject) => {
      const ws = new window.WebSocket(url)
      const timer = setTimeout(() => { ws.close(); reject(new Error('Probe timeout')) }, 5000)
      ws.onopen = () => ws.send('holodeck-probe-v1')
      ws.onmessage = (event) => { clearTimeout(timer); ws.close(); resolve(event.data) }
      ws.onerror = () => { clearTimeout(timer); reject(new Error('Probe failed')) }
    }), endpoint)
    assert.equal(reply, 'holodeck-ack-v1')
  }
  const rejected = await new Promise((resolve, reject) => {
    const ws = new WebSocket(endpoint, { ca: cert, origin: 'https://invalid.example' })
    const timer = setTimeout(() => { ws.terminate(); reject(new Error('Origin rejection timed out')) }, 5000)
    ws.on('unexpected-response', (_request, response) => {
      clearTimeout(timer)
      response.resume()
      ws.terminate()
      resolve(response.statusCode)
    })
    ws.on('open', () => { clearTimeout(timer); ws.terminate(); reject(new Error('Foreign origin accepted')) })
    ws.on('error', () => {})
  })
  assert.equal(rejected, 403)
  assert.deepEqual(errors, [])
  console.log('PASS trusted HTTPS/WSS round trip, reconnect and foreign-origin rejection')
  await context.close()

  // The emulator is injected into an isolated test page before the app loads.
  // It is never included in dist or installed on the production host.
  assert.ok(process.env.HOLODECK_IWER_BUNDLE, 'Missing test-only IWER bundle')
  const bundle = await readFile(process.env.HOLODECK_IWER_BUNDLE, 'utf8')
  const xrContext = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  await xrContext.route('**/*', route => {
    if (new URL(route.request().url()).origin === origin) return route.continue()
    return route.abort()
  })
  await xrContext.addInitScript({ content: bundle + `
    ;(() => {
      const device = new IWER.XRDevice(IWER.metaQuest2)
      device.stereoEnabled = true
      device.installRuntime({ forceInstall: true })
      window.__holodeckTestDevice = device
      const requestSession = navigator.xr.requestSession.bind(navigator.xr)
      navigator.xr.requestSession = async (...args) => {
        const session = await requestSession(...args)
        if (args[0] === 'immersive-vr') window.__holodeckTestSession = session
        return session
      }
    })()
  ` })
  const xrPage = await xrContext.newPage()
  const xrErrors = []
  xrPage.on('pageerror', error => xrErrors.push(error.message))
  await xrPage.goto(origin, { waitUntil: 'load' })
  await xrPage.waitForFunction(() => document.querySelector('#world')?.dataset.renderedFrames === '10')
  assert.deepEqual(await xrPage.evaluate(async () => ({
    installed: navigator.xr instanceof IWER.XRSystem,
    supported: await navigator.xr.isSessionSupported('immersive-vr'),
  })), { installed: true, supported: true }, 'Test page must use the Quest emulator')
  const xrEnter = xrPage.locator('#enter')
  console.log('PASS isolated Quest 2 emulator installed')
  await xrPage.waitForFunction(() => !document.querySelector('#enter')?.disabled)
  for (let cycle = 0; cycle < 2; cycle++) {
    await xrEnter.click()
    await xrPage.waitForFunction(() => document.querySelector('#enter')?.textContent === 'Exit VR')
    await xrPage.waitForFunction(() => Number(document.querySelector('#world')?.dataset.xrFrames) >= 5)
    assert.equal(await xrPage.locator('#reset').isDisabled(), true)
    const x = Number(await xrPage.locator('#world').getAttribute('data-xr-pose-x'))
    assert.ok(Number.isFinite(x))
    await xrPage.evaluate(() => { window.__holodeckTestDevice.position.x += 0.35 })
    await xrPage.waitForFunction(before => {
      const current = Number(document.querySelector('#world')?.dataset.xrPoseX)
      return Number.isFinite(current) && Math.abs(current - before) > 0.2
    }, x)
    // Exercise both app-driven exit and system-driven session termination.
    if (cycle === 0) await xrEnter.evaluate(button => button.click())
    else await xrPage.evaluate(() => window.__holodeckTestSession.end())
    await xrPage.waitForFunction(() =>
      document.querySelector('#enter')?.textContent === 'Enter VR' &&
      !document.querySelector('#enter')?.disabled &&
      !document.querySelector('#reset')?.disabled,
    )
    await xrPage.locator('#reset').click()
    await xrPage.waitForFunction(() => Math.abs(Number(document.querySelector('#world')?.dataset.cameraZ) + 6) < 0.08)
  }
  assert.deepEqual(xrErrors, [])
  console.log('PASS emulated Quest 2 immersive render, tracked pose, exit/re-entry and desktop recovery')
  await xrContext.close()
} finally {
  await browser?.close()
  if (sockets) {
    for (const socket of sockets.clients) socket.terminate()
    await new Promise(resolve => sockets.close(resolve))
  }
  if (server) await new Promise(resolve => server.close(resolve))
  await rm(scratch, { recursive: true, force: true })
}
