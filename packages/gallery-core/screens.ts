// Infinite Gallery screen engine (t-032, owner roadmap 2026-12-21 Phase 1).
// One configuration format for every gallery layout: a fleet of screens in
// four tiers, user groups that give screens their programs, audio and timing,
// and layout settings. Pure and strict: a configuration holds opaque catalog
// references only (folder and item IDs), never paths, URLs, pixels or grants.
// A reference is not an entitlement; playback still asks the catalog each time.
import { galleryFolders } from './catalog.ts'
import type { GalleryFolder } from './catalog.ts'

export const GALLERY_TIERS = ['giant', 'midsize', 'small', 'auxiliary'] as const
export type GalleryTier = typeof GALLERY_TIERS[number]
/**
 * cells: the square span of one screen of the tier in the Wall of Wonders
 * mosaic, in mosaic cells. video: screens of the tier are offered a live
 * video decoder before smaller ones (owner direction: "the 16 largest support
 * video or slideshows and the auxiliary 20 default to slideshows").
 */
export const TIER_SPEC: Record<GalleryTier, { label: string; cells: number; max: number; defaultCount: number; video: boolean }> = {
  giant: { label: 'Giant', cells: 6, max: 2, defaultCount: 1, video: true },
  midsize: { label: 'Midsize', cells: 3, max: 8, defaultCount: 3, video: true },
  small: { label: 'Small', cells: 2, max: 64, defaultCount: 12, video: true },
  auxiliary: { label: 'Auxiliary', cells: 1, max: 160, defaultCount: 20, video: false },
}
/** Phase 5 stress targets go to 200 screens; nothing above that is accepted. */
export const MAX_GALLERY_SCREENS = 200
/** Every screen of the default 36 may have a program of its own beside the tier groups. */
export const MAX_GALLERY_GROUPS = 48
export const MAX_GALLERY_OVERRIDES = 64
/** Different folders in one configuration; screens that share a folder count it once. */
export const MAX_CONFIG_FOLDERS = 64
/** Owner direction: slideshow timing from a few seconds to several minutes. */
export const SLIDESHOW_SECONDS = { min: 3, max: 600 }
export const ASPECTS = ['16:9', '4:3', '3:2', '1:1', '21:9', '9:16', '3:4'] as const
export type Aspect = typeof ASPECTS[number]
export function aspectRatio(aspect: Aspect) {
  const [w, h] = aspect.split(':').map(Number) as [number, number]
  return w / h
}
export const GALLERY_LAYOUTS = ['wall-of-wonders', 'infinite-museum', 'floating-dreamscape'] as const
export type GalleryLayout = typeof GALLERY_LAYOUTS[number]
export const LAYOUT_LABELS: Record<GalleryLayout, string> = { 'wall-of-wonders': 'Wall of Wonders', 'infinite-museum': 'Infinite Museum', 'floating-dreamscape': 'Floating Dreamscape' }
/** 'void' is Phase 1's plain dark room under the visitor's own sky, not The Void; the others are drawn by galleryEnvironment.ts, in the owner's order. */
export const GALLERY_ENVIRONMENTS = ['void', 'cosmic-void', 'oceanic-dream', 'psychedelia', 'cloud-kingdom', 'bioluminescence', 'the-void'] as const
export type GalleryEnvironment = typeof GALLERY_ENVIRONMENTS[number]
export const ENVIRONMENT_LABELS: Record<GalleryEnvironment, string> = {
  void: 'Dark room', 'cosmic-void': 'Cosmic Void', 'oceanic-dream': 'Oceanic Dream', psychedelia: 'Psychedelia', 'cloud-kingdom': 'Cloud Kingdom',
  bioluminescence: 'Bioluminescence', 'the-void': 'The Void',
}
export const ARRANGEMENTS = ['sphere', 'ring', 'spiral', 'cluster'] as const
export type Arrangement = typeof ARRANGEMENTS[number]
export const ARRANGEMENT_LABELS: Record<Arrangement, string> = { sphere: 'Sphere', ring: 'Rings', spiral: 'Spiral', cluster: 'Floating clusters' }
/** Frames round the screens (frames.ts): one style for all of them, or the one that suits each place. */
export const FRAME_STYLES = ['slim', 'mount', 'gilded', 'timber', 'shadow-box', 'glow', 'studio', 'beaded'] as const
export type FrameStyle = typeof FRAME_STYLES[number]
export const FRAME_CHOICES = ['matched', ...FRAME_STYLES] as const
export type FrameChoice = typeof FRAME_CHOICES[number]
export const FRAME_LABELS: Record<FrameChoice, string> = {
  matched: 'To suit the place', slim: 'Slim and dark', mount: 'White mount, thin black frame', gilded: 'Gilded', timber: 'Timber', 'shadow-box': 'Deep box with a lit edge',
  glow: 'Line of light', studio: 'Studio brackets', beaded: 'Beads',
}
/** How finely the screens' pictures are drawn: a share of each tier's full width in pixels. */
export const PICTURE_DETAIL = { full: 1, medium: 0.75, light: 0.5 } as const
export type PictureDetail = keyof typeof PICTURE_DETAIL
/** The most often a live video is copied to its screen, times a second; small screens stay slower than this. */
export const VIDEO_RATES = [30, 24, 15] as const
/** How much the headset may blur the corners of the view to save work (fixed foveation); 'headset' leaves it as the headset has it. */
export const EDGE_DETAIL = { headset: null, sharp: 0, soft: 0.5, softest: 1 } as const
export type EdgeDetail = keyof typeof EDGE_DETAIL
/** How often a headset is asked to draw while its wearer is in the gallery; 'headset' leaves its own rate (90 on a Quest 2). */
export const HEADSET_PACE = { steady: 72, headset: null } as const
export type HeadsetPace = keyof typeof HEADSET_PACE
/**
 * How much furniture, light and decoration stands round the screens. full adds what costs the graphics chip most: the
 * floor that mirrors the wall and the soft pools of light. none leaves the screens and their frames.
 */
export const FURNISHINGS = ['full', 'light', 'none'] as const
export type Furnishing = typeof FURNISHINGS[number]
export const FURNISHING_LABELS: Record<Furnishing, string> = { full: 'All, with reflections and glow', light: 'All, without reflections and glow', none: 'None' }
/** What a device can carry (Phase 5). Starting points: the speed test says what this one really holds. */
export type PerformanceSettings = {
  profile: PerformanceProfile
  maxVideos: number
  pictures: PictureDetail
  videoRate: typeof VIDEO_RATES[number]
  edges: EdgeDetail
  /** Ease off by itself (fewer and slower videos, still scenery) while the frame rate is behind, and come back afterwards. */
  smooth: boolean
  pace: HeadsetPace
  furnishing: Furnishing
}
export const PERFORMANCE_PROFILES = {
  quest2: { maxVideos: 4, label: 'Quest 2', pictures: 'full', videoRate: 30, edges: 'headset', smooth: true, pace: 'steady', furnishing: 'light' },
  desktop: { maxVideos: 6, label: 'Desktop', pictures: 'full', videoRate: 30, edges: 'headset', smooth: true, pace: 'headset', furnishing: 'full' },
} as const satisfies Record<string, Omit<PerformanceSettings, 'profile'> & { label: string }>
export function profileSettings(profile: PerformanceProfile): PerformanceSettings {
  const { label: _label, ...settings } = PERFORMANCE_PROFILES[profile]
  return { profile, ...settings }
}
export type PerformanceProfile = keyof typeof PERFORMANCE_PROFILES
/** Live decoders a gallery may hold: the room service gives one viewer 8 playback grants in all. */
export const MAX_GALLERY_VIDEOS = 6

export type GalleryItemRef = { libraryId: string; itemId: string; kind: 'image' | 'video' }
export type GalleryProgram =
  | { kind: 'slideshow'; folders: GalleryFolder[]; minSeconds: number; maxSeconds: number }
  | { kind: 'videos'; folders: GalleryFolder[] }
  | { kind: 'fixed'; item: GalleryItemRef }
  | { kind: 'pattern' }
  | { kind: 'off' }
export type GalleryAudio = { muted: boolean; volume: number }
/** members: tier selectors ('tier:small') and screen IDs ('small-3'). A screen ID wins over a tier. */
export type GalleryGroup = { id: string; name: string; members: string[]; program: GalleryProgram; audio: GalleryAudio; synchronized: boolean }
/** elevation: height of the mosaic's lowest edge above the floor, metres. */
export type WallSettings = { rows: number; columns: number; cell: number; spacing: number; curvature: number; distance: number; elevation: number }
/**
 * Floating Dreamscape. distance: how far the nearest screens float from the
 * home spot, metres. scale: size of every screen. density: 0 spread far apart,
 * 1 close together. flight: the stick or keys fly instead of standing still; off by
 * default, and nothing ever moves the visitor by itself.
 */
export type DreamscapeSettings = { arrangement: Arrangement; distance: number; scale: number; density: number; flight: boolean }
/**
 * Infinite Museum. storeys: floors in every hall. rooms: how many lie between
 * one hall and the next. scale: size of every picture. plan: which museum it is;
 * another number is another building, with other rooms and exhibitions.
 */
export type MuseumSettings = { storeys: number; rooms: number; scale: number; plan: number }
export type ScreenOverride = { screen: string; scale: number; offset: [number, number, number]; aspect: Aspect | null }
export type GalleryConfig = {
  /** 2 added the Floating Dreamscape and effects, 3 the floors, 4 the Infinite Museum, 5 the performance settings, 6 the frames; older configurations are upgraded as they are read. */
  version: 6
  layout: GalleryLayout
  environment: GalleryEnvironment
  tiers: Record<GalleryTier, { count: number; aspect: Aspect }>
  wall: WallSettings
  dreamscape: DreamscapeSettings
  museum: MuseumSettings
  /** Whether each layout shows its floor: null until someone chooses, which leaves it to floorDefault. */
  floors: Record<GalleryLayout, boolean | null>
  /** The environment's own moving things (jellyfish, birds, bubbles); never the visitor. */
  effects: boolean
  frames: FrameChoice
  groups: GalleryGroup[]
  overrides: ScreenOverride[]
  audio: { focus: boolean }
  performance: PerformanceSettings
}

export const WALL_LIMITS = {
  rows: [3, 24], columns: [5, 61], cell: [0.6, 3], spacing: [0, 0.6], curvature: [0, 1], distance: [5, 40], elevation: [0, 8],
} as const satisfies Record<keyof WallSettings, readonly [number, number]>
export const DEFAULT_WALL: WallSettings = { rows: 8, columns: 20, cell: 1.5, spacing: 0.12, curvature: 0.65, distance: 13, elevation: 0.35 }

export const DREAMSCAPE_LIMITS = { distance: [4, 18], scale: [0.4, 2], density: [0, 1] } as const
export const DEFAULT_DREAMSCAPE: DreamscapeSettings = { arrangement: 'sphere', distance: 7, scale: 1, density: 0.5, flight: false }

export const MUSEUM_LIMITS = { storeys: [2, 4], rooms: [2, 5], scale: [0.6, 1.2], plan: [1, 9999] } as const satisfies Record<keyof MuseumSettings, readonly [number, number]>
export const DEFAULT_MUSEUM: MuseumSettings = { storeys: 3, rooms: 3, scale: 1, plan: 1 }

/** Nobody has chosen yet: every layout follows floorDefault. */
export const DEFAULT_FLOORS: Record<GalleryLayout, boolean | null> = { 'wall-of-wonders': null, 'infinite-museum': null, 'floating-dreamscape': null }
/**
 * Owner direction 2026-12-21: every floor can be hidden, and floating through space starts without one, whichever layout space is behind.
 * The Void is the other place with nothing underfoot; the rest have a sea, clouds or ground a long way down, so the wall keeps its floor there.
 * The museum is a building to climb about in, so its floors start on; hidden, they are clear glass that still carries you.
 */
export function floorDefault(layout: GalleryLayout, environment: GalleryEnvironment) { return layout === 'infinite-museum' || (layout !== 'floating-dreamscape' && environment !== 'cosmic-void' && environment !== 'the-void') }
export function floorShown(config: Pick<GalleryConfig, 'layout' | 'environment' | 'floors'>) { return config.floors[config.layout] ?? floorDefault(config.layout, config.environment) }
/** Show or hide the floor of the layout in use; the other layouts keep their own choice. Choosing the default again goes back to following it. */
export function withFloor(config: GalleryConfig, shown: boolean): GalleryConfig {
  return parseGalleryConfig({ ...structuredClone(config), floors: { ...config.floors, [config.layout]: shown === floorDefault(config.layout, config.environment) ? null : shown } })
}

const slug = /^[a-z][a-z0-9-]{0,31}$/
const library = /^[a-z][a-z0-9-]{0,63}$/
const opaque = /^[0-9a-f]{64}$/
const screenId = /^(giant|midsize|small|auxiliary)-(\d{1,3})$/
const control = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/

export function exact(value: unknown, keys: readonly string[], what = 'gallery'): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== keys.length || keys.some(key => !Object.hasOwn(value, key))) throw Error('Invalid ' + what + ' fields')
  return value as Record<string, unknown>
}
function integer(value: unknown, min: number, max: number, what: string) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) throw Error('Invalid ' + what)
  return value
}
function real(value: unknown, min: number, max: number, what: string) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) throw Error('Invalid ' + what)
  return Math.round(value * 1000) / 1000
}
function bool(value: unknown, what: string) {
  if (typeof value !== 'boolean') throw Error('Invalid ' + what)
  return value
}
function oneOf<T extends string>(value: unknown, list: readonly T[], what: string): T {
  if (typeof value !== 'string' || !(list as readonly string[]).includes(value)) throw Error('Invalid ' + what)
  return value as T
}
export function galleryName(value: unknown) {
  if (typeof value !== 'string' || !value.trim() || value.length > 80 || control.test(value)) throw Error('Invalid gallery name')
  return value.trim()
}
export function screenIdOf(tier: GalleryTier, index: number) { return tier + '-' + index }
export function parseScreenId(id: string): { tier: GalleryTier; index: number } | undefined {
  const m = screenId.exec(id)
  if (!m) return undefined
  const index = Number(m[2])
  return index < TIER_SPEC[m[1] as GalleryTier].max && String(index) === m[2] ? { tier: m[1] as GalleryTier, index } : undefined
}

function program(value: unknown): GalleryProgram {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Invalid gallery program')
  const kind = (value as { kind?: unknown }).kind
  if (kind === 'slideshow') {
    const row = exact(value, ['kind', 'folders', 'minSeconds', 'maxSeconds'], 'slideshow')
    const minSeconds = integer(row.minSeconds, SLIDESHOW_SECONDS.min, SLIDESHOW_SECONDS.max, 'slideshow timing')
    const maxSeconds = integer(row.maxSeconds, minSeconds, SLIDESHOW_SECONDS.max, 'slideshow timing')
    return { kind, folders: galleryFolders(row.folders), minSeconds, maxSeconds }
  }
  if (kind === 'videos') {
    const row = exact(value, ['kind', 'folders'], 'video program')
    return { kind, folders: galleryFolders(row.folders) }
  }
  if (kind === 'fixed') {
    const row = exact(value, ['kind', 'item'], 'fixed program')
    const item = exact(row.item, ['libraryId', 'itemId', 'kind'], 'fixed item')
    if (typeof item.libraryId !== 'string' || !library.test(item.libraryId) || typeof item.itemId !== 'string' || !opaque.test(item.itemId))
      throw Error('Invalid fixed item')
    return { kind, item: { libraryId: item.libraryId, itemId: item.itemId, kind: oneOf(item.kind, ['image', 'video'] as const, 'fixed item kind') } }
  }
  if (kind === 'pattern' || kind === 'off') { exact(value, ['kind'], 'program'); return { kind } }
  throw Error('Invalid gallery program')
}

function groups(value: unknown): GalleryGroup[] {
  if (!Array.isArray(value) || value.length > MAX_GALLERY_GROUPS) throw Error('Invalid gallery groups')
  const ids = new Set<string>()
  return value.map(raw => {
    const row = exact(raw, ['id', 'name', 'members', 'program', 'audio', 'synchronized'], 'group')
    if (typeof row.id !== 'string' || !slug.test(row.id) || ids.has(row.id)) throw Error('Invalid gallery group id')
    ids.add(row.id)
    if (!Array.isArray(row.members) || row.members.length > MAX_GALLERY_SCREENS) throw Error('Invalid group members')
    const members = new Set<string>()
    for (const member of row.members) {
      if (typeof member !== 'string') throw Error('Invalid group member')
      if (member.startsWith('tier:')) oneOf(member.slice(5), GALLERY_TIERS, 'group tier')
      else if (!parseScreenId(member)) throw Error('Invalid group member')
      if (members.has(member)) throw Error('Duplicate group member')
      members.add(member)
    }
    const audio = exact(row.audio, ['muted', 'volume'], 'group audio')
    return {
      id: row.id, name: galleryName(row.name), members: [...members], program: program(row.program),
      audio: { muted: bool(audio.muted, 'mute'), volume: real(audio.volume, 0, 1, 'volume') },
      synchronized: bool(row.synchronized, 'synchronized'),
    }
  })
}

const V1_KEYS = ['version', 'layout', 'environment', 'tiers', 'wall', 'groups', 'overrides', 'audio', 'performance']
const V2_KEYS = [...V1_KEYS, 'dreamscape', 'effects']
const V3_KEYS = [...V2_KEYS, 'floors']
const V5_KEYS = [...V3_KEYS, 'museum']
/** Until version 3 there were two layouts to keep a floor choice for. */
const V3_FLOORS = ['wall-of-wonders', 'floating-dreamscape'] as const
function upgradeFloors(row: Record<string, unknown>) { return { ...row, floors: { ...DEFAULT_FLOORS, ...exact(row.floors, V3_FLOORS, 'floors') } } }
/** Until version 5 a profile was only a number of videos: the rest starts as the profile has it. */
function upgradePerformance(value: unknown): PerformanceSettings {
  const old = exact(value, ['profile', 'maxVideos'], 'performance')
  return { ...profileSettings(oneOf(old.profile, Object.keys(PERFORMANCE_PROFILES) as PerformanceProfile[], 'profile')), maxVideos: integer(old.maxVideos, 0, MAX_GALLERY_VIDEOS, 'video budget') }
}
/** The first version 5 settings, and the speed tests that wrote them down, had no pace and later no furnishing: the profile's. */
function completed(value: unknown): unknown {
  if (!value || typeof value !== 'object') return value
  const { pace, furnishing } = PERFORMANCE_PROFILES[(value as { profile?: unknown }).profile === 'quest2' ? 'quest2' : 'desktop']
  return { ...(Object.hasOwn(value, 'pace') ? {} : { pace }), ...(Object.hasOwn(value, 'furnishing') ? {} : { furnishing }), ...value }
}
export function parseGalleryConfig(value: unknown): GalleryConfig {
  // Walls saved before the Floating Dreamscape (version 1), before floors could be hidden (2), before the Infinite Museum (3), before the performance settings (4) or before the frames (5) still open.
  const saved = (value as { version?: unknown } | null)?.version
  const later = { version: 6, museum: { ...DEFAULT_MUSEUM }, frames: 'matched' }
  const row: Record<string, unknown> = saved === 1 ? { ...exact(value, V1_KEYS, 'gallery config'), ...later, dreamscape: { ...DEFAULT_DREAMSCAPE }, effects: true, floors: { ...DEFAULT_FLOORS } }
    // Version 2 had no say over the floor, so each layout follows its default.
    : saved === 2 ? { ...exact(value, V2_KEYS, 'gallery config'), ...later, floors: { ...DEFAULT_FLOORS } }
    : saved === 3 ? upgradeFloors({ ...exact(value, V3_KEYS, 'gallery config'), ...later })
    : saved === 4 || saved === 5 ? { ...exact(value, V5_KEYS, 'gallery config'), version: 6, frames: 'matched' }
    : exact(value, [...V5_KEYS, 'frames'], 'gallery config')
  if (row.version !== 6) throw Error('Unsupported gallery config version')
  if (typeof saved === 'number' && saved < 4 && row.layout === 'infinite-museum') throw Error('Invalid layout')
  const tierRow = exact(row.tiers, GALLERY_TIERS, 'tiers')
  const tiers = Object.fromEntries(GALLERY_TIERS.map(tier => {
    const t = exact(tierRow[tier], ['count', 'aspect'], 'tier')
    return [tier, { count: integer(t.count, 0, TIER_SPEC[tier].max, tier + ' count'), aspect: oneOf(t.aspect, ASPECTS, 'aspect') }]
  })) as GalleryConfig['tiers']
  const total = GALLERY_TIERS.reduce((sum, tier) => sum + tiers[tier].count, 0)
  if (total > MAX_GALLERY_SCREENS) throw Error('Too many gallery screens')
  const w = exact(row.wall, Object.keys(WALL_LIMITS), 'wall')
  const wall = {
    rows: integer(w.rows, ...WALL_LIMITS.rows, 'rows'), columns: integer(w.columns, ...WALL_LIMITS.columns, 'columns'),
    cell: real(w.cell, ...WALL_LIMITS.cell, 'cell'), spacing: real(w.spacing, ...WALL_LIMITS.spacing, 'spacing'),
    curvature: real(w.curvature, ...WALL_LIMITS.curvature, 'curvature'), distance: real(w.distance, ...WALL_LIMITS.distance, 'distance'),
    elevation: real(w.elevation, ...WALL_LIMITS.elevation, 'elevation'),
  }
  const d = exact(row.dreamscape, ['arrangement', 'distance', 'scale', 'density', 'flight'], 'dreamscape')
  const dreamscape: DreamscapeSettings = {
    arrangement: oneOf(d.arrangement, ARRANGEMENTS, 'arrangement'), distance: real(d.distance, ...DREAMSCAPE_LIMITS.distance, 'dreamscape distance'),
    scale: real(d.scale, ...DREAMSCAPE_LIMITS.scale, 'dreamscape scale'), density: real(d.density, ...DREAMSCAPE_LIMITS.density, 'dreamscape density'),
    flight: bool(d.flight, 'flight'),
  }
  const m = exact(row.museum, Object.keys(MUSEUM_LIMITS), 'museum')
  const museum: MuseumSettings = {
    storeys: integer(m.storeys, ...MUSEUM_LIMITS.storeys, 'museum floors'), rooms: integer(m.rooms, ...MUSEUM_LIMITS.rooms, 'museum rooms'),
    scale: real(m.scale, ...MUSEUM_LIMITS.scale, 'museum picture size'), plan: integer(m.plan, ...MUSEUM_LIMITS.plan, 'museum plan'),
  }
  const f = exact(row.floors, GALLERY_LAYOUTS, 'floors')
  const floors = Object.fromEntries(GALLERY_LAYOUTS.map(l => [l, f[l] === null ? null : bool(f[l], 'floor')])) as GalleryConfig['floors']
  const parsedGroups = groups(row.groups)
  if (new Set(parsedGroups.flatMap(g => 'folders' in g.program ? g.program.folders.map(f => f.libraryId + ':' + f.folderId) : [])).size > MAX_CONFIG_FOLDERS) throw Error('Too many gallery folders')
  if (!Array.isArray(row.overrides) || row.overrides.length > MAX_GALLERY_OVERRIDES) throw Error('Invalid overrides')
  const seen = new Set<string>()
  const overrides = row.overrides.map(raw => {
    const o = exact(raw, ['screen', 'scale', 'offset', 'aspect'], 'override')
    if (typeof o.screen !== 'string' || !parseScreenId(o.screen) || seen.has(o.screen)) throw Error('Invalid override screen')
    seen.add(o.screen)
    if (!Array.isArray(o.offset) || o.offset.length !== 3) throw Error('Invalid override offset')
    return {
      screen: o.screen, scale: real(o.scale, 0.4, 1.6, 'scale'),
      offset: o.offset.map(v => real(v, -6, 6, 'offset')) as [number, number, number],
      aspect: o.aspect === null ? null : oneOf(o.aspect, ASPECTS, 'aspect'),
    }
  })
  const audio = exact(row.audio, ['focus'], 'audio')
  const perf = exact(typeof saved === 'number' && saved >= 5 ? completed(row.performance) : upgradePerformance(row.performance), ['profile', 'maxVideos', 'pictures', 'videoRate', 'edges', 'smooth', 'pace', 'furnishing'], 'performance')
  if (!(VIDEO_RATES as readonly unknown[]).includes(perf.videoRate)) throw Error('Invalid video rate')
  return {
    version: 6, layout: oneOf(row.layout, GALLERY_LAYOUTS, 'layout'), environment: oneOf(row.environment, GALLERY_ENVIRONMENTS, 'environment'),
    tiers, wall, dreamscape, museum, floors, effects: bool(row.effects, 'effects'), frames: oneOf(row.frames, FRAME_CHOICES, 'frames'), groups: parsedGroups, overrides, audio: { focus: bool(audio.focus, 'audio focus') },
    performance: { profile: oneOf(perf.profile, Object.keys(PERFORMANCE_PROFILES) as PerformanceProfile[], 'profile'), maxVideos: integer(perf.maxVideos, 0, MAX_GALLERY_VIDEOS, 'video budget'),
      pictures: oneOf(perf.pictures, Object.keys(PICTURE_DETAIL) as PictureDetail[], 'picture detail'), videoRate: perf.videoRate as PerformanceSettings['videoRate'],
      edges: oneOf(perf.edges, Object.keys(EDGE_DETAIL) as EdgeDetail[], 'edge detail'), smooth: bool(perf.smooth, 'smooth'),
      pace: oneOf(perf.pace, Object.keys(HEADSET_PACE) as HeadsetPace[], 'headset pace'), furnishing: oneOf(perf.furnishing, FURNISHINGS, 'furnishing') },
  }
}

const quiet: GalleryAudio = { muted: true, volume: 0.8 }
/** The owner's default fleet: 1 giant, 3 midsize, 12 small, 20 auxiliary, test patterns until folders are chosen. */
export function defaultGalleryConfig(profile: PerformanceProfile = 'desktop'): GalleryConfig {
  return {
    version: 6, layout: 'wall-of-wonders', environment: 'void',
    tiers: Object.fromEntries(GALLERY_TIERS.map(t => [t, { count: TIER_SPEC[t].defaultCount, aspect: '16:9' }])) as GalleryConfig['tiers'],
    wall: { ...DEFAULT_WALL }, dreamscape: { ...DEFAULT_DREAMSCAPE }, museum: { ...DEFAULT_MUSEUM }, floors: { ...DEFAULT_FLOORS }, effects: true, frames: 'matched',
    groups: GALLERY_TIERS.map(tier => ({ id: tier, name: TIER_SPEC[tier].label + ' screens', members: ['tier:' + tier], program: { kind: 'pattern' }, audio: { ...quiet }, synchronized: false })),
    overrides: [], audio: { focus: true },
    performance: profileSettings(profile),
  }
}

/**
 * Switch layout, keeping screens, programs and sound. The Dreamscape floats in its surroundings, so it never opens in the plain dark room;
 * the museum's halls have glass roofs, so it opens under a daylight sky.
 */
export function withLayout(config: GalleryConfig, layout: GalleryLayout): GalleryConfig {
  const environment = config.environment !== 'void' ? config.environment : layout === 'floating-dreamscape' ? 'cosmic-void'
    : layout === 'infinite-museum' && config.layout !== layout ? 'cloud-kingdom' : 'void'
  return parseGalleryConfig({ ...structuredClone(config), layout, environment })
}

/** Where one screen hangs, whatever the layout: local metres, visitor's floor spot at the origin facing +z, y up. */
export type SurfacePose = {
  id: string; tier: GalleryTier
  /** Centre of the picture surface. */
  position: [number, number, number]
  /** Radians about +y: 0 faces straight back at the viewer. */
  yaw: number
  /** Radians about the screen's own x axis: positive tips the top toward the viewer. */
  pitch: number
  width: number; height: number
}

export type GalleryScreen = {
  id: string; tier: GalleryTier; index: number; aspect: Aspect
  /** The group that programs it, or null: an unassigned screen shows its test pattern. */
  group: string | null
  videoFirst: boolean
}
/** Every screen the configuration asks for, in tier order, with the group that programs it. */
export function galleryScreens(config: GalleryConfig): GalleryScreen[] {
  const byScreen = new Map<string, string>(), byTier = new Map<GalleryTier, string>()
  for (const group of config.groups) for (const member of group.members) {
    if (member.startsWith('tier:')) { const tier = member.slice(5) as GalleryTier; if (!byTier.has(tier)) byTier.set(tier, group.id) }
    else if (!byScreen.has(member)) byScreen.set(member, group.id)
  }
  const aspect = new Map(config.overrides.flatMap(o => o.aspect ? [[o.screen, o.aspect] as const] : []))
  return GALLERY_TIERS.flatMap(tier => Array.from({ length: config.tiers[tier].count }, (_, index) => {
    const id = screenIdOf(tier, index)
    return { id, tier, index, aspect: aspect.get(id) ?? config.tiers[tier].aspect, group: byScreen.get(id) ?? byTier.get(tier) ?? null, videoFirst: TIER_SPEC[tier].video }
  }))
}

/** Every folder a configuration refers to, deduplicated, for authorization on load and save. */
export function configFolders(config: GalleryConfig): GalleryFolder[] {
  const seen = new Map<string, GalleryFolder>()
  for (const group of config.groups) if ('folders' in group.program) for (const f of group.program.folders) seen.set(f.libraryId + ':' + f.folderId + ':' + f.recursive, f)
  return [...seen.values()]
}
export function configItems(config: GalleryConfig): GalleryItemRef[] {
  return config.groups.flatMap(g => g.program.kind === 'fixed' ? [g.program.item] : [])
}

/** Unmuting one group under audio focus mutes the others, so videos never play over each other by accident. */
export function setGroupAudio(config: GalleryConfig, groupId: string, audio: Partial<GalleryAudio>): GalleryConfig {
  const next = parseGalleryConfig(structuredClone(config))
  const group = next.groups.find(g => g.id === groupId)
  if (!group) throw Error('Unknown gallery group')
  if (audio.volume !== undefined) group.audio.volume = real(audio.volume, 0, 1, 'volume')
  if (audio.muted !== undefined) group.audio.muted = bool(audio.muted, 'mute')
  if (next.audio.focus && audio.muted === false) for (const other of next.groups) if (other !== group) other.audio.muted = true
  return next
}
