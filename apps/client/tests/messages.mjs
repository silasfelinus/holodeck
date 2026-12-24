// The tablet's Messages tab in a real browser: a stand-in for an administrator's
// conversations on Kind Robots, and what the browser smoke does with them.
import assert from 'node:assert/strict'
import { messagesButtons } from '../src/messagesTablet.ts'
import { TAB_X, tabWidth } from '../src/toolkitState.ts'
import { press, settle, tablet } from './page-tools.mjs'

const serendipity = { kind: 'BOT', id: 7, name: 'Serendipity', label: 'Your guide', picture: null, companion: 'serendipity' }
const amibot = { kind: 'BOT', id: 1, name: 'AMIbot', label: 'Anti-Malaria Signal Booster', picture: null, companion: null }
const models = [{ model: 'mistral:7b', label: 'Mistral 7B', ready: true }, { model: 'qwen3:8b', label: 'Qwen3 8B', ready: true }, { model: 'inkling', label: 'Inkling 2 Mini 26B', ready: false }]
/** Keeps two conversations, and answers what is written to them at the next look. */
export function messagesStandIn() {
  const at = Date.now() - 3_600_000, asked = []
  const line = (id, from, text, ago) => ({ id, at: at - ago, from, name: null, text, failed: false })
  const threads = [
    { id: 31, title: 'Try a fog machine by the river', note: true, partner: serendipity, responder: null, lines: [line(1, 'me', 'Remind me to try a fog machine by the river.', 90_000), line(2, 'them', 'Fog by the river. To do: price a small fog machine.', 0)] },
    { id: 32, title: '', note: false, partner: amibot, responder: null, lines: [line(3, 'them', 'Hi! Ready to boost the signal?', 7_200_000)] }]
  let unread = 1, next = 10
  const waiting = thread => thread.lines.at(-1).from === 'me'
  return { asked, async messages(_bearer, command) {
    asked.push(command)
    const thread = threads.find(({ id }) => id === command.threadId)
    if (command.action === 'status') return { admin: true }
    if (command.action === 'responders') return models
    if (command.action === 'people') return { people: [amibot], page: 1, more: false }
    if (command.action === 'list') return threads.map(({ id, title, note, partner, lines }) => ({ id, title, note, partner, unread: id === 31 ? unread : 0, at: lines.at(-1).at, last: { mine: lines.at(-1).from === 'me', text: lines.at(-1).text }, activity: 'idle' }))
    if (command.action === 'open') {
      if (command.threadId === 31) unread = 0
      const shown = { ...thread, lines: [...thread.lines], activity: waiting(thread) ? 'typing' : 'idle', writing: waiting(thread) ? 'Tiny wings' : '' }
      if (waiting(thread)) thread.lines.push({ ...line(next++, 'them', 'Tiny wings, huge results.', 0), at: Date.now() })
      return shown
    }
    if (command.action === 'send') { thread.lines.push({ ...line(next++, 'me', command.text, 0), at: Date.now() }); return { threadId: thread.id } }
    if (command.action === 'respond') { thread.responder = command.model; return { threadId: thread.id } }
    throw Error('Not a part of this check: ' + command.action)
  } }
}

const shown = page => page.evaluate(() => JSON.parse(document.querySelector('#world').dataset.messages ?? 'null'))
const when = (page, want) => page.waitForFunction(want => { const now = JSON.parse(document.querySelector('#world').dataset.messages ?? 'null'); return now && Object.entries(want).every(([key, value]) => now[key] === value) }, want, { timeout: 20_000 }).catch(async () => assert.fail('waited for ' + JSON.stringify(want) + ', and the tablet has ' + JSON.stringify(await shown(page))))
/** The buttons of a view as the tablet has them, from what it is given. */
const at = (view, more, wanted) => {
  const m = { view, onPage: [], pages: 1, notesOnly: false, peopleOnPage: [], people: null, answersOnPage: [], answers: [], sisters: ['serendipity'], sister: 'serendipity', answering: 'the usual model', open: {}, canSpeak: true, lastReply: {}, failed: false, layer: 'letters', shift: false, draft: 'x', typing: 'message', target: { note: true }, recorder: { state: 'recording', words: '' }, ...more }
  return messagesButtons(m).find(button => JSON.stringify(button.press) === JSON.stringify(wanted))
}
/** On the page of the administrator who joined, and on that of somebody who is none. */
export async function messagesOnTheTablet(page, other, standIn, look = async () => {}) {
  const tabs = async client => (await client.locator('#world').getAttribute('data-tablet-tabs')).split(',')
  await tablet(page, true)
  await page.waitForFunction(() => document.querySelector('#world').dataset.tabletTabs.includes('messages'), undefined, { timeout: 30_000 })
  assert.ok(!(await tabs(other)).includes('messages'), 'only an administrator has the tab')
  const row = await tabs(page)
  await press(page, { x: TAB_X(row.indexOf('messages'), row.length), y: 85, width: tabWidth(row.length), height: 64 })
  await when(page, { view: 'list', threads: 2 })
  await look('list')
  const list = { onPage: [{ id: 31 }, { id: 32 }] }
  await press(page, at('list', list, { open: 31 })); await when(page, { view: 'thread', open: 31, lines: 2 })
  await settle(page); await look('note')
  await press(page, at('thread', {}, 'back')); await when(page, { view: 'list' })
  await press(page, at('list', list, { open: 32 })); await when(page, { open: 32, lines: 1 })
  // Another model answers here from now on; one that does not run cannot be picked.
  await press(page, at('thread', {}, 'responders')); await when(page, { view: 'responders' })
  const answers = { answersOnPage: [null, ...models], answers: [null, ...models] }
  await press(page, at('responders', answers, { answer: 'inkling' })); await settle(page)
  assert.equal((await shown(page)).view, 'responders')
  await press(page, at('responders', answers, { answer: 'qwen3:8b' })); await when(page, { view: 'thread' })
  // The keyboard of the computer writes as well as the tablet's own keys, and does not walk.
  await press(page, at('thread', {}, 'type')); await when(page, { view: 'type' })
  const z = await page.locator('#world').getAttribute('data-camera-z')
  await press(page, at('type', {}, { key: 'a' })); await page.keyboard.type(' slogan, wasd!'); await page.keyboard.press('Enter')
  await when(page, { view: 'thread', lines: 3 }); await look('chat'); await when(page, { lines: 4 })
  assert.equal(await page.locator('#world').getAttribute('data-camera-z'), z)
  assert.deepEqual(standIn.asked.filter(({ action }) => action === 'send' || action === 'respond').map(({ requestId, ...command }) => command),
    [{ action: 'respond', threadId: 32, model: 'qwen3:8b' }, { action: 'send', threadId: 32, text: 'A slogan, wasd!' }])
  await press(page, at('thread', {}, 'back')); await when(page, { view: 'list' })
  // A press records at once. Thrown away, nothing of it goes anywhere. What writes words down is not fetched for this check.
  await page.context().route('**/@huggingface/**', route => route.abort())
  await press(page, at('list', list, 'record')); await when(page, { view: 'record', recorder: 'recording' })
  // The pretend microphone beeps; where a test machine lets no sound run, the clock stands and only the open microphone is seen.
  await page.waitForTimeout(3000); await look('recording')
  await press(page, at('record', {}, 'discard')); await when(page, { view: 'list', recorder: 'idle' })
  assert.equal(standIn.asked.some(({ action }) => action === 'note'), false)
  await page.context().unroute('**/@huggingface/**')
  await press(page, { x: TAB_X(0, row.length), y: 85, width: tabWidth(row.length), height: 64 })
  await tablet(page, false)
  console.log('PASS an administrator reads past conversations on the tablet, writes in one, picks who answers and records a note; nobody else has the tab')
}
