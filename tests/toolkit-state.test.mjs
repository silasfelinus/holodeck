import assert from 'node:assert/strict'
import { test } from 'node:test'
import { characterCandidateLabel, characterActionEnabled, isCharacterTabletAction, Toolkit, TOOLS, tabletActionAt, editMediaSearch, isMediaSearchAction, TABLET_SCALE, GRIP_PLACEMENTS, pulseToolkitFeedback, isMusicTabletAction, isToolId, clipboardActionAt, CLIPBOARD_LIMIT, isLibraryTabletAction, LIBRARY_ROWS, quickMediaPresses } from '../apps/client/src/toolkitState.ts'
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

test('tablet room browser wraps only through current authorized IDs and clears on replacement', () => {
  const state = new Toolkit()
  assert.equal(state.candidate, '')
  state.browse(1)
  state.setObjects(['npc', 'chair', 'chair'])
  assert.equal(state.objectCount, 2)
  assert.equal(state.candidate, 'npc')
  state.browse(-1)
  assert.equal(state.candidate, 'chair')
  state.setSelected('chair')
  assert.equal(state.selectedObject, 'chair')
  state.browse(1)
  assert.equal(state.candidate, 'npc')
  assert.equal(state.selectedObject, 'chair')
  state.setSelected('not-in-room')
  assert.equal(state.selectedObject, '')
  state.setSelected('npc')
  state.setObjects(['new-room'])
  assert.equal(state.selectedObject, '')
  assert.equal(state.candidate, 'new-room')
  state.setObjects([])
  assert.equal(state.objectCount, 0)
  assert.equal(state.candidate, '')
  assert.equal(state.selectedObject, '')
})

test('tablet hit areas route tabs and actions without treating whitespace as a control', () => {
  assert.equal(tabletActionAt('comfort', 300, 100), 'objects')
  assert.equal(tabletActionAt('comfort', 450, 100), 'media')
  assert.equal(tabletActionAt('comfort', 650, 100), 'looks')
  assert.equal(tabletActionAt('objects', 100, 100), 'comfort')
  assert.equal(tabletActionAt('comfort', 300, 230), 'snap')
  assert.equal(tabletActionAt('objects', 100, 300), 'previous')
  assert.equal(tabletActionAt('objects', 500, 300), 'next')
  assert.equal(tabletActionAt('objects', 100, 390), 'choose')
  assert.equal(tabletActionAt('objects', 500, 390), 'clear')
  assert.equal(tabletActionAt('objects', 380, 300), null)
  assert.equal(tabletActionAt('objects', 200, 245), null)
  assert.equal(tabletActionAt('comfort', 100, 400), null)
  assert.equal(tabletActionAt('comfort', NaN, 200), null)
})

test('media tablet controls use disjoint hit regions and leave blank space inactive', () => {
  assert.equal(tabletActionAt('media', 100, 230), 'join')
  assert.equal(tabletActionAt('media', 500, 230), 'leave')
  assert.equal(tabletActionAt('media', 100, 310), 'play')
  assert.equal(tabletActionAt('media', 500, 310), 'pause')
  assert.equal(tabletActionAt('media', 100, 390), 'enable')
  assert.equal(tabletActionAt('media', 500, 390), 'mute')
  assert.equal(tabletActionAt('media', 380, 310), null)
  assert.equal(tabletActionAt('media', 100, 450), 'music')
  assert.equal(tabletActionAt('media', 100, 430), null)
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

test('private music tablet has distinct actions and returns to shared media', () => {
  assert.equal(tabletActionAt('music', 100, 230), 'music-previous')
  assert.equal(tabletActionAt('music', 500, 230), 'music-next')
  assert.equal(tabletActionAt('music', 100, 310), 'music-play')
  assert.equal(tabletActionAt('music', 500, 310), 'music-mute')
  assert.equal(tabletActionAt('music', 100, 390), 'music-back')
  assert.equal(tabletActionAt('music', 500, 390), 'music-forward')
  assert.equal(tabletActionAt('music', 100, 450), 'media')
  assert.equal(tabletActionAt('music', 380, 310), null)
  assert.equal(tabletActionAt('music', 100, 430), null)
  assert.equal(tabletActionAt('music', 100, 480), null)
})


test('shared media host page supports private catalog cycling and authoritative seek controls', () => {
  assert.equal(tabletActionAt('media', 100, 450), 'music')
  assert.equal(tabletActionAt('media', 600, 450), 'media-host')
  assert.equal(tabletActionAt('media', 300, 450), 'media-mix')
  assert.equal(tabletActionAt('media', 380, 450), null)
  assert.equal(tabletActionAt('media', 500, 450), 'media-cinema')
  assert.equal(tabletActionAt('media-cinema', 300, 230), 'cinema-toggle')
  assert.equal(tabletActionAt('media-cinema', 100, 310), 'cinema-fit')
  assert.equal(tabletActionAt('media-cinema', 500, 310), 'cinema-zoom')
  assert.equal(tabletActionAt('media-cinema', 100, 450), 'media')
  assert.equal(tabletActionAt('media-cinema', 380, 450), 'media-slideshow')
  assert.equal(tabletActionAt('media-cinema', 600, 450), 'media-3d')
  assert.equal(tabletActionAt('media-3d', 100, 230), 'stereo-prev')
  assert.equal(tabletActionAt('media-3d', 500, 230), 'stereo-next')
  assert.equal(tabletActionAt('media-3d', 100, 310), 'stereo-swap')
  assert.equal(tabletActionAt('media-3d', 500, 310), 'stereo-recenter')
  assert.equal(tabletActionAt('media-3d', 400, 390), 'stereo-auto')
  assert.equal(tabletActionAt('media-3d', 400, 450), 'media-cinema')
  assert.equal(tabletActionAt('library-player', 650, 218), 'media-3d')
  assert.equal(tabletActionAt('media-slideshow', 100, 230), 'slide-previous')
  assert.equal(tabletActionAt('media-slideshow', 500, 230), 'slide-next')
  assert.equal(tabletActionAt('media-slideshow', 100, 310), 'slide-auto')
  assert.equal(tabletActionAt('media-slideshow', 500, 310), 'slide-interval')
  for (const [x, y, action] of [
    [100, 225, 'host-library'], [500, 225, 'host-kind'],
    [100, 285, 'host-previous'], [500, 285, 'host-next'],
    [100, 345, 'host-create'], [380, 345, 'private-view'], [600, 345, 'host-more'],
    [100, 405, 'media-search'], [500, 405, 'media-search'],
    [100, 455, 'media'],
  ]) assert.equal(tabletActionAt('media-host', x, y), action)
  assert.equal(tabletActionAt('media-host', 380, 285), null)
  assert.equal(tabletActionAt('media-host', 100, 257), null)
  assert.equal(tabletActionAt('media-host', 100, 480), null)
})


test('active host tablet routes transfer targets instead of catalog commands', () => {
  assert.equal(tabletActionAt('media-host', 100, 225, true), 'host-refresh')
  assert.equal(tabletActionAt('media-host', 500, 225, true), 'host-target-next')
  assert.equal(tabletActionAt('media-host', 100, 285, true), 'host-transfer')
  assert.equal(tabletActionAt('media-host', 500, 285, true), 'host-transfer')
  assert.equal(tabletActionAt('media-host', 100, 345, true), null)
  assert.equal(tabletActionAt('media-host', 500, 405, true), 'host-forward')
  assert.equal(tabletActionAt('media-host', 100, 455, true), 'media')
  assert.equal(tabletActionAt('media-host', 100, 225, false), 'host-library')
})


test('personal music library and track pages have distinct non-overlapping actions', () => {
  assert.equal(tabletActionAt('music', 600, 450), 'music-browse')
  assert.equal(tabletActionAt('music', 380, 450), 'music-settings')
  assert.equal(tabletActionAt('music', 500, 450), null)
  for (const [page, x, y, action] of [
    ['music-browse', 100, 230, 'music-track-prev'], ['music-browse', 500, 230, 'music-track-next'],
    ['music-browse', 100, 310, 'music-queue-track'], ['music-browse', 500, 310, 'music-start-track'],
    ['music-browse', 100, 390, 'music-more-tracks'], ['music-browse', 500, 390, 'music-folders'],
    ['music-browse', 100, 450, 'music'], ['music-folders', 100, 230, 'music-library'],
    ['music-folders', 500, 230, 'music-folder'], ['music-folders', 100, 310, 'music-open-folder'],
    ['music-folders', 500, 310, 'music-up-folder'], ['music-folders', 100, 390, 'music-more-folders'],
    ['music-folders', 100, 450, 'music-browse'],
  ]) assert.equal(tabletActionAt(page, x, y), action)
  assert.equal(tabletActionAt('music-browse', 380, 310), null)
  assert.equal(tabletActionAt('music-folders', 500, 390), 'music-grouping')
  assert.equal(tabletActionAt('music-folders', 380, 390), null)
  assert.equal(tabletActionAt('music-folders', 500, 425), null)
  assert.equal(isMusicTabletAction('music-grouping'), true)
})


test('private Art Sorter handoff is only targetable when drawn as available', () => {
  assert.equal(tabletActionAt('comfort', 100, 430), null)
  assert.equal(tabletActionAt('comfort', 100, 430, false, true), 'art-sorter')
  assert.equal(tabletActionAt('comfort', 500, 399, false, true), null)
  // The Art Sorter row ends at 450; the Infinite Gallery's own row (t-032) starts at 458.
  assert.equal(tabletActionAt('comfort', 500, 454, false, true), null)
  assert.equal(tabletActionAt('comfort', 500, 464, false, true), 'gallery')
  assert.equal(tabletActionAt('comfort', 100, 480), 'gallery', 'reachable whether or not the sorter shows')
  assert.equal(tabletActionAt('comfort', 100, 230, false, true), 'snap')
  assert.equal(tabletActionAt('looks', 100, 430, false, true), 'equipment-style')
  assert.equal(tabletActionAt('looks', 100, 450, false, true), null)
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
  assert.equal(tabletActionAt('comfort', 100, 430, false, true), 'art-sorter')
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


test('tool belt retains chosen tool across grip stow and switches without a second held panel', () => {
  const state = new Toolkit()
  assert.equal(isToolId('clipboard'), true)
  assert.equal(isToolId('__proto__'), false)
  state.chooseTool('clipboard')
  assert.equal(state.equipped, null)
  state.grip()
  assert.equal(state.equipped, 'clipboard')
  state.chooseTool('tablet')
  assert.equal(state.equipped, 'tablet')
  state.grip()
  assert.equal(state.equipped, null)
  state.grip()
  assert.equal(state.equipped, 'tablet')
  state.setHand('right')
  assert.equal(state.equipped, null)
})

test('clipboard text is bounded and paginated locally, with finite hit regions', () => {
  const state = new Toolkit()
  state.setClipboard('A'.repeat(2000))
  assert.equal(state.clipboardText.length, CLIPBOARD_LIMIT)
  assert.equal(state.clipboardPages.flat().join(''), state.clipboardText)
  state.pageClipboard(-1)
  assert.equal(state.clipboardPage, 0)
  for (let i = 0; i < 100; i++) state.pageClipboard(1)
  assert.equal(state.clipboardPage, state.clipboardPages.length - 1)
  state.setClipboard('')
  assert.equal(state.clipboardPage, 0)
  assert.deepEqual(state.clipboardPages, [['']])
  assert.equal(clipboardActionAt(600, 40), 'tablet')
  assert.equal(clipboardActionAt(100, 450), 'previous')
  assert.equal(clipboardActionAt(500, 450), 'next')
  assert.equal(clipboardActionAt(380, 450), null)
  assert.equal(clipboardActionAt(100, 200), null)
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
  assert.equal(tabletActionAt('media', 100, 415), 'enable')
})


test('grip placement cycles bounded local offsets without changing held tool, hand or size', () => {
  const t = new Toolkit()
  t.equip('clipboard')
  assert.equal(t.gripPlacement, 'standard')
  assert.deepEqual(GRIP_PLACEMENTS.standard, [0, 0.115, 0.13])
  t.cycleGripPlacement()
  assert.equal(t.gripPlacement, 'near')
  t.cycleGripPlacement()
  assert.equal(t.gripPlacement, 'raised')
  t.cycleGripPlacement()
  assert.equal(t.gripPlacement, 'standard')
  assert.equal(t.equipped, 'clipboard')
  assert.equal(t.hand, 'left')
  assert.equal(t.tabletSize, 'regular')
  for (const position of Object.values(GRIP_PLACEMENTS)) assert.ok(Math.hypot(...position) < 0.25)
  assert.equal(tabletActionAt('comfort', 100, 350), 'tablet-hand')
  assert.equal(tabletActionAt('comfort', 500, 350), 'grip-placement')
  assert.equal(tabletActionAt('comfort', 380, 350), null)
  assert.equal(tabletActionAt('comfort', 500, 380), null)
})

test('private media search keyboard accepts bounded text and disjoint hit regions', () => {
  assert.equal(tabletActionAt('media-search', 60, 230), 'search-key-a')
  assert.equal(tabletActionAt('media-search', 100, 230), null)
  assert.equal(tabletActionAt('media-search', 100, 440), 'search-space')
  assert.equal(tabletActionAt('media-search', 260, 440), 'search-backspace')
  assert.equal(tabletActionAt('media-search', 450, 440), 'search-clear')
  assert.equal(tabletActionAt('media-search', 650, 440), 'search-submit')
  assert.equal(tabletActionAt('media-search', 650, 180), 'media-host')
  assert.equal(isMediaSearchAction('search-key-z'), true)
  assert.equal(isMediaSearchAction('search-key-/'), false)
  assert.equal(editMediaSearch('cat', 'space'), 'cat ')
  assert.equal(editMediaSearch('cat ', 'key-2'), 'cat 2')
  assert.equal(editMediaSearch('cat 2', 'backspace'), 'cat ')
  assert.equal(editMediaSearch('cat', 'clear'), '')
  assert.equal(editMediaSearch('a'.repeat(120), 'key-b'), 'a'.repeat(120))
})

test('personal music search and playlist pages reuse private keyboard without overlapping controls', () => {
  assert.equal(tabletActionAt('music-browse', 100, 450), 'music')
  assert.equal(tabletActionAt('music-browse', 300, 450), 'music-search')
  assert.equal(tabletActionAt('music-browse', 600, 450), 'music-playlists')
  assert.equal(tabletActionAt('music-playlists', 100, 230), 'playlist-next')
  assert.equal(tabletActionAt('music-playlists', 500, 230), 'playlist-refresh')
  assert.equal(tabletActionAt('music-playlists', 100, 310), 'playlist-load')
  assert.equal(tabletActionAt('music-playlists', 500, 310), 'playlist-replace')
  assert.equal(tabletActionAt('music-playlists', 100, 390), 'music-name')
  assert.equal(tabletActionAt('music-name', 650, 180), 'music-playlists')
  assert.equal(tabletActionAt('music-search', 650, 180), 'music-browse')
  assert.equal(tabletActionAt('music-name', 60, 230), 'search-key-a')
  assert.equal(tabletActionAt('music-search', 650, 440), 'search-submit')
  assert.equal(editMediaSearch('a'.repeat(80), 'key-b', 80), 'a'.repeat(80))
  assert.equal(isMusicTabletAction('playlist-load'), true)
})

test('music settings tablet routes bounded volume, shuffle, repeat and explicit account actions', () => {
  assert.equal(tabletActionAt('music', 100, 450), 'media')
  assert.equal(tabletActionAt('music-settings', 100, 230), 'music-volume-down')
  assert.equal(tabletActionAt('music-settings', 500, 230), 'music-volume-up')
  assert.equal(tabletActionAt('music-settings', 100, 310), 'music-shuffle')
  assert.equal(tabletActionAt('music-settings', 500, 310), 'music-repeat')
  assert.equal(tabletActionAt('music-settings', 100, 390), 'music-settings-load')
  assert.equal(tabletActionAt('music-settings', 500, 390), 'music-settings-save')
  assert.equal(tabletActionAt('music-settings', 100, 450), 'music')
  assert.equal(tabletActionAt('music-settings', 500, 450), 'music-mute')
  assert.equal(tabletActionAt('music-settings', 380, 310), null)
  assert.equal(isMusicTabletAction('music-settings-save'), true)
})

test('native character controls have disjoint object-page targets and gate against current state', () => {
  for (const [x, action] of [[100, 'character-walk'], [380, 'character-follow'], [600, 'character-stop']]) {
    assert.equal(tabletActionAt('objects', x, 455), action)
    assert.equal(isCharacterTabletAction(action), true)
    assert.equal(characterActionEnabled(action, undefined), false)
  }
  for (const x of [31, 256, 260, 496, 505, 736]) assert.equal(tabletActionAt('objects', x, 455), null)
  assert.equal(tabletActionAt('objects', 100, 477), null)
  assert.equal(tabletActionAt('comfort', 600, 455), null)
  const idle = { walk: true, walking: false, follow: true, stop: false, status: '' }
  const moving = { walk: false, walking: false, follow: false, stop: true, status: '' }
  assert.equal(characterActionEnabled('character-walk', idle), true)
  assert.equal(characterActionEnabled('character-follow', idle), true)
  assert.equal(characterActionEnabled('character-stop', idle), false)
  assert.equal(characterActionEnabled('character-walk', moving), false)
  assert.equal(characterActionEnabled('character-follow', moving), false)
  assert.equal(characterActionEnabled('character-stop', moving), true)
})

test('local shared room mix has distinct tablet actions', () => {
  assert.equal(tabletActionAt('media-mix', 100, 230), 'room-volume-down')
  assert.equal(tabletActionAt('media-mix', 500, 230), 'room-volume-up')
  assert.equal(tabletActionAt('media-mix', 100, 310), 'room-duck')
  assert.equal(tabletActionAt('media-mix', 500, 310), 'mute')
  assert.equal(tabletActionAt('media-mix', 380, 390), 'room-spatial')
  assert.equal(tabletActionAt('media-mix', 100, 450), 'media')
  assert.equal(tabletActionAt('media-mix', 380, 310), null)
})

test('tablet labels only the current selected character and never a different candidate', () => {
  const state = { walk: true, walking: false, follow: true, stop: false, status: '',
    identity: { objectId: 'npc', name: 'Fixture character' } }
  assert.equal(characterCandidateLabel('npc', 'npc', state), 'Fixture character (preview)')
  assert.equal(characterCandidateLabel('other', 'npc', state), 'other')
  assert.equal(characterCandidateLabel('npc', '', state), 'npc')
  assert.equal(characterCandidateLabel('npc', 'npc'), 'npc')
  assert.equal(characterCandidateLabel('', '', state), 'Join a private room')
})


test('XR artwork actions are distinct and never overlap the private Art Sorter', () => {
  assert.equal(tabletActionAt('comfort', 100, 430, false, false, true), 'artwork')
  assert.equal(tabletActionAt('comfort', 100, 430, false, true, true), 'art-sorter')
  assert.equal(tabletActionAt('comfort', 500, 430, false, true, true), 'artwork')
  assert.equal(tabletActionAt('comfort', 380, 430, false, true, true), null)
  for (const [x, y, action] of [
    [100, 240, 'art-refresh'], [100, 305, 'art-previous'], [500, 305, 'art-next'],
    [100, 385, 'art-select'], [500, 385, 'art-clear'], [100, 455, 'comfort'],
    [380, 305, null], [100, 280, null],
  ]) assert.equal(tabletActionAt('artwork', x, y), action)
})

test('five tablet tabs keep their old hit points and add Library', () => {
  assert.equal(tabletActionAt('media', 100, 100), 'comfort')
  assert.equal(tabletActionAt('media', 300, 100), 'objects')
  assert.equal(tabletActionAt('comfort', 450, 100), 'media')
  assert.equal(tabletActionAt('comfort', 530, 100), 'library')
  assert.equal(tabletActionAt('comfort', 650, 100), 'looks')
  assert.equal(tabletActionAt('comfort', 755, 100), null, 'right margin stays blank')
})

test('tablet library page: libraries, five rows, paging, up and stop', () => {
  assert.equal(tabletActionAt('library', 60, 180), 'lib-library-prev')
  assert.equal(tabletActionAt('library', 700, 180), 'lib-library-next')
  assert.equal(tabletActionAt('library', 300, 180), 'library-player')
  assert.equal(tabletActionAt('library', 450, 180), 'looks', 'Style opens the Looks page (station and visual style)')
  assert.equal(tabletActionAt('library', 384, 180), null, 'gap between Playback and Style')
  assert.equal(tabletActionAt('library-player', 160, 352), 'lib-previous')
  assert.equal(tabletActionAt('library-player', 380, 352), 'lib-toggle')
  assert.equal(tabletActionAt('library-player', 630, 352), 'lib-next')
  assert.equal(tabletActionAt('library-player', 380, 434), 'lib-shuffle')
  assert.equal(tabletActionAt('library-player', 630, 434), 'lib-stop')
  assert.equal(tabletActionAt('library', 300, 260), 'lib-row-0')
  assert.equal(tabletActionAt('library', 300, 430), 'lib-row-4')
  assert.equal(tabletActionAt('library', 300, 284), null, 'gap between rows')
  assert.equal(tabletActionAt('library', 100, 470), 'lib-up')
  assert.equal(tabletActionAt('library', 300, 470), 'lib-page-prev')
  assert.equal(tabletActionAt('library', 450, 470), 'lib-page-next')
  assert.equal(tabletActionAt('library', 650, 470), 'lib-stop')
  assert.equal(isLibraryTabletAction('lib-row-3'), true)
  assert.equal(isLibraryTabletAction('lib-row-5'), false)
  assert.equal(isLibraryTabletAction('play'), false)
  assert.equal(LIBRARY_ROWS, 5)
})

test('left X and Y act once per press', () => {
  assert.deepEqual(quickMediaPresses([false, false], [true, false]), ['toggle'])
  assert.deepEqual(quickMediaPresses([true, false], [true, false]), [], 'holding does not repeat')
  assert.deepEqual(quickMediaPresses([true, false], [false, true]), ['next'])
  assert.deepEqual(quickMediaPresses([false, false], [true, true]), ['toggle', 'next'])
})
