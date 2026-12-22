import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MAX_GALLERY_GROUPS, defaultGalleryConfig, galleryScreens, parseGalleryConfig, withLayout } from '../packages/gallery-core/screens.ts'
import type { GalleryConfig, GalleryLayout } from '../packages/gallery-core/screens.ts'
import {
  adjustScreen, followGroup, groupOf, groupSize, moveToGroup, newGroupWith, openedHere, ownGroup, ownGroupId, removeGroup, sameSetup, stepTiming, toggleFolder, withOwnProgram, withProgram,
} from '../packages/gallery-core/editing.ts'
import { GalleryProgramRunner } from '../packages/gallery-core/programs.ts'
import { wallOfWonders } from '../packages/gallery-core/wall.ts'
import { floatingDreamscape } from '../packages/gallery-core/dreamscape.ts'
import { GALLERY_MAP, GalleryTablet, galleryMap, galleryMapAt } from '../apps/client/src/galleryTablet.ts'
import type { GalleryTabletMedia, GalleryTabletPage, GalleryTabletRoom, GalleryTabletView } from '../apps/client/src/galleryTablet.ts'
import { FLEET_PRESETS } from '../apps/client/src/galleryBoardLayout.ts'
import { tabletActionAt } from '../apps/client/src/toolkitState.ts'

const id = (n: number) => n.toString(16).padStart(64, '0')
const folder = (n: number) => ({ libraryId: 'art', folderId: id(1000 + n), recursive: true })
const refs = (n: number, from = 1) => Array.from({ length: n }, (_, i) => ({ libraryId: 'art', itemId: id(from + i) }))
const slideshow = (n = 1) => ({ kind: 'slideshow' as const, folders: [folder(n)], minSeconds: 30, maxSeconds: 120 })
const settle = () => new Promise(resolve => setTimeout(resolve, 0))

/** The gallery without its pictures: the same configuration rules, and a list of what was asked for. */
class FakeRoom implements GalleryTabletRoom {
  config: GalleryConfig = defaultGalleryConfig('quest2')
  inside = true
  calls: string[] = []
  paused = new Set<string>()
  entries: { id: string; name: string; config: GalleryConfig }[] = []
  open: { id: string; name: string } | null = null
  before: GalleryConfig | null = null
  conflict = false
  get dreaming() { return this.config.layout === 'floating-dreamscape' }
  get diagnostics() { return { screens: 36, placed: 36, unplaced: 0, videosRequested: 3, videosLive: 2, videosSuspended: 1, textureMB: 11.9, imagesLoading: 0, fps: 72, note: '20 columns, 171° sweep' } }
  get saved() { return { list: this.entries.map(({ id, name }) => ({ id, name })), index: 0, state: 'ready', hidden: false } }
  get setup() { const e = this.entries.find(x => x.id === this.open?.id); return this.open ? { ...this.open, changed: !!e && !sameSetup(e.config, this.config) } : null }
  get canUndoLoad() { return !!this.before }
  get poses() { return (this.dreaming ? floatingDreamscape(this.config, galleryScreens(this.config)) : wallOfWonders(this.config, galleryScreens(this.config))).poses }
  setConfig(c: GalleryConfig) { this.config = parseGalleryConfig(structuredClone(c)) }
  setFleet(i: number) { const c = structuredClone(this.config); for (const [t, n] of Object.entries(FLEET_PRESETS[i]!.counts)) c.tiers[t as 'giant'].count = n; this.setConfig(c) }
  pauseAll() { this.calls.push('pauseAll') }
  allPaused() { return false }
  nextAll() { this.calls.push('nextAll') }
  reshuffleAll() { this.calls.push('reshuffleAll') }
  pauseGroup(g: string) { if (!this.paused.delete(g)) this.paused.add(g) }
  groupPaused(g: string) { return this.paused.has(g) }
  nextGroup(g: string) { this.calls.push('next ' + g) }
  reshuffleGroup(g: string) { this.calls.push('reshuffle ' + g) }
  nextScreen(s: string) { this.calls.push('next screen ' + s) }
  keepScreen(s: string) { this.calls.push('keep ' + s) }
  showing() { return 'picture' as const }
  effectsLabel() { return 'Motion: on' }
  nextPerch() {}
  async refreshSaved() {}
  loadSaved(g: string) { const e = this.entries.find(x => x.id === g)!; this.before = this.config; this.config = openedHere(e.config, this.config); this.open = { id: e.id, name: e.name } }
  undoLoad() { this.config = this.before!; this.before = null }
  async saveSetup() { await this.saveAs(this.open!.name) }
  async saveAs(name: string) {
    if (this.conflict) { this.conflict = false; throw new GalleryConflictError() }
    const old = this.entries.find(e => e.name === name), entry = { id: old?.id ?? 'id-' + this.entries.length, name, config: structuredClone(this.config) }
    this.entries = old ? this.entries.map(e => e === old ? entry : e) : [...this.entries, entry]
    this.open = { id: entry.id, name }
  }
  async renameSaved(g: string, name: string) { this.entries = this.entries.map(e => e.id === g ? { ...e, name } : e); if (this.open?.id === g) this.open = { id: g, name } }
  async deleteSaved(g: string) { this.entries = this.entries.filter(e => e.id !== g); if (this.open?.id === g) this.open = null }
}
class GalleryConflictError extends Error { override name = 'GalleryConflictError' }
const media = (over: Partial<GalleryTabletMedia> = {}): GalleryTabletMedia => ({
  available: true,
  libraries: async () => [{ id: 'art', label: 'Art' }, { id: 'films', label: 'Films' }],
  folders: async (library, parent) => parent === 'root' ? Array.from({ length: 6 }, (_, i) => ({ id: id(1000 + i), name: library + ' ' + i })) : parent === id(1002) ? [{ id: id(1100), name: 'inner' }] : [],
  folderName: f => f.folderId === id(1001) ? 'art 1' : undefined,
  ...over,
})
function tablet(room = new FakeRoom(), m = media()) {
  let now = 0
  const t = new GalleryTablet(room, m, { go: () => room.calls.push('go'), leave: () => room.calls.push('leave') }, () => now)
  const find = (label: string) => t.view().buttons.find(b => b.label === label) ?? assert.fail(label + ' is not on the ' + t.page + ' page: ' + t.view().buttons.map(b => b.label).join(' | '))
  /** Press where the button is drawn, as the controller's ray does. */
  const press = (label: string) => { const b = find(label); assert.ok(!b.disabled, label + ' is off'); assert.ok(t.press(b.x + b.width / 2, b.y + b.height / 2)) }
  const words = () => t.view().texts.map(x => x.text).join('\n')
  return { t, room, press, find, words, later: (ms: number) => { now += ms } }
}
const byId = (view: GalleryTabletView, wanted: string) => view.buttons.find(b => b.id === wanted)!

test('one screen gets its own program, keeps the rest as they were, and can go back or change group', () => {
  const start = withProgram(defaultGalleryConfig(), 'small', slideshow())
  const own = withOwnProgram(start, 'small-3', { program: { kind: 'videos', folders: [folder(2)] } })
  assert.equal(groupOf(own, 'small-3')!.id, ownGroupId('small-3'))
  assert.equal(groupOf(own, 'small-4')!.id, 'small')
  assert.deepEqual([groupSize(own, 'small'), groupSize(own, ownGroupId('small-3'))], [11, 1])
  assert.ok(ownGroup(own, 'small-3')!.audio.muted, 'a separated screen starts muted')
  assert.deepEqual(followGroup(own, 'small-3'), start)
  // Listening to one screen mutes the rest, one group being heard at a time.
  const heard = withOwnProgram(setHeard(start), 'giant-0', { audio: { muted: false } })
  assert.deepEqual(heard.groups.filter(g => !g.audio.muted).map(g => g.id), [ownGroupId('giant-0')])
  const moved = moveToGroup(own, 'small-3', 'giant')
  assert.equal(groupOf(moved, 'small-3')!.id, 'giant')
  assert.equal(ownGroup(moved, 'small-3'), undefined)
  assert.deepEqual(moveToGroup(moved, 'small-3', 'small'), start, 'back in its own tier it needs no mention')
  const made = newGroupWith(own, 'small-3')
  assert.equal(groupOf(made.config, 'small-3')!.name, 'Group 1')
  assert.equal(groupOf(made.config, 'small-3')!.program.kind, 'videos', 'a new group starts with what the screen was doing')
  assert.equal(groupOf(removeGroup(made.config, made.id), 'small-3')!.id, 'small')
  assert.throws(() => withOwnProgram(start, 'small-99'), /Unknown/)
})
function setHeard(c: GalleryConfig) { const n = structuredClone(c); n.groups[2]!.audio.muted = false; return n }

test('every default screen can have a program of its own, and the limit says what to do', () => {
  let c = defaultGalleryConfig()
  for (const s of galleryScreens(c)) c = withOwnProgram(c, s.id, { program: slideshow(1) })
  assert.equal(galleryScreens(c).filter(s => s.group === ownGroupId(s.id)).length, 36)
  c.tiers.small.count = 60
  assert.throws(() => { for (let i = 12; i < 60; i++) c = withOwnProgram(c, 'small-' + i) }, /follow a group first/)
  assert.equal(c.groups.length, MAX_GALLERY_GROUPS)
})

test('folders, timing and size move in steps and never leave their range', () => {
  let p = toggleFolder({ kind: 'pattern' }, folder(1), 'slideshow')
  assert.deepEqual(p, slideshow())
  for (let i = 0; i < 20; i++) p = stepTiming(p, 'minSeconds', 1)
  assert.deepEqual(p.kind === 'slideshow' && [p.minSeconds, p.maxSeconds], [600, 600], 'the longest follows the shortest up')
  for (let i = 0; i < 20; i++) p = stepTiming(p, 'maxSeconds', -1)
  assert.deepEqual(p.kind === 'slideshow' && [p.minSeconds, p.maxSeconds], [3, 3])
  assert.deepEqual(toggleFolder(p, folder(1), 'slideshow'), { kind: 'pattern' }, 'no folders left')
  const c = defaultGalleryConfig()
  const big = adjustScreen(c, 'small-1', { scale: 9, aspect: '1:1' })
  assert.deepEqual(big.overrides, [{ screen: 'small-1', scale: 1.6, offset: [0, 0, 0], aspect: '1:1' }])
  assert.deepEqual(adjustScreen(big, 'small-1', { scale: 1, aspect: null }), c, 'back to normal leaves nothing behind')
})

test('programming one screen never disturbs what the others show', () => {
  const start = withProgram(defaultGalleryConfig(), 'small', slideshow())
  const run = new GalleryProgramRunner(start, 7, 1000)
  run.setPool('small', refs(60), 1000)
  const shown = () => galleryScreens(run.config).filter(s => s.tier === 'small').map(s => { const v = run.show(s.id); return v.kind === 'image' ? v.item.itemId : v.kind })
  const before = shown()
  run.configure(withOwnProgram(start, 'small-3', { program: { kind: 'pattern' } }), 2000)
  assert.deepEqual(shown().filter((_, i) => i !== 3), before.filter((_, i) => i !== 3))
  // Only its sound or timing group changed: it carries on with the same picture.
  run.configure(start, 3000)
  const again = shown()
  run.configure(withOwnProgram(start, 'small-5', { audio: { volume: 0.4 } }), 4000)
  assert.deepEqual(shown(), again)
  run.nextScreen('small-5', 5000)
  assert.notEqual(shown()[5], again[5])
  assert.deepEqual(shown().filter((_, i) => i !== 5), again.filter((_, i) => i !== 5))
})

test('a video plays on when the folders are checked again, and when only its sound changes', () => {
  const start = withProgram(defaultGalleryConfig(), 'giant', { kind: 'videos', folders: [folder(1)] })
  const run = new GalleryProgramRunner(start, 7, 1000)
  run.setPool('giant', refs(9), 1000)
  const first = run.show('giant-0')
  run.setPool('giant', refs(9), 121_000)
  assert.deepEqual(run.show('giant-0'), first, 'the two-minute check used to start every video again')
  run.configure(withOwnProgram(start, 'giant-0', { audio: { muted: false } }), 122_000)
  const own = run.show('giant-0')
  assert.ok(first.kind === 'video' && own.kind === 'video')
  assert.deepEqual([own.item, own.serial, own.key], [first.item, first.serial, first.key])
  run.setPool(ownGroupId('giant-0'), refs(3, 500), 123_000)
  const revoked = run.show('giant-0')
  assert.ok(revoked.kind === 'video' && revoked.serial > first.serial && revoked.item.itemId !== first.item.itemId, 'a video no longer allowed is replaced at once')
})

test('a setup opened on another device keeps that device\'s video budget', () => {
  const desk = defaultGalleryConfig('desktop'), here = defaultGalleryConfig('quest2')
  assert.equal(openedHere(desk, here).performance.maxVideos, 4)
  assert.ok(sameSetup(desk, here), 'the budget is not a change to the setup')
  assert.ok(!sameSetup(desk, withOwnProgram(desk, 'small-1')))
})

test('every page: buttons lie on the tablet, clear of each other and the header, in both layouts', async () => {
  const pages: GalleryTabletPage[] = ['home', 'layout', 'shapes', 'around', 'groups', 'group', 'map', 'screen', 'assign', 'folders', 'chosen', 'playback', 'performance', 'saved', 'name']
  for (const layout of ['wall-of-wonders', 'floating-dreamscape'] as GalleryLayout[]) {
    const { t, room, press } = tablet()
    room.setConfig(withProgram(withLayout(room.config, layout), 'small', slideshow()))
    await room.saveAs('One'); await room.saveAs('Two')
    for (const page of pages) {
      t.openScreen('small-2')
      if (page === 'group') t.activate('group|small')
      else if (page === 'folders') { press('Folders: art 1 ▸'); await settle() }
      else if (page === 'name') { t.open('saved'); press('Save as new…') }
      else t.open(page)
      assert.equal(t.page, page)
      const v = t.view()
      assert.ok(v.buttons.length >= 3, page)
      for (const b of v.buttons) {
        assert.ok(b.x >= 32 && b.x + b.width <= 736 && b.y >= 155 && b.y + b.height <= 506, page + ': ' + b.label + ' is off the page')
        assert.ok(b.width >= 54 && b.height >= 40, page + ': ' + b.label + ' is too small to point at')
      }
      for (const [i, a] of v.buttons.entries()) for (const b of v.buttons.slice(i + 1))
        assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, page + ': ' + a.label + ' overlaps ' + b.label)
      for (const w of v.texts) assert.ok(w.text.length === 0 || (w.x >= 32 && w.x + w.width <= 740 && w.y <= 506), page + ': ' + w.text)
    }
  }
})

test('the map lays out every screen of either layout, and a press finds the one under it', () => {
  for (const layout of ['wall-of-wonders', 'floating-dreamscape'] as GalleryLayout[]) {
    const config = withLayout(defaultGalleryConfig(), layout)
    const poses = (layout === 'wall-of-wonders' ? wallOfWonders(config, galleryScreens(config)) : floatingDreamscape(config, galleryScreens(config))).poses
    const map = galleryMap(poses)
    assert.equal(map.length, 36)
    for (const r of map) {
      assert.ok(r.x >= GALLERY_MAP.x - 1 && r.x + r.width <= GALLERY_MAP.x + GALLERY_MAP.width + 1 && r.y >= GALLERY_MAP.y - 1 && r.y + r.height <= GALLERY_MAP.y + GALLERY_MAP.height + 1, r.screen)
      assert.equal(galleryMapAt(map, r.x + r.width / 2, r.y + r.height / 2), r.screen)
    }
  }
  assert.deepEqual(galleryMap([]), [])
  assert.equal(galleryMapAt([{ screen: 'a', x: 0, y: 0, width: 10, height: 10 }], 200, 200), null)
})

test('from the wall to one screen playing its own folder, by pressing what is drawn', async () => {
  const { t, room, press, find, words } = tablet()
  t.openScreen('small-3')
  assert.equal(t.screen, 'small-3')
  assert.match(words(), /Small 4\n.*follows Small screens/)
  press('Slideshow')
  assert.equal(t.page, 'folders', 'a slideshow needs a folder first')
  await settle()
  press('art 2 ▸'); await settle()
  assert.match(words(), /Art \/ art 2/)
  press('All of art 2')
  assert.deepEqual(ownGroup(room.config, 'small-3')!.program, slideshow(2))
  assert.equal(groupOf(room.config, 'small-4')!.program.kind, 'pattern', 'no other screen changed')
  press('◀ Back')
  assert.equal(t.page, 'screen')
  t.activate('time|maxSeconds:-1')
  press('Random videos')
  assert.deepEqual(ownGroup(room.config, 'small-3')!.program, { kind: 'videos', folders: [folder(2)] }, 'the folders stay when the kind changes')
  press('Test pattern'); press('Slideshow')
  assert.deepEqual(ownGroup(room.config, 'small-3')!.program.kind, 'slideshow', 'and are remembered through the test pattern')
  press('Next'); press('Keep this one'); press('Sound: off')
  assert.deepEqual(room.calls, ['next screen small-3', 'keep small-3'])
  assert.equal(ownGroup(room.config, 'small-3')!.audio.muted, false)
  t.activate('scale|0.1'); press('Shape: like the others')
  assert.deepEqual(room.config.overrides.map(o => [o.screen, o.scale, o.aspect]), [['small-3', 1.1, '16:9']])
  press('Follow its group')
  assert.equal(ownGroup(room.config, 'small-3'), undefined)
  assert.ok(find('Following its group').disabled)
  press('Put in a group ▸'); press('Giant screens')
  assert.equal(groupOf(room.config, 'small-3')!.id, 'giant')
  press('▶')
  assert.equal(t.screen, 'small-4')
})

test('a group: together, volume, rename and a removal that asks twice', () => {
  const { t, room, press, later } = tablet()
  room.setConfig(newGroupWith(room.config, 'small-1').config)
  t.activate('group|group-1')
  press('Together: off'); press('Sound: off'); t.activate('volume|-0.1'); press('Pause'); press('Next on all')
  const g = room.config.groups[0]!
  assert.deepEqual([g.synchronized, g.audio.muted, g.audio.volume, room.paused.has('group-1'), room.calls], [true, false, 0.7, true, ['next group-1']])
  press('Rename…')
  for (const key of ['f', 'a', 'v', 'e', 's']) press(key)
  press('Rename')
  assert.equal(room.config.groups[0]!.name, 'Faves')
  press('Remove group'); later(6000)
  assert.ok(t.view().buttons.some(b => b.label === 'Remove group'), 'the question lapses')
  press('Remove group'); press('Press again to remove')
  assert.equal(room.config.groups.some(x => x.id === 'group-1'), false)
  t.activate('group|small')
  assert.ok(byId(t.view(), 'group-remove').disabled, 'a whole tier keeps its group')
})

test('setups: name, change, save again, open, undo, rename and delete', async () => {
  const { t, room, press, find, words, later } = tablet()
  press('Saved setups ▸'); await settle()
  assert.ok(byId(t.view(), 'save').disabled, 'nothing to save over yet')
  press('Save as new…')
  assert.equal(find('Wall of Wonders 1').id, 'key|clear', 'a name is suggested')
  press('Save'); await settle()
  assert.deepEqual(room.entries.map(e => e.name), ['Wall of Wonders 1'])
  assert.match(words(), /Wall of Wonders 1 saved/)
  // A change is noticed and saved under the same name.
  t.activate('effects'); later(7000)
  assert.match(words(), /changed since you saved it/)
  press('Save Wall of Wonders 1'); await settle()
  assert.equal(room.entries[0]!.config.effects, false)
  // A second one, typed.
  t.activate('layout|floating-dreamscape')
  press('Save as new…')
  for (const key of ['s', 'k', 'y']) press(key)
  press('Save'); await settle()
  assert.deepEqual(room.entries.map(e => e.name), ['Wall of Wonders 1', 'Sky'])
  press('Wall of Wonders 1'); press('Open')
  assert.equal(room.config.layout, 'wall-of-wonders')
  press('Undo open')
  assert.equal(room.config.layout, 'floating-dreamscape')
  // Typing a name that exists asks before replacing it.
  press('Save as new…'); for (const key of ['s', 'k', 'y']) press(key)
  press('Save'); assert.equal(t.page, 'name'); press('Press again to replace'); await settle()
  assert.equal(room.entries.length, 2)
  // Another device saved in between.
  t.activate('effects'); room.conflict = true
  press('Save Sky'); await settle()
  assert.match(words(), /press again/)
  press('Save Sky'); await settle()
  press('Rename…'); press('Sky'); for (const key of ['s', 'e', 'a']) press(key)
  press('Rename'); await settle()
  assert.deepEqual(room.entries.map(e => e.name), ['Wall of Wonders 1', 'Sea'])
  press('Delete'); press('Press again to delete'); await settle()
  assert.deepEqual(room.entries.map(e => e.name), ['Wall of Wonders 1'])
})

test('without a private room the tablet says so and still runs the wall', async () => {
  const { t, press, find, words, room } = tablet(new FakeRoom(), media({ available: false }))
  press('Saved setups ▸'); await settle()
  assert.match(words(), /Join a private room/)
  assert.ok(find('Save as new…').disabled)
  t.open('layout'); press('64 screens')
  assert.equal(galleryScreens(room.config).length, 64)
  t.openScreen('giant-0'); press('Random videos')
  assert.match(words(), /Join a private room/)
  assert.equal(ownGroup(room.config, 'giant-0'), undefined, 'nothing is set without a folder')
})

test('a screen or group that is gone never leaves its controls behind; a slow folder list never overwrites a newer one', async () => {
  const { t, room } = tablet()
  t.openScreen('auxiliary-19')
  t.activate('open|layout'); room.setFleet(0); t.openScreen('auxiliary-19')
  assert.equal(t.view().page, 'map'); assert.equal(t.screen, null)
  const waiting: ((v: { id: string; name: string }[]) => void)[] = []
  const slow = tablet(new FakeRoom(), media({ folders: () => new Promise(resolve => { waiting.push(resolve) }) }))
  slow.t.openScreen('giant-0'); slow.press('Slideshow'); await settle()
  slow.t.activate('library|1'); await settle()
  waiting[1]?.([{ id: id(2), name: 'new' }]); await settle()
  waiting[0]!([{ id: id(1), name: 'old' }]); await settle()
  assert.ok(slow.t.view().buttons.some(b => b.label === 'new ▸'))
  const broken = tablet(new FakeRoom(), media({ libraries: async () => { throw Error('offline') } }))
  broken.t.openScreen('giant-0'); broken.press('Slideshow'); await settle()
  broken.find('Try again')
})

test('the tablet\'s Comfort page leads to the gallery and to its controls', () => {
  assert.equal(tabletActionAt('comfort', 100, 480), 'gallery')
  assert.equal(tabletActionAt('comfort', 500, 480), 'gallery-tablet')
  assert.equal(tabletActionAt('gallery-tablet', 100, 300), null, 'the gallery pages answer for themselves')
  assert.equal(tabletActionAt('gallery-tablet', 40, 100), 'library-player', 'the tabs still work')
})
