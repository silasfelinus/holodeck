// The visitor's own pictures on the city's billboards, chosen on the deck, and the
// jetpack's hover. The room's two photos, one red and one blue, stand in for the art.
import assert from 'node:assert/strict'
import { tile, until } from './city-town.mjs'
import { goTo, openTab, pageOf, press, pressPower, tablet } from './page-tools.mjs'

const FOLDER = 'ab'.repeat(32), LEVEL = Math.atan2(0.95, 20)
/** The share of the picture that is one of the two photos' own colours. */
async function photoShare(page) {
  const png = (await page.locator('#world').screenshot()).toString('base64')
  return await page.evaluate(async png => {
    const picture = await createImageBitmap(await (await fetch('data:image/png;base64,' + png)).blob()), canvas = new OffscreenCanvas(picture.width, picture.height), c = canvas.getContext('2d')
    c.drawImage(picture, 0, 0)
    const { data } = c.getImageData(0, 0, picture.width, picture.height)
    let n = 0
    for (let i = 0; i < data.length; i += 4) if (data[i + 1] < 50 && ((data[i] > 200 && data[i + 2] < 50) || (data[i] < 50 && data[i + 2] > 200))) n++
    return n / (data.length / 4)
  }, png)
}
const height = page => page.locator('#world').evaluate(world => Number(world.dataset.superfamousAt.split(',')[1]))

export async function hangTheArt(page, shots) {
  // The photos lie at the top of their library, where there is no folder to choose: this gives them one.
  await page.route('**/media/libraries/photos/folders?*', route => route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' }, body: JSON.stringify({ folders: [{ id: FOLDER, name: 'Paintings', parentId: null }], nextOffset: null }) }))
  await page.route('**/media/libraries/photos/items?*', route => { const url = new URL(route.request().url()); url.searchParams.delete('folderId'); url.searchParams.delete('recursive'); return route.continue({ url: url.toString() }) })
  // The share of the crossing's view that is billboards is measured below, and a low wide picture has more of the
  // empty sides in it. Nothing lies on the picture any more, so the ordinary window gives it the shape the measure was made for.
  await page.waitForFunction(() => { const canvas = document.querySelector('#world'); return canvas.clientHeight > 440 && Math.abs(canvas.width / canvas.height - canvas.clientWidth / canvas.clientHeight) < 0.02 }, undefined, { timeout: 10000 })
  await goTo(page, 'city')
  await until(page, 'the city', () => document.querySelector('#world').dataset.superfamous === 'built' && document.querySelector('#world').dataset.superfamousAt)
  const world = page.locator('#world')
  await world.focus()
  assert.equal(await world.getAttribute('data-superfamous-art'), '0', 'ads until somebody chooses')
  const before = await photoShare(page)
  await page.keyboard.press('p'); await page.waitForTimeout(500)
  await tile(page, 879, 127, LEVEL); await page.waitForTimeout(500)
  await tile(page, 186, 545, LEVEL); await page.waitForTimeout(1500)
  if (shots) await page.screenshot({ path: shots + '/holodeck-billboards-folders.png' })
  await tile(page, 443, 250, LEVEL)
  await page.waitForFunction(folder => localStorage.getItem('holodeck-superfamous-billboards')?.includes(folder), FOLDER, { timeout: 10000 })
  // The full suite ends here after several software-rendered XR scenes.
  // Keep the actual render threshold and report its progress on slow runners.
  await page.waitForFunction(() => Number(document.querySelector('#world').dataset.superfamousArt) > 60, undefined, { timeout: 120000 })
    .catch(async error => {
      const state = await world.evaluate(canvas => ({ hung: canvas.dataset.superfamousArt, comic: canvas.dataset.comicPage, fps: document.querySelector('#fps')?.textContent }))
      throw new Error('Billboard photos did not finish rendering: ' + JSON.stringify(state), { cause: error })
    })
  await page.keyboard.press('p'); await page.waitForTimeout(1500)
  if (shots) await page.screenshot({ path: shots + '/holodeck-billboards.png' })
  const after = await photoShare(page)
  assert.ok(after > before + 0.02, `the photos are on the billboards: ${before} before, ${after} after`)
  // Up on the jetpack, and hands off.
  await page.keyboard.press('h')
  await page.keyboard.down('Space')
  try { await until(page, 'the air', () => Number(document.querySelector('#world').dataset.superfamousAt.split(',')[1]) > 5) } finally { await page.keyboard.up('Space') }
  await until(page, 'hovering', () => document.querySelector('#world').dataset.superfamousHover === 'hanging')
  // The city moves by at most a tenth of a second a frame, so a slow runner takes longer to come to rest: wait for that, then look again.
  // One pair of equal looks is not rest: at a frame or two in two seconds nothing has moved in between either.
  let rest = NaN
  for (let i = 0, same = 0; i < 40 && same < 4; i++) { const now = await height(page); same = now === rest ? same + 1 : 0; rest = now; await page.waitForTimeout(2000) }
  await page.waitForTimeout(4000)
  const still = await height(page)
  assert.ok(still > 4 && Math.abs(still - rest) < 0.15, `hanging still: ${rest}, then ${still}`)
  await page.keyboard.press('h')
  await until(page, 'the street', () => Number(document.querySelector('#world').dataset.superfamousAt.split(',')[1]) < 1.8)
  // The tablet's first tab, on the tablet beside the picture: while they are tested every power is on, and a press chooses.
  // Whoever has been in a music world finds it on Media, where it stays.
  await tablet(page, true); await press(page, await openTab(page, 'powers')); assert.equal(await pageOf(page), 'powers')
  for (const move of ['swing', 'jet']) {
    await pressPower(page, move)
    await page.waitForFunction(move => document.querySelector('#world').dataset.superfamousMove === move, move)
  }
  if (shots) await page.screenshot({ path: shots + '/holodeck-page-powers.png' })
  await tablet(page, false)
  console.log('PASS the city\'s billboards show pictures from a folder chosen on the deck, and the jetpack hovers when asked')
}
