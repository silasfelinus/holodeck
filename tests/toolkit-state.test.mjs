import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Toolkit, TABLET_TABS, TAB_WIDTH, TAB_X, TOOLS, tabletActionAt, editMediaSearch, isMediaSearchAction, TABLET_SCALE, GRIP_PLACEMENTS, pulseToolkitFeedback, isToolId, isTabletReturn, isLibraryTabletAction } from '../apps/client/src/toolkitState.ts'
import { LOOKS, isLookId } from '../apps/client/src/visualLooks.ts'
import { EquipmentPaletteChoice } from '../apps/client/src/equipmentPalette.ts'
import { nexusStyleKits } from '../packages/scene-protocol/style-kit.ts'

test('tool registry, equip, stow, handedness and comfort are private local state', () => {
  const state = new Toolkit()
  assert.equal(TOOLS.tablet.label, 'Creator tablet')
  assert.equal(state.equipped, null)
  state.toggle('tablet')
  assert.equal(state.equipped, 'tablet')
  state.toggle('tablet')
  assert.equal(state.equipped, null)
  state.equip('tablet')
  state.setHand('right')
  assert.equal(state.equipped, null)
  assert.equal(state.hand, 'right')
  state.equip('tablet')
  state.setHand('right')
  assert.equal(state.equipped, 'tablet')
  state.stow()
  assert.equal(state.equipped, null)
  assert.equal(state.snapAngle, 30)
  state.cycleSnap()
  assert.equal(state.snapAngle, 45)
  state.cycleSnap()
  assert.equal(state.snapAngle, 15)
  state.cycleSnap()
  assert.equal(state.snapAngle, 30)
})

test('the tablet keeps only the current room objects and drops the selection with the room', () => {
  const state = new Toolkit()
  state.setObjects(['npc', 'chair', 'chair'])
  assert.equal(state.objectCount, 2)
  state.setSelected('chair')
  assert.equal(state.selectedObject, 'chair')
  state.setSelected('not-in-room')
  assert.equal(state.selectedObject, '')
  state.setSelected('npc')
  state.setObjects(['new-room'])
  assert.equal(state.selectedObject, '')
  state.setObjects([])
  assert.equal(state.objectCount, 0)
})

test('tablet hit areas route tabs and actions without treating whitespace as a control', () => {
  assert.deepEqual(TABLET_TABS.map(([page]) => page), ['powers', 'places', 'items', 'library-player', 'gallery-menu', 'avatar-wardrobe', 'familiar', 'animate', 'comfort'])
  for (const [index, [page]] of TABLET_TABS.entries()) assert.equal(tabletActionAt('comfort', TAB_X(index) + TAB_WIDTH / 2, 100), page)
  assert.equal(tabletActionAt('comfort', TAB_X(1) - 3, 100), null, 'the gap between tabs')
  assert.equal(tabletActionAt('comfort', 755, 100), null, 'the right margin stays blank')
  assert.equal(tabletActionAt('familiar', 100, 240), 'familiar-enable')
  assert.equal(tabletActionAt('familiar', 100, 315), 'familiar-control')
  assert.deepEqual([100,280,460,650].map(x=>tabletActionAt('familiar',x,404)),
    ['familiar-left','familiar-forward','familiar-back','familiar-right'])
  assert.equal(tabletActionAt('familiar', 201, 404), null, 'the gap between directional controls')
  assert.equal(tabletActionAt('familiar', 100, 475), 'familiar-smaller')
  assert.equal(tabletActionAt('familiar', 650, 475), 'familiar-larger')
  assert.equal(tabletActionAt('familiar', 380, 475), null, 'height readout is not a control')
  assert.equal(tabletActionAt('comfort', 300, 230), 'snap')
  assert.equal(tabletActionAt('comfort', 100, 399), null)
  assert.equal(tabletActionAt('comfort', NaN, 200), null)
})

test('local look choices are finite and have disjoint tablet hit targets', () => {
  assert.equal(tabletActionAt('looks', 100, 230), 'original')
  assert.equal(tabletActionAt('looks', 500, 230), 'vivid')
  assert.equal(tabletActionAt('looks', 100, 350), 'cinema')
  assert.equal(tabletActionAt('looks', 500, 350), 'monochrome')
  assert.equal(tabletActionAt('looks', 380, 350), null)
  assert.equal(tabletActionAt('looks', 100, 450), null)
  for (const id of Object.keys(LOOKS)) assert.ok(isLookId(id))
  for (const id of ['__proto__', 'constructor', 'untrusted shader', null]) assert.equal(isLookId(id), false)
})

test('private Art Sorter handoff is only targetable from Gallery when available', () => {
  assert.equal(tabletActionAt('gallery-menu', 100, 380), null)
  assert.equal(tabletActionAt('gallery-menu', 100, 380, { sorter: true }), 'art-sorter')
  assert.equal(tabletActionAt('gallery-menu', 100, 347, { sorter: true }), null)
  assert.equal(tabletActionAt('gallery-menu', 100, 424, { sorter: true }), null, 'the gap before the Infinite Gallery stays blank')
  assert.equal(tabletActionAt('gallery-menu', 500, 464, { sorter: true }), 'gallery')
  assert.equal(tabletActionAt('gallery-menu', 100, 480), 'gallery', 'reachable whether or not the sorter shows')
  assert.equal(tabletActionAt('comfort', 100, 430, { sorter: true }), 'effects')
  assert.equal(tabletActionAt('comfort', 100, 230, { sorter: true }), 'snap')
  assert.equal(tabletActionAt('looks', 100, 430, { sorter: true }), 'equipment-style')
  assert.equal(tabletActionAt('looks', 100, 450, { sorter: true }), null)
})

test('comfort settings share finite size, hand and opt-in haptics controls', () => {
  const t = new Toolkit()
  assert.equal(t.haptics, false)
  assert.equal(t.tabletSize, 'regular')
  t.cycleTabletSize()
  assert.equal(TABLET_SCALE[t.tabletSize], 1.3)
  t.cycleTabletSize()
  assert.equal(TABLET_SCALE[t.tabletSize], 1)
  t.toggleHaptics()
  assert.equal(t.haptics, true)
  t.toggleHaptics()
  assert.equal(t.haptics, false)
  assert.equal(tabletActionAt('comfort', 100, 230), 'snap')
  assert.equal(tabletActionAt('comfort', 100, 290), 'tablet-size')
  assert.equal(tabletActionAt('comfort', 500, 290), 'haptics')
  assert.equal(tabletActionAt('comfort', 100, 350), 'tablet-hand')
  assert.equal(tabletActionAt('comfort', 380, 290), null)
  assert.equal(tabletActionAt('comfort', 100, 390), null)
  assert.equal(tabletActionAt('comfort', 100, 430, { sorter: true }), 'effects')
})

test('haptic feedback never pulses without opt-in and tolerates missing or failed hardware', async () => {
  const calls = []
  const gamepad = { hapticActuators: [{ async pulse(...args) { calls.push(args); return true } }] }
  assert.equal(await pulseToolkitFeedback(false, gamepad), false)
  assert.deepEqual(calls, [])
  assert.equal(await pulseToolkitFeedback(true, gamepad), true)
  assert.deepEqual(calls, [[0.2, 25]])
  assert.equal(await pulseToolkitFeedback(true, {}), false)
  assert.equal(await pulseToolkitFeedback(true, { hapticActuators: [{ pulse: async () => { throw Error('unsupported') } }] }), false)
})


test('the tablet opens on the Powers, stows, and clears its holder on hand change', () => {
  const state = new Toolkit()
  assert.equal(state.page, 'powers')
  assert.equal(isToolId('clipboard'), false)
  assert.equal(isToolId('__proto__'), false)
  state.equip(state.preferredTool)
  assert.equal(state.equipped, 'tablet')
  state.stow()
  assert.equal(state.equipped, null)
  state.equip(state.preferredTool)
  assert.equal(state.equipped, 'tablet')
  state.setHand('right')
  assert.equal(state.equipped, null)
  assert.equal(isTabletReturn(600, 40), true)
  assert.equal(isTabletReturn(463, 40), false)
  assert.equal(isTabletReturn(600, 72), false)
})

test('equipment palette choice uses registered data, isolates mutable copies and accepts a fourth kit', () => {
  const all = nexusStyleKits()
  const custom = { ...all[0], id: 'moonbase', palette: { base: '#101010', accent: '#aabbcc', trim: '#ffffff' } }
  const choice = new EquipmentPaletteChoice([...all, custom])
  assert.equal(choice.current.id, 'kind-robots-nexus')
  choice.select('__proto__')
  assert.equal(choice.current.id, 'kind-robots-nexus')
  choice.select('moonbase')
  assert.deepEqual(choice.current.palette, custom.palette)
  choice.current.palette.base = '#000000'
  assert.equal(choice.current.palette.base, '#101010')
  choice.cycle()
  assert.equal(choice.current.id, 'storybook-cottage')
  assert.equal(choice.choices.length, 4)
  assert.throws(() => new EquipmentPaletteChoice([custom, custom]), /unique/)
  assert.equal(tabletActionAt('looks', 100, 415), 'equipment-style')
  assert.equal(tabletActionAt('looks', 500, 415), 'station-style')
  assert.equal(tabletActionAt('looks', 100, 442), null)
})


test('grip placement cycles bounded local offsets without changing held tool, hand or size', () => {
  const t = new Toolkit()
  t.equip('tablet')
  assert.equal(t.gripPlacement, 'standard')
  assert.deepEqual(GRIP_PLACEMENTS.standard, [0, 0.115, 0.13])
  t.cycleGripPlacement()
  assert.equal(t.gripPlacement, 'near')
  t.cycleGripPlacement()
  assert.equal(t.gripPlacement, 'raised')
  t.cycleGripPlacement()
  assert.equal(t.gripPlacement, 'standard')
  assert.equal(t.equipped, 'tablet')
  assert.equal(t.hand, 'left')
  assert.equal(t.tabletSize, 'regular')
  for (const position of Object.values(GRIP_PLACEMENTS)) assert.ok(Math.hypot(...position) < 0.25)
  assert.equal(tabletActionAt('comfort', 100, 350), 'tablet-hand')
  assert.equal(tabletActionAt('comfort', 500, 350), 'grip-placement')
  assert.equal(tabletActionAt('comfort', 380, 350), null)
  assert.equal(tabletActionAt('comfort', 500, 380), null)
})

test('the search keyboard accepts bounded text and disjoint hit regions', () => {
  assert.equal(tabletActionAt('steam-search', 60, 230), 'search-key-a')
  assert.equal(tabletActionAt('steam-search', 100, 230), null)
  assert.equal(tabletActionAt('steam-search', 100, 440), 'search-space')
  assert.equal(tabletActionAt('steam-search', 260, 440), 'search-backspace')
  assert.equal(tabletActionAt('steam-search', 450, 440), 'search-clear')
  assert.equal(tabletActionAt('steam-search', 650, 440), 'search-submit')
  assert.equal(tabletActionAt('steam-search', 650, 180), 'steam')
  assert.equal(isMediaSearchAction('search-key-z'), true)
  assert.equal(isMediaSearchAction('search-key-/'), false)
  assert.equal(editMediaSearch('cat', 'space'), 'cat ')
  assert.equal(editMediaSearch('cat ', 'key-2'), 'cat 2')
  assert.equal(editMediaSearch('cat 2', 'backspace'), 'cat ')
  assert.equal(editMediaSearch('cat', 'clear'), '')
  assert.equal(editMediaSearch('a'.repeat(120), 'key-b'), 'a'.repeat(120))
})

test('Gallery artwork actions are gated and stay distinct from the private Art Sorter', () => {
  assert.equal(tabletActionAt('gallery-menu', 100, 300), null, 'artwork is not targetable without availability')
  assert.equal(tabletActionAt('gallery-menu', 100, 300, { artwork: true }), 'artwork')
  assert.equal(tabletActionAt('gallery-menu', 100, 300, { sorter: true, artwork: true }), 'artwork')
  assert.equal(tabletActionAt('gallery-menu', 500, 380, { sorter: true, artwork: true }), 'art-sorter')
  assert.equal(tabletActionAt('gallery-menu', 380, 340, { sorter: true, artwork: true }), null)
  assert.equal(tabletActionAt('comfort', 100, 430, { sorter: true, artwork: true }), 'effects')
  for (const [x, y, action] of [
    [100, 240, 'art-refresh'], [100, 305, 'art-previous'], [500, 305, 'art-next'],
    [100, 385, 'art-select'], [500, 385, 'art-clear'], [100, 455, 'gallery-menu'],
    [380, 305, null], [100, 280, null],
  ]) assert.equal(tabletActionAt('artwork', x, y), action)
})

// The Library page itself is pictures with its own hit testing (test/library-surface.test.ts), and so is the Media tab (test/media-tablet.test.ts).
test('the library takes only its own actions', () => {
  for (const action of ['lib-stop', 'lib-toggle', 'lib-shuffle', 'lib-queue', 'lib-beside-toggle', 'lib-beside-next', 'lib-mature']) assert.equal(isLibraryTabletAction(action), true, action)
  for (const action of ['lib-row-3', 'play', 'shelf-music', 'seek']) assert.equal(isLibraryTabletAction(action), false, action)
})

test('3D and 360 degree video page leads back to the menu', () => {
  for (const [x, y, action] of [[100, 230, 'stereo-prev'], [500, 230, 'stereo-next'], [100, 310, 'stereo-swap'],
    [500, 310, 'stereo-recenter'], [400, 390, 'stereo-auto'], [400, 450, 'library-player']]) assert.equal(tabletActionAt('media-3d', x, y), action)
})
