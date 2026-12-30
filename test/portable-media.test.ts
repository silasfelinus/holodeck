import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PortableMediaMount, portablePicture } from '../apps/client/src/portableMediaPlan.ts'
import { mediaAt, mediaView } from '../apps/client/src/mediaTablet.ts'

test('pocket mirror is available only in current authorized scope and always reopens stowed', () => {
  const player = new PortableMediaMount()
  assert.equal(player.status, 'none')
  assert.equal(player.open(), false)
  player.update('room-a:viewer-a')
  assert.equal(player.status, 'call')
  assert.equal(player.open(), true)
  assert.equal(player.status, 'away')
  assert.equal(player.update('room-a:viewer-a'), false)
  assert.equal(player.status, 'away')
  player.update('room-a:viewer-b')
  assert.equal(player.status, 'call')
  player.open()
  player.update('room-b:viewer-b')
  assert.equal(player.status, 'call')
  player.open()
  player.update()
  assert.equal(player.status, 'none')
})

test('flat handheld matches fit, crops one eye of stationary SBS/TB, and refuses immersive frames', () => {
  const frame = { width: 1920, height: 1080, fit: 'contain', zoom: 1 } as const
  const flat = portablePicture(frame)
  assert.deepEqual(flat?.source, { x: 0, y: 0, width: 1920, height: 1080 })
  assert.deepEqual(flat?.target, { x: 0, y: 0, width: 384, height: 216 })
  for (const layout of ['sbs', 'tb'] as const) {
    const first = portablePicture({ ...frame, stereo: { layout, swap: false, projection: 'screen' } })
    const second = portablePicture({ ...frame, stereo: { layout, swap: true, projection: 'screen' } })
    assert.equal(first?.stereoFallback, true)
    assert.equal(second?.stereoFallback, true)
    assert.notDeepEqual(first?.source, second?.source)
  }
  assert.equal(portablePicture({ ...frame, stereo: { layout: 'sbs', swap: false, projection: '180' } }), undefined)
  assert.equal(portablePicture({ ...frame, width: 0 }), undefined)
})

test('tablet mirror control appears only where eligible, no extra playback action', () => {
  const base = { shelves: [] as never[], shuffle: false, lib: undefined, film: undefined, place: undefined, wall: 'none', friends: true, guestbook: false } as const
  assert.equal(mediaView(base).buttons.some(button => button.id === 'portable'), false)
  const ready = mediaView({ ...base, shelves: [], portable: 'call' })
  const button = ready.buttons.find(button => button.id === 'portable')
  assert.ok(button)
  assert.equal(button.label, 'Pocket screen')
  assert.deepEqual(mediaAt(ready, button.x + 3, button.y + 3), { id: 'portable', along: 0 })
  assert.equal(mediaView({ ...base, shelves: [], portable: 'away' }).buttons.find(button => button.id === 'portable')?.active, true)
})
