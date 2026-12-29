import { LAST_EAST, MuseumPlan } from '../packages/gallery-core/museum.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  GALLERY_TIERS, MAX_GALLERY_SCREENS, TIER_SPEC, configFolders, defaultGalleryConfig, galleryScreens, parseGalleryConfig, parseScreenId, setGroupAudio,
} from '../packages/gallery-core/screens.ts'
import type { GalleryConfig } from '../packages/gallery-core/screens.ts'
import { wallOfWonders } from '../packages/gallery-core/wall.ts'
import { decoderKey, planDecoders } from '../packages/gallery-core/budget.ts'
import { GalleryProgramRunner } from '../packages/gallery-core/programs.ts'
import { GalleryConfigStore, GalleryConflict, parseGalleryUpdate } from '../packages/gallery-core/configs.ts'
import { authorizedGalleryItems } from '../packages/gallery-core/catalog.ts'
import type { PrivateMediaCatalog } from '../packages/media-catalog/index.ts'

const id = (n: number) => n.toString(16).padStart(64, '0')
const uuid = (n: number) => '12345678-1234-1234-1234-' + n.toString(16).padStart(12, '0')
const refs = (n: number, from = 1) => Array.from({ length: n }, (_, i) => ({ libraryId: 'art', itemId: id(from + i) }))
const folder = (n: number) => ({ libraryId: 'art', folderId: id(1000 + n), recursive: true })
function withCounts(counts: [number, number, number, number], base = defaultGalleryConfig()): GalleryConfig {
  const config = structuredClone(base)
  GALLERY_TIERS.forEach((tier, i) => { config.tiers[tier].count = counts[i]! })
  return parseGalleryConfig(config)
}

test('the default fleet is the owner\'s 36 screens, 16 of them offered video first', () => {
  const config = defaultGalleryConfig()
  assert.deepEqual(parseGalleryConfig(structuredClone(config)), config)
  const screens = galleryScreens(config)
  assert.equal(screens.length, 36)
  assert.deepEqual(GALLERY_TIERS.map(t => screens.filter(s => s.tier === t).length), [1, 3, 12, 20])
  assert.equal(screens.filter(s => s.videoFirst).length, 16)
  assert.ok(screens.every(s => s.group === s.tier), 'one group per tier by default')
  assert.equal(config.performance.maxVideos, 6)
  assert.equal(defaultGalleryConfig('quest2').performance.maxVideos, 4)
  assert.ok(config.groups.every(g => g.audio.muted), 'video audio starts muted')
})

test('configurations are strict: no paths, unknown fields, out-of-range timing or oversize fleets', () => {
  const ok = defaultGalleryConfig()
  const bad: unknown[] = [
    { ...ok, extra: 1 }, { ...ok, version: 7 }, { ...ok, version: 5 }, { ...ok, version: 4 }, { ...ok, frames: 'ornate' }, { ...ok, layout: 'museum' },
    { ...ok, floors: { 'wall-of-wonders': null } }, { ...ok, floors: { ...ok.floors, 'floating-dreamscape': 'off' } },
    { ...ok, tiers: { ...ok.tiers, midsize: { count: 9, aspect: '16:9' } } },
    { ...ok, tiers: { ...ok.tiers, auxiliary: { count: 160, aspect: '16:9' }, small: { count: 64, aspect: '16:9' } } },
    { ...ok, tiers: { ...ok.tiers, small: { count: 12, aspect: '5:4' } } },
    { ...ok, wall: { ...ok.wall, rows: 2 } }, { ...ok, wall: { ...ok.wall, curvature: 1.5 } },
    { ...ok, groups: [...ok.groups, ok.groups[0]] },
    { ...ok, groups: [{ ...ok.groups[0], members: ['giant-9'] }] },
    { ...ok, groups: [{ ...ok.groups[0], members: ['../etc'] }] },
    { ...ok, groups: [{ ...ok.groups[0], program: { kind: 'slideshow', folders: [folder(1)], minSeconds: 2, maxSeconds: 30 } }] },
    { ...ok, groups: [{ ...ok.groups[0], program: { kind: 'slideshow', folders: [folder(1)], minSeconds: 30, maxSeconds: 601 } }] },
    { ...ok, groups: [{ ...ok.groups[0], program: { kind: 'videos', folders: [{ ...folder(1), path: '/private' }] } }] },
    { ...ok, groups: [{ ...ok.groups[0], program: { kind: 'fixed', item: { libraryId: 'art', itemId: 'file.jpg', kind: 'image' } } }] },
    { ...ok, groups: [{ ...ok.groups[0], audio: { muted: false, volume: 2 } }] },
    { ...ok, overrides: [{ screen: 'small-1', scale: 3, offset: [0, 0, 0], aspect: null }] },
    { ...ok, performance: { profile: 'desktop', maxVideos: 6 } }, { ...ok, performance: { ...ok.performance, maxVideos: 9 } }, { ...ok, performance: { ...ok.performance, videoRate: 60 } },
    { ...ok, performance: { ...ok.performance, pictures: 'huge' } }, { ...ok, performance: { ...ok.performance, edges: 0.5 } }, { ...ok, performance: { ...ok.performance, furnishing: 'some' } },
  ]
  for (const value of bad) assert.throws(() => parseGalleryConfig(value), JSON.stringify(value).slice(0, 80))
  // Slideshow timing spans 3 seconds to 10 minutes.
  for (const [min, max] of [[3, 3], [3, 600], [600, 600]]) {
    const c = structuredClone(ok); c.groups[0]!.program = { kind: 'slideshow', folders: [folder(1)], minSeconds: min!, maxSeconds: max! }
    assert.doesNotThrow(() => parseGalleryConfig(c))
  }
  assert.equal(parseScreenId('auxiliary-159')?.index, 159)
  assert.equal(parseScreenId('giant-2'), undefined)
  assert.equal(parseScreenId('small-01'), undefined)
  assert.equal(MAX_GALLERY_SCREENS, 200)
})

test('screen IDs in a group win over tier selectors; unassigned screens show the test pattern', () => {
  const c = defaultGalleryConfig()
  c.groups.unshift({ id: 'focus', name: 'Focus', members: ['small-0', 'auxiliary-3'], program: { kind: 'off' }, audio: { muted: true, volume: 1 }, synchronized: false })
  c.groups = c.groups.filter(g => g.id !== 'midsize')
  const screens = galleryScreens(parseGalleryConfig(c))
  assert.equal(screens.find(s => s.id === 'small-0')!.group, 'focus')
  assert.equal(screens.find(s => s.id === 'small-1')!.group, 'small')
  assert.equal(screens.find(s => s.id === 'midsize-0')!.group, null)
  const runner = new GalleryProgramRunner(parseGalleryConfig(c), 7, 0)
  assert.deepEqual(runner.show('midsize-0'), { kind: 'pattern' })
  assert.deepEqual(runner.show('auxiliary-3'), { kind: 'off' })
})

function blocksOverlap(layout: ReturnType<typeof wallOfWonders>) {
  const cells = new Set<string>()
  for (const p of layout.poses) for (let r = p.block.row; r < p.block.row + p.block.span; r++) for (let c = p.block.column; c < p.block.column + p.block.span; c++) {
    const key = r + ':' + c
    if (cells.has(key)) return true
    cells.add(key)
  }
  return false
}

test('Wall of Wonders: the giant sits dead centre, facing the viewer, with the mosaic curved around it', () => {
  const config = defaultGalleryConfig()
  const layout = wallOfWonders(config, galleryScreens(config))
  assert.equal(layout.poses.length, 36)
  assert.deepEqual(layout.unplaced, [])
  assert.ok(!blocksOverlap(layout))
  const giant = layout.poses.find(p => p.tier === 'giant')!
  assert.equal(giant.position[0], 0)
  assert.equal(giant.yaw, 0)
  assert.ok(Math.abs(giant.position[2] - config.wall.distance) < 0.001)
  assert.ok(giant.width > 9 && Math.abs(giant.width / giant.height - 16 / 9) < 0.01)
  // Every other screen is smaller, curves toward the viewer and faces them.
  for (const p of layout.poses.filter(p => p !== giant)) {
    assert.ok(p.width < giant.width)
    assert.ok(Math.sign(p.yaw) === Math.sign(p.position[0]) || p.position[0] === 0, p.id)
    // The screen's face points back toward the viewing spot, within a comfortable angle.
    const toViewer = Math.atan2(-p.position[0], -p.position[2]), facing = p.yaw + Math.PI
    const off = Math.abs(Math.atan2(Math.sin(toViewer - facing), Math.cos(toViewer - facing)))
    assert.ok(off < 0.6, p.id + ' faces the viewer (' + off.toFixed(2) + ' rad off)')
    assert.ok(p.position[1] - p.height / 2 >= config.wall.elevation - 0.01, p.id + ' above the floor gap')
  }
  // Midsize screens flank the giant on both sides.
  const mids = layout.poses.filter(p => p.tier === 'midsize')
  assert.ok(mids.some(p => p.position[0] < 0) && mids.some(p => p.position[0] > 0))
  assert.ok(layout.sweep > 45 && layout.sweep < 180, 'sweep ' + layout.sweep)
  assert.deepEqual(wallOfWonders(config, galleryScreens(config)), layout, 'deterministic')
})

test('Wall of Wonders settings: flat, rows, spacing, aspect and per-screen overrides', () => {
  const flat = structuredClone(defaultGalleryConfig()); flat.wall.curvature = 0
  const layout = wallOfWonders(flat, galleryScreens(flat))
  assert.ok(layout.poses.every(p => p.yaw === 0 && p.position[2] === flat.wall.distance))
  assert.equal(layout.radius, null)
  const portrait = structuredClone(defaultGalleryConfig()); portrait.tiers.small.aspect = '9:16'
  portrait.overrides = [{ screen: 'midsize-1', scale: 0.5, offset: [0, 1, 0.5], aspect: '1:1' }]
  const p = wallOfWonders(parseGalleryConfig(portrait), galleryScreens(portrait))
  const small = p.poses.find(x => x.id === 'small-0')!
  assert.ok(small.height > small.width, 'portrait small screens')
  const base = layout.poses.find(x => x.id === 'midsize-1')!, mid = p.poses.find(x => x.id === 'midsize-1')!
  assert.ok(Math.abs(mid.width - mid.height) < 0.01, 'square override')
  const blockHeight = 3 * (portrait.wall.cell * 9 / 16) + 2 * portrait.wall.spacing
  assert.ok(Math.abs(mid.width - blockHeight / 2) < 0.01 && mid.width < base.width / 2)
  // Too few rows for the giant: it is reported, not squeezed or overlapped.
  const short = structuredClone(defaultGalleryConfig()); short.wall.rows = 4
  const s = wallOfWonders(short, galleryScreens(short))
  assert.deepEqual(s.unplaced, ['giant-0'])
  assert.ok(!blocksOverlap(s))
})

test('increasing fleets up to 200 screens all find a place, widening the mosaic as needed', () => {
  for (const counts of [[1, 3, 12, 0], [1, 3, 12, 20], [1, 4, 24, 35], [1, 4, 32, 63], [2, 8, 40, 150]] as [number, number, number, number][]) {
    const config = withCounts(counts)
    const screens = galleryScreens(config)
    const started = performance.now()
    const layout = wallOfWonders(config, screens)
    const ms = performance.now() - started
    assert.equal(layout.poses.length, screens.length, counts.join('/'))
    assert.deepEqual(layout.unplaced, [])
    assert.ok(!blocksOverlap(layout))
    assert.ok(layout.sweep <= 0.85 * 360 + 0.1, 'never folds behind the viewer')
    assert.ok(ms < 1500, counts.join('/') + ' layout ' + ms.toFixed(0) + ' ms')
  }
})

test('video decoders: synchronized groups share one, bigger and visible screens first, playing screens hold on', () => {
  const c = (screen: string, key: string, area: number, distance = 10, visible = true, videoFirst = true) => ({ screen, key, area, distance, visible, videoFirst })
  const candidates = [
    c('giant-0', 'screen:giant-0', 50), c('midsize-0', 'screen:midsize-0', 12), c('midsize-1', 'screen:midsize-1', 12, 10, false),
    ...Array.from({ length: 6 }, (_, i) => c('small-' + i, decoderKey('wall', true, 'small-' + i), 5)),
    c('auxiliary-0', 'screen:auxiliary-0', 6, 10, true, false),
  ]
  const plan = planDecoders(candidates, 3)
  assert.equal(plan.requested, 5)
  assert.deepEqual(plan.live, ['screen:giant-0', 'group:wall', 'screen:midsize-0'])
  assert.deepEqual(plan.suspended, ['screen:auxiliary-0', 'screen:midsize-1'])
  assert.deepEqual(planDecoders(candidates, 0).live, [])
  // A small lead does not unseat a playing decoder.
  const held = planDecoders([c('a', 'screen:a', 10), c('b', 'screen:b', 12)], 1, new Set(['screen:a']))
  assert.deepEqual(held.live, ['screen:a'])
  assert.deepEqual(planDecoders([c('a', 'screen:a', 10), c('b', 'screen:b', 30)], 1, new Set(['screen:a'])).live, ['screen:b'])
  assert.throws(() => planDecoders(candidates, 1.5))
})

function programmed(program: GalleryConfig['groups'][number]['program'], synchronized = false) {
  const c = defaultGalleryConfig()
  c.groups = [{ id: 'all', name: 'All screens', members: ['tier:small'], program, audio: { muted: true, volume: 1 }, synchronized }]
  c.tiers = { giant: { count: 0, aspect: '16:9' }, midsize: { count: 0, aspect: '16:9' }, small: { count: 4, aspect: '16:9' }, auxiliary: { count: 0, aspect: '16:9' } }
  return parseGalleryConfig(c)
}
const shown = (runner: GalleryProgramRunner) => runner.screens.map(s => { const x = runner.show(s.id); return 'item' in x ? x.item.itemId : x.kind })

test('slideshows: independent randomized deadlines, or every screen at once when synchronized', () => {
  const independent = new GalleryProgramRunner(programmed({ kind: 'slideshow', folders: [folder(1)], minSeconds: 3, maxSeconds: 9 }), 5, 0)
  assert.deepEqual(independent.wants(), [{ group: 'all', kind: 'image', folders: [folder(1)] }])
  assert.equal(independent.show('small-0').kind, 'waiting')
  independent.setPool('all', refs(20), 0)
  const first = shown(independent)
  assert.equal(new Set(first).size, 4, 'distinct pictures')
  const changedAt: number[][] = [[], [], [], []]
  let prev = first
  for (let t = 1000; t <= 9000; t += 1000) { independent.tick(t); const now = shown(independent); now.forEach((x, i) => { if (x !== prev[i]) changedAt[i]!.push(t) }); prev = now }
  assert.ok(changedAt.every(list => list.length >= 1 && list[0]! >= 3000), 'each screen changed within its 3-9 s window, none sooner')
  assert.ok(new Set(changedAt.map(list => list[0])).size > 1, 'on their own deadlines')
  const sync = new GalleryProgramRunner(programmed({ kind: 'slideshow', folders: [folder(1)], minSeconds: 3, maxSeconds: 9 }, true), 5, 0)
  sync.setPool('all', refs(20), 0)
  let last = shown(sync)
  for (let t = 500; t <= 30000; t += 500) {
    sync.tick(t)
    const now = shown(sync)
    const moved = now.filter((x, i) => x !== last[i]).length
    assert.ok(moved === 0 || moved === 4, 'all or nothing at ' + t)
    last = now
  }
  // Pause holds; next skips every screen.
  sync.pause('all', true, 30000); const held = shown(sync); sync.tick(90000); assert.deepEqual(shown(sync), held)
  sync.next('all', 90001); assert.ok(shown(sync).every((x, i) => x !== held[i]))
})

test('random video playlists advance on end; a synchronized group plays one video through one decoder', () => {
  const runner = new GalleryProgramRunner(programmed({ kind: 'videos', folders: [folder(2)] }), 9, 0)
  assert.deepEqual(runner.wants()[0]!.kind, 'video')
  runner.setPool('all', refs(6, 50), 0)
  const a = runner.show('small-0'), b = runner.show('small-1')
  assert.ok(a.kind === 'video' && b.kind === 'video')
  assert.notEqual(a.item.itemId, b.item.itemId)
  assert.equal(a.key, 'screen:small-0')
  runner.tick(10 * 60_000)
  assert.deepEqual(runner.show('small-0'), a, 'videos do not change on a timer')
  runner.videoEnded('screen:small-0', 1000)
  const a2 = runner.show('small-0')
  assert.ok(a2.kind === 'video' && a2.item.itemId !== a.item.itemId && a2.serial > a.serial)
  assert.deepEqual(runner.show('small-1'), b, 'other screens play on')
  const sync = new GalleryProgramRunner(programmed({ kind: 'videos', folders: [folder(2)] }, true), 9, 0)
  sync.setPool('all', refs(6, 50), 0)
  const all = sync.screens.map(s => sync.show(s.id))
  assert.ok(all.every(x => x.kind === 'video' && x.key === 'group:all' && x.item.itemId === (all[0] as { item: { itemId: string } }).item.itemId))
  sync.videoEnded('group:all', 5)
  assert.ok(sync.screens.every(s => { const x = sync.show(s.id); return x.kind === 'video' && x.item.itemId !== (all[0] as { item: { itemId: string } }).item.itemId }))
})

test('revocation empties screens at once; denied groups stop; unchanged groups survive reconfiguration', () => {
  const config = programmed({ kind: 'slideshow', folders: [folder(1)], minSeconds: 30, maxSeconds: 60 })
  const runner = new GalleryProgramRunner(config, 3, 0)
  runner.setPool('all', refs(3), 0)
  runner.setPool('all', [], 10)
  assert.deepEqual(runner.show('small-0'), { kind: 'waiting', group: 'all', status: 'empty' })
  runner.setPool('all', refs(8), 20)
  const before = shown(runner)
  const renamed = structuredClone(config); renamed.groups[0]!.name = 'Renamed'; renamed.groups[0]!.audio.volume = 0.3
  runner.configure(parseGalleryConfig(renamed), 30)
  assert.deepEqual(shown(runner), before, 'name and audio changes keep the show')
  const retimed = structuredClone(renamed); (retimed.groups[0]!.program as { minSeconds: number }).minSeconds = 5
  runner.configure(parseGalleryConfig(retimed), 40)
  assert.equal(runner.show('small-0').kind, 'waiting', 'a new program asks the catalog again')
  runner.setStatus('all', 'denied')
  assert.deepEqual(runner.show('small-2'), { kind: 'waiting', group: 'all', status: 'denied' })
})

test('audio focus: unmuting one group mutes the rest; volume per group', () => {
  const config = defaultGalleryConfig()
  const one = setGroupAudio(config, 'giant', { muted: false })
  const two = setGroupAudio(one, 'small', { muted: false, volume: 0.25 })
  assert.equal(two.groups.find(g => g.id === 'giant')!.audio.muted, true)
  assert.deepEqual(two.groups.find(g => g.id === 'small')!.audio, { muted: false, volume: 0.25 })
  const free = structuredClone(two); free.audio.focus = false
  const both = setGroupAudio(setGroupAudio(free, 'giant', { muted: false }), 'small', { muted: false })
  assert.equal(both.groups.filter(g => !g.audio.muted).length, 2)
  assert.throws(() => setGroupAudio(config, 'nope', { muted: false }))
})

test('the catalog walk lists videos as well as pictures, through the authorized browse', async () => {
  const calls: unknown[] = []
  const catalog = {
    browse: async (_bearer: string, _library: string, options: { kind: string; offset: number }) => {
      calls.push(options.kind)
      return { revision: id(77), items: [{ kind: options.kind, id: id(5) }], total: 1, nextOffset: null }
    },
  } as unknown as Pick<PrivateMediaCatalog, 'browse'>
  assert.deepEqual(await authorizedGalleryItems(catalog, 'b', [folder(1)], 'video'), [{ libraryId: 'art', itemId: id(5) }])
  assert.deepEqual(calls, ['video'])
})

test('saved galleries: strict, revisioned, account-private, hidden when any reference is denied', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-gallery-configs-'))
  try {
    const store = new GalleryConfigStore(root)
    const allow = async () => true
    const art = structuredClone(defaultGalleryConfig()); art.groups[0]!.program = { kind: 'videos', folders: [folder(1)] }
    const secret = structuredClone(defaultGalleryConfig()); secret.groups[1]!.program = { kind: 'fixed', item: { libraryId: 'vault', itemId: id(9), kind: 'image' } }
    const saved = [{ id: uuid(1), name: 'Movie night', config: art }, { id: uuid(2), name: 'Vault', config: secret }]
    assert.deepEqual(await store.load(1, allow), { version: 1, revision: 0, galleries: [], hasHiddenGalleries: false })
    const results = await Promise.allSettled([store.save(1, { baseRevision: 0, galleries: saved }, allow), store.save(1, { baseRevision: 0, galleries: saved }, allow)])
    assert.equal(results[0].status, 'fulfilled')
    assert.ok(results[1].status === 'rejected' && results[1].reason instanceof GalleryConflict)
    const restarted = new GalleryConfigStore(root)
    assert.deepEqual((await restarted.load(2, allow)).galleries, [], 'other accounts see nothing')
    const loaded = await restarted.load(1, allow)
    assert.deepEqual(loaded.galleries, saved, 'round trip')
    assert.deepEqual(configFolders(loaded.galleries[0]!.config), [folder(1)])
    const noVault = async (_f: readonly unknown[], items: readonly { libraryId: string }[]) => items.every(i => i.libraryId !== 'vault')
    const view = await restarted.load(1, noVault)
    assert.deepEqual(view.galleries.map(g => g.name), ['Movie night'])
    assert.equal(view.hasHiddenGalleries, true)
    // Renaming the visible one keeps the hidden one.
    await restarted.save(1, { baseRevision: 1, galleries: [{ ...saved[0]!, name: 'Film wall' }] }, noVault)
    assert.deepEqual((await restarted.load(1, allow)).galleries.map(g => g.name), ['Film wall', 'Vault'])
    await assert.rejects(restarted.save(1, { baseRevision: 2, galleries: [saved[1]!] }, noVault))
    assert.throws(() => parseGalleryUpdate({ baseRevision: 0, galleries: [{ ...saved[0]!, path: '/x' }] }))
    assert.throws(() => parseGalleryUpdate({ baseRevision: 0, galleries: Array.from({ length: 13 }, (_, i) => ({ ...saved[0]!, id: uuid(i + 10) })) }))
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('the scheduler keeps up with 200 screens', () => {
  const config = withCounts([2, 8, 40, 150])
  config.groups = config.groups.map(g => ({ ...g, program: { kind: 'slideshow', folders: [folder(1)], minSeconds: 3, maxSeconds: 6 } }))
  const runner = new GalleryProgramRunner(parseGalleryConfig(config), 11, 0)
  for (const g of runner.wants()) runner.setPool(g.group, refs(400), 0)
  const started = performance.now()
  for (let t = 100; t <= 60_000; t += 100) runner.tick(t)
  const ms = performance.now() - started
  assert.equal(runner.screens.length, 200)
  assert.ok(runner.screens.every(s => runner.show(s.id).kind === 'image'))
  assert.ok(ms < 4000, '600 ticks took ' + ms.toFixed(0) + ' ms')
  void TIER_SPEC
})

test('saved galleries refuse a symlinked storage root', async () => {
  const { mkdir, symlink } = await import('node:fs/promises')
  const root = await mkdtemp(join(tmpdir(), 'holodeck-gallery-link-'))
  try {
    await mkdir(join(root, 'other'))
    await symlink(join(root, 'other'), join(root, '.gallery-configs'), 'dir')
    await assert.rejects(new GalleryConfigStore(root).save(1, { baseRevision: 0, galleries: [{ id: uuid(1), name: 'x', config: defaultGalleryConfig() }] }, async () => true))
  } finally { await rm(root, { recursive: true, force: true }) }
})

test('the gallery is its own destination, clear of the hall and every wing', async () => {
  const { GALLERY_ARRIVAL, GALLERY_SPACE, galleryPoint, spaceZone, MEDIA_WING, CUBE_WING, BAND_WING } = await import('../apps/client/src/spaceLayout.ts')
  const { HUB, HUB_SPAWN } = await import('../apps/client/src/launchHubLayout.ts')
  assert.equal(spaceZone(GALLERY_ARRIVAL.position), 'infinite-gallery')
  assert.equal(spaceZone(galleryPoint([0, 1.65, 12])), 'infinite-gallery', 'standing at the wall')
  assert.equal(spaceZone(HUB_SPAWN.position), 'hub')
  for (const wing of [MEDIA_WING, CUBE_WING, BAND_WING]) assert.ok(GALLERY_SPACE.origin[0] + GALLERY_SPACE.radius < wing.minX - 50)
  assert.ok(GALLERY_SPACE.origin[0] + GALLERY_SPACE.radius < HUB.center[0] - HUB.apothem - 100)
  // The museum goes on for ever to the west, north and south, and stops well short of the hub to the east.
  const wide = new MuseumPlan({ storeys: 4, rooms: 5, plan: 1 }), [ox, , oz] = GALLERY_SPACE.origin
  for (const [i, j] of [[LAST_EAST, 0], [LAST_EAST, 9], [-40, 0], [0, -40], [-7, 30]] as const) { const [x, , z] = wide.hall(i, j).centre; for (const e of [-12, 12]) assert.equal(spaceZone([ox + x + e, 1.65, oz + z]), 'infinite-gallery') }
  for (const wing of [MEDIA_WING, CUBE_WING, BAND_WING]) assert.ok(ox + GALLERY_SPACE.east < wing.minX - 50)
  assert.equal(spaceZone([ox + GALLERY_SPACE.east + 1, 1.65, oz]), 'hub')
  // The default wall fits on the gallery's floor and inside its zone.
  const config = defaultGalleryConfig()
  for (const p of wallOfWonders(config, galleryScreens(config)).poses) assert.ok(Math.hypot(p.position[0], p.position[2]) < GALLERY_SPACE.floorRadius, p.id)
})

test('the lectern board: every button is distinct, on the board, and found where it is drawn', async () => {
  const { BOARD, BOARD_BUTTONS, FLEET_PRESETS, boardActionAt, nextSoundFocus } = await import('../apps/client/src/galleryBoardLayout.ts')
  for (const layout of ['wall-of-wonders', 'floating-dreamscape'] as const) {
  const buttons = BOARD_BUTTONS[layout]
  assert.equal(new Set(buttons.map(b => b.action)).size, buttons.length)
  for (const b of buttons) {
    assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= BOARD.width && b.y + b.height <= BOARD.height, b.action)
    assert.equal(boardActionAt(layout, b.x + b.width / 2, b.y + b.height / 2), b.action)
    assert.ok(b.height >= 60, 'large enough to point at in the headset: ' + b.action)
  }
  for (const a of buttons) for (const b of buttons) if (a !== b)
    assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, a.action + ' overlaps ' + b.action)
  assert.equal(boardActionAt(layout, 5, 5), null)
  }
  // The fleet presets are the owner's stress steps and all parse.
  assert.deepEqual(FLEET_PRESETS.map(p => Object.values(p.counts).reduce((a, b) => a + b, 0)), [16, 36, 64, 100])
  for (const p of FLEET_PRESETS) assert.doesNotThrow(() => withCounts([p.counts.giant, p.counts.midsize, p.counts.small, p.counts.auxiliary]))
  const g = (muted: boolean[]) => muted.map((m, i) => ({ id: 'g' + i, muted: m }))
  assert.equal(nextSoundFocus(g([true, true, true])), 'g0')
  assert.equal(nextSoundFocus(g([false, true, true])), 'g1')
  assert.equal(nextSoundFocus(g([true, true, false])), null, 'after the last group, everything mutes')
})

test('private fixture walks the whole large image folder, preserving only opaque GIF hints', async () => {
 const libraryId='art', folderId='1'.repeat(64), revision='2'.repeat(64), offsets:number[]=[]
 const total=739
 const catalog={async browse(_bearer:string,_library:string,o:{offset:number;limit:number;revision?:string}) {
  offsets.push(o.offset)
  if(o.offset) assert.equal(o.revision,revision)
  const items=Array.from({length:Math.min(o.limit,total-o.offset)},(_,i)=>({kind:'image',id:(o.offset+i+1).toString(16).padStart(64,'0'),name:i%2?'ordinary.JPG':'ordinary.GIF'}))
  return {revision,total,items,nextOffset:o.offset+o.limit<total?o.offset+o.limit:null}
 }}
 const items=await authorizedGalleryItems(catalog,'fixture',[{libraryId,folderId,recursive:true}],'image')
 assert.equal(items.length,total)
 assert.equal(items.filter(row=>row.gif===true).length,370)
 assert.deepEqual(offsets,[0,100,200,300,400,500,600,700])
 assert(!items.some(row=>'name' in row))
})
