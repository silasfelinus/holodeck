import assert from 'node:assert/strict'
import test from 'node:test'
import { dyePixels, dyesFor } from '../apps/client/src/sisterDye.ts'
import { COMPANION_DEFAULTS } from '../packages/scene-protocol/companion-appearance.ts'

test('a default look leaves her painted; only the changed channels are dyed', () => {
  for (const slug of ['serendipity', 'sabrina'] as const) assert.equal(dyesFor(slug, COMPANION_DEFAULTS[slug]).size, 0)
  const boots = dyesFor('sabrina', { ...COMPANION_DEFAULTS.sabrina, gloves: '#102030' })
  assert.deepEqual([...boots.keys()], ['boots'])
  assert.deepEqual(boots.get('boots')![0]!.color, [16, 32, 48])
})

test('cloth takes the new colour, folds stay darker, trim and silver hair stay', () => {
  const suit = dyesFor('serendipity', { ...COMPANION_DEFAULTS.serendipity, outfit: '#1f6f34' }).get('suit')!
  const cloth = new Uint8Array([90, 42, 120, 255, 45, 21, 60, 255, 64, 184, 178, 255])
  dyePixels(cloth, suit)
  assert.ok(cloth[1]! > cloth[0]! * 2 && cloth[1]! > cloth[2]! * 2, 'purple became green')
  assert.ok(cloth[5]! < cloth[1]! * .6, 'the fold is still a fold')
  assert.deepEqual([...cloth.slice(8)], [64, 184, 178, 255], 'teal trim untouched')
  const hair = new Uint8Array([10, 13, 16, 255, 215, 215, 218, 255])
  dyePixels(hair, dyesFor('serendipity', { ...COMPANION_DEFAULTS.serendipity, hair: '#7030a0' }).get('hair')!)
  assert.ok(hair[2]! > 120)
  assert.deepEqual([...hair.slice(4)], [215, 215, 218, 255], 'silver forelock untouched')
})
