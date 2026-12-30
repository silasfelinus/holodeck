// Real browser/room service, no live account or source media.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { request } from 'node:https'
import { mkdtemp, mkdir, readFile, realpath, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build, preview } from 'vite'
import { chromium } from 'playwright'
import { createRoomService } from '../../room-service/service.ts'
import { kindRobotsAdapter } from '../../../packages/kr-adapter/index.ts'
import { PrivateMediaCatalog } from '../../../packages/media-catalog/index.ts'

const scratch = await realpath(await mkdtemp(join(tmpdir(), 'holodeck-family-access-')))
const outDir = join(scratch, 'web'), root = join(scratch, 'rooms')
const owner = 'fixture000.jwtpayload.owner0000', family = 'fixture000.jwtpayload.family0000'
const rooms = ['13d1ce24-2894-4fb7-a527-858a63c613fc', '23d1ce24-2894-4fb7-a527-858a63c613fc']
const origin = 'https://127.0.0.1:5198'
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aE2sAAAAASUVORK5CYII=', 'base64')
const shared = [['photos', 'General photos', {}], ['mature', 'Mature fixture', { mature: true }], ['owned', 'Admin fixture', { adminOnly: true }], ['unshared', 'Unshared fixture', { allowedUserIds: [1] }]]
await mkdir(root)
for (const [id] of shared) { await mkdir(join(scratch, id)); await writeFile(join(scratch, id, 'Fixture photo.png'), pixel) }
let allowed = true
const identity = kindRobotsAdapter('https://identity.example.test', async (input, init) => {
  const path = new URL(input).pathname, token = new Headers(init?.headers).get('authorization')
  if (token !== 'Bearer ' + owner && token !== 'Bearer ' + family) return new Response(null, { status: 401 })
  const admin = token === 'Bearer ' + owner
  if (path === '/api/users/me') return Response.json({ success: true, data: {
    id: admin ? 1 : 2, roles: admin ? ['ADMIN'] : allowed ? ['USER', 'FAMILY'] : ['USER'],
    isAdmin: admin, isActive: true, isServerKey: false, authKind: 'jwt', username: 'synthetic' } })
  if (path === '/api/dreams/42') return Response.json({ success: true, data: { id: 42, isActive: true, isMature: false, dreamType: 'LOCATION' } })
  return new Response(null, { status: 403 })
})
const media = await PrivateMediaCatalog.create({ identity, idKey: Buffer.alloc(32, 17), roots: shared.map(([id, label, props]) => ({
  id, label, root: join(scratch, id), enabled: true, allowedUserIds: [1, 2], classification: 'reviewed-general', kinds: ['image'], ...props,
})) })
await build({ build: { outDir }, logLevel: 'error' })
const keyPath = join(scratch, 'fixture.key'), certPath = join(scratch, 'fixture.crt')
execFileSync(process.env.OPENSSL || 'openssl', ['req', '-new', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
  '-keyout', keyPath, '-out', certPath, '-subj', '/CN=127.0.0.1', '-addext', 'subjectAltName=IP:127.0.0.1'], { stdio: 'ignore' })
const key = await readFile(keyPath), cert = await readFile(certPath)
const web = await preview({ build: { outDir }, preview: { port: 5198, host: '127.0.0.1', strictPort: true, https: { key, cert } } })
const service = createRoomService({ root, origins: [origin], identity, heartbeatMs: 500, media, tls: { key, cert } })
let browser
try {
  const address = await service.listen(0)
  const api = 'https://127.0.0.1:' + address.port
  const call = (path, method, bearer, data) => new Promise((resolve, reject) => {
    const req = request(api + path, { method, ca: cert, headers: { Origin: origin, ...(bearer ? { Authorization: 'Bearer ' + bearer } : {}), 'Content-Type': 'application/json' } }, res => {
      const parts = []
      res.on('data', part => parts.push(part))
      res.on('end', () => resolve({ status: res.statusCode, json: () => JSON.parse(Buffer.concat(parts).toString()) }))
    })
    req.on('error', reject)
    req.end(data ? JSON.stringify(data) : undefined)
  })
  const post = (path, bearer, data = {}) => call(path, 'POST', bearer, data)
  browser = await chromium.launch({ channel: 'chrome', args: ['--disable-background-networking', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({ ignoreHTTPSErrors: true, viewport: { width: 1200, height: 800 } })
  await page.addInitScript(({ api, family }) => {
    if (!sessionStorage.getItem('fixture-seeded')) {
      localStorage.setItem('holodeck:kr-session', family)
      localStorage.setItem('holodeck:room-endpoint', api)
      sessionStorage.setItem('fixture-seeded', 'yes')
    }
  }, { api, family })
  await page.route(origin + '/kr-login', route => route.fulfill({ json: { success: true, data: { token: family } } }))
  await page.route(origin + '/guest-media/catalog', route => route.fulfill({ json: { version: 1, entries: [
    { id: 'public-placeholder', title: 'Public browse fixture', kind: 'video', shelf: 'Public', visibility: 'public', maturity: 'general' },
  ] } }))
  await page.route('**/*', route => {
    const url = route.request().url()
    return url.startsWith(origin + '/') || url.startsWith(api + '/') ? route.fallback() : route.abort()
  })
  page.on('pageerror', error => console.error(error.message))
  page.on('response', res => { if (res.url().startsWith(api) && res.status() >= 400) console.error(res.status(), new URL(res.url()).pathname) })
  const mediaPanel = id => page.evaluate(key => { document.getElementById('more-panel').open = true; document.getElementById(key).click() }, id)
  await page.goto(origin)
  const noRoom = page.locator('#kr-sign-in-status').filter({ hasText: 'no room is shared' })
  await noRoom.waitFor({ timeout: 90000 })
  await mediaPanel('guest-media-open')
  await page.locator('#guest-media-account').filter({ hasText: 'Signed in, but no room is shared' }).waitFor()
  assert.equal(await page.locator('#guest-media-signin').textContent(), 'Check room access')
  assert.equal(await page.locator('#media-browser-open').isVisible(), false)
  assert.equal((await post('/rooms/ensure', family)).status, 403)
  // The actual room owner now shares two isolated fixture rooms.
  for (let i = 0; i < rooms.length; i++) {
    assert.equal((await post('/rooms', owner, { schemaVersion: 1, roomId: rooms[i], locationId: 42, name: 'Fixture room ' + i,
      access: { ownerId: 1, editors: [], viewers: [2] }, scene: {
        spawn: { position: [0, 1.65, 4], rotation: [0, 0, 0, 1] }, environment: { background: '#355566', ambient: .8 }, lights: [], objects: [],
      } })).status, 201)
  }
  // Same session, no relogin. The public page recovery genuinely opens the chooser.
  await page.locator('#guest-media-signin').click()
  await page.locator('#room-choice').waitFor()
  assert.equal(await page.locator('#room-choice option').count(), 3)
  await page.locator('#kr-sign-out').click()
  assert.equal(await page.locator('#room-choice option').count(), 0)
  assert.equal(await page.locator('#room-choice').isVisible(), false)
  assert.equal(await page.evaluate(() => localStorage.getItem('holodeck:kr-session')), null)
  await page.locator('#kr-username').fill('fixture')
  await page.locator('#kr-password').fill('fixture-only')
  await page.locator('#kr-login-submit').click()
  await page.locator('#room-choice').selectOption(rooms[0])
  await page.waitForFunction(() => !document.getElementById('media-browser-open').disabled).catch(async error => { console.error(await page.evaluate(() => ({ account: document.getElementById('kr-sign-in-status').textContent, hint: document.getElementById('room-status')?.textContent, room: document.getElementById('room-id')?.value, scene: document.querySelector('canvas').dataset.roomRevision }))); throw error })
  await mediaPanel('media-browser-open')
  await page.locator('.media-browser__tab', { hasText: 'Photos' }).click()
  assert.equal(await page.locator('.media-browser__tab', { hasText: 'Mature' }).count(), 0)
  const photo = page.locator('#media-browser-grid .media-tile', { hasText: 'Fixture photo' })
  await photo.waitFor()
  await photo.click()
  await page.waitForFunction(() => {
    const image = document.querySelector('#shared-media-image')
    return image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0
  })
  const get = (path, token) => call(path, 'GET', token)
  assert.deepEqual((await (await get('/media/libraries', family)).json()).libraries.map(row => row.id), ['photos'])
  assert.equal((await get('/media/libraries')).status, 403)
  for (const id of ['mature', 'owned', 'unshared']) assert.equal((await get('/media/libraries/' + id + '/items', family)).status, 403)
  // Recheck a revoked/stale JWT after reload. No prior room choice survives.
  allowed = false
  await page.reload()
  await page.locator('#kr-sign-in-status').filter({ hasText: 'saved sign-in has ended' }).waitFor({ timeout: 90000 })
  assert.equal(await page.locator('#room-choice option').count(), 0)
  await mediaPanel('guest-media-open')
  assert.equal(await page.locator('#guest-media-signin').textContent(), 'Family sign-in')
  assert.equal(await page.locator('#guest-media-account').isVisible(), false)
  assert.equal(await page.locator('#media-browser-open').isVisible(), false)
  assert.equal((await get('/media/libraries', family)).status, 403)
  console.log('PASS Family no-room recovery, actual shared photo, mature/admin/unshared/guest denial, revoked token on reload')
} finally {
  await browser?.close()
  await service.close()
  await new Promise((resolve, reject) => web.httpServer.close(error => error ? reject(error) : resolve()))
}
