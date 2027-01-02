import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { openTab, press, tablet, tabletAway } from './page-tools.mjs'

const origin = new URL(process.env.HOLODECK_DECK_TEST_ORIGIN ?? 'http://127.0.0.1:5198')
assert.ok(['127.0.0.1', 'localhost'].includes(origin.hostname))
const endpoint = 'https://room.fixture.test'
const authenticated = !!process.env.HOLODECK_RESOURCE_AUTH_ONLY
const roomId = '10000000-0000-4000-8000-000000000001'
const bearer = 'mockmock.session1.viewer01'
const browser = await chromium.launch({ executablePath: process.env.HOLODECK_TEST_CHROMIUM,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] })
try {
  for (const phone of (authenticated || process.env.HOLODECK_RESOURCE_DESKTOP_ONLY ? [false] : process.env.HOLODECK_RESOURCE_PHONE_ONLY ? [true] : [false, true])) {
    const context = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 760 }, hasTouch: phone, isMobile: phone })
    await tabletAway(context)
    await context.addInitScript(({ endpoint, roomId, bearer, authenticated }) => {
      localStorage.setItem('holodeck:room-endpoint', endpoint)
      if (authenticated) {
        localStorage.setItem('holodeck:kr-session', bearer)
        localStorage.setItem('holodeck:room-id', roomId)
      }
    }, { endpoint, roomId, bearer, authenticated })
    if (authenticated) await context.routeWebSocket('wss://room.fixture.test/socket', ws => {
      ws.onMessage(raw => {
        if (JSON.parse(String(raw)).type !== 'join') return
        ws.send(JSON.stringify({ type: 'snapshot', snapshot: {
          schemaVersion: 1, roomId, locationId: 1, name: 'Fixture', revision: 1,
          parentRevision: null, authoredBy: 1, createdAt: '2027-01-02T00:00:00Z',
          access: { ownerId: 1, editors: [], viewers: [] },
          scene: { spawn: { position: [0, 1.6, 0], rotation: [0, 0, 0, 1] },
            environment: { background: '#123456', ambient: 0.5 }, lights: [], objects: [] },
        } }))
      })
    })
    await context.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin === origin.origin) return route.continue()
      if (url.origin !== endpoint) return route.abort()
      const headers = { 'Access-Control-Allow-Origin': origin.origin,
        'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
      if (authenticated && url.pathname === '/rooms/list') return route.fulfill({ headers, json: { rooms: [{ roomId, name: 'Fixture room', role: 'owner' }] } })
      if (authenticated && url.pathname === '/rooms/' + roomId + '/ticket') return route.fulfill({ headers, json: { ticket: 'x'.repeat(43) } })
      if (url.pathname !== '/account/resource-cards') return route.fulfill({ status: 404, headers, json: {} })
      assert.equal(route.request().headers().authorization, authenticated ? 'Bearer ' + bearer : undefined)
      const { kind } = route.request().postDataJSON()
      const cards = Array.from({ length: kind === 'facet' ? 258 : 2 }, (_, i) => ({
        id: 'kind-robots:' + kind + ':' + (i + 1), label: 'Fixture card ' + (i + 1),
        resource: { kind, sourceId: i + 1, ...(kind === 'facet' ? { taxonomy: i > 255 ? 'DREAM_TYPE' : 'SETTING' } : {}) },
      }))
      return route.fulfill({ headers, json: { actorId: authenticated ? 1 : null, cards } })
    })
    const page = await context.newPage(), world = page.locator('#world')
    const errors = []
    page.on('pageerror', error => { errors.push(error.message); console.error(error.message) })
    await page.goto(new URL('/?start=hall', origin).href, { waitUntil: 'load', timeout: 100_000 })
    await page.waitForFunction(() => Number(document.querySelector('#world')?.dataset.renderedFrames) >= 2, null, { timeout: 130_000 }).catch(async error => { console.error('World state', await world.evaluate(el => ({ ...el.dataset })).catch(() => ({}))); throw error })
    if (authenticated) await page.waitForFunction(() => document.querySelector('#status')?.textContent === 'Shared room · connected', null, { timeout: 95_000 })
    await tablet(page, true)
    const hit = async (x, y, width, height) => {
      if (!phone) return press(page, { x, y, width, height })
      const box = await page.locator('#tablet-face').boundingBox()
      assert.ok(box)
      await page.touchscreen.tap(box.x + (x + width / 2) * box.width / 768, box.y + (y + height / 2) * box.height / 512)
    }
    const assets = await openTab(page, 'items')
    await hit(assets.x, assets.y, assets.width, assets.height)
    await hit(578, 456, 158, 46)
    const load = async (x, y, width, height) => {
      await Promise.all([page.waitForResponse(response => response.url().endsWith('/account/resource-cards') && response.status() === 200), hit(x, y, width, height)]).catch(async error => { console.error('Load state', { x, y, errors, page: await world.getAttribute('data-xr-tablet-page'), deck: await world.getAttribute('data-cards-deck'), face: await page.locator('#tablet-face').boundingBox() }); throw error })
    }
    const state = async (id, left, hand, table) => {
      await page.waitForFunction(wanted => document.querySelector('#world')?.dataset.cardsDeck === JSON.stringify(wanted), [id, left, hand, table])
    }
    await load(170, 200, 124, 40)
    await hit(565, 458, 169, 40)
    await state('resource:character:all:1', 2, 0, 0)
    await hit(32, 244, 136, 42)
    await state('resource:character:all:1', 1, 1, 0)
    await load(170, 200, 124, 40)
    await load(388, 154, 169, 40)
    await hit(210, 458, 169, 40)
    await hit(565, 458, 169, 40)
    await state('resource:facet:all:2', 2, 0, 0)
    await load(170, 200, 124, 40)
    await hit(388, 246, 169, 40)
    await hit(565, 458, 169, 40)
    await state('resource:facet:DREAM_TYPE:1', 2, 0, 0)
    await hit(316, 244, 136, 42)
    await state('resource:facet:DREAM_TYPE:1', 0, 0, 2)
    if (authenticated) {
      await page.locator('#leave-room').evaluate(button => button.click())
      await state('classic', 52, 0, 0)
    }
    assert.deepEqual(errors, [])
    await context.close()
    console.log('PASS Resources:', authenticated ? 'signed-in fixture' : phone ? 'touch' : 'mouse')
  }
} finally { await browser.close() }
