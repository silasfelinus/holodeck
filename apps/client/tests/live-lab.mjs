// Opens the lab's own page in a real browser with a guest's shelves, presses things and takes pictures. Never merged.
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import { ELEMENTS } from '../../../packages/alchemy-lab/rules/catalog/index.ts'
const at = process.argv[2], shots = process.argv[3] ?? 'shots'; await mkdir(shots, { recursive: true })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--autoplay-policy=user-gesture-required'] }), found = {}
for (const e of ELEMENTS) found[e.id] = { at: 1_800_000_000_000, by: e.recipes[0] ? [...e.recipes[0]].sort().join('+') : null }
const seen = async (name, size, full) => {
  const context = await browser.newContext({ viewport: size }), page = await context.newPage(), wrong = []; page.setDefaultTimeout(200000); page.setDefaultNavigationTimeout(240000)
  page.on('pageerror', e => wrong.push('error: ' + e.message)); page.on('console', m => { if (m.type() === 'error') wrong.push('console: ' + m.text().slice(0, 240)) })
  // A software renderer draws one of these in seconds: two pictures a second leave time for the rest.
  await page.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = run => setTimeout(() => raf(run), 450) })
  await page.addInitScript(() => { const own = AudioNode.prototype.connect; AudioNode.prototype.connect = function (to, ...rest) { if (to instanceof AudioDestinationNode) { window.__ear = this.context.createAnalyser(); own.call(this, window.__ear); window.__context = this.context } return own.call(this, to, ...rest) } })
  const loudest = ms => page.evaluate(async ms => { const ear = window.__ear; if (!ear) return -1; const data = new Float32Array(ear.fftSize); let most = 0; const end = performance.now() + ms; while (performance.now() < end) { ear.getFloatTimeDomainData(data); for (const v of data) most = Math.max(most, Math.abs(v)); await new Promise(r => setTimeout(r, 30)) } return most }, ms)
  await page.goto(at, { waitUntil: 'domcontentloaded', timeout: 180000 }); await page.waitForSelector('.lab-room .lab-place', { timeout: 120000 })
  if (full) {
    const keys = await page.evaluate(() => Object.keys(localStorage)); console.log(name, 'keys', keys.join(' '))
    await page.evaluate(found => { const key = Object.keys(localStorage).find(k => k.includes('kr-alchemy-lab-progress-v1')) ?? 'kr-alchemy-lab-progress-v1'; const p = JSON.parse(localStorage.getItem(key) ?? '{"version":1,"era":0}'); localStorage.setItem(key, JSON.stringify({ ...p, version: 1, found })) }, found)
    await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForSelector('.lab-room .lab-place', { timeout: 120000 })
  }
  await page.waitForTimeout(6000); const snap = async n => { await page.screenshot({ path: `${shots}/page-${name}-${n}.png` }) }
  console.log(name, 'total', await page.getByTestId('lab-total').textContent().catch(() => '?'), 'plain', await page.locator('.lab-plain').count(), 'sound before a tap', await loudest(300)); await snap('room')
  const say = async () => (await page.getByTestId('lab-words').textContent()).replace(/\s+/g, ' ').trim()
  const pot = page.locator('.lab-pot'); await pot.click(); await page.waitForTimeout(15000); console.log(name, 'music', await loudest(7000), await page.evaluate(() => window.__context?.state))
  await page.getByTestId('lab-quiet').click(); await page.waitForTimeout(900); console.log(name, 'muted', await loudest(1500)); await page.getByTestId('lab-quiet').click()
  if (full) {
    for (let i = 0; i < 9; i++) await pot.click(); await page.waitForTimeout(500); console.log(name, 'stirred:', await say())
    for (const pet of ['cat', 'frog', 'bat', 'bird']) { await page.locator(`[data-pet="${pet}"]`).click(); await page.waitForTimeout(250); console.log(name, pet + ':', await say()) } await snap('company')
    const portrait = page.getByTestId('lab-portrait'); for (let i = 0; i < 14 && !(await page.getByTestId('lab-chamber').count()); i++) { await portrait.click(); await page.waitForTimeout(200); if (await page.getByTestId('lab-chamber').count()) break; await page.locator('[aria-label="Next alcove"]').click(); await page.waitForTimeout(700) }
    await page.getByTestId('lab-chamber').waitFor({ timeout: 60000 }).then(() => page.waitForTimeout(1500)).then(() => snap('chamber')).catch(() => console.log(name, 'NO CHAMBER')); await page.keyboard.press('Escape'); await page.waitForTimeout(700)
    const to = async id => { for (let i = 0; i < 11 && !(await page.locator(`.lab-place[data-element="${id}"]`).count()); i++) { await page.locator('[aria-label="Next alcove"]').click(); await page.waitForTimeout(600) } await page.locator(`.lab-place[data-element="${id}"]`).click({ button: 'right' }); await page.getByTestId('lab-card').waitFor({ timeout: 60000 }); await page.waitForTimeout(700) }
    for (const [id, how] of [['snow-globe', 'Shake it'], ['disco-ball', 'Shake it'], ['philosophers-stone', 'Smash it']]) { await to(id); await page.getByTestId('lab-card').getByRole('button', { name: how }).click(); await page.waitForTimeout(600); if (await page.getByTestId('lab-card').count()) await page.keyboard.press('Escape'); await page.waitForTimeout(3600); console.log(name, id + ':', await say()); await snap(id); await page.waitForTimeout(1000) }
    await page.waitForTimeout(24000); await page.getByTestId('lab-lectern').click(); await page.waitForTimeout(1500); await snap('lectern'); console.log(name, 'pages', await page.locator('#lab-notes').textContent().catch(() => '?'))
  }
  console.log(name, 'wrong', JSON.stringify([...new Set(wrong)], null, 1)); await context.close()
}
for (const one of [['first', { width: 900, height: 600 }, false], ['full', { width: 1000, height: 660 }, true], ['phone', { width: 390, height: 760 }, true]]) await seen(...one).catch(async e => { console.log(one[0], 'STOPPED', e.message); process.exitCode = 1 })
await browser.close()
