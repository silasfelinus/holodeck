import test from 'node:test'
import assert from 'node:assert/strict'
import { DrawList, FAR } from '../apps/client/src/drawList.ts'

type Fake = ReturnType<typeof mesh>
function mesh(name: string, x = 0, more: Partial<{ enabled: boolean; visible: boolean; visibility: number; checkCollisions: boolean; always: boolean; infinite: boolean; actionManager: object }> = {}) {
  const sphere = { centerWorld: { x, y: 0, z: 0 }, radiusWorld: 1 }
  return {
    name, x, enabled: more.enabled ?? true, asked: 0, worked: 0,
    isVisible: more.visible ?? true, visibility: more.visibility ?? 1, checkCollisions: !!more.checkCollisions, alwaysSelectAsActiveMesh: !!more.always, infiniteDistance: !!more.infinite,
    actionManager: more.actionManager ?? null,
    isEnabled() { return this.enabled }, isReady() { this.asked++; return true },
    computeWorldMatrix() { this.worked++; sphere.centerWorld.x = this.x }, getBoundingInfo: () => ({ boundingSphere: sphere }),
  }
}
function stage(meshes: Fake[]) {
  let frame = 0
  const camera = { globalPosition: { x: 0, y: 0, z: 0 } }
  const scene = { meshes, activeCamera: camera, getFrameId: () => frame, getActiveMeshCandidates: undefined as unknown as () => { data: Fake[]; length: number } }
  const list = new DrawList(scene as never)
  list.attach()
  const names = () => { const l = scene.getActiveMeshCandidates(); assert.equal(l.data.length, l.length); return l.data.map(m => m.name) }
  return { camera, scene, list, names, next: (n = 1) => { let last: string[] = []; while (n--) { frame++; last = names() } return last } }
}

test('what is switched off, invisible or beyond every room is not looked at for each eye', () => {
  const s = stage([mesh('near'), mesh('off', 0, { enabled: false }), mesh('clear', 0, { visibility: 0 }), mesh('hidden', 0, { visible: false }), mesh('hub', -FAR - 50), mesh('sky', 0, { infinite: true }), mesh('sheets', 900, { always: true })])
  assert.deepEqual(s.next(), ['near', 'sky', 'sheets'])
  assert.deepEqual(s.next(100), ['near', 'sky', 'sheets'])
})

test('anything switched on, shown, added or taken away counts in that very frame', () => {
  const off = mesh('off', 0, { enabled: false }), clear = mesh('clear', 0, { visibility: 0 }), all = [mesh('near'), off, clear]
  const s = stage(all)
  s.next(60)
  off.enabled = true; clear.visibility = 0.2; all.push(mesh('new'))
  assert.deepEqual(s.next(), ['near', 'off', 'clear', 'new'])
  all.shift(); off.enabled = false
  assert.deepEqual(s.next(), ['clear', 'new'])
})

test('both eyes share one list, worked out once', () => {
  const near = mesh('near'), s = stage([near])
  s.next(); const worked = near.worked
  s.names(); s.names()
  assert.equal(near.worked, worked)
})

test('a jump to another room looks at everything at once, and what comes along later is found soon', () => {
  const hub = mesh('hub', 0), gallery = mesh('gallery', -220), friend = mesh('friend', 0), s = stage([hub, gallery, friend])
  assert.deepEqual(s.next(60), ['hub', 'friend'])
  s.camera.globalPosition.x = -220
  assert.deepEqual(s.next(), ['gallery'])
  s.next(60)
  friend.x = -219
  assert.ok(s.next(45).includes('friend'), 'its place is worked out again although nothing else asks')
})

test('invisible walls and touch targets keep their place up to date every frame', () => {
  const s = stage([mesh('wall', 0, { visible: false, checkCollisions: true }), mesh('button', 0, { visibility: 0, actionManager: {} })])
  assert.deepEqual(s.next(80), ['wall', 'button'])
})

test('switched-off objects are still made ready, a few a frame', () => {
  const rooms = Array.from({ length: 40 }, (_, i) => mesh('room' + i, 0, { enabled: false })), s = stage(rooms)
  s.next(10)
  assert.ok(rooms.every(m => m.asked === 1))
})

test('what a closed door hides is left out at once, and back at once when it opens', () => {
  const s = stage([mesh('table', 0), mesh('hall', 12), mesh('friend', 13)])
  assert.deepEqual(s.next(60), ['table', 'hall', 'friend'])
  const behind = (one: { getBoundingInfo(): { boundingSphere: { centerWorld: { x: number } } } }) => one.getBoundingInfo().boundingSphere.centerWorld.x > 10
  s.list.hide(behind as never)
  assert.deepEqual(s.next(), ['table'])
  s.list.hide(behind as never)
  assert.deepEqual(s.next(60), ['table'])
  s.list.hide(null)
  assert.deepEqual(s.next(), ['table', 'hall', 'friend'])
})
