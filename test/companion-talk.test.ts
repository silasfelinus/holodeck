import assert from 'node:assert/strict'
import test from 'node:test'
import { companionMode, companionTurnFromJob, parseCompanionAsk, parseCompanionChatCommand, parseCompanionTurn, spokenReply } from '../packages/scene-protocol/companion-chat.ts'
import { CompanionTalk, TALK_CARD, talkActionAt, talkButtons } from '../apps/client/src/companionTalk.ts'
import type { TalkView } from '../apps/client/src/companionTalk.ts'
import { CompanionChatClient } from '../apps/client/src/companionChatClient.ts'
import { PhraseCutter, cleanWords, downsample, whisperModelFor, WHISPER_MODELS } from '../apps/client/src/speechPhrases.ts'
import { pickVoice, spokenParts } from '../apps/client/src/companionVoice.ts'
import type { CompanionAsk, CompanionTurn } from '../packages/scene-protocol/companion-chat.ts'

const id = '0b1c2d3e-4f50-4617-8899-aabbccddeeff'

test('companion chat commands are strict and carry words only', () => {
  assert.deepEqual(parseCompanionChatCommand({ action: 'status' }), { action: 'status' })
  assert.deepEqual(parseCompanionAsk({ mode: 'standard', message: ' hi\u0007 there ', requestId: id }), { mode: 'standard', message: 'hi there', requestId: id })
  assert.throws(() => parseCompanionAsk({ mode: 'admin', message: 'hi', requestId: id }))
  assert.throws(() => parseCompanionAsk({ mode: 'standard', message: '   ', requestId: id }))
  assert.throws(() => parseCompanionAsk({ mode: 'standard', message: 'hi', requestId: 'nope' }))
  assert.throws(() => parseCompanionChatCommand({ action: 'reply', jobId: 1.5 }))
  assert.throws(() => parseCompanionChatCommand({ action: 'status', audio: 'x' }))
  assert.equal(companionMode('sabrina'), 'mature')
  assert.equal(companionMode('serendipity'), 'standard')
})

test('a Kind Robots text job reads as one turn, and only her words are kept', () => {
  assert.deepEqual(companionTurnFromJob({ id: 3, status: 'PENDING' }), { jobId: 3, state: 'waiting', reply: '' })
  assert.deepEqual(companionTurnFromJob({ id: 3, status: 'CLAIMED' }), { jobId: 3, state: 'thinking', reply: '' })
  assert.deepEqual(companionTurnFromJob({ id: 3, status: 'DONE', result: { text: '<think>secret</think> Hi!' } }), { jobId: 3, state: 'done', reply: 'Hi!' })
  assert.equal(companionTurnFromJob({ id: 3, status: 'DONE', result: { text: '<think>only thinking</think>' } }).state, 'failed')
  assert.equal(companionTurnFromJob({ id: 3, status: 'FAILED' }).state, 'failed')
  assert.equal(spokenReply('a\u202eb'), 'a b')
  assert.throws(() => parseCompanionTurn({ jobId: 3, state: 'done', reply: '' }))
  assert.equal(parseCompanionTurn({ jobId: 3, state: 'waiting', reply: 'leak' }).reply, '')
})

test('the card buttons do not overlap and every one is reachable', () => {
  for (const typing of [false, true]) {
    const view = { typing, sisters: ['serendipity', 'sabrina'] as const }
    const buttons = talkButtons({ typing, sisters: [...view.sisters] })
    for (const b of buttons) {
      assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= TALK_CARD.width && b.y + b.h <= TALK_CARD.height, b.action + ' fits on the card')
      assert.equal(talkActionAt({ typing, sisters: [...view.sisters] }, b.x + b.w / 2, b.y + b.h / 2), b.action)
    }
    for (const [i, a] of buttons.entries()) for (const b of buttons.slice(i + 1))
      assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, a.action + ' overlaps ' + b.action)
  }
  assert.equal(talkActionAt({ typing: false, sisters: ['serendipity'] }, 500, 50), null, 'no Sabrina tab when Kind Robots leaves her out')
})

function harness(options: { mature?: boolean; heard?: string | null; reply?: Partial<CompanionTurn>; voice?: boolean } = {}) {
  const asks: CompanionAsk[] = []
  const spoken: string[] = []
  const views: TalkView[] = []
  const talk = new CompanionTalk({
    chat: {
      available: () => true,
      status: async () => ({ standard: true, mature: options.mature ?? false }),
      talk: async ask => { asks.push(ask); return { jobId: 7, state: 'done', reply: 'Hello, star.', ...options.reply } },
    },
    ears: { state: 'idle', listen: async () => options.heard === undefined ? 'hi Serendipity' : options.heard, finish() {}, cancel() {} },
    voice: { available: () => options.voice ?? true, speak: async text => { spoken.push(text) }, stop() {} },
    uuid: () => id,
  }, view => views.push(view))
  return { talk, asks, spoken, views }
}

test('talking sends what was heard to the chosen sister and speaks her reply', async () => {
  const { talk, asks, spoken } = harness({ mature: true })
  await talk.setSisters(true, ['serendipity', 'sabrina'])
  await talk.press('talk')
  assert.deepEqual(asks, [{ mode: 'standard', message: 'hi Serendipity', requestId: id }])
  assert.deepEqual(spoken, ['Hello, star.'])
  assert.deepEqual(talk.snapshot.lines.map(l => l.who), ['you', 'serendipity'])
  await talk.press('sabrina')
  await talk.press('type')
  for (const key of ['h', 'i']) await talk.press(`key:${key}`)
  await talk.press('send')
  assert.equal(asks[1]!.mode, 'mature')
  assert.equal(asks[1]!.message, 'hi')
  assert.equal(talk.snapshot.typing, false)
  assert.equal(talk.snapshot.phase, 'idle')
})

test('nothing is sent signed out, to a sister Kind Robots left out, or when nothing was heard', async () => {
  const signedOut = harness()
  await signedOut.talk.setSisters(false, [])
  await signedOut.talk.press('talk')
  assert.equal(signedOut.asks.length, 0)
  assert.match(signedOut.talk.snapshot.status, /Sign in/)
  const family = harness()
  await family.talk.setSisters(true, ['serendipity'])
  await family.talk.press('sabrina')
  assert.equal(family.talk.snapshot.slug, 'serendipity')
  const silent = harness({ heard: null })
  await silent.talk.setSisters(true, ['serendipity'])
  await silent.talk.press('talk')
  assert.equal(silent.asks.length, 0)
})

test('a headset with no voice keeps her reply as words on the card', async () => {
  const { talk, spoken } = harness({ voice: false })
  await talk.setSisters(true, ['serendipity'])
  await talk.press('talk')
  assert.equal(spoken.length, 0)
  assert.equal(talk.snapshot.lines.at(-1)?.text, 'Hello, star.')
  assert.equal(talk.snapshot.phase, 'idle')
})

test('the chat client waits for the reply and stops when the sign-in changes', async () => {
  let live = true
  const states = ['waiting', 'thinking', 'done']
  const posted: unknown[] = []
  const client = new CompanionChatClient(() => live ? { origin: 'https://room.test', bearer: 'a.b.1', current: () => live } : null, async (input, init) => {
    assert.equal(String(input), 'https://room.test/account/companion-chat')
    const body = JSON.parse(String(init?.body))
    posted.push(body)
    const state = body.action === 'ask' ? 'waiting' : states.shift()!
    return Response.json({ jobId: 5, state, reply: state === 'done' ? 'Done.' : '' })
  }, async () => {})
  const seen: string[] = []
  const turn = await client.talk({ mode: 'standard', message: 'hi', requestId: id }, t => seen.push(t.state))
  assert.equal(turn.reply, 'Done.')
  assert.deepEqual(seen, ['waiting', 'waiting', 'thinking', 'done'])
  states.push('waiting', 'waiting')
  const pending = client.talk({ mode: 'standard', message: 'again', requestId: id })
  live = false
  await assert.rejects(pending)
})

test('speech is cut into phrases and Whisper\'s stock lines are dropped', () => {
  const frame = (value: number) => Float32Array.from({ length: 512 }, (_, i) => i % 2 ? value : -value)
  const cutter = new PhraseCutter({ silenceMs: 300 })
  const events = []
  for (let i = 0; i < 20; i++) events.push(...cutter.feed(frame(.001)))
  for (let i = 0; i < 30; i++) events.push(...cutter.feed(frame(.2)))
  for (let i = 0; i < 12; i++) events.push(...cutter.feed(frame(.001)))
  assert.deepEqual(events.map(e => e.kind), ['speech', 'phrase'])
  const tap = new PhraseCutter()
  for (let i = 0; i < 4; i++) tap.feed(frame(.3))
  assert.equal(tap.flush(), null, 'a click is not a phrase')
  assert.equal(downsample(new Float32Array(48_000), 48_000).length, 16_000)
  assert.equal(cleanWords('[BLANK_AUDIO]'), '')
  assert.equal(cleanWords('Thank you for watching.', 500), '')
  assert.equal(cleanWords(' Tell me  a story. '), 'Tell me a story.')
  assert.equal(whisperModelFor('Mozilla/5.0 (X11; Linux x86_64; Quest 2) OculusBrowser/36.0', 8), WHISPER_MODELS.small)
  assert.equal(whisperModelFor('Mozilla/5.0 (Windows NT 10.0) Chrome/142', 16), WHISPER_MODELS.standard)
})

test('her voice prefers an English voice and reads long replies in parts', () => {
  assert.equal(pickVoice([{ name: 'Deutsch', lang: 'de-DE', localService: true }]), null)
  assert.equal(pickVoice([{ name: 'Google UK English Male', lang: 'en-GB', localService: true }, { name: 'Microsoft Aria', lang: 'en-US', localService: true }])?.name, 'Microsoft Aria')
  const parts = spokenParts('Hi there. ' + 'word '.repeat(80) + 'end!')
  assert.equal(parts[0], 'Hi there.')
  assert.ok(parts.every(p => p.length <= 220))
})
