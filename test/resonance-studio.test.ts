import assert from 'node:assert/strict'
import test from 'node:test'
import { EffectRack, FULL_PROFILE } from '../packages/resonance/effects.ts'
import { LIVING_SKY, ROOM_LIGHT } from '../packages/resonance/roomEffects.ts'
import { SILENCE } from '../packages/resonance/engine.ts'
import { parseSettings, sameSettings } from '../packages/resonance/profiles.ts'
import { DEFAULT_STUDIO, parseStudioBinding } from '../packages/resonance/studio.ts'

test('studio bindings round trip; reject unsupported versions and unsafe inputs', () => {
  const row = parseSettings({ studio: DEFAULT_STUDIO })
  assert(sameSettings(row, parseSettings(JSON.parse(JSON.stringify(row)))))
  assert(!sameSettings(row, parseSettings({})))
  assert.throws(() => parseStudioBinding({ ...DEFAULT_STUDIO, signal: 'beat' }))
  assert.throws(() => parseStudioBinding({ ...DEFAULT_STUDIO, target: 'unknown' }))
  assert.throws(() => parseStudioBinding({ ...DEFAULT_STUDIO, smoothMs: 0 }))
  assert.throws(() => parseStudioBinding({ ...DEFAULT_STUDIO, gain: 2 }))
  assert.throws(() => parseStudioBinding({ ...DEFAULT_STUDIO, version: 2 }))
})

test('studio changes only the selected channel and preserves limits and costs', () => {
  const rack = new EffectRack()
  let light = 0, sky = 0
  rack.mount(ROOM_LIGHT, f => { light = f.values.brightness! })
  rack.mount(LIVING_SKY, f => { sky = f.values.brightness! })
  const profile = { ...FULL_PROFILE, settings: { ...FULL_PROFILE.settings, studio: DEFAULT_STUDIO } }
  const cost = rack.cost()
  rack.update({ ...SILENCE, energy: 1 }, profile, 250)
  assert(light > 0 && light < ROOM_LIGHT.channels.brightness.peak)
  assert(sky > 0 && sky <= LIVING_SKY.channels.brightness.peak * 0.31)
  for(let i=0;i<20;i++) rack.update({ ...SILENCE, energy: 1 }, profile, 250)
  assert(light <= ROOM_LIGHT.channels.brightness.peak)
  for(let i=0;i<30;i++) rack.update({ ...SILENCE, energy: 1 }, { ...profile, reacting: false, reduced: true }, 250)
  assert(light < 0.001)
  assert.deepEqual(rack.cost(), cost)
})


import { EffectProfiles } from '../apps/client/src/effectProfiles.ts'
import { EffectsTablet } from '../apps/client/src/effectsTablet.ts'

test('in-world workbench reads live analyzer values, changes the real profile and undoes', () => {
  const profiles = new EffectProfiles(undefined)
  const tablet = new EffectsTablet(profiles, { snapshot: () => ({}) as never, activate() {} })
  const page = 'effects-studio'
  assert(!tablet.view(page).buttons.some(b => b.id === 'studio|signal'))
  tablet.studioAllowed = () => true
  tablet.studioSignals = () => ({ ...SILENCE, active: 1, energy: 0.82 })
  assert(tablet.view(page).texts.some(t => t.text === 'energy 80%'))
  const click = (id: string) => {
    const b = tablet.view(page).buttons.find(b => b.id === id)!
    return tablet.press(page, b.x + b.width / 2, b.y + b.height / 2)
  }
  click('studio|signal')
  assert.equal(profiles.settings().studio?.signal, 'intensity')
  click('undo')
  assert.equal(profiles.settings().studio, null)
  assert.equal(click('go|effects-saved'), 'effects-saved')
})
