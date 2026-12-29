import { test } from 'node:test'
import assert from 'node:assert/strict'
import { GALLERY_LAYOUTS, MAX_GALLERY_GROUPS, defaultGalleryConfig, galleryScreens, parseGalleryConfig, withLayout } from '../packages/gallery-core/screens.ts'
import type { GalleryConfig } from '../packages/gallery-core/screens.ts'
import {
  adjustScreen, followGroup, groupOf, groupSize, moveToGroup, openedHere, ownGroup, ownGroupId, paceLabel, sameSetup, sharedGroupOf, stepPace, toggleFolder, withOwnProgram, withProgram,
} from '../packages/gallery-core/editing.ts'
import { GalleryProgramRunner } from '../packages/gallery-core/programs.ts'
import { GalleryTablet } from '../apps/client/src/galleryTablet.ts'
import type { GalleryTabletMedia, GalleryTabletPage, GalleryTabletRoom } from '../apps/client/src/galleryTablet.ts'
import { GALLERY_EXIT } from '../apps/client/src/galleryTabletView.ts'
import { FLEET_PRESETS } from '../apps/client/src/galleryBoardLayout.ts'
import { SPEED_STEPS } from '../packages/gallery-core/speedTest.ts'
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
  entries: { id: string; name: string; config: GalleryConfig }[] = []
  open: { id: string; name: string } | null = null
  before: GalleryConfig | null = null
  conflict = false
  get dreaming() { return this.config.layout === 'floating-dreamscape' }
  get inMuseum() { return this.config.layout === 'infinite-museum' }
  get whereabouts() { return this.inMuseum ? 'Floor 1 · Entrance hall' : '' }
  floorAbove = 2
  speed: GalleryTabletRoom['speed'] = {
    running: false, view: { state: 'idle', step: null, at: 0, of: 16, before: null, target: 72, result: null },
    start: async () => { this.calls.push('speed start') }, stop: () => { this.calls.push('speed stop') }, close: () => { this.calls.push('speed close'); this.speed = { ...this.speed, view: { ...this.speed.view, result: null } } },
  }
  useSettings(performance: GalleryConfig['performance']) { this.setConfig({ ...this.config, performance }) }
  nextRoom() { this.calls.push('nextRoom') }
  nextFloor() { this.calls.push('nextFloor') }
  get saved() { return { list: this.entries.map(({ id, name }) => ({ id, name })), index: 0, state: 'ready', hidden: false } }
  get setup() { const e = this.entries.find(x => x.id === this.open?.id); return this.open ? { ...this.open, changed: !!e && !sameSetup(e.config, this.config) } : null }
  get canUndoLoad() { return !!this.before }
  setConfig(c: GalleryConfig) { this.config = parseGalleryConfig(structuredClone(c)) }
  setFleet(i: number) { const c = structuredClone(this.config); for (const [t, n] of Object.entries(FLEET_PRESETS[i]!.counts)) c.tiers[t as 'giant'].count = n; this.setConfig(c) }
  pauseAll() { this.calls.push('pauseAll') }
  allPaused() { return false }
  nextAll() { this.calls.push('nextAll') }
  nextGroup(g: string) { this.calls.push('next ' + g) }
  nextScreen(s: string) { this.calls.push('next screen ' + s) }
  keepScreen(s: string) { this.calls.push('keep ' + s) }
  showing() { return 'picture' as const }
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
  async deleteSaved(g: string) { this.entries = this.entries.filter(e => e.id !== g); if (this.open?.id === g) this.open = null }
}
class GalleryConflictError extends Error { override name = 'GalleryConflictError' }
const media = (over: Partial<GalleryTabletMedia> = {}): GalleryTabletMedia => ({
  available: true,
  shelves: async () => [{ id: 'art', label: 'Art', kinds: ['image', 'video'], category: 'photos' }, { id: 'films', label: 'Films', kinds: ['video'], category: 'videos' }],
  allows: () => true,
  cover: async library => ({ count: 60, inside: 6, folder: id(library === 'art' ? 900 : 901) }),
  picks: async (library, folder) => {
    const tiles = folder === undefined ? Array.from({ length: 6 }, (_, i) => ({ id: id(1000 + i), name: library + ' ' + i, count: 10, inside: i === 2 ? 1 : 0 })) : folder === id(1002) ? [{ id: id(1100), name: 'inner', count: 4, inside: 0 }] : []
    return { revision: 'r', total: tiles.length, tiles, trail: [{ id: id(900), name: 'Art' }, ...(folder ? [{ id: folder, name: 'a folder' }] : [])] }
  },
  folderName: f => f.folderId === id(1001) ? 'art 1' : undefined,
  ...over,
})
function tablet(room = new FakeRoom(), m = media()) {
  let now = 0
  const t = new GalleryTablet(room, m, { go: () => room.calls.push('go'), leave: () => room.calls.push('leave') }, () => now)
  const find = (label: string) => t.view().buttons.find(b => b.label === label) ?? assert.fail(label + ' is not on the ' + t.page + ' page: ' + t.view().buttons.map(b => b.label).join(' | '))
  /** Press where the button is drawn, as the controller's ray does. */
  const press = (label: string) => { const b = find(label); assert.ok(!b.disabled, label + ' is off'); assert.ok(t.press(b.x + b.width / 2, b.y + b.height / 2)) }
  /** Press a poster, or the corner that chooses it, where it is drawn. */
  const poster = async (label: string, corner = false) => {
    const { surface } = t.shelf ?? assert.fail('there are no posters on the ' + t.page + ' page')
    t.shelf!.update(now)
    const at = Array.from({ length: surface.grid.total }, (_, i) => i).find(i => surface.source.at(i)?.label === label) ?? assert.fail(label + ' is not on the wall: ' + JSON.stringify(t.shelf!.said()))
    const { x, y, width, height } = surface.rect(at), hit = corner ? [x + width - 20, y + 20] as const : [x + width / 2, y + height * 0.6] as const
    t.shelf!.press(...hit, now); assert.equal(t.shelf!.release(...hit, now), 'pressed')
    await settle()
  }
  const words = () => t.view().texts.map(x => x.text).join('\n')
  return { t, room, press, poster, find, words, later: (ms: number) => { now += ms } }
}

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
  assert.equal(sharedGroupOf(own, 'small-3')!.id, 'small', 'the group it would go back to')
  assert.equal(sharedGroupOf(moved, 'small-3')!.id, 'giant')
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
  const pace = () => p.kind === 'slideshow' ? [paceLabel(p), p.minSeconds, p.maxSeconds] : []
  assert.deepEqual(pace(), ['1 min', 30, 120])
  for (let i = 0; i < 9; i++) p = stepPace(p, 1)
  assert.deepEqual(pace(), ['10 min', 600, 600])
  assert.equal(stepPace(p, 1), p, 'the end of the range is the same program again')
  for (let i = 0; i < 9; i++) p = stepPace(p, -1)
  assert.deepEqual(pace(), ['5 s', 3, 8])
  // A range typed in the desktop panel reads as the nearest choice, and steps on from there.
  p = { ...slideshow(), minSeconds: 40, maxSeconds: 100 }
  assert.equal(paceLabel(p), '1 min')
  p = stepPace(p, -1)
  assert.deepEqual(pace(), ['30 s', 20, 45])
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

test('four pages: buttons lie on the tablet, clear of each other and the way out, in every layout', async () => {
  const pages: GalleryTabletPage[] = ['home', 'screen', 'folders', 'saved']
  for (const layout of GALLERY_LAYOUTS) {
    const { t, room, press } = tablet()
    room.setConfig(withOwnProgram(withProgram(withLayout(room.config, layout), 'small', slideshow()), 'small-3'))
    for (let i = 0; i < 6; i++) await room.saveAs('Setup ' + i)
    for (const pointed of [true, false]) for (const scope of ['one', 'group', 'every']) for (const page of pages) {
      if (pointed) t.openScreen('small-2'); else t.activate('every')
      if (pointed) t.activate('scope|' + scope)
      if (page === 'folders') { t.activate('folders'); await settle() } else if (page !== 'screen') t.open(page)
      assert.equal(t.page, page)
      const v = t.view(), place = [page, pointed ? scope : 'home', layout].join(' ')
      assert.ok(v.buttons.length >= 3, place)
      for (const b of v.buttons) {
        assert.ok(b.x >= 32 && b.x + b.width <= 736 && b.y >= 18 && b.y + b.height <= 506, place + ': ' + b.label + ' is off the page')
        assert.ok(b.width >= 64 && b.height >= 54, place + ': ' + b.label + ' is too small to point at')
      }
      const all = [...v.buttons, { label: 'Main tablet', ...GALLERY_EXIT }]
      for (const [i, a] of all.entries()) for (const b of all.slice(i + 1))
        assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, place + ': ' + a.label + ' overlaps ' + b.label)
      for (const w of v.texts) assert.ok(w.x >= 32 && w.x + w.width <= (w.y < 80 ? GALLERY_EXIT.x : 740) && w.y <= 506, place + ': ' + w.text)
    }
    // Every page is one press from home, and one or two back.
    t.open('home'); press('Saved setups ▸'); press('◀ Back'); assert.equal(t.page, 'home')
  }
})

test('home runs the whole wall', () => {
  const { t, room, press, find, words } = tablet()
  press('Floor: on'); press('Floor: off')
  assert.ok(find('Floor: on').active, 'the wall starts on its floor')
  press('64 screens'); press('Cosmic Void')
  assert.ok(!find('Floor: off').active, 'and space has none')
  for (const label of ['Psychedelia', 'Bioluminescence', 'The Void']) { press(label); assert.ok(find(label).active) }
  assert.equal(room.config.environment, 'the-void')
  assert.equal(galleryScreens(room.config).length, 64)
  assert.ok(find('64 screens').active)
  press('Dreamscape')
  assert.equal(room.config.layout, 'floating-dreamscape')
  assert.ok(find('Dark room').disabled, 'the Dreamscape needs somewhere to float')
  press('Floor: off'); assert.equal(room.config.floors['floating-dreamscape'], true); press('Floor: on')
  press('Pause'); press('Next')
  press('Sound: off')
  assert.match(words(), /choose videos first/)
  room.setConfig(withProgram(room.config, 'midsize', { kind: 'videos', folders: [folder(1)] }))
  press('Sound: off'); press('Sound: Midsize screens')
  assert.ok(room.config.groups.every(g => g.audio.muted))
  press('Back to the hub')
  assert.deepEqual(room.calls, ['pauseAll', 'nextAll', 'leave'])
  assert.equal(t.page, 'home')
})

test('the museum fits on the home page: where you are, the next room and the next floor', () => {
  const { room, press, find, words, t } = tablet()
  press('Infinite Museum')
  assert.deepEqual([room.config.layout, room.config.environment], ['infinite-museum', 'cloud-kingdom'])
  assert.ok(find('Floor: on').active && !find('Dark room').disabled)
  assert.match(words(), /Floor 1 · Entrance hall/)
  press('Next room ▸'); press('To floor 2'); press('Saved setups ▸'); press('◀ Back'); press('Back to the hub')
  assert.deepEqual(room.calls, ['nextRoom', 'nextFloor', 'leave'])
  room.inside = false
  assert.ok(!t.view().buttons.some(b => b.id === 'room' || b.id === 'up'), 'only while someone is there')
  assert.ok(find('Go to the gallery'))
})

test('every screen at once, leaving alone the ones set on their own until asked', async () => {
  const { t, room, press, poster, find, words } = tablet()
  room.setConfig(withOwnProgram(room.config, 'small-3', { program: { kind: 'videos', folders: [folder(4)] } }))
  press('What plays: nothing chosen yet ▸')
  assert.equal(t.screen, null)
  press('Slideshow'); await settle()
  await poster('Art')
  await poster('art 1'); press('Done')
  assert.ok(room.config.groups.filter(g => g.id !== ownGroupId('small-3')).every(g => JSON.stringify(g.program) === JSON.stringify(slideshow(1))))
  assert.equal(ownGroup(room.config, 'small-3')!.program.kind, 'videos')
  assert.match(words(), /^Every screen\n1 screen keeps its own choice/)
  t.activate('pace|-1')
  assert.match(words(), /about every 30 s/)
  press('Include the one set on its own')
  assert.equal(ownGroup(room.config, 'small-3'), undefined)
  press('◀ Back')
  find('What plays: slideshow, art 1 ▸')
  // Different by size is said, not guessed at, and one folder makes them the same again.
  room.setConfig(withProgram(room.config, 'giant', { kind: 'videos', folders: [folder(2)] }))
  press('What plays: different by size ▸')
  press('Folders: different by size ▸'); await settle()
  await poster('art 3')
  assert.deepEqual([...new Set(room.config.groups.map(g => JSON.stringify(g.program)))].length, 1)
})

test('from the wall to one screen playing its own folder, by pressing what is drawn', async () => {
  const { t, room, press, poster, find, words } = tablet()
  t.openScreen('small-3')
  assert.equal(t.screen, 'small-3')
  assert.match(words(), /Small 4\nShowing a picture/)
  press('Slideshow')
  assert.equal(t.page, 'folders', 'a slideshow needs a folder first')
  assert.equal(t.screen, 'small-3', 'and the screen stays lit meanwhile')
  await settle()
  await poster('Art')
  await poster('art 2')
  assert.match(words(), /Art \/ art 2/, 'a folder with more inside opens')
  press('+ All of art 2')
  assert.deepEqual(ownGroup(room.config, 'small-3')!.program, slideshow(2))
  assert.equal(groupOf(room.config, 'small-4')!.program.kind, 'pattern', 'no other screen changed')
  press('◀ Back'); assert.match(words(), /^Art\n/, 'back is one step up')
  press('◀ Back'); assert.match(words(), /^Pictures for/)
  press('◀ Back')
  assert.equal(t.page, 'screen')
  press('Videos')
  assert.deepEqual(ownGroup(room.config, 'small-3')!.program, { kind: 'videos', folders: [folder(2)] }, 'the folders stay when the kind changes')
  press('Off'); press('Slideshow')
  assert.deepEqual(ownGroup(room.config, 'small-3')!.program.kind, 'slideshow', 'and are remembered while it is off')
  press('Next'); press('Keep this one'); press('Sound: off')
  assert.deepEqual(room.calls, ['next screen small-3', 'keep small-3'])
  assert.equal(ownGroup(room.config, 'small-3')!.audio.muted, false)
  t.activate('size|0.1')
  assert.deepEqual(room.config.overrides.map(o => [o.screen, o.scale]), [['small-3', 1.1]])
  // The same page programs its neighbours, one press away.
  press('Small screens'); press('Slideshow')
  await settle(); await poster('Art'); await poster('art 5', true); press('Done')
  assert.deepEqual(room.config.groups.find(g => g.id === 'small')!.program, slideshow(5))
  assert.deepEqual(ownGroup(room.config, 'small-3')!.program, slideshow(2), 'this one keeps its own')
  assert.equal(room.config.groups.find(g => g.id === 'giant')!.program.kind, 'pattern')
  press('This screen'); press('Play what the others do')
  assert.equal(ownGroup(room.config, 'small-3'), undefined)
  assert.ok(find('Play what the others do').disabled)
})

test('setups: save, change, save again, open, undo and delete, with no typing', async () => {
  const { t, room, press, find, words, later } = tablet()
  press('Saved setups ▸'); await settle()
  assert.ok(find('Save changes').disabled, 'nothing to save over yet')
  press('Save as new'); await settle()
  assert.match(words(), /Saved as Wall of Wonders/)
  t.activate('around|cosmic-void'); later(7000)
  find('Wall of Wonders · changed')
  press('Save Wall of Wonders'); await settle()
  assert.equal(room.entries[0]!.config.environment, 'cosmic-void')
  // The next ones name themselves: by the folder they show, and never the same twice.
  room.setConfig(withProgram(room.config, 'small', slideshow(1)))
  press('Save as new'); await settle()
  press('Save as new'); await settle()
  assert.deepEqual(room.entries.map(e => e.name), ['Wall of Wonders', 'art 1', 'art 1 2'])
  press('Wall of Wonders')
  assert.equal(groupOf(room.config, 'small-0')!.program.kind, 'pattern', 'one press opens it')
  press('Undo open')
  assert.equal(groupOf(room.config, 'small-0')!.program.kind, 'slideshow')
  // Another device saved in between.
  press('art 1'); t.activate('around|void'); room.conflict = true
  press('Save art 1'); await settle()
  assert.match(words(), /press again/)
  press('Save art 1'); await settle()
  assert.equal(room.entries[1]!.config.environment, 'void')
  // Deleting asks, and the question lapses.
  const at = t.view().buttons.findIndex(b => b.id === 'delete|id-2'), del = () => t.view().buttons[at]!
  t.activate(del().id); assert.equal(del().label, 'Sure?'); later(6000); assert.equal(del().label, 'Delete')
  t.activate(del().id); press('Sure?'); await settle()
  assert.deepEqual(room.entries.map(e => e.name), ['Wall of Wonders', 'art 1'])
})

test('without a private room the tablet says so and still runs the wall', async () => {
  const { t, press, find, words, room } = tablet(new FakeRoom(), media({ available: false }))
  press('Saved setups ▸'); await settle()
  assert.match(words(), /Join a private room/)
  assert.ok(find('Save as new').disabled)
  t.open('home'); press('64 screens')
  assert.equal(galleryScreens(room.config).length, 64)
  t.openScreen('giant-0'); press('Videos')
  assert.match(words(), /Join a private room/)
  assert.equal(ownGroup(room.config, 'giant-0'), undefined, 'nothing is set without a folder')
})

test('a screen that is gone never leaves its controls behind; a slow folder list never overwrites a newer one', async () => {
  const { t, room } = tablet()
  t.openScreen('auxiliary-19'); room.setFleet(0)
  assert.equal(t.view().page, 'home'); assert.equal(t.screen, null)
  const waiting: ((v: Awaited<ReturnType<GalleryTabletMedia['picks']>>) => void)[] = []
  const list = (name: string, n: number) => ({ revision: 'r', total: 1, tiles: [{ id: id(n), name, count: 1, inside: 0 }], trail: [] })
  const slow = tablet(new FakeRoom(), media({ picks: () => new Promise(resolve => { waiting.push(resolve) }) }))
  slow.t.openScreen('giant-0'); slow.press('Videos'); await settle()
  await slow.poster('Art'); slow.press('◀ Back'); await slow.poster('Films')
  waiting[1]!(list('new', 2)); await settle()
  waiting[0]!(list('old', 1)); await settle()
  slow.t.shelf!.update(1)
  assert.deepEqual(slow.t.shelf!.said().tiles.map(tile => tile.label), ['new'])
  const broken = tablet(new FakeRoom(), media({ shelves: async () => { throw Error('offline') } }))
  broken.t.openScreen('giant-0'); broken.press('Slideshow'); await settle()
  broken.find('Try again')
})

test('the tablet\'s Comfort page leads to the gallery, whose pages answer for themselves', () => {
  for (const x of [100, 500]) assert.equal(tabletActionAt('gallery-menu', x, 480), 'gallery')
  for (const [x, y] of [[100, 300], [40, 100], [300, 40]] as const) assert.equal(tabletActionAt('gallery-tablet', x, y), null)
})

test('the speed test is one press on Home, which shows how it goes and what came of it, and stops with one', () => {
  const { t, room, press, find, words } = tablet()
  press('Speed test ▸')
  assert.deepEqual(room.calls, ['speed start'])
  room.speed = { ...room.speed, running: true, view: { ...room.speed.view, state: 'preparing' } }
  assert.match(words(), /Making test pictures/)
  room.speed = { ...room.speed, view: { ...room.speed.view, state: 'running', step: SPEED_STEPS[1]!, at: 2, before: 71.4 } }
  assert.match(words(), /Default: 36 screens, 4 videos[\s\S]*2 of 16 · the last one made 71 of 72 frames a second/)
  assert.deepEqual(t.view().buttons.map(b => b.label), ['Stop'], 'nothing else to press by mistake')
  press('Stop')
  assert.deepEqual(room.calls, ['speed start', 'speed stop'])
  const step = (id: string, verdict: 'smooth' | 'slow', n: number) => ({ id, verdict, frames: 430, fps: verdict === 'smooth' ? 72 : 50, middle: 14, slow: 15, late: 1, script: 4, gpu: null, drawCalls: 30, triangles: 9000, textureMB: 40, videosWanted: n, videosLive: n, videoFps: 30, pictureMs: 10, pictureSlowMs: 20 })
  room.speed = { ...room.speed, running: false, view: { ...room.speed.view, state: 'idle', step: null, result: {
    version: 1, id: '00000000-0000-4000-8000-000000000001', at: '2026-12-22T21:49:00.000Z', build: 'abc', device: 'quest2', immersive: true, target: 72, pixels: [1440, 1584], performance: room.config.performance, video: 'mp4', end: 'finished',
    steps: [step('screens-16', 'smooth', 1), step('screens-36', 'slow', 4)],
  } } }
  assert.match(words(), /16 screens stay smooth/)
  // Its lines stay clear of the buttons under them.
  assert.ok(Math.max(...t.view().texts.map(x => x.y)) < Math.min(...t.view().buttons.map(b => b.y)))
  press(find('Use what it held: up to 2 videos at once, lighter pictures').label)
  assert.deepEqual([room.config.performance.maxVideos, room.config.performance.pictures], [2, 'medium'])
  assert.equal(t.page, 'home')
  assert.ok(find('Speed test ▸'))
  room.inside = false
  assert.ok(find('Speed test ▸').disabled, 'it tests the gallery, so it starts there')
})

test('Play in 3D routes only the selected eligible Gallery screen, never its group or wall', async () => {
  const room = new FakeRoom(), calls: string[] = []
  let authorized = false
  const t = new GalleryTablet(room, media(), {
    go() {}, leave() {},
    depth: {
      available: id => authorized && id === 'small-3',
      async play(id) { calls.push(id); return 'Opening privately' },
    },
  })
  const key = () => t.view().buttons.find(b => b.id === 'play-depth')
  t.openScreen('small-3')
  assert.equal(key(), undefined)
  authorized = true
  const button = key()!
  assert.equal(button.label, 'Play in 3D')
  assert.ok(t.press(button.x + button.width / 2, button.y + button.height / 2))
  await settle()
  assert.deepEqual(calls, ['small-3'])
  const scope = t.view().buttons.find(b => b.id === 'scope|every')!
  assert.ok(t.press(scope.x + scope.width / 2, scope.y + scope.height / 2))
  assert.equal(key(), undefined)
  t.openScreen('small-4')
  assert.equal(key(), undefined)
})
