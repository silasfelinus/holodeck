import { test } from 'node:test'
import assert from 'node:assert/strict'
import { decodeGameFrame, encodeGameFrame, GAMES, GAME_KEYS, gameOwnsPath, parseGameCommand, parseGameEvent, parseGameRequest } from '../packages/scene-protocol/games.ts'
import type { GameEvent, GameId } from '../packages/scene-protocol/games.ts'
import { GameHub, GAME_BACKLOG, MAX_GAMES } from '../apps/room-service/games.ts'
import type { GameConnection } from '../apps/room-service/games.ts'
import { findGameBrowser } from '../apps/room-service/game-browser.ts'
import type { GameHost, GameSink } from '../apps/room-service/game-browser.ts'
import { DIALOG_CARD, dialogButtonAt, surfacePoint, touchDepth } from '../apps/client/src/gameSurfaceLayout.ts'

test('a client names a game and never an address', () => {
  assert.deepEqual(parseGameRequest({ game: 'slime-city', codecs: ['h264', 'vp8'] }), { game: 'slime-city', codecs: ['h264', 'vp8'] })
  for (const bad of [{ game: '/admin', codecs: ['vp8'] }, { game: 'constructor', codecs: ['vp8'] }, { game: 'slime-city', codecs: [] }, { game: 'slime-city', codecs: ['vp8', 'vp8'] },
    { game: 'slime-city', codecs: ['vp8'], url: 'https://example.com' }, null, 'slime-city']) assert.throws(() => parseGameRequest(bad))
  for (const [id, { path, within }] of Object.entries(GAMES)) {
    if (id.startsWith('arcade-')) {
      assert.equal(path, '/play/arcade?game=' + id.slice('arcade-'.length))
      assert.match(path, /^\/play\/arcade\?game=[a-z-]+$/)
      assert.deepEqual(within, ['/play/arcade'])
    } else {
      assert.match(path, /^\/(play\/[a-z-]+|art)$/)
      assert.ok((within as readonly string[]).includes(path))
    }
  }
  assert.ok(gameOwnsPath('slime-city', '/play/slime-city') && gameOwnsPath('slime-city', '/play/slime-city/tower') && gameOwnsPath('slime-city', '/play/slime-city-pvp'))
  for (const path of ['/', '/play', '/play/superfamous', '/admin/slime-city', '/play/slime-cityhall']) assert.equal(gameOwnsPath('slime-city', path), false, path)
})

test('commands are read strictly', () => {
  for (const good of [{ type: 'home' }, { type: 'refresh' }, { type: 'dialog', accept: true }, { type: 'move', x: 0, y: 1 }, { type: 'button', button: 'left', down: true, x: 0.5, y: 0.5 },
    { type: 'wheel', dx: 0, dy: -1 }, { type: 'key', code: 'KeyA', down: true }, { type: 'text', text: 'é' }]) assert.deepEqual(parseGameCommand(good), good)
  for (const bad of [{ type: 'start', monitor: 0 }, { type: 'share', on: true }, { type: 'move', x: 2, y: 0 }, { type: 'key', code: 'F12', down: true }, { type: 'key', code: 'MetaLeft', down: true },
    { type: 'key', code: 'toString', down: true }, { type: 'home', url: '/admin' }, { type: 'eval' }, null]) assert.throws(() => parseGameCommand(bad))
  assert.deepEqual(GAME_KEYS.Digit1, ['1', '!', 49])
})

test('pictures and sound go through the wire format whole', () => {
  for (const frame of [{ kind: 'video', key: true, timestamp: 1234, data: new Uint8Array([1, 2, 3]) }, { kind: 'audio', key: false, timestamp: 9, data: new Uint8Array([4]) }] as const) {
    const bytes = encodeGameFrame(frame)
    assert.deepEqual(decodeGameFrame(bytes.buffer as ArrayBuffer), { ...frame })
  }
  assert.throws(() => decodeGameFrame(new Uint8Array([9, 0, 0, 0, 0, 1]).buffer))
  assert.throws(() => parseGameEvent({ type: 'game-video', codec: 'hevc', width: 1280, height: 800 }))
  assert.throws(() => parseGameEvent({ type: 'game-dialog', message: 'x'.repeat(401), choice: true }))
})

function fixture(graceMs = 50) {
  const opened: { game: GameId; bearer: string; sink: GameSink; inputs: unknown[]; keys: number; closed: boolean }[] = []
  const host: GameHost = {
    async open(game, bearer, _codecs, sink) {
      const page = { game, bearer, sink, inputs: [] as unknown[], keys: 0, closed: false }
      opened.push(page)
      return { input: command => { page.inputs.push(command) }, keyPicture: () => { page.keys++ }, close: () => { page.closed = true } }
    },
    close() {},
  }
  const hub = new GameHub(host, graceMs)
  const connect = (actorId: number) => {
    const conn = { id: String(actorId), actorId, events: [] as GameEvent[], frames: [] as Uint8Array[], queued: 0, closed: false,
      send(event: GameEvent) { conn.events.push(event) }, sendFrame(frame: Uint8Array) { conn.frames.push(frame) }, buffered: () => conn.queued, close() { conn.closed = true } }
    return conn satisfies GameConnection as typeof conn
  }
  return { hub, opened, connect }
}
const tick = () => new Promise(resolve => setTimeout(resolve, 5))
const picture = (key: boolean) => ({ kind: 'video' as const, key, timestamp: 1, data: new Uint8Array([1]) })

test('one private game per account: its pictures go to nobody else, and a second device takes over', async () => {
  const { hub, opened, connect } = fixture()
  const a = connect(1), b = connect(2)
  hub.admit(a, 'token-a', 'slime-city', ['vp8']); hub.admit(b, 'token-b', 'slime-city', ['vp8'])
  await tick()
  assert.deepEqual(opened.map(page => page.bearer), ['token-a', 'token-b'], 'a page each, never shared')
  opened[0]!.sink.playing(); opened[0]!.sink.frame(picture(true))
  assert.equal(a.frames.length, 1); assert.equal(b.frames.length, 0)
  assert.ok(hub.command(b, { type: 'home' }))
  assert.equal(opened[0]!.inputs.length, 0)
  const again = connect(1)
  hub.admit(again, 'token-a', 'slime-city', ['vp8'])
  assert.deepEqual(a.events.at(-1), { type: 'game-ended', reason: 'replaced' })
  assert.ok(a.closed && !opened[0]!.closed && opened.length === 2, 'the same page goes on')
  assert.equal(hub.command(a, { type: 'home' }), false)
})

test('a short drop finds the game where it was; a long one closes it', async () => {
  const { hub, opened, connect } = fixture()
  const first = connect(1)
  hub.admit(first, 't', 'superfamous', ['h264', 'vp8'])
  await tick()
  opened[0]!.sink.playing(); opened[0]!.sink.video({ codec: 'vp8', width: 1280, height: 800 })
  hub.leave(first)
  const second = connect(1)
  hub.admit(second, 't', 'superfamous', ['h264', 'vp8'])
  assert.equal(opened.length, 1)
  assert.deepEqual(second.events.map(event => event.type), ['game-state', 'game-video'], 'told what it missed')
  assert.equal(opened[0]!.keys, 1, 'and gets a whole picture at once')
  opened[0]!.sink.frame(picture(false))
  assert.equal(second.frames.length, 0, 'nothing it could not decode')
  hub.leave(second)
  await new Promise(resolve => setTimeout(resolve, 90))
  assert.ok(opened[0]!.closed && hub.playing === 0)
})

test('getting up, another game and a lost sign-in all close the page', async () => {
  const { hub, opened, connect } = fixture()
  const conn = connect(1)
  hub.admit(conn, 't', 'slime-city', ['vp8']); await tick()
  hub.leave(conn)
  hub.admit(conn, 't', 'superfamous', ['vp8']); await tick()
  assert.ok(opened[0]!.closed && !opened[1]!.closed)
  hub.end(conn)
  assert.ok(opened[1]!.closed && hub.playing === 0)
  hub.admit(conn, 't', 'slime-city', ['vp8']); await tick()
  hub.deny(1)
  assert.ok(opened[2]!.closed && conn.closed)
  assert.deepEqual(conn.events.at(-1), { type: 'game-ended', reason: 'denied' })
})

test('the PC opens only so many, and an empty chair gives way first', async () => {
  const { hub, connect } = fixture(10_000)
  const seats = Array.from({ length: MAX_GAMES }, (_, i) => connect(i + 1))
  for (const seat of seats) hub.admit(seat, 't', 'slime-city', ['vp8'])
  const extra = connect(99)
  hub.admit(extra, 't', 'slime-city', ['vp8'])
  assert.deepEqual(extra.events.at(-1), { type: 'game-ended', reason: 'busy' })
  hub.leave(seats[0]!)
  hub.admit(extra, 't', 'slime-city', ['vp8'])
  assert.deepEqual(extra.events.at(-1), { type: 'game-state', phase: 'opening' })
  hub.shutdown()
  assert.deepEqual(extra.events.at(-1), { type: 'game-ended', reason: 'host-stopped' })
})

test('a slow headset skips to a whole picture, and a flood of input ends the connection', async () => {
  const { hub, opened, connect } = fixture()
  const conn = connect(1)
  hub.admit(conn, 't', 'slime-city', ['vp8']); await tick()
  const { sink } = opened[0]!
  sink.frame(picture(true)); conn.queued = GAME_BACKLOG + 1; sink.frame(picture(false)); conn.queued = 0; sink.frame(picture(false)); sink.frame(picture(true))
  assert.equal(conn.frames.length, 2)
  assert.ok(opened[0]!.keys >= 1)
  let kept = true
  for (let i = 0; i < 1500 && kept; i++) kept = hub.command(conn, { type: 'button', button: 'left', down: i % 2 === 0, x: 0, y: 0 })
  assert.equal(kept, false)
})

test('a page that will not open says so', async () => {
  const hub = new GameHub({ open: async () => { throw new Error('no browser') }, close() {} })
  const events: GameEvent[] = []
  hub.admit({ id: 'x', actorId: 1, send: event => { events.push(event) }, sendFrame() {}, buffered: () => 0, close() {} }, 't', 'slime-city', ['vp8'])
  await tick()
  assert.deepEqual(events.at(-1), { type: 'game-state', phase: 'failed' })
})

test('Chrome is used first, and Edge on a PC without it', () => {
  const env = { ProgramFiles: 'C:\\Program Files', 'ProgramFiles(x86)': 'C:\\Program Files (x86)', LOCALAPPDATA: 'C:\\Users\\s\\AppData\\Local' }
  const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', chrome = 'C:\\Users\\s\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe'
  assert.equal(findGameBrowser(env, 'win32', path => path === edge || path === chrome), chrome)
  assert.equal(findGameBrowser(env, 'win32', path => path === edge), edge)
  assert.equal(findGameBrowser(env, 'win32', () => false), undefined)
  assert.equal(findGameBrowser({ ...env, HOLODECK_GAME_BROWSER: 'D:\\x.exe' }, 'win32', path => path === chrome), undefined, 'a named browser that is not there is not replaced')
})

test('touching the picture presses once, from the front only', () => {
  const size = { width: 1.6, height: 1 }
  assert.deepEqual(surfacePoint(0.25, 0.75), { x: 0.25, y: 0.25 })
  assert.equal(touchDepth([0, 0, -0.2], size, false), null)
  assert.deepEqual(touchDepth([0, 0, -0.05], size, false), { at: { x: 0.5, y: 0.5 }, pressed: false })
  assert.equal(touchDepth([0, 0, -0.004], size, false)!.pressed, true)
  assert.equal(touchDepth([0, 0, -0.015], size, true)!.pressed, true, 'it does not chatter')
  assert.equal(touchDepth([0, 0, -0.03], size, true)!.pressed, false)
  assert.equal(touchDepth([0, 0, 0.08], size, false), null, 'a hand under the table presses nothing')
  assert.equal(touchDepth([0.9, 0, 0], size, false), null)
})

test('a page question is answered on its own two buttons', () => {
  const at = (u: number, v: number) => [(u - 0.5) * DIALOG_CARD.width + 0.5, (v - 0.5) * DIALOG_CARD.height + 0.5] as const
  assert.equal(dialogButtonAt(...at(0.25, 0.83), true), false)
  assert.equal(dialogButtonAt(...at(0.75, 0.83), true), true)
  assert.equal(dialogButtonAt(...at(0.25, 0.83), false), true)
  assert.equal(dialogButtonAt(...at(0.5, 0.3), true), null)
  assert.equal(dialogButtonAt(0.02, 0.02, true), null)
})
