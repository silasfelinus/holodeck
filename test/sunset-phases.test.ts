import assert from 'node:assert/strict'
import test from 'node:test'
import { ISOTOPES } from '../packages/sunset/isotopes.ts'
import { PHASES, SunsetPhases } from '../packages/sunset/phases.ts'
import type { PhaseId } from '../packages/sunset/phases.ts'
import type { Light } from '../packages/sunset/isotopes.ts'

const music = { active: 1, intensity: 0.5, build: 0, noteSure: 0.3, height: 0.5, events: [] as ('crescendo' | 'drop')[] }
const components = (l: Light) => [...l.bands.flat(), ...l.sun, ...l.shade]
const diff = (a: Light, b: Light) => Math.max(...components(a).map((v, i) => Math.abs(v - components(b)[i]!)))

test('all six atmospheric phases follow sustained musical conditions with a slow bounded tint', () => {
  const p = new SunsetPhases()
  const drive = (signal: typeof music, expected: PhaseId, duration = 5) => {
    for (let t = 0; t < duration * 10; t++) {
      const before = p.light(ISOTOPES.fission)
      p.step(signal, .1, true, false)
      const after = p.light(ISOTOPES.fission)
      assert.ok(diff(before, after) < .02)
      assert.ok(diff(ISOTOPES.fission, after) <= .18)
    }
    assert.equal(p.phase, expected)
  }
  assert.equal(Object.keys(PHASES).length, 6)
  drive(music, 'golden-hour')
  drive({ ...music, intensity: .9 }, 'critical-mass')
  drive({ ...music, intensity: .2 }, 'half-life')
  drive({ ...music, noteSure: .9, height: .8 }, 'transfiguration')
  drive({ ...music, intensity: .9, events: ['crescendo'] }, 'beautiful-catastrophe')
  drive({ ...music, active: 0 }, 'afterglow')
  assert.ok(diff(p.light(ISOTOPES.cobalt), ISOTOPES.cobalt) < .18)
  for (let i = 0; i < 400; i++) p.step(music, .1, false, true)
  assert.ok(diff(p.light(ISOTOPES.cobalt), ISOTOPES.cobalt) < .001)
})
