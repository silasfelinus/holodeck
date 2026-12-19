import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseMediaCommand, parseSharedMediaState, parseMediaEvent, mediaPosition } from '../packages/scene-protocol/media.ts'
import { SharedMediaRooms } from '../apps/room-service/shared-media.ts'

test('shared media commands reject forged routing, unsafe offsets and credentials', () => {
  const item = { libraryId: 'music', itemId: 'a'.repeat(64) }
  assert.deepEqual(parseMediaCommand({ type: 'media-create', item }), { type: 'media-create', item })
  for (const bad of [
    { type: 'media-create', item, roomId: 'other' },
    { type: 'media-create', item: { ...item, path: '/private' } },
    { type: 'media-create', item: { ...item, itemId: '../secret' } },
    { type: 'media-control', sessionId: 'a'.repeat(32), revision: 1, action: 'seek', position: Infinity },
    { type: 'media-control', sessionId: 'a'.repeat(32), revision: 1, action: 'seek', position: -1 },
  ]) assert.throws(() => parseMediaCommand(bad))
})
test('server clock, revisions, transfer and one timeline per room', () => {
  const roomId = '13d1ce24-2894-4fb7-a527-858a63c613fc'
  const host = '1'.repeat(32), guest = '2'.repeat(32)
  const rooms = new SharedMediaRooms()
  const item = { libraryId: 'music', itemId: 'a'.repeat(64) }
  const version = { version: 'b'.repeat(64), size: 20, mime: 'audio/mpeg' }
  const session = rooms.create(roomId, host, item, version, 1000)
  assert.deepEqual(parseSharedMediaState(session.state), session.state)
  assert.throws(() => rooms.create(roomId, guest, item, version, 1000))
  const control = (peer: string, action: 'play' | 'pause' | 'stop', revision: number, now: number) =>
    rooms.control(session, peer, { type: 'media-control', sessionId: session.state.sessionId, revision, action }, now)
  assert.throws(() => control(guest, 'play', 1, 1000))
  control(host, 'play', 1, 1000)
  assert.equal(mediaPosition(session.state, 2500), 1.5)
  control(host, 'pause', 2, 2500)
  assert.equal(mediaPosition(session.state, 5000), 1.5)
  assert.throws(() => control(host, 'play', 2, 5000))
  rooms.join(session, guest)
  const oldMembership = session.membership.get(guest)
  rooms.leave(session, guest)
  rooms.join(session, guest)
  assert.notEqual(session.membership.get(guest), oldMembership)
  rooms.control(session, host, { type: 'media-control', sessionId: session.state.sessionId,
    revision: 3, action: 'transfer', peerId: guest }, 5000)
  assert.throws(() => control(host, 'play', 4, 5000))
  assert.equal(control(guest, 'stop', 4, 5000), false)
  rooms.remove(roomId, session)
  assert.equal(rooms.get(roomId), undefined)
})

test('transfer roster validates bounded identifiers, revision and exact fields', () => {
  const event = { type: 'media-transfer-options', roomId: '13d1ce24-2894-4fb7-a527-858a63c613fc',
    sessionId: 'a'.repeat(32), revision: 2, options: [{ peerId: 'b'.repeat(32), userId: 2 }] }
  assert.deepEqual(parseMediaEvent(event), event)
  assert.throws(() => parseMediaEvent({ ...event, options: [...event.options, ...event.options] }))
  assert.throws(() => parseMediaEvent({ ...event, options: [{ ...event.options[0], bearer: 'unexpected' }] }))
  assert.throws(() => parseMediaEvent({ ...event, options: [{ peerId: 'b'.repeat(32), userId: 0 }] }))
  assert.throws(() => parseMediaEvent({ ...event, revision: 0 }))
  assert.throws(() => parseMediaEvent({ ...event, options: Array(128).fill(event.options[0]) }))
})
test('shared slideshow: only the host shows another photo from the same library', () => {
  const roomId = '13d1ce24-2894-4fb7-a527-858a63c613fc'
  const host = '1'.repeat(32), guest = '2'.repeat(32)
  const sessionId = 'c'.repeat(32)
  const next = { libraryId: 'photos', itemId: 'd'.repeat(64) }
  assert.deepEqual(parseMediaCommand({ type: 'media-control', sessionId, revision: 2, action: 'show', item: next }),
    { type: 'media-control', sessionId, revision: 2, action: 'show', item: next })
  for (const bad of [
    { type: 'media-control', sessionId, revision: 2, action: 'show' },
    { type: 'media-control', sessionId, revision: 2, action: 'show', item: { ...next, path: '/x' } },
    { type: 'media-control', sessionId, revision: 2, action: 'show', item: next, peerId: host },
  ]) assert.throws(() => parseMediaCommand(bad))
  const rooms = new SharedMediaRooms()
  const photo = { version: 'b'.repeat(64), size: 20, mime: 'image/png' }
  const session = rooms.create(roomId, host, { libraryId: 'photos', itemId: 'a'.repeat(64) }, photo, 1000)
  rooms.join(session, guest)
  const show = (peer: string, item: typeof next, revision = session.state.revision, version = { ...photo, version: 'e'.repeat(64) }) =>
    rooms.show(session, peer, { type: 'media-control', sessionId: session.state.sessionId, revision, action: 'show', item }, version, 2000)
  assert.throws(() => show(guest, next), /host/)
  assert.throws(() => show(host, next, 9), /revision/)
  assert.throws(() => show(host, { libraryId: 'music', itemId: next.itemId }), /one library/)
  assert.throws(() => show(host, next, session.state.revision, { ...photo, mime: 'video/webm' }))
  assert.throws(() => rooms.control(session, host, { type: 'media-control', sessionId: session.state.sessionId,
    revision: session.state.revision, action: 'show', item: next }, 2000))
  show(host, next)
  assert.deepEqual(session.state.item, next)
  assert.equal(session.state.revision, 2)
  assert.equal(session.version.version, 'e'.repeat(64))
  assert.deepEqual(parseSharedMediaState(session.state), session.state)
  const video = rooms.create('23d1ce24-2894-4fb7-a527-858a63c613fc', host, { libraryId: 'films', itemId: 'a'.repeat(64) },
    { ...photo, mime: 'video/webm' }, 1000)
  assert.throws(() => rooms.show(video, host, { type: 'media-control', sessionId: video.state.sessionId, revision: 1,
    action: 'show', item: { libraryId: 'films', itemId: next.itemId } }, photo, 2000), /photo sessions/)
})
