import test from 'node:test'
import assert from 'node:assert/strict'
import { CLIPS, GALLERY, HERO_HEIGHT, JOINTS, blendMotion, orientOffset, sampleMotion } from './plumber-motion.ts'
import { BONES, GALLERY_SECONDS, galleryAt, rigSegments } from './plumber-rig.ts'
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-8, a + ' != ' + b)
test('all clips are authored, finite, moving, and included exactly once in the gallery', () => {
  assert.equal(GALLERY.length, Object.keys(CLIPS).length)
  assert.deepEqual(new Set(GALLERY), new Set(Object.keys(CLIPS)))
  for (const id of GALLERY) {
    const clip = CLIPS[id]
    assert.ok(clip.seconds > 0)
    assert.equal(clip.keys[0].t, 0)
    assert.equal(clip.keys.at(-1)?.t, 1)
    assert.ok(clip.keys.every((key, i) => !i || key.t > clip.keys[i - 1].t))
    const samples = Array.from({ length: 21 }, (_, i) => sampleMotion(id, clip.seconds * i / 20))
    assert.ok(new Set(samples.map(v => JSON.stringify(v))).size > 1, id)
    for (const p of samples) {
      assert.equal(Object.keys(p.angles).length, JOINTS.length)
      assert.ok([...p.offset, ...Object.values(p.angles).flat()].every(Number.isFinite))
    }
    assert.deepEqual(sampleMotion(id, clip.seconds * 2), sampleMotion(id, clip.loop ? 0 : clip.seconds))
  }
})
test('a full flip is not collapsed to zero; crossfades choose the short arc', () => {
  const halfway = sampleMotion('flip', CLIPS.flip.seconds / 2)
  close(halfway.angles.hips[0], 180)
  const end = sampleMotion('flip', CLIPS.flip.seconds)
  close(end.angles.hips[0], 360)
  close(blendMotion(end, sampleMotion('idle', 0), .5).angles.hips[0], 360)
})
test('all portal directions are distinct and respond to wall yaw', () => {
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const offset = orientOffset(sampleMotion('wallEnter', 0).offset, yaw)
    close(Math.hypot(offset[0], offset[2]), .4 * HERO_HEIGHT)
    close(offset[1], 0)
    close(orientOffset(sampleMotion('wallExit', CLIPS.wallExit.seconds).offset, yaw)[2], offset[2])
  }
  assert.ok(sampleMotion('floorEnter', 0).offset[1] < 0)
  assert.ok(sampleMotion('floorExit', CLIPS.floorExit.seconds).offset[1] < 0)
  assert.ok(sampleMotion('ceilingEnter', 0).offset[1] > 0)
  assert.ok(sampleMotion('ceilingExit', CLIPS.ceilingExit.seconds).offset[1] > 0)
  assert.deepEqual(sampleMotion('ceilingEnter', 1.2 * .28), sampleMotion('ceilingEnter', 1.2 * .54))
})
test('3D stand-in is articulated, scales from 18 inches, and does not mutate the collision origin', () => {
  const origin: [number, number, number] = [2, 3, 4]
  const pose = sampleMotion('run', 0)
  const segments = rigSegments(pose, origin)
  assert.equal(segments.length, BONES.length)
  assert.deepEqual(origin, [2, 3, 4])
  const measured = (start: number[], end: number[]) => Math.hypot(...start.map((v, i) => end[i] - v))
  for (let i = 0; i < segments.length; i++) {
    const bone = BONES[i], segment = segments[i]
    close(measured(segment.start, segment.end), Math.hypot(...bone.tip) * HERO_HEIGHT)
    if (bone.parent && bone.id.includes('Shin')) {
      const parent = segments.find(s => s.id === bone.parent)!
      close(measured(parent.end, segment.start), 0)
    }
  }
  const doubled = rigSegments(pose, origin, Math.PI / 2, HERO_HEIGHT * 2)
  close(measured(doubled[0].start, doubled[0].end), measured(segments[0].start, segments[0].end) * 2)
  assert.notDeepEqual(segments, rigSegments(sampleMotion('run', .26), origin))
})
test('uninterrupted gallery advances through every movement with finite 3D transforms', () => {
  const seen = new Set()
  for (let t = 0; t < GALLERY_SECONDS; t += 1 / 120) {
    const { motion, pose } = galleryAt(t)
    seen.add(motion)
    for (const bone of rigSegments(pose)) assert.ok([...bone.start, ...bone.end].every(Number.isFinite))
  }
  assert.deepEqual(seen, new Set(GALLERY))
  assert.deepEqual(galleryAt(GALLERY_SECONDS), galleryAt(0))
})
