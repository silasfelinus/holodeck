// Focused real tablet UI check; all room data and requests are synthetic.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build, preview } from 'vite'
import { chromium } from 'playwright'
import { openTab, pageOf, tablet } from './page-tools.mjs'
import { VAULT_BACK, VAULT_TABLET_BUTTONS, VAULT_TABLET_ENTRY, vaultRowRect } from '../src/vaultLayout.ts'

const packs = ['A First', 'B Held', 'C Road', 'D Garden', 'E Roof', 'F Last'].map((name, i) =>
  ({ id: String(i + 1).repeat(16), name, label: i === 1 ? 'Held by licence' : 'Not imported yet', canQueue: i !== 1, queued: false, imported: false, delivered: 0 }))
const outDir = await mkdtemp(join(tmpdir(), 'vault-tablet-browser-'))
let web, browser
try {
  await build({ build: { outDir }, logLevel: 'error', plugins: [{
    name: 'synthetic-vault-room',
    enforce: 'pre',
    transform(source, id) {
      if (!id.replaceAll('\\', '/').endsWith('/src/main.ts')) return
      const marker = "  canvas.dataset.vaultState = 'idle'"
      assert.ok(source.includes(marker))
      return source.replace(marker, marker + '\n' + String.raw`  Object.assign(window, {
        $vaultTest: {
          ready() {
            toolkit.connectMeshes({ list: async () => ({ items: [], next: null }),
              place: async () => { throw Error('Unexpected placement') }, transform: async () => {} })
            toolkit.setMeshRoom(1)
            vault.configure(location.origin, 'vault-fixture', 'mock-vault-owner')
          },
          state: () => vault.snapshot(),
        },
      })`)
    },
  }] })
  web = await preview({ build: { outDir }, preview: { host: '127.0.0.1', port: 5237, strictPort: true } })
  const base = 'http://127.0.0.1:5237'
  browser = await chromium.launch({ channel: 'chrome', args: ['--disable-background-networking', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'] })
  for (const touch of [false, true]) {
    const page = await browser.newPage(touch ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1200, height: 800 } })
    const calls = [], fixture = structuredClone(packs)
    await page.route('**/*', route => route.request().url().startsWith(base + '/') ? route.continue() : route.abort())
    await page.route(base + '/rooms/vault-fixture/**', async route => {
      const request = route.request(), path = new URL(request.url()).pathname.split('/').pop()
      calls.push({ path, body: request.postDataJSON() })
      assert.equal(request.headers().authorization, 'Bearer mock-vault-owner')
      if (path === 'vault-queue-batch') for (const id of calls.at(-1).body.packIds) {
        const pack = fixture.find(pack => pack.id === id)
        assert.ok(pack?.canQueue)
        pack.canQueue = false; pack.queued = true; pack.label = 'Queued'
      } else assert.equal(path, 'vault-list')
      await route.fulfill({ json: { packs: fixture, imported: 0, queued: fixture.filter(pack => pack.queued).length, total: fixture.length } })
    })
    await page.addInitScript(() => {
      window.__vaultLabels = new Set()
      for (const context of [window.CanvasRenderingContext2D, window.OffscreenCanvasRenderingContext2D].filter(Boolean)) {
        const fillText = context.prototype.fillText
        context.prototype.fillText = function (label, ...args) {
          if (typeof label === 'string') window.__vaultLabels.add(label)
          return fillText.call(this, label, ...args)
        }
      }
    })
    await page.goto(base + '/?start=hall')
    await page.waitForFunction(() => window.$vaultTest && document.querySelector('#world')?.dataset.tabletTabs?.includes('items'), undefined, { timeout: 60000 })
    await tablet(page, true)
    await page.evaluate(() => window.$vaultTest.ready())
    const press = async ({ x, y, width = 0, height = 0 }) => {
      const face = page.locator('#tablet-face'), box = await face.boundingBox()
      const position = { x: (x + width / 2) / 768 * box.width, y: (y + height / 2) / 512 * box.height }
      await (touch ? face.tap({ position }) : face.click({ position }))
    }
    await press(await openTab(page, 'items'))
    await press({ x: 560, y: 480 })
    assert.equal(await pageOf(page), 'assets')
    await press(VAULT_TABLET_ENTRY)
    await page.waitForFunction(() => window.$vaultTest.state().available)
    assert.equal(await pageOf(page), 'vault')
    await press(vaultRowRect(1))
    await press(vaultRowRect(0))
    await press(VAULT_TABLET_BUTTONS['vault-next'])
    await press(vaultRowRect(0))
    await press(VAULT_TABLET_BUTTONS['vault-import'])
    await page.waitForFunction(() => window.__vaultLabels.has('1. A First') && window.__vaultLabels.has('2. F Last'))
    assert.equal(calls.length, 1, 'open, selection and review must stay read only')
    await press(VAULT_TABLET_BUTTONS['vault-import'])
    assert.equal(await page.evaluate(() => window.$vaultTest.state().review), null)
    assert.equal(calls.length, 1)
    await press(VAULT_TABLET_BUTTONS['vault-import'])
    await press(VAULT_BACK)
    await page.waitForFunction(() => window.$vaultTest.state().status.startsWith('Submitted 2'))
    assert.deepEqual(calls.slice(1), [{ path: 'vault-queue-batch', body: { packIds: [packs[0].id, packs[5].id] } }])
    await page.close()
    console.log('PASS Vault selection, drawing, cancel and explicit batch confirm: ' + (touch ? 'phone touch' : 'desktop'))
  }
} finally {
  await browser?.close()
  if (web) await new Promise((resolve, reject) => web.httpServer.close(error => error ? reject(error) : resolve()))
  await rm(outDir, { recursive: true, force: true })
}
