import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LastSong } from '../packages/sunset/journey.ts'
import { ISOTOPES } from '../packages/sunset/isotopes.ts'

const song = { key: 'current', position: 0, duration: 100, running: true }
const base = ISOTOPES.fission
test('journey starts only with the current playing clock, follows pause, seeks and repeat', () => {
  const j = new LastSong()
  for (const s of [null, { ...song, duration: Infinity }, { ...song, running: false }]) {
    j.select(s); assert.equal(j.active, false)
  }
  j.select({ ...song, position: 45 }); assert.equal(j.status, 'Bloom')
  j.step({ ...song, position: 45, running: false }, 0.1); assert.equal(j.status, 'Bloom · Paused')
  j.step({ ...song, position: 82, running: false }, 0.1); assert.equal(j.status, 'Afterglow · Paused')
  j.step({ ...song, position: 2 }, 0.1); assert.equal(j.status, 'Sunset')
})
test('switching, ending or losing access clears selection; environmental exit clears the tint', () => {
  for (const s of [null, { ...song, key: 'next' }, { ...song, position: 100 }]) {
    const j = new LastSong(); j.select(song); j.step(s, 0.1); assert.equal(j.active, false)
  }
  const j = new LastSong(); j.select(song); j.step(song, 0.1); j.stop(true)
  assert.strictEqual(j.light(base, false), base)
})
test('normal and reduced effects are bounded and stop fades back to existing paint', () => {
  const j = new LastSong(); j.select(song); for (let i = 0; i < 15; i++) j.step(song, 0.1)
  const shift = (low: boolean) => Math.abs(j.light(base, low).sun[1] - base.sun[1])
  assert.ok(shift(false) > shift(true) * 3 && shift(true) > 0)
  j.select(song); assert.equal(j.active, false); assert.ok(shift(false) > 0)
  for (let i = 0; i < 15; i++) j.step(song, 0.1)
  assert.strictEqual(j.light(base, false), base)
})

test('scrubbing across a chapter changes the status immediately without snapping the light', () => {
  const j = new LastSong(), start = { ...song, position: 25 }; j.select(start)
  for (let i = 0; i < 15; i++) j.step(start, 0.1)
  const before = j.light(base, false), next = { ...song, position: 85 }
  j.step(next, 0); assert.equal(j.status, 'Afterglow'); assert.deepEqual(j.light(base, false), before)
  for (let i = 0; i < 15; i++) j.step(next, 0.1)
  assert.notDeepEqual(j.light(base, false), before)
})
