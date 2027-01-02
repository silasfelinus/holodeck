// Scratch branch only: the Familiar checks, with pictures in the log. Never merged.
import { spawn } from 'node:child_process'
import { chromium } from 'playwright'
import { openTab, press, tablet, tabletAway, familiarRoams, familiarSpot } from './page-tools.mjs'
import { FAMILIAR_CARDS, FAMILIAR_SPOTS } from '../src/familiarTablet.ts'
const port = 5197, origin = 'http://127.0.0.1:' + port
const server = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'inherit' })
for (let n = 0; n < 60; n++) { try { if ((await fetch(origin)).ok) break } catch {} await new Promise(r => setTimeout(r, 500)) }
const run = (file, env) => new Promise(done => { const p = spawn('node', ['tests/' + file], { stdio: 'inherit', env: { ...process.env, ...env } }); p.on('exit', code => { console.log('RESULT', file, JSON.stringify(Object.keys(env)), code); done(code) }) })
const results = await Promise.all([
  run('familiar-controls.mjs', { HOLODECK_FAMILIAR_ORIGIN: origin, HOLODECK_FAMILIAR_SCENARIO: 'desktop' }),
  run('ar-tablet-browser.mjs', { HOLODECK_AR_TEST_ORIGIN: origin }),
])
results.push(await run('familiar-controls.mjs', { HOLODECK_FAMILIAR_ORIGIN: origin, HOLODECK_FAMILIAR_SCENARIO: 'quest' }))
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] })
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 760 } })
  await tabletAway(context)
  await context.route('**/*', r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort())
  const page = await context.newPage()
  const shot = async name => { const b = (await page.screenshot({ type: 'jpeg', quality: 60 })).toString('base64'); for (let i = 0; i * 3000 < b.length; i++) console.log('SHOT', name, i, b.slice(i * 3000, i * 3000 + 3000)) }
  await page.goto(origin + '/?start=cat-room', { timeout: 90000 })
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.zone === 'cat-room-starter', null, { timeout: 60000 })
  await tablet(page, true)
  await press(page, await openTab(page, 'familiar'))
  await page.waitForFunction(() => document.querySelector('#world')?.dataset.familiarPortrait === 'debbie', null, { timeout: 60000 })
  await press(page, familiarSpot(FAMILIAR_CARDS.debbie))
  await familiarRoams(page)
  await press(page, familiarSpot(FAMILIAR_SPOTS.call))
  await page.waitForTimeout(4000)
  await shot('tablet')
  await tablet(page, false)
  const world = await page.locator('#world').boundingBox(), mid = [world.x + world.width / 2, world.y + world.height / 2]
  await page.mouse.move(...mid); await page.mouse.down(); await page.mouse.move(mid[0], mid[1] + 260, { steps: 12 }); await page.mouse.up()
  await shot('down')
  await page.mouse.move(...mid); await page.mouse.down(); await page.mouse.move(mid[0], mid[1] - 300, { steps: 12 }); await page.mouse.move(mid[0], mid[1] - 560 + 300, { steps: 12 }); await page.mouse.up()
  await page.mouse.move(...mid); await page.mouse.down(); await page.mouse.move(mid[0], mid[1] - 300, { steps: 12 }); await page.mouse.up()
  await shot('up')
  await page.waitForTimeout(9000); await shot('later')
} catch (error) { console.log('PICTURES', error) } finally { await browser.close(); server.kill() }
process.exit(results.some(Boolean) ? 1 : 0)
