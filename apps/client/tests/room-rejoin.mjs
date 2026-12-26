// Exercise the real Account button with a fixture sign-in. No live media or account is used.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const vite = await createServer({ root, server: { host: '127.0.0.1', port: 0 } })
let browser
try {
  await vite.listen()
  const origin = 'http://127.0.0.1:' + vite.httpServer.address().port
  const endpoint = 'https://room.fixture.test'
  const roomId = '10000000-0000-4000-8000-000000000001'
  let lists = 0, tickets = 0, mediaRequests = 0
  browser = await chromium.launch({ executablePath: process.env.HOLODECK_TEST_CHROME || undefined,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1300, height: 820 } })
  await page.addInitScript(({ endpoint, roomId }) => {
    localStorage.setItem('holodeck:kr-session', 'mockmock.session1.viewer01')
    localStorage.setItem('holodeck:room-endpoint', endpoint)
    localStorage.setItem('holodeck:room-id', roomId)
  }, { endpoint, roomId })
  const headers = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'authorization, content-type' }
  await page.route(endpoint + '/**', async route => {
    const request = route.request()
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    assert.equal(request.headers().authorization, 'Bearer mockmock.session1.viewer01')
    const path = new URL(request.url()).pathname
    if (path === '/rooms/list') {
      lists++
      return route.fulfill(lists === 1 ? { status: 503, headers, json: {} } :
        { status: 200, headers, json: { rooms: [{ roomId, name: 'Fixture room', role: 'viewer' }] } })
    }
    if (path.startsWith('/media/')) mediaRequests++
    if (path === '/rooms/' + roomId + '/ticket') tickets++
    return route.fulfill({ status: 403, headers, json: {} })
  })
  await page.goto(origin + '/?start=hall')
  await page.waitForFunction(() => document.querySelector('#kr-room-rejoin')?.hidden === false)
  await page.locator('#account-panel').evaluate(panel => { panel.open = true })
  assert.equal(await page.locator('#kr-login-submit').isHidden(), true)
  assert.equal(await page.locator('#media-browser-open').isDisabled(), true)
  await Promise.all([
    page.waitForResponse(response => response.url().endsWith('/ticket') && response.status() === 403),
    page.locator('#kr-room-rejoin').click(),
  ])
  await page.waitForFunction(() => document.querySelector('#kr-room-rejoin').hidden)
  assert.equal(lists, 2); assert.equal(tickets, 1); assert.equal(mediaRequests, 0)
  assert.equal(await page.locator('#media-browser-open').isDisabled(), true)
  console.log('A saved account can rejoin without signing out, and refused rooms still cannot open media.')
} finally {
  await browser?.close()
  await vite.close()
}
