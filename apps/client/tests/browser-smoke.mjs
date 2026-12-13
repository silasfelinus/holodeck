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
} finally {
  await browser?.close()
  if (sockets) {
    for (const socket of sockets.clients) socket.terminate()
    await new Promise(resolve => sockets.close(resolve))
  }
  if (server) await new Promise(resolve => server.close(resolve))
  await rm(scratch, { recursive: true, force: true })
}
