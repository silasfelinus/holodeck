import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  appendRecipeLayer, DEFAULT_RECIPE, editRecipe, exportRecipe, GARDEN_RECIPE, importRecipe,
  MAX_RECIPE_LAYERS, MAX_RECIPE_TEXT, parseRecipe, recipeEffect, recipeIndices, RECIPE_FIGURES,
  RECIPE_MOTIONS, RECIPE_PARTICLES, RECIPE_POINTS, RECIPE_TRIANGLES, RECIPE_VERTEX_COUNT, removeRecipeLayer, writeRecipeVertices,
} from '../packages/resonance/composer.ts'
import { EffectRack, FULL_PROFILE } from '../packages/resonance/effects.ts'
import { SILENCE } from '../packages/resonance/engine.ts'
import { ABYSSAL, FAERIE, NEON, DREAM_THEATRE, GARDEN_WORLD, parseSettings, sameSettings, worldAt } from '../packages/resonance/profiles.ts'
import { EffectProfileStore } from '../packages/resonance/profile-store.ts'
import { EffectProfiles } from '../apps/client/src/effectProfiles.ts'
import { EffectsTablet } from '../apps/client/src/effectsTablet.ts'

test('recipes use only validated shapes, slow signals, bounded layers and data', () => {
  assert.deepEqual(importRecipe(exportRecipe(GARDEN_RECIPE)), GARDEN_RECIPE)
  assert.equal(parseRecipe(null), null)
  assert.equal(parseSettings({}).recipe, null)
  const good = DEFAULT_RECIPE.layers[0]!
  for (const bad of [
    { version: 2 }, { name: '' }, { name: '<script>' }, { layers: [] },
    { layers: Array(MAX_RECIPE_LAYERS + 1).fill(good) },
    { layers: [{ ...good, signal: 'beat' }] }, { layers: [{ ...good, figure: '__proto__' }] },
    { layers: [{ ...good, motion: 'flash' }] }, { layers: [{ ...good, particle: 'url(x)' }] },
    { layers: [{ ...good, strength: -0.2 }] }, { layers: [{ ...good, strength: Infinity }] },
  ]) assert.throws(() => parseRecipe({ ...DEFAULT_RECIPE, ...bad }))
  assert.throws(() => importRecipe('x'.repeat(MAX_RECIPE_TEXT + 1)))
  assert.throws(() => importRecipe('null'))
  assert.deepEqual(parseRecipe({ ...DEFAULT_RECIPE, script: 'doSomething()', layers: [{ ...good, url: 'https://example.test' }] }), DEFAULT_RECIPE)
  assert.throws(() => appendRecipeLayer(GARDEN_RECIPE))
  assert.throws(() => editRecipe(DEFAULT_RECIPE, 5, {}))
  assert.equal(removeRecipeLayer(DEFAULT_RECIPE, 0), null)
})

test('all approved particle figures produce finite bounded geometry and different motions', () => {
  const positions = new Float32Array(RECIPE_VERTEX_COUNT * 3)
  const indices = recipeIndices()
  assert.equal(indices.length, RECIPE_TRIANGLES * 3)
  assert(Math.max(...indices) < RECIPE_VERTEX_COUNT)
  for (const figure of RECIPE_FIGURES) for (const motion of RECIPE_MOTIONS) for (const particle of RECIPE_PARTICLES) {
    const layer = { ...DEFAULT_RECIPE.layers[0]!, figure, motion, particle }
    writeRecipeVertices(positions, layer, 1, 0.8)
    assert(positions.every(v => Number.isFinite(v) && Math.abs(v) < 3), figure + ':' + motion + ':' + particle)
    const awake = positions.slice()
    writeRecipeVertices(positions, layer, 0, 0.8)
    assert.notDeepEqual(positions, awake, motion + ':' + figure)
  }
  writeRecipeVertices(positions, DEFAULT_RECIPE.layers[0]!, 1, 0.8, 0)
  const stride = RECIPE_VERTEX_COUNT / RECIPE_POINTS * 3
  for (let i = 0; i < positions.length; i += stride) {
    for(let j = i + 3; j < i + stride; j += 3) assert.deepEqual(positions.slice(j, j + 3), positions.slice(i, i + 3))
  }
})

test('composition is a single rack effect with independent eased channels and a fixed maximum cost', () => {
  const rack = new EffectRack()
  let values: Record<string, number> = {}
  const unmount = rack.mount(recipeEffect(GARDEN_RECIPE), frame => { values = { ...frame.values } })
  const cost = rack.cost()
  assert.deepEqual(cost, { draws: 3, triangles: 3 * RECIPE_TRIANGLES, particles: 3 * RECIPE_POINTS })
  const profile = { ...FULL_PROFILE, settings: { ...FULL_PROFILE.settings, recipe: GARDEN_RECIPE } }
  rack.update({ ...SILENCE, energy: 1, height: 0, build: 0 }, profile, 100)
  assert(values.layer0! > 0 && values.layer0! < 0.3)
  assert.equal(values.layer1, 0); assert.equal(values.layer2, 0)
  for (let i = 0; i < 100; i++) rack.update({ ...SILENCE, energy: 1, height: 1, build: 1 }, profile, 100)
  assert(values.layer0! <= 0.85 && values.layer0! > 0.8)
  assert(values.layer1! <= 0.7 && values.layer1! > 0.65)
  assert(values.layer2! <= 0.6 && values.layer2! > 0.55)
  assert.deepEqual(rack.cost(), cost)
  for (let i = 0; i < 120; i++) rack.update({ ...SILENCE, energy: 1, height: 1, build: 1 }, { ...profile, reacting: false, reduced: true }, 100)
  assert(Object.values(values).every(v => v < 0.001))
  unmount()
  assert.deepEqual(rack.cost(), { draws: 0, triangles: 0, particles: 0 })
})

test('a profile remembers a recipe and the same portable data works in every world and another account', async t => {
  const root = await mkdtemp(join(tmpdir(), 'studio-recipes-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const store = new EffectProfileStore(root), recipe = importRecipe(exportRecipe(GARDEN_RECIPE))
  const settings = parseSettings({ recipe })
  const saved = [{ id: 'recipe-01', name: recipe.name, settings }]
  await store.save(101, { baseRevision: 0, current: { abyssal: settings }, saved })
  const one = await store.load(101)
  assert.deepEqual(one.saved[0]?.settings.recipe, recipe)
  assert.deepEqual((await store.load(102)).saved, [])
  for (const world of [ABYSSAL, FAERIE, NEON, DREAM_THEATRE]) {
    const profile = new EffectProfiles(undefined)
    profile.enter(world)
    profile.change({ recipe: importRecipe(exportRecipe(one.saved[0]!.settings.recipe!)) })
    assert.deepEqual(profile.settings().recipe, recipe)
    assert(!sameSettings(profile.settings(), { ...profile.settings(), recipe: null }))
    profile.undo()
    assert.equal(profile.settings().recipe, null)
  }
  await store.save(102, { baseRevision: 0, current: { faerie: parseSettings({ recipe: importRecipe(exportRecipe(recipe)) }) }, saved: [] })
  assert.deepEqual((await store.load(102)).current.faerie?.recipe, recipe)
})

test('authorized tablet creation, layer editing and undo leave a usable layout', () => {
  const profiles = new EffectProfiles(undefined)
  const tablet = new EffectsTablet(profiles, { snapshot: () => ({}) as never, activate() {} })
  assert.equal(tablet.activate('go|effects-compose'), 'stay')
  tablet.activate('compose|new')
  assert.equal(profiles.settings().recipe, null)
  tablet.studioAllowed = () => true
  const page = 'effects-compose'
  assert.equal(tablet.activate('go|effects-compose'), page)
  const press = (id: string) => {
    const b = tablet.view(page).buttons.find(x => x.id === id)!
    assert(b && !b.disabled, id)
    tablet.press(page, b.x + b.width / 2, b.y + b.height / 2)
  }
  press('compose|new'); press('compose|add'); press('compose|figure'); press('compose|motion')
  const recipe = profiles.settings().recipe!
  assert.equal(recipe.layers.length, 2)
  assert.notEqual(recipe.layers[0]!.figure, recipe.layers[1]!.figure)
  assert.notEqual(recipe.layers[0]!.motion, recipe.layers[1]!.motion)
  press('compose|remove')
  assert.equal(profiles.settings().recipe?.layers.length, 1)
  press('undo')
  assert.equal(profiles.settings().recipe?.layers.length, 2)
  const buttons = tablet.view(page).buttons
  for (let i = 0; i < buttons.length; i++) for (let j = i + 1; j < buttons.length; j++) {
    const a = buttons[i]!, b = buttons[j]!
    assert(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, a.id + ' overlaps ' + b.id)
  }
  tablet.studioAllowed = () => false
  tablet.activate('compose|clear')
  assert.equal(profiles.settings().recipe?.layers.length, 2)
})

test('Constellation Garden is an independent Studio world with a reusable default recipe', () => {
  assert.equal(worldAt('constellation-garden'), GARDEN_WORLD)
  const profile = new EffectProfiles(undefined)
  profile.enter(GARDEN_WORLD)
  assert.deepEqual(profile.settings().recipe, GARDEN_RECIPE)
  profile.change({ recipe: DEFAULT_RECIPE })
  assert.deepEqual(profile.settings().recipe, DEFAULT_RECIPE)
  profile.enter(FAERIE)
  assert.equal(profile.settings().recipe, null)
  profile.enter(GARDEN_WORLD); profile.reset()
  assert.deepEqual(profile.settings().recipe, GARDEN_RECIPE)
})
