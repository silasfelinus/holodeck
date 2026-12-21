import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DESKTOP_KEYS, decodeDesktopFrame, encodeDesktopFrame, parseDesktopCommand, parseDesktopEvent, parseDesktopShare } from '../packages/scene-protocol/desktop.ts'
import type { DesktopState } from '../packages/scene-protocol/desktop.ts'
import { FlvDemuxer, IvfDemuxer, desktopArgs, desktopAttempts, desktopQuality, ffmpegDesktopSource } from '../apps/room-service/desktop-stream.ts'
import type { DesktopSource, DesktopSourceEvents, DesktopUnit } from '../apps/room-service/desktop-stream.ts'
import { parseLayout, virtualPoint } from '../apps/room-service/desktop-input.ts'
import type { DesktopInput, DesktopLayout } from '../apps/room-service/desktop-input.ts'
import { DESKTOP_BACKLOG, DesktopHub, DesktopRefusal } from '../apps/room-service/desktop.ts'
import type { DesktopConnection } from '../apps/room-service/desktop.ts'

test('desktop commands are parsed strictly: fractions, an allowlist of keys, printable text', () => {
  assert.deepEqual(parseDesktopCommand({ type: 'move', x: 0.25, y: 1 }), { type: 'move', x: 0.25, y: 1 })
  assert.deepEqual(parseDesktopCommand({ type: 'button', button: 'right', down: true, x: 0, y: 0.5 }), { type: 'button', button: 'right', down: true, x: 0, y: 0.5 })
  assert.deepEqual(parseDesktopCommand({ type: 'key', code: 'KeyA', down: false }), { type: 'key', code: 'KeyA', down: false })
  assert.deepEqual(parseDesktopCommand({ type: 'text', text: 'héllo ✓' }), { type: 'text', text: 'héllo ✓' })
  assert.deepEqual(parseDesktopCommand({ type: 'start', monitor: 1 }), { type: 'start', monitor: 1 })
  for (const bad of [
    { type: 'move', x: 1.01, y: 0 }, { type: 'move', x: 0, y: Number.NaN }, { type: 'move', x: 0, y: 0, extra: 1 },
    { type: 'button', button: 'fourth', down: true, x: 0, y: 0 }, { type: 'wheel', dx: 0, dy: 0 }, { type: 'wheel', dx: 0, dy: 11 },
    { type: 'key', code: 'constructor', down: true }, { type: 'key', code: 'Power', down: true }, { type: 'key', code: 'KeyA', down: 1 },
    { type: 'text', text: 'a\nb' }, { type: 'text', text: '' }, { type: 'text', text: 'x'.repeat(33) }, { type: 'text', text: '\u202eevil' },
    { type: 'start', monitor: -1 }, { type: 'start', monitor: 8 }, { type: 'run', command: 'calc.exe' }, { type: 'stop', now: true }, null, 'stop',
  ]) assert.throws(() => parseDesktopCommand(bad), JSON.stringify(bad))
  assert.equal(Object.keys(DESKTOP_KEYS).length > 100, true)
  for (const [vk] of Object.values(DESKTOP_KEYS)) assert.ok(Number.isInteger(vk) && vk > 0 && vk < 255)
  assert.deepEqual(DESKTOP_KEYS.F12, [0x7b, 0])
  assert.deepEqual(DESKTOP_KEYS.ArrowUp, [0x26, 1])
})

test('desktop events and frames round-trip, and malformed ones are refused', () => {
  const state: DesktopState = { type: 'desktop-state', role: 'owner', running: true, sharing: false, guestControl: false, control: true,
    monitor: 0, monitors: [{ width: 2560, height: 1440, primary: true }], viewers: 0, note: '' }
  assert.deepEqual(parseDesktopEvent(state), state)
  assert.throws(() => parseDesktopEvent({ ...state, note: 'rm -rf' }))
  assert.throws(() => parseDesktopEvent({ ...state, monitors: [{ width: 0, height: 1, primary: true }] }))
  assert.deepEqual(parseDesktopEvent({ type: 'desktop-config', codec: 'avc1.64001f', description: 'AWQAH/8=' }), { type: 'desktop-config', codec: 'avc1.64001f', description: 'AWQAH/8=' })
  assert.throws(() => parseDesktopEvent({ type: 'desktop-config', codec: 'hev1.1.6.L93', description: null }))
  assert.deepEqual(parseDesktopEvent({ type: 'desktop-ended', reason: 'owner-left' }), { type: 'desktop-ended', reason: 'owner-left' })
  assert.deepEqual(parseDesktopShare({ type: 'desktop-share', roomId: 'r', available: true, canHost: false, sharing: true }),
    { type: 'desktop-share', roomId: 'r', available: true, canHost: false, sharing: true })
  const frame = encodeDesktopFrame(true, 123456, new Uint8Array([9, 8, 7]))
  const back = decodeDesktopFrame(frame.buffer as ArrayBuffer)
  assert.deepEqual([back.key, back.timestamp, [...back.data]], [true, 123456, [9, 8, 7]])
  assert.throws(() => decodeDesktopFrame(new Uint8Array(5).buffer))
  assert.throws(() => decodeDesktopFrame(new Uint8Array([2, 0, 0, 0, 0, 1]).buffer))
})

function flvTag(type: number, timestamp: number, body: number[]) {
  const tag = Buffer.alloc(11 + body.length + 4)
  tag[0] = type
  tag.writeUIntBE(body.length, 1, 3)
  tag.writeUIntBE(timestamp & 0xffffff, 4, 3)
  tag[7] = timestamp >>> 24
  Buffer.from(body).copy(tag, 11)
  tag.writeUInt32BE(11 + body.length, 11 + body.length)
  return tag
}
test('FLV tags become one configuration and exact pictures, however the bytes are split', () => {
  const avcc = [1, 0x64, 0x00, 0x1f, 0xff, 0xe1, 0, 0]
  const stream = Buffer.concat([
    Buffer.from([0x46, 0x4c, 0x56, 1, 1, 0, 0, 0, 9, 0, 0, 0, 0]),
    flvTag(18, 0, [2, 0, 10]), // script data is skipped
    flvTag(9, 0, [0x17, 0, 0, 0, 0, ...avcc]),
    flvTag(9, 0, [0x17, 1, 0, 0, 0, 0, 0, 0, 2, 0x65, 0x88]),
    flvTag(9, 33, [0x27, 1, 0, 0, 0, 0, 0, 0, 1, 0x41]),
    flvTag(9, 0x01000042, [0x27, 1, 0, 0, 0, 0, 0, 0, 1, 0x42]),
  ])
  for (const step of [stream.length, 7, 1]) {
    const configs: string[] = [], units: DesktopUnit[] = []
    const demux = new FlvDemuxer({ config: c => configs.push(c.codec + ':' + c.description!.length), unit: u => units.push(u) })
    for (let at = 0; at < stream.length; at += step) demux.push(stream.subarray(at, at + step))
    assert.deepEqual(configs, ['avc1.64001f:8'])
    assert.deepEqual(units.map(u => [u.key, u.timestamp, [...u.data]]), [
      [true, 0, [0, 0, 0, 2, 0x65, 0x88]], [false, 33, [0, 0, 0, 1, 0x41]], [false, 0x01000042, [0, 0, 0, 1, 0x42]]])
    assert.equal(demux.failed, false)
  }
  const bad = new FlvDemuxer({ config() {}, unit() { assert.fail('no picture from a broken stream') } })
  bad.push(Buffer.from('not an flv stream at all'))
  assert.equal(bad.failed, true)
})

test('IVF frames carry VP8 pictures with key flags and millisecond times', () => {
  const header = Buffer.alloc(32)
  header.write('DKIF'); header.writeUInt16LE(32, 6); header.write('VP80', 8); header.writeUInt32LE(30, 16); header.writeUInt32LE(1, 20)
  const frame = (pts: number, bytes: number[]) => {
    const row = Buffer.alloc(12 + bytes.length)
    row.writeUInt32LE(bytes.length, 0); row.writeBigUInt64LE(BigInt(pts), 4); Buffer.from(bytes).copy(row, 12)
    return row
  }
  const stream = Buffer.concat([header, frame(0, [0x10, 1, 2]), frame(3, [0x11, 3])])
  const units: DesktopUnit[] = []
  let codec = ''
  const demux = new IvfDemuxer({ config: c => { codec = c.codec }, unit: u => units.push(u) })
  for (let at = 0; at < stream.length; at += 5) demux.push(stream.subarray(at, at + 5))
  assert.equal(codec, 'vp8')
  assert.deepEqual(units.map(u => [u.key, u.timestamp, u.data.length]), [[true, 0, 3], [false, 100, 2]])
})

test('capture arguments are built from numbers only, best method first', () => {
  const quality = { fps: 30, height: 1080, kbps: 6000 }
  const monitor = { x: -2560, y: 0, width: 2560, height: 1440, primary: false, dxgi: 1 }
  assert.deepEqual(desktopAttempts('win32', 'auto', monitor), [['ddagrab', 'nvenc'], ['ddagrab', 'x264'], ['gdigrab', 'nvenc'], ['gdigrab', 'x264']])
  assert.deepEqual(desktopAttempts('win32', 'auto', { ...monitor, dxgi: undefined }), [['gdigrab', 'nvenc'], ['gdigrab', 'x264']])
  assert.deepEqual(desktopAttempts('linux', 'auto', monitor), [])
  assert.deepEqual(desktopAttempts('linux', 'test', monitor), [['test', 'x264']])
  assert.throws(() => desktopAttempts('win32', 'screen;calc', monitor))
  const scaled = desktopArgs('ddagrab', 'nvenc', monitor, quality)
  assert.ok(scaled.includes('ddagrab=output_idx=1:framerate=30:draw_mouse=1,hwdownload,format=bgra'))
  assert.deepEqual(scaled.slice(-4), ['-flush_packets', '1', '-f', 'flv', 'pipe:1'].slice(-4))
  // A monitor no taller than the limit goes from the GPU straight to NVENC.
  const direct = desktopArgs('ddagrab', 'nvenc', { ...monitor, height: 1080, width: 1920 }, quality)
  assert.ok(direct.includes('ddagrab=output_idx=1:framerate=30:draw_mouse=1') && !direct.includes('-vf'))
  const gdi = desktopArgs('gdigrab', 'x264', monitor, quality)
  assert.deepEqual(gdi.slice(gdi.indexOf('-offset_x'), gdi.indexOf('-i') + 2), ['-offset_x', '-2560', '-offset_y', '0', '-video_size', '2560x1440', '-i', 'desktop'])
  assert.throws(() => desktopArgs('gdigrab', 'x264', { ...monitor, width: 2560.5 }, quality))
  assert.throws(() => desktopArgs('ddagrab', 'nvenc', { ...monitor, dxgi: undefined }, quality))
  assert.deepEqual(desktopQuality({}), quality)
  assert.deepEqual(desktopQuality({ HOLODECK_DESKTOP_FPS: '60', HOLODECK_DESKTOP_HEIGHT: '720', HOLODECK_DESKTOP_KBPS: '4000' }), { fps: 60, height: 720, kbps: 4000 })
  assert.throws(() => desktopQuality({ HOLODECK_DESKTOP_FPS: '30; rm' }))
  assert.throws(() => ffmpegDesktopSource('ffmpeg'), /absolute/)
})

test('a host with no way to capture reports failure instead of hanging', async () => {
  const source = ffmpegDesktopSource(process.execPath, { platform: 'linux', mode: 'auto', log() {} })
  const failed = await new Promise<boolean>(resolve => source.start({ x: 0, y: 0, width: 1280, height: 720, primary: true },
    { config() {}, unit() {}, ended: resolve }))
  assert.equal(failed, true)
})

test('monitor layout and pointer mapping: fractions of one monitor land on the right virtual-desktop point', () => {
  const layout = parseLayout('{"v":[-1920,0,4480,1440],"m":[[-1920,0,1920,1080,0,1],[0,0,2560,1440,1,0]]}')
  assert.deepEqual(layout.monitors.map(m => [m.x, m.width, m.primary, m.dxgi]), [[0, 2560, true, 0], [-1920, 1920, false, 1]])
  const [primary, left] = layout.monitors
  assert.deepEqual(virtualPoint(layout.virtual, primary!, 0, 0), [Math.round(1920 * 65535 / 4479), 0])
  assert.deepEqual(virtualPoint(layout.virtual, primary!, 1, 1), [65535, 65535])
  assert.deepEqual(virtualPoint(layout.virtual, left!, 0, 0), [0, 0])
  assert.deepEqual(virtualPoint(layout.virtual, left!, 1, 1), [Math.round(1919 * 65535 / 4479), Math.round(1079 * 65535 / 1439)])
  // Out-of-range input never leaves the monitor.
  assert.deepEqual(virtualPoint(layout.virtual, left!, 7, -3), virtualPoint(layout.virtual, left!, 1, 0))
  assert.deepEqual(parseLayout('{"v":[0,0,1920,1080],"m":[[0,0,1920,1080,1,-1]]}').monitors[0], { x: 0, y: 0, width: 1920, height: 1080, primary: true })
  for (const bad of ['{}', '{"v":[0,0,1,1],"m":[]}', '{"v":[0,0,1920,1080],"m":[[0,0,1920,1080,1]]}', '{"v":[0,0,1920,1080],"m":[[0,0,"1920",1080,1,0]]}'])
    assert.throws(() => parseLayout(bad))
})

// A scripted host: capture that the test drives by hand, and input that records what reached "Windows".
function fakeHost(ready = true) {
  const sent: string[] = []
  const captures: { monitor: number; events: DesktopSourceEvents; stopped: boolean }[] = []
  const layout: DesktopLayout = { virtual: { x: 0, y: 0, width: 3840, height: 1080 },
    monitors: [{ x: 0, y: 0, width: 1920, height: 1080, primary: true, dxgi: 0 }, { x: 1920, y: 0, width: 1920, height: 1080, primary: false, dxgi: 1 }] }
  let closed = 0
  const input: DesktopInput = {
    async layout() { return layout }, ready: () => ready,
    move: (x, y) => { sent.push('move ' + x + ' ' + y) }, button: (b, d) => { sent.push('button ' + b + ' ' + d) },
    wheel: (dx, dy) => { sent.push('wheel ' + dx + ' ' + dy) }, key: (vk, e, d) => { sent.push('key ' + vk + ' ' + e + ' ' + d) },
    text: t => { sent.push('text ' + t) }, releaseAll() { sent.push('release') }, close() { closed++ },
  }
  const source: DesktopSource = { start(monitor, events) {
    const capture = { monitor: layout.monitors.indexOf(monitor), events, stopped: false }
    captures.push(capture)
    return { stop() { capture.stopped = true } }
  } }
  return { host: { source, input }, sent, captures, closes: () => closed }
}
function connection(role: 'owner' | 'viewer', actorId: number, roomId = 'room-a') {
  const messages: any[] = [], frames: Uint8Array[] = []
  let closed = false, backlog = 0
  const conn: DesktopConnection = { id: role + '-' + actorId + '-' + Math.random(), actorId, roomId, role,
    send: m => { messages.push(m) }, sendFrame: f => { frames.push(f) }, buffered: () => backlog, close: () => { closed = true } }
  return { conn, messages, frames, closed: () => closed, setBacklog(n: number) { backlog = n },
    state: () => messages.filter(m => m.type === 'desktop-state').at(-1) as DesktopState }
}
const unit = (key: boolean, timestamp: number): DesktopUnit => ({ key, timestamp, data: Buffer.from([timestamp & 255]) })

test('nothing is captured until the owner starts it, and the owner controls the pointer and keys', async () => {
  const { host, sent, captures } = fakeHost()
  const hub = new DesktopHub(host)
  const owner = connection('owner', 1)
  await hub.admit(owner.conn)
  assert.equal(captures.length, 0)
  assert.deepEqual([owner.state().running, owner.state().control, owner.state().monitors.length], [false, false, 2])
  hub.command(owner.conn, { type: 'move', x: 0.5, y: 0.5 }) // ignored: not running
  assert.deepEqual(sent, [])
  hub.command(owner.conn, { type: 'start', monitor: 1 })
  assert.equal(owner.state().note, 'starting')
  captures[0]!.events.config({ codec: 'avc1.64001f', description: Buffer.from([1, 2, 3]) })
  captures[0]!.events.unit(unit(false, 1)) // no picture before a key frame
  captures[0]!.events.unit(unit(true, 2))
  captures[0]!.events.unit(unit(false, 3))
  assert.deepEqual(owner.messages.find(m => m.type === 'desktop-config'), { type: 'desktop-config', codec: 'avc1.64001f', description: 'AQID' })
  assert.deepEqual(owner.frames.map(f => [f[0], f[4]]), [[1, 2], [0, 3]])
  assert.deepEqual([owner.state().running, owner.state().control, owner.state().note, owner.state().monitor], [true, true, '', 1])
  // The second monitor starts at x=1920 of a 3840-wide desktop.
  hub.command(owner.conn, { type: 'button', button: 'left', down: true, x: 0, y: 0 })
  hub.command(owner.conn, { type: 'key', code: 'ShiftLeft', down: true })
  hub.command(owner.conn, { type: 'text', text: 'Hi' })
  hub.command(owner.conn, { type: 'wheel', dx: 0, dy: -2 })
  hub.command(owner.conn, { type: 'button', button: 'right', down: false, x: 1, y: 1 }) // never pressed: only the move
  assert.deepEqual(sent, ['move ' + Math.round(1920 * 65535 / 3839) + ' 0', 'button 0 true', 'key 160 false true', 'text Hi', 'wheel 0 -2', 'move 65535 65535'])
  // Switching monitor restarts capture and lets go of what was held.
  sent.length = 0
  hub.command(owner.conn, { type: 'start', monitor: 0 })
  assert.equal(captures[0]!.stopped, true)
  assert.deepEqual(sent, ['button 0 false', 'key 160 false false'])
  captures[0]!.events.unit(unit(true, 9)) // a late picture from the old capture goes nowhere
  assert.equal(owner.frames.length, 2)
  assert.throws(() => hub.command(owner.conn, { type: 'start', monitor: 5 }), DesktopRefusal)
})

test('private by default: sharing is explicit, view-only unless granted, and ends with stop, revoke or the owner leaving', async () => {
  const { host, sent, captures, closes } = fakeHost()
  const shared: string[] = []
  const hub = new DesktopHub(host, (roomId, on) => shared.push(roomId + ':' + on))
  const owner = connection('owner', 1)
  const guest = connection('viewer', 2)
  await hub.admit(owner.conn)
  await assert.rejects(hub.admit(guest.conn), DesktopRefusal) // not shared
  assert.throws(() => hub.command(owner.conn, { type: 'share', on: true }), DesktopRefusal) // nothing running to share
  hub.command(owner.conn, { type: 'start', monitor: 0 })
  captures[0]!.events.config({ codec: 'avc1.64001f', description: Buffer.from([1]) })
  captures[0]!.events.unit(unit(true, 1))
  await assert.rejects(hub.admit(guest.conn), DesktopRefusal)
  hub.command(owner.conn, { type: 'share', on: true })
  assert.deepEqual(shared, ['room-a:true'])
  assert.equal(hub.sharedWith('room-a'), true)
  assert.equal(hub.sharedWith('room-b'), false)
  await assert.rejects(hub.admit(connection('viewer', 3, 'room-b').conn), DesktopRefusal) // another room never sees it
  await hub.admit(guest.conn)
  assert.equal(guest.messages[0].type, 'desktop-config')
  assert.deepEqual([guest.state().role, guest.state().control, owner.state().viewers], ['viewer', false, 1])
  captures[0]!.events.unit(unit(false, 2)) // the guest waits for a key frame
  captures[0]!.events.unit(unit(true, 3))
  assert.deepEqual(guest.frames.map(f => f[4]), [3])
  // View-only: input and owner commands from a guest are refused and reach nothing.
  assert.throws(() => hub.command(guest.conn, { type: 'move', x: 0.5, y: 0.5 }), DesktopRefusal)
  assert.throws(() => hub.command(guest.conn, { type: 'guest-control', on: true }), DesktopRefusal)
  assert.throws(() => hub.command(guest.conn, { type: 'stop' }), DesktopRefusal)
  assert.deepEqual(sent, [])
  // Granted control, then revoked: held keys are released at once.
  hub.command(owner.conn, { type: 'guest-control', on: true })
  assert.equal(guest.state().control, true)
  hub.command(guest.conn, { type: 'key', code: 'KeyA', down: true })
  hub.command(owner.conn, { type: 'guest-control', on: false })
  assert.deepEqual(sent, ['key 65 false true', 'key 65 false false'])
  assert.throws(() => hub.command(guest.conn, { type: 'key', code: 'KeyA', down: true }), DesktopRefusal)
  // Share off: the guest is told and disconnected; a new share starts view-only again.
  hub.command(owner.conn, { type: 'guest-control', on: true })
  hub.command(owner.conn, { type: 'share', on: false })
  assert.deepEqual([guest.messages.at(-1), guest.closed()], [{ type: 'desktop-ended', reason: 'share-ended' }, true])
  assert.throws(() => hub.command(owner.conn, { type: 'guest-control', on: true }), DesktopRefusal)
  hub.command(owner.conn, { type: 'share', on: true })
  assert.equal(owner.state().guestControl, false)
  // Stop ends capture and the share together.
  const second = connection('viewer', 2)
  await hub.admit(second.conn)
  hub.command(owner.conn, { type: 'stop' })
  assert.deepEqual([captures[0]!.stopped, owner.state().running, owner.state().sharing, second.closed()], [true, false, false, true])
  assert.deepEqual(second.messages.at(-1), { type: 'desktop-ended', reason: 'stopped' })
  // Owner disconnects mid-share: everything ends and the input helper is closed.
  hub.command(owner.conn, { type: 'start', monitor: 0 })
  hub.command(owner.conn, { type: 'share', on: true })
  const third = connection('viewer', 2)
  await hub.admit(third.conn)
  hub.leave(owner.conn)
  assert.deepEqual([captures[1]!.stopped, third.closed(), hub.sharedWith('room-a'), hub.ownerSession(), closes()], [true, true, false, undefined, 1])
  assert.deepEqual(shared, ['room-a:true', 'room-a:false', 'room-a:true', 'room-a:false', 'room-a:true', 'room-a:false'])
  assert.throws(() => hub.command(owner.conn, { type: 'start', monitor: 0 }), DesktopRefusal)
})

test('reconnect: the same admin takes over from another device, a different admin waits, a failed capture ends the share', async () => {
  const { host, captures } = fakeHost()
  const hub = new DesktopHub(host)
  const first = connection('owner', 1)
  await hub.admit(first.conn)
  hub.command(first.conn, { type: 'start', monitor: 0 })
  hub.command(first.conn, { type: 'share', on: true })
  await assert.rejects(hub.admit(connection('owner', 9).conn), DesktopRefusal)
  assert.equal(hub.heldByOther(9), true)
  const again = connection('owner', 1)
  await hub.admit(again.conn)
  assert.deepEqual([first.messages.at(-1), first.closed(), captures[0]!.stopped], [{ type: 'desktop-ended', reason: 'replaced' }, true, true])
  // The new session starts clean: not running, not shared.
  assert.deepEqual([again.state().running, again.state().sharing], [false, false])
  hub.leave(first.conn) // the old socket closing later changes nothing
  assert.deepEqual(hub.ownerSession(), { actorId: 1, roomId: 'room-a' })
  hub.command(again.conn, { type: 'start', monitor: 0 })
  hub.command(again.conn, { type: 'share', on: true })
  captures[1]!.events.ended(true)
  assert.deepEqual([again.state().running, again.state().sharing, again.state().note], [false, false, 'capture-failed'])
  hub.shutdown()
  assert.deepEqual(again.messages.at(-1), { type: 'desktop-ended', reason: 'host-stopped' })
})

test('a slow viewer skips to the next key frame, and an input flood is cut off', async () => {
  const { host, sent, captures } = fakeHost()
  const hub = new DesktopHub(host)
  const owner = connection('owner', 1)
  await hub.admit(owner.conn)
  hub.command(owner.conn, { type: 'start', monitor: 0 })
  captures[0]!.events.unit(unit(true, 1))
  owner.setBacklog(DESKTOP_BACKLOG + 1)
  captures[0]!.events.unit(unit(false, 2))
  owner.setBacklog(0)
  captures[0]!.events.unit(unit(false, 3)) // still waiting for a key frame
  captures[0]!.events.unit(unit(true, 4))
  assert.deepEqual(owner.frames.map(f => f[4]), [1, 4])
  let refused = false
  for (let i = 0; i < 2000 && !refused; i++) {
    try { hub.command(owner.conn, { type: 'move', x: 0.5, y: 0.5 }) } catch (error) { refused = error instanceof DesktopRefusal && error.code === 'conflict' }
  }
  assert.equal(refused, true)
  assert.ok(sent.length <= 240, 'moves beyond the rate are dropped, not queued (' + sent.length + ')')
})

test('without a working input helper the desktop is watch-only and says so', async () => {
  const { host, sent, captures } = fakeHost(false)
  const hub = new DesktopHub(host)
  const owner = connection('owner', 1)
  await hub.admit(owner.conn)
  hub.command(owner.conn, { type: 'start', monitor: 0 })
  captures[0]!.events.unit(unit(true, 1))
  assert.deepEqual([owner.state().running, owner.state().control, owner.state().note], [true, false, 'input-unavailable'])
  hub.command(owner.conn, { type: 'key', code: 'KeyA', down: true })
  assert.deepEqual(sent, [])
})

test('editable focus is a one-bit reply only to the active desktop owner', async () => {
  const { host } = fakeHost()
  const owner = connection('owner', 1), viewer = connection('viewer', 2)
  const hub = new DesktopHub(host)
  let finish!: (editable: boolean) => void
  let probes = 0
  host.input.editableFocus = () => { probes++; return new Promise(resolve => { finish = resolve }) }
  await hub.admit(owner.conn)
  const cmd = parseDesktopCommand({ type: 'edit-focus', request: 4 })
  assert.throws(() => parseDesktopCommand({ type: 'edit-focus', request: 4, field: 'address' }))
  assert.throws(() => parseDesktopEvent({ type: 'desktop-edit-focus', request: 4, editable: 'yes' }))
  hub.command(owner.conn, cmd)
  assert.equal(probes, 0, 'the stopped desktop does not read focus')
  hub.command(owner.conn, { type: 'start', monitor: 0 })
  hub.command(owner.conn, { type: 'share', on: true })
  await hub.admit(viewer.conn)
  hub.command(owner.conn, { type: 'guest-control', on: true })
  assert.throws(() => hub.command(viewer.conn, cmd), DesktopRefusal, 'even a guest controller does not get focus metadata')
  hub.command(owner.conn, cmd)
  hub.command(owner.conn, { type: 'edit-focus', request: 5 })
  assert.equal(probes, 1)
  finish(true)
  await Promise.resolve()
  const event = { type: 'desktop-edit-focus', request: 4, editable: true }
  assert.deepEqual(parseDesktopEvent(owner.messages.at(-1)), event)
  assert.ok(!viewer.messages.some(message => message.type === event.type))
})

test('an outstanding focus reply is lost when the desktop stops', async () => {
  const { host } = fakeHost()
  const owner = connection('owner', 1)
  const hub = new DesktopHub(host)
  let finish!: (editable: boolean) => void
  host.input.editableFocus = () => new Promise(resolve => { finish = resolve })
  await hub.admit(owner.conn)
  hub.command(owner.conn, { type: 'start', monitor: 0 })
  hub.command(owner.conn, { type: 'edit-focus', request: 1 })
  hub.command(owner.conn, { type: 'stop' })
  finish(true)
  await Promise.resolve()
  assert.ok(!owner.messages.some(message => message.type === 'desktop-edit-focus'))
})
