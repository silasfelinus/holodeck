// A friend who comes over by a link, without an account (docs/invites.md): from the
// host's tablet to the friend's own page, in the room, talking, back after loading
// the page again, and shown out. fightInXR (wizbattle.mjs) has a headset ask one to a match.
import assert from 'node:assert/strict'
import { FRIENDS_BACK, Friends } from '../src/friends.ts'
import { pageOf, press, settle, show, tablet, tabletAway } from './page-tools.mjs'

const company = page => page.evaluate(() => JSON.parse(document.querySelector('#world').dataset.company ?? 'null'))
async function until(page, what, test, arg, timeout = 120000) {
  try { await page.waitForFunction(test, arg, { timeout }) } catch (error) { console.error('Friends: waiting for ' + what, JSON.stringify([await company(page), await page.locator('#status').textContent(), await page.locator('#guest-door').textContent()])); throw error }
}
const here = (page, people) => until(page, people.join(' and '), want => { const now = JSON.parse(document.querySelector('#world').dataset.company ?? 'null'); return JSON.stringify(now?.people?.toSorted()) === want }, JSON.stringify(people.toSorted()))
/** Where the tablet's page has a button, going by what is on it. */
export function spot(id, invite, people = []) {
  const page = new Friends({ send: () => true, origin: 'https://holodeck.test', match: () => null, copy: async () => {}, share: null, arrived() {}, changed() {} })
  page.heard({ type: 'company', roomId: 'here', people, invite: invite ? { code: 'ABCDEFGH', until: 1 } : null })
  return page.view().buttons.find(b => b.id.startsWith(id))
}
/** A browser under test has no clipboard to share and no sheet to pass a link on with: what is copied is kept on the page. */
export const keepCopies = page => page.evaluate(() => {
  Object.defineProperty(navigator, 'share', { configurable: true, value: undefined })
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => { window.__copied = text } } })
})
export const copied = async (page, pattern) => { await until(page, 'a copied link', source => new RegExp(source).test(window.__copied ?? ''), pattern.source); return page.evaluate(() => window.__copied) }

/** Somebody with a browser of their own, a link and a name. */
export async function bringFriend(browser, roomOrigin, link, name) {
  const context = await browser.newContext({ viewport: { width: 900, height: 560 } })
  await tabletAway(context)
  await context.addInitScript(service => { try { localStorage.setItem('holodeck:room-endpoint', service) } catch { /* a blank page has none */ } }, roomOrigin)
  const page = await context.newPage(), errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(link, { waitUntil: 'load' })
  // The page is taken up with building the hall, for minutes where others are drawn beside it, and asks again when it could not hear the first answer.
  await until(page, 'the card at the door', () => /^Robin invited you$/.test(document.querySelector('#guest-door-title')?.textContent ?? ''), undefined, 240000)
  assert.equal(await page.evaluate(() => location.hash + location.search), '', 'the code is out of the address bar')
  assert.equal(await page.locator('#world').getAttribute('data-room-revision'), null, 'nobody is in before they say who they are')
  await page.locator('#guest-name').fill(name); await page.keyboard.press('Enter')
  await until(page, 'the room', () => !!document.querySelector('#world').dataset.roomRevision)
  assert.equal(await page.locator('#guest-door').evaluate(card => card.open), false)
  return { page, errors, close: () => context.close() }
}

export async function askAFriendOver(host, browser, origin, roomOrigin, shots) {
  await keepCopies(host)
  await host.locator('#friends-open').evaluate(button => button.click()); await settle(host)
  assert.equal(await pageOf(host), 'friends')
  assert.deepEqual(await company(host), { state: 'owner', people: ['Robin'], link: false })
  await press(host, spot('make', false))
  await until(host, 'a link', () => JSON.parse(document.querySelector('#world').dataset.company).link)
  await press(host, spot('copy', true))
  const link = await copied(host, /#invite=/)
  assert.match(link, new RegExp('^' + origin + '/#invite=[A-Z2-9]{4}-[A-Z2-9]{4}$'))
  const { page: friend, errors, close } = await bringFriend(browser, roomOrigin, link, '  Sam ')
  await here(host, ['Robin', 'Sam']); await here(friend, ['Robin', 'Sam'])
  const word = host.locator('#friend-here')
  await word.waitFor({ state: 'visible' }); assert.equal(await word.textContent(), 'Sam is here')
  if (shots) await host.screenshot({ path: shots + '/holodeck-friends-host.png' })
  // Pressed as the page has it, not by the mouse: the note goes by itself after a while, and a slow machine has not found it at rest by then.
  await word.evaluate(button => button.click()); await word.waitFor({ state: 'hidden' })
  // The room and nothing of what belongs to an account.
  assert.equal(await friend.locator('#room-title').textContent(), 'Shared threshold')
  assert.equal((await company(friend)).state, 'guest')
  for (const id of ['#art-sorter', '#desktop-panel']) assert.equal(await friend.locator(id).evaluate(node => node.hidden), true, id)
  for (const id of ['#voice-join', '#music-search', '#shared-media-create', '#move-object']) assert.equal(await friend.locator(id).evaluate(node => node.disabled), true, id)
  await show(friend, '#flat-chat'); await show(host, '#flat-chat')
  await friend.locator('#chat-text').fill('Hello from far away'); await friend.locator('#chat-send').click()
  await until(host, 'a word from Sam', () => document.querySelector('#chat-log').textContent.includes('Sam (guest): Hello from far away'))
  // A mute covers a guest as it does anybody; and it leaves the log as it was.
  await host.getByRole('button', { name: 'Mute Sam (guest)', exact: true }).click(); assert.equal(await host.locator('#chat-log li').count(), 0)
  await host.locator('#chat-muted').selectOption({ label: 'Sam (guest)' }); await host.locator('#chat-unmute').click()
  await show(host, '#flat-chat', false)
  // Loading the page again brings them back in as who they were.
  await friend.reload({ waitUntil: 'load' })
  await until(friend, 'the room again', () => !!document.querySelector('#world').dataset.roomRevision)
  await here(host, ['Robin', 'Sam'])
  if (shots) await friend.screenshot({ path: shots + '/holodeck-friends-guest.png' })
  // Gone home, and back by the code alone, as somebody who was only told it types it.
  await friend.locator('#leave-room').evaluate(button => button.click())
  await here(host, ['Robin'])
  await show(friend, '#account-panel')
  await friend.locator('#join-other > summary').click()
  await friend.locator('#invite-code-text').fill(link.split('invite=')[1].toLowerCase().replace('-', ' ')); await friend.keyboard.press('Enter')
  await until(friend, 'the card again', () => document.querySelector('#guest-door').open && document.querySelector('#guest-door-title').textContent === 'Robin invited you')
  assert.equal(await friend.locator('#guest-name').inputValue(), 'Sam'); await friend.locator('#guest-name').press('Enter')
  await until(friend, 'the room by a code', () => !!document.querySelector('#world').dataset.roomRevision)
  await here(host, ['Robin', 'Sam'])
  // Out, and the link with them.
  assert.equal(await pageOf(host), 'friends')
  await press(host, spot('out-', true, [{ id: 2 ** 52, name: 'Sam', guest: true }]))
  await until(friend, 'the end of it', () => document.querySelector('#guest-door-title').textContent === 'This invitation has ended')
  assert.equal(await friend.locator('#world').getAttribute('data-room-revision'), null)
  await here(host, ['Robin']); assert.equal((await company(host)).link, false)
  assert.deepEqual(errors, [])
  await close()
  const [x, y, width, height] = FRIENDS_BACK
  await press(host, { x, y, width, height }); assert.equal(await pageOf(host), 'library-player')
  await tablet(host, false)
  console.log('PASS a friend by a link: the host makes and copies it on the tablet, a browser without an account comes in with a name, talks, is back after a reload and by the code alone, reaches nothing of an account, and is shown out with the link')
}

/** The same page about friends, on the tablet in a headset. */
export async function friendsInXR(page) {
  await page.locator('#friends-open').evaluate(button => button.click())
  await until(page, 'the tablet in the hand', () => { const { xrTool, xrTabletPage } = document.querySelector('#world').dataset; return xrTool === 'tablet' && xrTabletPage === 'friends' })
  await tablet(page, false)
  console.log('PASS an emulated Quest has the page about friends on the tablet in its hand')
}
