import assert from 'node:assert/strict'
import test from 'node:test'
import { openThreadFrom, parseMessagesCommand, parseMessagesReply, peopleFrom, pictureOf, respondersFrom, threadsFrom } from '../packages/scene-protocol/messages.ts'
import type { MessagesCommand } from '../packages/scene-protocol/messages.ts'
import { Messages } from '../apps/client/src/messages.ts'
import type { Drawable, MessagesCamera, MessagesPress } from '../apps/client/src/messages.ts'
import { messagesAt, messagesButtons, messagesTabLabel, wrap } from '../apps/client/src/messagesTablet.ts'
import { PHRASE_RATE } from '../apps/client/src/speechPhrases.ts'
import { VoiceRecorder } from '../apps/client/src/voiceRecorder.ts'
import { TAB_X, tabWidth, tabletActionAt, tabletTabs } from '../apps/client/src/toolkitState.ts'

const ID = '0b1c2d3e-4f50-4617-8899-aabbccddeeff'
const JPEG = '/9j/' + 'A'.repeat(20)
const card = (id: number, name: string, more = {}) => ({ kind: 'BOT', id, key: 'bot:' + id, name, label: 'Bot', imagePath: '/images/bots/' + id + '.webp', isPreset: false, isMature: false, ...more })
const thread = (id: number, more = {}) => ({ id, title: '', createdAt: '2026-12-20T10:00:00.000Z', partner: card(id, 'Bot ' + id), origin: 'DIRECT', unreadCount: 0, lastMessageAt: '2026-12-21T10:00:00.000Z',
  lastMessage: { id: id * 10, sender: 'PARTNER', content: 'Hello\nthere' }, activity: 'idle', ...more })
const line = (id: number, sender: string, content: string, more = {}) => ({ id, createdAt: '2026-12-21T10:00:00.000Z', sender, content, status: 'DONE', speaker: null, ...more })

test('Kind Robots\' answers become only what a tablet shows, and nothing odd passes', () => {
  const [note, plain] = threadsFrom({ enabled: true, threads: [thread(1, { origin: 'VOICE_NOTE', title: 'Fog by the river', partner: card(1, 'Serendipity', { companion: 'serendipity', imagePath: null }), unreadCount: 2 }), thread(2)] })
  assert.deepEqual([note!.note, note!.title, note!.unread, note!.partner.companion, note!.partner.picture], [true, 'Fog by the river', 2, 'serendipity', null])
  assert.deepEqual([plain!.note, plain!.last, plain!.partner.picture], [false, { mine: false, text: 'Hello there' }, '/images/bots/2.webp'])
  assert.deepEqual(parseMessagesReply('list', JSON.parse(JSON.stringify([note, plain]))), [note, plain])
  const open = openThreadFrom({ thread: { id: 1, title: 'Fog', origin: 'VOICE_NOTE', responder: 'qwen3:8b' }, partner: card(1, 'Host'), guest: { key: 'bot:9', name: 'Guest' }, activity: 'typing', previewText: 'Fog is',
    messages: [line(1, 'USER', 'a\u202eb', { picture: { isMature: false } }), line(2, 'PARTNER', 'Hi', { speaker: 'bot:9' }), line(3, 'SYSTEM', 'Joined'), line(4, 'USER', 'Lost', { status: 'FAILED' })] })
  assert.deepEqual(open.lines.map(l => [l.from, l.name, l.text, l.failed]), [['me', null, 'a b', false], ['them', 'Guest', 'Hi', false], ['aside', null, 'Joined', false], ['me', null, 'Lost', true]])
  assert.deepEqual(open.lines.map(l => l.picture), [true, false, false, false])
  assert.deepEqual(parseMessagesReply('open', open), open)
  assert.deepEqual(respondersFrom({ responders: [{ model: 'qwen3:8b', label: 'Qwen3 8B', isMature: false, ready: true }, { model: 'qwen3-vl:8b-instruct', label: 'Qwen3-VL 8B', ready: true, pictures: true }] }), [{ model: 'qwen3:8b', label: 'Qwen3 8B', ready: true, pictures: false }, { model: 'qwen3-vl:8b-instruct', label: 'Qwen3-VL 8B', ready: true, pictures: true }])
  assert.equal(peopleFrom({ presets: [], bots: [card(3, 'Bo')], characters: [], narrators: [], page: 1, hasNext: true }, 'bot').more, true)
  for (const [from, to] of [['/api/art/images/29811/file?v=1', '/api/art/images/29811/file'], ['/images/a/b.webp', '/images/a/b.webp'], ['https://elsewhere.test/a.webp', null], ['//elsewhere.test/a.webp', null], ['/images/../secret.webp', null], ['/api/users/me', null], [null, null]] as const) assert.equal(pictureOf(from), to)
  assert.throws(() => parseMessagesReply('open', { ...open, secret: 1 }))
  assert.throws(() => parseMessagesReply('status', { admin: false }))
})

test('a request that is not one of the tab\'s own is refused', () => {
  for (const good of [{ action: 'status' }, { action: 'open', threadId: 3 }, { action: 'send', threadId: 3, text: 'Hi', requestId: ID }, { action: 'note', companion: 'sabrina', text: 'x'.repeat(6000), requestId: ID },
    { action: 'respond', threadId: 3, model: null }, { action: 'respond', threadId: 3, model: 'hf.co/a/b:Q4_K_M' }, { action: 'people', source: 'character', query: '', page: 1 }, { action: 'start', kind: 'BOT', id: 4 },
    { action: 'send', threadId: 3, text: 'Hi', requestId: ID, picture: { jpeg: JPEG, isMature: true } }, { action: 'note', companion: 'serendipity', text: 'Hi', requestId: ID, picture: { jpeg: JPEG, isMature: false } }, { action: 'picture', threadId: 3, messageId: 9 }])
    assert.deepEqual(parseMessagesCommand(good), good)
  for (const bad of [null, {}, { action: 'drop' }, { action: 'status', extra: 1 }, { action: 'open', threadId: '3' }, { action: 'open', threadId: 0 }, { action: 'send', threadId: 3, text: ' ', requestId: ID }, { action: 'send', threadId: 3, text: 'x'.repeat(1201), requestId: ID },
    { action: 'send', threadId: 3, text: 'Hi', requestId: 'no' }, { action: 'note', companion: 'zuzu', text: 'Hi', requestId: ID }, { action: 'note', companion: 'sabrina', text: 'x'.repeat(6001), requestId: ID }, { action: 'respond', threadId: 3, model: '../x y' }, { action: 'people', source: 'users', query: '', page: 1 },
    ...[null, JPEG, { jpeg: JPEG }, { jpeg: 'iVBORw0KGgo=', isMature: false }, { jpeg: '/9j/' + 'A'.repeat(800_000), isMature: false }, { jpeg: JPEG, isMature: false, url: 'x' }].map(picture => ({ action: 'send', threadId: 3, text: 'Hi', requestId: ID, picture }))])
    assert.throws(() => parseMessagesCommand(bad), JSON.stringify(bad))
})

/** A tab over a pretend Kind Robots, a microphone that hears what it is given, and words that come at once. */
function tab(answers: Partial<Record<string, (command: any) => unknown>> = {}, camera?: MessagesCamera, wait = async () => {}) {
  const asked: MessagesCommand[] = [], spoken: string[] = []
  let hear: (samples: Float32Array) => void = () => {}, closed = 0, able = true, now = 1_000_000
  const said: (string | null)[] = []
  const table: Record<string, (command: any) => unknown> = {
    status: () => ({ admin: true }), list: () => threadsFrom({ threads: [thread(1), thread(2), thread(3, { origin: 'VOICE_NOTE', title: 'A note' })] }),
    open: ({ threadId }) => openThreadFrom({ thread: { id: threadId, title: '', origin: 'DIRECT', responder: null }, partner: card(threadId, 'Bot ' + threadId), activity: 'idle', messages: [line(1, 'USER', 'Hi'), line(2, 'PARTNER', 'Hello')] }),
    responders: () => [{ model: 'qwen3:8b', label: 'Qwen3 8B', ready: true, pictures: false }, { model: 'inkling', label: 'Inkling', ready: false, pictures: true }],
    people: ({ source, page }) => ({ people: Array.from({ length: 12 }, (_, i) => ({ kind: 'BOT', id: i + 1, name: source + i, label: '', picture: null, companion: null })), page, more: page < 2 }),
    send: ({ threadId }) => ({ threadId }), note: () => ({ threadId: 77 }), start: ({ id }) => ({ threadId: 500 + id }), respond: ({ threadId }) => ({ threadId }), retry: ({ threadId }) => ({ threadId }), ...answers,
  }
  const recorder: VoiceRecorder = new VoiceRecorder({ prepare: async () => able, words: async () => said.length ? said.shift()! : 'some words' }, () => messages.changed(), async heard => { hear = heard; return () => { closed++ } })
  const messages: Messages = new Messages({ recorder, clock: () => now, uuid: () => ID, camera, wait, sisters: () => ['serendipity', 'sabrina'],
    client: { available: () => true, ask: async command => { asked.push(command); return table[command.action]!(command) as never } },
    voice: { available: () => true, speak: async text => { spoken.push(text) }, stop: () => {} } })
  const rest = () => new Promise(resolve => setTimeout(resolve, 5))
  /** Seconds of a voice, or of quiet, as a microphone hands them over. */
  const talk = async (seconds: number, loud = 0.3) => { for (let i = 0; i < seconds * 10; i++) hear(new Float32Array(PHRASE_RATE / 10).fill(loud)); await rest() }
  const press = async (label: string) => {
    const on = messagesButtons(messages).find(b => b.label === label || (typeof b.press === 'object' && JSON.stringify(b.press) === label))
    assert.ok(on, `${label} is there: ${messagesButtons(messages).map(b => b.label).join(', ')}`)
    const pressed = messagesAt(messages, on.x + on.width / 2, on.y + on.height / 2)
    assert.ok(pressed && pressed !== 'off', label + ' can be pressed')
    await messages.press(pressed as MessagesPress); await rest()
  }
  return { messages, recorder, asked, spoken, said, talk, press, rest, later: (ms: number) => { now += ms }, closed: () => closed, able: (value: boolean) => { able = value } }
}

test('the tab is there for administrators only, and goes with them', async () => {
  const { messages, rest } = tab()
  messages.tick(false); await rest()
  assert.equal(messages.admin, true)
  messages.reset()
  assert.deepEqual([messages.admin, messages.threads], [false, null])
  const other = tab({ status: () => { throw Object.assign(Error(), { code: 'forbidden' }) } })
  other.messages.tick(true); await other.rest()
  other.later(1e9); other.messages.tick(true); await other.rest()
  assert.deepEqual([other.messages.admin, other.asked.length], [false, 1], 'a no is not asked again')
  for (const admin of [false, true]) {
    const tabs = tabletTabs(admin)
    assert.equal(tabs.some(([id]) => id === 'messages'), admin)
    assert.ok(TAB_X(tabs.length - 1, tabs.length) + tabWidth(tabs.length) <= 736)
    tabs.forEach(([id], i) => assert.equal(tabletActionAt('comfort', TAB_X(i, tabs.length) + 5, 100, false, false, false, false, false, false, admin), id))
  }
})

test('past conversations are listed, opened and written to with the tablet\'s own keys', async () => {
  const { messages, asked, press, rest, later, spoken } = tab()
  messages.tick(true); await rest(); messages.tick(true); await rest()
  assert.equal(messages.threads!.length, 3)
  await press('Voice notes'); assert.deepEqual(messages.onPage.map(row => row.id), [3])
  await press('All'); await press('{"open":2}')
  assert.deepEqual([messages.view, messages.open!.id, messages.open!.lines.length], ['thread', 2, 2])
  await press('Read aloud'); assert.deepEqual(spoken, ['Hello'])
  await press('Type')
  for (const key of ['H', 'e', 'y']) await press(key)
  await press('Space'); await press('123'); await press('4'); await press('⌫'); await press('5')
  assert.equal(messages.draft, 'Hey 5')
  await press('Send')
  assert.deepEqual(asked.filter(({ action }) => action === 'send'), [{ action: 'send', threadId: 2, text: 'Hey 5', requestId: ID }])
  assert.deepEqual([messages.view, messages.draft], ['thread', ''])
  const before = asked.length
  later(3000); messages.tick(true); await rest(); assert.equal(asked.length, before, 'nothing is waited for, so it is not asked often')
  later(20_000); messages.tick(false); await rest(); assert.equal(asked.length, before, 'nor while nobody sees it')
  messages.tick(true); await rest(); assert.equal(asked.length, before + 1)
})

test('a new conversation, and who writes its answers', async () => {
  const { messages, asked, press } = tab()
  await messages.check()
  await press('New chat'); await press('Characters')
  assert.equal(messages.peopleOnPage[0]!.name, 'character0')
  await press('▶'); assert.equal(messages.peopleOnPage.length, 4)
  await press('▶'); assert.deepEqual([messages.people!.page, messages.peopleOnPage.length], [2, 8], 'then the next page of Kind Robots')
  await press('Find a name'); await press('Z'); await press('Find')
  assert.deepEqual(asked.at(-1), { action: 'people', source: 'character', query: 'Z', page: 1 })
  await messages.press({ person: messages.peopleOnPage[1]! })
  assert.deepEqual([messages.view, messages.opening?.title ?? messages.open?.id], ['thread', messages.open ? 502 : ''])
  await new Promise(resolve => setTimeout(resolve, 5))
  await press('Answers: the usual model')
  const inkling = messagesButtons(messages).find(b => JSON.stringify(b.press) === '{"answer":"inkling"}')!
  assert.equal(messagesAt(messages, inkling.x + 5, inkling.y + 5), 'off', 'one that is not running cannot be picked')
  await press('{"answer":"qwen3:8b"}')
  assert.deepEqual([messages.view, messages.answering], ['thread', 'Qwen3 8B'])
  assert.deepEqual(asked.at(-1), { action: 'respond', threadId: 502, model: 'qwen3:8b' })
})

test('one press records, and the note goes to the sister picked as words only', async () => {
  const { messages, recorder, asked, press, talk, said, closed } = tab()
  await messages.check()
  said.push('First part.', 'Second part.')
  await press('●  Voice note'); assert.equal(recorder.view.state, 'recording')
  await talk(3); await talk(1, 0)
  assert.equal(messagesTabLabel(messages), '● 0:04', 'the open microphone shows on every page')
  await talk(4, 0); assert.equal(recorder.view.words, 'First part.', 'a pause is enough for the words so far')
  await talk(2); await press('Sabrina'); await press('Stop and send')
  await new Promise(resolve => setTimeout(resolve, 80))
  assert.equal(closed(), 1)
  assert.deepEqual(asked.filter(({ action }) => action === 'note'), [{ action: 'note', companion: 'sabrina', text: 'First part. Second part.', requestId: ID }])
  assert.deepEqual([messages.view, messages.open!.id, recorder.view.words], ['thread', 77, ''], 'its own conversation opens, and nothing of the recording is left')
  await press('‹ Back'); await press('●  Voice note')
  assert.equal(messages.sister, 'serendipity', 'the next note begins with Serendipity')
})

test('what goes wrong with a recording keeps the words', async () => {
  let fails = true
  const { messages, recorder, asked, press, talk, said, able, closed } = tab({ note: () => { if (fails) throw Error('gone'); return { threadId: 78 } } })
  await messages.check()
  await press('●  Voice note'); await talk(2)
  messages.putAway()
  assert.equal(closed(), 1, 'a tablet nobody sees does not listen')
  await new Promise(resolve => setTimeout(resolve, 5))
  assert.equal(recorder.view.state, 'ready')
  await press('Go on'); await talk(2); said.push(null, null); await press('Stop')
  assert.equal(recorder.view.state, 'stuck')
  await press('Try again')
  assert.deepEqual([recorder.view.state, recorder.view.words], ['ready', 'some words some words'])
  await press('Send')
  assert.deepEqual([messages.view, recorder.view.words], ['record', 'some words some words']); assert.match(messages.status, /still here/)
  fails = false
  await press('Send'); assert.equal(messages.open!.id, 78)
  assert.equal(new Set(asked.filter(({ action }) => action === 'note').map(command => (command as { requestId: string }).requestId)).size, 1, 'the same note again is the same note')
  await press('‹ Back'); able(false); await press('●  Voice note'); await talk(2); await press('Stop')
  assert.equal(recorder.view.state, 'stuck', 'without what writes it down it waits')
  await press('Throw away'); assert.deepEqual([messages.view, recorder.view.state, recorder.view.seconds], ['list', 'idle', 0])
})

test('a recording stops by itself, and long talk is written down in pieces that fit', async () => {
  const sizes: number[] = []
  let hear: (samples: Float32Array) => void = () => {}
  const recorder = new VoiceRecorder({ prepare: async () => true, words: async samples => { sizes.push(samples.length / PHRASE_RATE); return 'word' } }, () => {}, async heard => { hear = heard; return () => {} })
  await recorder.record(6000)
  for (let second = 0; second < 400; second++) { for (let i = 0; i < 10; i++) hear(new Float32Array(PHRASE_RATE / 10).fill(second % 9 === 8 ? 0 : 0.3)); if (second % 20 === 0) await new Promise(resolve => setTimeout(resolve)) }
  assert.ok(await recorder.settled())
  assert.equal(recorder.view.seconds, 300); assert.match(recorder.view.problem, /five minutes/)
  assert.ok(sizes.length < 25 && Math.max(...sizes) <= 28.3, JSON.stringify(sizes))
})

test('no button of any view lies over another, and each is on the face', async () => {
  const { messages, press, rest } = tab({ list: () => threadsFrom({ threads: Array.from({ length: 20 }, (_, i) => thread(i + 1)) }) })
  messages.tick(true); await rest(); messages.tick(true); await rest()
  const check = () => {
    const buttons = messagesButtons(messages)
    buttons.forEach((a, i) => {
      assert.ok(a.x >= 32 && a.y >= 158 && a.x + a.width <= 736 && a.y + a.height <= 506, `${messages.view} ${a.label}`)
      for (const b of buttons.slice(i + 1)) assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, `${messages.view}: ${a.label} and ${b.label}`)
    })
  }
  check(); await press('{"open":1}'); check(); await press('Type'); check(); await press('123'); check(); await press('Close'); await press('Answers: the usual model'); check(); await press('‹ Back')
  await press('Speak'); check(); await press('Stop'); check(); await press('Throw away'); await press('‹ Back'); await press('New chat'); check(); await press('‹ Back'); await press('●  Voice note'); check()
  assert.deepEqual(wrap(text => text.length, 'one two three\nfour abcdefghijkl', 7), ['one two', 'three', 'four', 'abcdefg', 'hijkl'])
})

const seeing = [{ model: 'qwen3:8b', label: 'Qwen3 8B', ready: true, pictures: false }, { model: 'qwen3-vl:8b-instruct', label: 'Qwen3-VL 8B', ready: true, pictures: true }]
function lens() {
  const image = { width: 1280, height: 720 } as Drawable, taken: string[] = []
  const camera: MessagesCamera = { view: async () => { taken.push('view'); return { jpeg: JPEG, isMature: true, image } }, screen: () => async () => { taken.push('screen'); return null }, decode: async () => image }
  return { camera, taken, image }
}

test('a screenshot is taken by a press, looked at, and only then sent along', async () => {
  const { camera, taken, image } = lens()
  const { messages, asked, press, rest, talk } = tab({ responders: () => seeing }, camera)
  await messages.check(); messages.tick(true); await rest()
  await press('{"open":2}'); await press('Picture')
  assert.equal(messages.seer?.label, 'Qwen3-VL 8B')
  await press('My whole screen')
  assert.deepEqual([messages.shot, messages.count, taken], [null, null, ['screen']], 'no screen was picked')
  await press('What I see here')
  assert.deepEqual([messages.shot?.image, asked.some(command => command.action === 'send')], [image, false], 'it is shown first')
  await press('Throw away'); assert.deepEqual([messages.view, messages.shot], ['thread', null])
  await press('Picture'); await press('What I see here'); await press('Ask “What do you see?”')
  assert.deepEqual(asked.find(command => command.action === 'send'), { action: 'send', threadId: 2, text: 'What do you see in this picture?', requestId: ID, picture: { jpeg: JPEG, isMature: true } })
  assert.deepEqual([messages.view, messages.shot, messages.sent?.image], ['thread', null, image])
  // With a note that is being spoken: the recording goes on, and the next note has no old picture.
  await press('‹ Back'); await press('●  Voice note'); await talk(1)
  await press('Add a picture'); await press('What I see here'); await press('Use it')
  assert.deepEqual([messages.view, messages.recording], ['record', true])
  await press('Stop and send')
  const note = asked.find(command => command.action === 'note')
  assert.ok(note?.action === 'note' && note.picture)
  await press('‹ Back'); await press('●  Voice note'); assert.equal(messages.shot, null)
})

test('no picture where nothing reads one, none after a stop, and one taken with mature content on goes with it', async () => {
  const { camera, taken } = lens(), counting: (() => void)[] = []
  const none = tab({}, camera)
  await none.messages.check(); none.messages.tick(true); await none.rest(); await none.press('{"open":2}'); await none.press('Picture')
  assert.deepEqual(messagesButtons(none.messages).filter(b => b.off).map(b => b.label), ['What I see here', 'My whole screen'])
  const { messages, press, rest } = tab({ responders: () => seeing }, camera, () => new Promise(done => { counting.push(done) }))
  await messages.check(); messages.tick(true); await rest(); await press('{"open":2}'); await press('Picture')
  void messages.press('take-view'); await rest(); assert.equal(messages.count, 3)
  await press('Stop'); counting.forEach(done => done()); await rest()
  void messages.press('take-view'); await rest(); messages.putAway(); counting.forEach(done => done()); await rest()
  assert.deepEqual([messages.count, messages.shot, taken], [null, null, []], 'a tablet that is away takes none')
  void messages.press('take-view'); for (let i = 0; i < 3; i++) { await rest(); counting.at(-1)!() } await rest()
  assert.ok(messages.shot); messages.recheckPictures(false); assert.equal(messages.shot, null)
})

test('pictures of a conversation are fetched one after another, and one that is hidden says so', async () => {
  const { camera, image } = lens(), old = [line(1, 'USER', 'One', { picture: { isMature: false } }), line(2, 'USER', 'Two', { picture: { isMature: true } })]
  const { messages, asked, press, rest } = tab({ open: ({ threadId }) => openThreadFrom({ thread: { id: threadId, title: '', origin: 'DIRECT', responder: null }, partner: card(threadId, 'Bo'), activity: 'idle', messages: old }),
    picture: ({ messageId }) => { if (messageId === 2) throw Error('hidden'); return { jpeg: JPEG } } }, camera)
  await messages.check(); messages.tick(true); await rest(); await press('{"open":2}'); await rest()
  assert.deepEqual(messages.open!.lines.map(l => messages.pictureOf(l)), [image, 'gone'])
  assert.deepEqual(asked.filter(c => c.action === 'picture').map(c => c.action === 'picture' && c.messageId), [2, 1])
})


test('the inbox gives four rows the full width and keeps the pager separate', () => {
  const m = { view: 'list', notesOnly: false, pages: 3, onPage: [1, 2, 3, 4].map(id => ({ id })) } as unknown as Messages
  const rows = messagesButtons(m).filter(b => typeof b.press === 'object' && 'open' in b.press)
  assert.deepEqual(rows.map(row => [row.x, row.y, row.width, row.height]), [
    [32, 210, 704, 57], [32, 273, 704, 57], [32, 336, 704, 57], [32, 399, 704, 57],
  ])
  assert.deepEqual(messagesAt(m, 700, 420), { open: 4 })
  assert.equal(messagesAt(m, 470, 482), 'older')
  assert.equal(messagesAt(m, 298, 482), 'newer')
})
