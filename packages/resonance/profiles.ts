// How one person likes a music world (Conductor resonance-worlds t-004): four
// presets, the settings behind them, and which of them each world answers to.
// Data and pure functions only: the page keeps and shows them
// (effectProfiles.ts), the room service stores them (profile-store.ts), and the
// effect rack hands them to every effect. Nothing here can lift the flash limit.
import { RAINBOW } from './color.ts'
import { parseStudioBinding } from './studio.ts'
import { parseRecipe } from './composer.ts'
import { CONSTELLATION_GARDEN } from './studioWorld.ts'
import type { EffectRecipe } from './composer.ts'
import type { StudioBinding } from './studio.ts'
import type { Palette } from './color.ts'
import { HAND_TIMINGS } from './motionTiming.ts'
import type { HandTiming } from './motionTiming.ts'
import { ABYSS_SCREENS } from '../abyssal/screens.ts'
import { DREAM_SCREENS } from '../dream-theatre/screens.ts'
import { CLUB_SCREENS } from '../neon/plan.ts'
import { FAERIE_SCREENS } from '../faerie/screens.ts'
import { SUNSET_SCREENS } from '../sunset/screens.ts'
import { RARITIES, rarityOf } from './rarity.ts'
import type { Rarity } from './rarity.ts'
import { DEFAULT_SCREENS, SCREEN_AFTERS, SCREEN_SHAPES, isScreenSpot } from './screenSettings.ts'
import type { ScreenSettings, WorldScreens } from './screenSettings.ts'

export const LOCOMOTIONS = ['world', 'still', 'walk', 'drift'] as const
export type Locomotion = typeof LOCOMOTIONS[number]
export const DJ_CHOICES = ['both', 'serendipity', 'sabrina', 'none'] as const
export type DjChoice = typeof DJ_CHOICES[number]
/** Where the light in somebody's hands takes its colour from: the place of the hand, the chord that sounds, or all twelve notes in turn. */
export const HAND_COLORS = ['place', 'music', 'drift'] as const
export type HandColor = typeof HAND_COLORS[number]
/** How many times round the visitor everything their hands draw is repeated. */
export const HAND_MIRRORS = [1, 2, 3, 4, 6, 8] as const
export type HandMirror = typeof HAND_MIRRORS[number]
/** What hands and bodies make, each on or off. Patterns under a dancer go by the Dance floor amount instead. */
export const HAND_EFFECTS = ['ribbons', 'sparks', 'fields', 'spirals', 'guides', 'footprints'] as const
export type HandEffect = typeof HAND_EFFECTS[number]
export const PALETTE_CHOICES = ['world', 'rainbow', 'ember', 'forest', 'ocean', 'violet'] as const
export type PaletteChoice = typeof PALETTE_CHOICES[number]

/** How somebody's own light looks. It goes with the person's profile, and no preset changes it. */
export type HandSettings = {
  handTiming: HandTiming
  handColor: HandColor
  handSize: number
  /** How long it stays. */
  handTrail: number
  handMirror: HandMirror
} & Record<HandEffect, boolean>
/** Amounts are 0 to 1. */
export type EffectSettings = HandSettings & ScreenSettings & {
  /** Whether sound moves anything, and how strongly everything shows; null leaves either to the place. */
  music: boolean | null
  intensity: number | null
  bass: number
  /** How readily hands and bodies set things off. */
  motion: number
  particles: number
  creatures: number
  /** How lively the place is by itself: 0 still, 0.5 its own pace, 1 twice that. */
  movement: number
  /** Patterns under the feet and round a dancer. */
  dance: number
  studio?: StudioBinding | null
  recipe?: EffectRecipe | null
  palette: PaletteChoice
  locomotion: Locomotion
  djs: DjChoice
  screen: boolean
  /** How often rare events come (rare.ts). */
  rare: Rarity
  /** Reduced flashing: no beats or strikes in the light, everything swells slowly. */
  soft: boolean
}
/** The settings with nothing left open, as an effect meets them. */
export type ResolvedSettings = EffectSettings & { music: boolean; intensity: number }

const AMOUNTS = ['bass', 'motion', 'particles', 'creatures', 'movement', 'dance', 'handSize', 'handTrail', 'screenSize', 'screenDark'] as const
const unit = (value: number) => Math.max(0, Math.min(1, value))
const hundredth = (value: number) => Math.round(unit(value) * 100) / 100

/** What belongs to a person and not to a place: set in one world, it is so in all of them, and no preset, reset or saved profile changes it. */
export const mineOf = (current: readonly EffectSettings[]): Pick<EffectSettings, 'soft' | 'rare'> => ({ soft: current.some(s => s.soft), rare: rarityOf(current.map(s => s.rare)) })

/** The parts a preset sets. How somebody moves about, a screen and how it hangs, how often rare events come, reduced flashing and what their hands make are theirs, and stay as they are. */
export type PresetLook = Omit<ResolvedSettings, 'locomotion' | 'screen' | 'rare' | 'soft' | keyof HandSettings | keyof ScreenSettings>
export const PRESET_IDS = ['ambient', 'immersive', 'rave', 'sandbox'] as const
export type PresetId = typeof PRESET_IDS[number]
export const PRESETS: Readonly<Record<PresetId, { label: string; short: string; look: PresetLook }>> = {
  ambient: { label: 'Ambient relaxation', short: 'Ambient', look: {
    music: true, intensity: 0.35, bass: 0.3, motion: 0.4, particles: 0.4, creatures: 0.5, movement: 0.3, dance: 0, palette: 'world', djs: 'none' } },
  // Intensity, motion and bass as in the owner's design.
  immersive: { label: 'Immersive listening', short: 'Immersive', look: {
    music: true, intensity: 0.75, bass: 0.8, motion: 0.6, particles: 0.65, creatures: 0.7, movement: 0.5, dance: 0.7, palette: 'world', djs: 'both' } },
  rave: { label: 'Full psychedelic rave', short: 'Rave', look: {
    music: true, intensity: 1, bass: 1, motion: 0.9, particles: 1, creatures: 1, movement: 0.9, dance: 1, palette: 'rainbow', djs: 'both' } },
  sandbox: { label: 'Motion sandbox', short: 'Sandbox', look: {
    music: false, intensity: 0.8, bass: 0.8, motion: 1, particles: 0.8, creatures: 0.4, movement: 0.3, dance: 1, palette: 'rainbow', djs: 'none' } },
}
export const DEFAULT_HANDS: Readonly<HandSettings> = { handTiming: 'beat', handColor: 'place', handSize: 0.5, handTrail: 0.5, handMirror: 1, ribbons: true, sparks: true, fields: true, spirals: true, guides: true, footprints: true }
/** Where everybody begins: immersive listening, as strong as the place is set to. */
export const DEFAULT_SETTINGS: EffectSettings = { ...PRESETS.immersive.look, music: null, intensity: null, locomotion: 'world', screen: false, rare: 'sometimes', soft: false, ...DEFAULT_HANDS, ...DEFAULT_SCREENS, studio: null, recipe: null }

export function withPreset(settings: EffectSettings, id: PresetId): EffectSettings { return { ...settings, ...PRESETS[id].look } }
export function sameSettings(a: EffectSettings, b: EffectSettings) {
  return (Object.keys(DEFAULT_SETTINGS) as (keyof EffectSettings)[]).every(key => key === 'studio' || key === 'recipe' ? JSON.stringify(a[key] ?? null) === JSON.stringify(b[key] ?? null) : a[key] === b[key])
}
/** The preset these settings are, untouched since. */
export function presetOf(settings: EffectSettings): PresetId | null {
  return PRESET_IDS.find(id => sameSettings(settings, withPreset(settings, id))) ?? null
}

export type Control = 'intensity' | 'bass' | 'motion' | 'particles' | 'creatures' | 'movement' | 'dance' | 'palette' | 'locomotion' | 'djs' | 'screen' | 'music' | 'rare' | 'soft'
/** In the order they are shown. */
export const CONTROL_LABELS: Readonly<Record<Control, string>> = {
  intensity: 'Visual intensity', bass: 'Bass response', motion: 'Motion sensitivity', particles: 'Particles', creatures: 'Creatures', movement: 'Movement',
  dance: 'Dance floor', palette: 'Colors', music: 'Reacts to sound', rare: 'Rare events', soft: 'Reduced flashing', djs: 'Resident DJ', screen: 'Theatre screen', locomotion: 'Getting about',
}
export const CONTROLS = Object.keys(CONTROL_LABELS) as Control[]
/** What hands and bodies make has a page of its own, wherever motion does something. */
export const HAND_LABELS: Readonly<Record<keyof HandSettings, string>> = {
  handSize: 'Size', handTrail: 'How long it stays', handTiming: 'Timing', handColor: 'Colors', handMirror: 'Mirrored',
  ribbons: 'Ribbons', sparks: 'Gathering sparks', fields: 'Fields of light', spirals: 'Spirals', guides: 'Guide lights', footprints: 'Footprints',
}
export const HAND_TIMING_LABELS: Readonly<Record<HandTiming, string>> = { beat: 'on the beat', free: 'at once', inner: 'a slow inner beat' }
export const HAND_COLOR_LABELS: Readonly<Record<HandColor, string>> = { place: 'where the hand is', music: 'the chord', drift: 'all in turn' }
export const mirrorLabel = (mirror: HandMirror) => mirror === 1 ? 'no' : mirror + ' times'
export const AMOUNT_CONTROLS = ['intensity', ...AMOUNTS] as const
export type AmountControl = typeof AMOUNT_CONTROLS[number]
export const isAmount = (control: Control | keyof HandSettings | keyof ScreenSettings): control is AmountControl => (AMOUNT_CONTROLS as readonly string[]).includes(control)
export const PALETTE_LABELS: Readonly<Record<PaletteChoice, string>> = { world: 'Its own', rainbow: 'Rainbow', ember: 'Ember', forest: 'Forest', ocean: 'Ocean', violet: 'Violet' }
export const DJ_LABELS: Readonly<Record<DjChoice, string>> = { both: 'Serendipity & Sabrina', serendipity: 'Serendipity', sabrina: 'Sabrina', none: 'Nobody' }
export const LOCOMOTION_LABELS: Readonly<Record<Locomotion, string>> = { world: 'Its own way', still: 'Stay put', walk: 'Walk', drift: 'Swim or float' }

/**
 * A place with music effects. `controls` lists only what does something there
 * now: nothing else is shown, apart from the three that the effect rack answers
 * to everywhere. `zones` are the zones of the page that belong to it.
 */
export type EffectWorld = {
  id: string
  label: string
  zones: readonly string[]
  /** What it does for somebody who has chosen nothing. */
  own: { music: boolean; intensity: number }
  controls: readonly Control[]
  locomotions?: readonly Locomotion[]
  /** Where a theatre screen can hang there (t-020). */
  screens?: WorldScreens
  /** What is different there for somebody who has never changed anything. */
  starts?: Partial<EffectSettings>
}
export const ROOMS: EffectWorld = {
  // Every place without a world of its own. Its own strength is the room's, or the hub's (skyModel.ts).
  id: 'rooms', label: 'Skies and rooms', zones: [], own: { music: true, intensity: 0.6 },
  controls: ['bass', 'motion', 'movement', 'dance', 'palette'],
}
/** The Abyssal Symphony (packages/abyssal). */
export const ABYSSAL: EffectWorld = {
  id: 'abyssal', label: 'The Abyssal Symphony', zones: ['abyssal'], own: { music: true, intensity: 0.75 },
  controls: ['bass', 'motion', 'particles', 'creatures', 'movement', 'dance', 'palette', 'rare', 'djs', 'screen'], screens: ABYSS_SCREENS,
}
/** The Faerie Frequency (packages/faerie): hands leave trails there, and have the wood to play with. */
export const FAERIE: EffectWorld = {
  id: 'faerie', label: 'The Faerie Frequency', zones: ['faerie'], own: { music: true, intensity: .68 },
  controls: ['bass', 'motion', 'particles', 'creatures', 'movement', 'dance', 'palette', 'rare', 'djs', 'screen'], screens: FAERIE_SCREENS,
}
export const NEON: EffectWorld = {
  id: 'neon', label: 'Neon Neko Underground', zones: ['neon'], own: { music: true, intensity: .67 },
  controls: ['bass', 'motion', 'particles', 'creatures', 'movement', 'dance', 'palette', 'rare', 'djs', 'screen'], screens: CLUB_SCREENS,
}
/** The Dream Theatre (packages/dream-theatre): a place for films, so its screen hangs there from the first visit. */
export const DREAM_THEATRE: EffectWorld = {
  id: 'theatre', label: 'The Dream Theatre', zones: ['dream-theatre'], own: { music: true, intensity: 0.75 },
  controls: ['bass', 'motion', 'particles', 'movement', 'dance', 'palette', 'screen'], screens: DREAM_SCREENS, starts: { screen: true },
}
/** Nuclear Sunset (packages/sunset): the beach at the end of the drain. */
export const SUNSET: EffectWorld = {
  id: 'sunset', label: 'Nuclear Sunset', zones: ['sunset'], own: { music: true, intensity: 0.75 },
  controls: ['bass', 'motion', 'particles', 'creatures', 'movement', 'dance', 'palette', 'rare', 'djs', 'screen'], screens: SUNSET_SCREENS,
}
export const GARDEN_WORLD: EffectWorld = {
  id: CONSTELLATION_GARDEN.id, label: CONSTELLATION_GARDEN.name, zones: [CONSTELLATION_GARDEN.id], own: { music: true, intensity: .75 },
  controls: ['bass', 'motion', 'particles', 'movement', 'dance', 'palette'], starts: { recipe: CONSTELLATION_GARDEN.recipe },
}
export const EFFECT_WORLDS: readonly EffectWorld[] = [ROOMS, ABYSSAL, FAERIE, NEON, DREAM_THEATRE, SUNSET, GARDEN_WORLD]
/** Where everybody begins in one world. */
export const startOf = (id: string): EffectSettings => ({ ...DEFAULT_SETTINGS, ...EFFECT_WORLDS.find(w => w.id === id)?.starts })
export function worldAt(zone: string, worlds: readonly EffectWorld[] = EFFECT_WORLDS): EffectWorld { return worlds.find(w => w.zones.includes(zone)) ?? ROOMS }
const EVERYWHERE: readonly Control[] = ['intensity', 'music', 'soft']
/** What to show for a world, in order. */
export function controlsOf(world: EffectWorld): Control[] { return CONTROLS.filter(c => EVERYWHERE.includes(c) || world.controls.includes(c)) }
/** Whether hands and bodies make anything there. */
export const followsMotion = (world: EffectWorld) => world.controls.includes('motion')
/** Motion alone moves nothing in a place that does not follow hands. */
export function offersPreset(world: EffectWorld, id: PresetId) { return id !== 'sandbox' || followsMotion(world) }

export function resolveSettings(settings: EffectSettings, own: { music: boolean; intensity: number }): ResolvedSettings {
  return { ...settings, music: settings.music ?? own.music, intensity: unit(settings.intensity ?? own.intensity) }
}
/** The world's palette, or the one somebody chose over it. Hues are only ever gathered, never reordered, so notes keep their relationships. */
export function paletteFor(settings: Pick<EffectSettings, 'palette'>, own: Palette): Palette {
  const gathered = (center: number) => ({ ...own, center, pull: 0.7 })
  switch (settings.palette) {
    case 'rainbow': return { ...own, center: RAINBOW.center, pull: 0 }
    case 'ember': return gathered(20)
    case 'forest': return gathered(120)
    case 'ocean': return gathered(205)
    case 'violet': return gathered(285)
    default: return own
  }
}
/** How fast a place moves by itself: 1 is its own pace. Never faster than that for somebody with reduced effects. */
export function paceOf(settings: Pick<EffectSettings, 'movement'>, reduced = false) { const pace = 2 * unit(settings.movement); return reduced ? Math.min(1, pace) : pace }
/** Who stands at the desk: Sabrina only for an account that allows mature content, Serendipity alone for others. */
export function djsFor(settings: Pick<EffectSettings, 'djs'>, mature: boolean): ('serendipity' | 'sabrina')[] {
  if (settings.djs === 'none') return []
  if (!mature) return ['serendipity']
  return settings.djs === 'both' ? ['serendipity', 'sabrina'] : [settings.djs]
}

// ----- what is kept -----
export type SavedProfile = { id: string; name: string; settings: EffectSettings }
/** One account's profiles: what each world is set to now, and the ones saved under a name. */
export type ProfileShelf = { version: 1; revision: number; current: Record<string, EffectSettings>; saved: SavedProfile[] }
export type ProfileUpdate = Omit<ProfileShelf, 'version' | 'revision'> & { baseRevision: number }
export const MAX_SAVED_PROFILES = 24
export const MAX_PROFILE_WORLDS = 24
export const MAX_PROFILE_NAME = 48
const WORLD_ID = /^[a-z][a-z0-9-]{1,31}$/
const PROFILE_ID = /^[a-z0-9-]{8,40}$/

const record = (value: unknown, what: string) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Invalid ' + what)
  return value as Record<string, unknown>
}
/** Checks settings from a file, a request or a browser. A setting it lacks takes its default, so older profiles open in newer worlds. */
export function parseSettings(value: unknown): EffectSettings {
  const row = record(value, 'effect settings'), result: EffectSettings = { ...DEFAULT_SETTINGS }
  const has = (key: keyof EffectSettings) => Object.hasOwn(row, key) && row[key] !== undefined
  const amount = (key: string) => {
    const n = row[key]
    if (typeof n !== 'number' || !Number.isFinite(n) || n < 0 || n > 1) throw Error('Invalid ' + key)
    return hundredth(n)
  }
  const flag = (key: string) => { if (typeof row[key] !== 'boolean') throw Error('Invalid ' + key); return row[key] as boolean }
  const pick = <T extends string>(key: string, list: readonly T[]) => { if (!list.includes(row[key] as T)) throw Error('Invalid ' + key); return row[key] as T }
  if (has('music')) result.music = row.music === null ? null : flag('music')
  if (has('intensity')) result.intensity = row.intensity === null ? null : amount('intensity')
  for (const key of AMOUNTS) if (has(key)) result[key] = amount(key)
  if (has('studio')) result.studio = parseStudioBinding(row.studio)
  if (has('recipe')) result.recipe = parseRecipe(row.recipe)
  if (has('palette')) result.palette = pick('palette', PALETTE_CHOICES)
  if (has('locomotion')) result.locomotion = pick('locomotion', LOCOMOTIONS)
  if (has('djs')) result.djs = pick('djs', DJ_CHOICES)
  if (has('screen')) result.screen = flag('screen')
  if (has('rare')) result.rare = pick('rare', RARITIES)
  if (has('soft')) result.soft = flag('soft')
  if (has('handTiming')) result.handTiming = pick('handTiming', HAND_TIMINGS)
  if (has('handColor')) result.handColor = pick('handColor', HAND_COLORS)
  if (has('handMirror')) { if (!HAND_MIRRORS.includes(row.handMirror as HandMirror)) throw Error('Invalid handMirror'); result.handMirror = row.handMirror as HandMirror }
  for (const key of HAND_EFFECTS) if (has(key)) result[key] = flag(key)
  if (has('screenShape')) result.screenShape = pick('screenShape', SCREEN_SHAPES)
  if (has('screenAfter')) result.screenAfter = pick('screenAfter', SCREEN_AFTERS)
  if (has('screenSpot')) { if (!isScreenSpot(row.screenSpot)) throw Error('Invalid screenSpot'); result.screenSpot = row.screenSpot }
  return result
}
export function profileName(value: unknown): string {
  if (typeof value !== 'string') throw Error('Invalid profile name')
  const name = value.normalize('NFC').replace(/\s+/g, ' ').trim()
  if (!name || name.length > MAX_PROFILE_NAME || /[\u0000-\u001f\u007f<>]/.test(name)) throw Error('Invalid profile name')
  return name
}
function parts(row: Record<string, unknown>) {
  const current: Record<string, EffectSettings> = {}, worlds = Object.entries(record(row.current, 'current profiles'))
  if (worlds.length > MAX_PROFILE_WORLDS) throw Error('Too many worlds')
  for (const [id, settings] of worlds) { if (!WORLD_ID.test(id)) throw Error('Invalid world'); current[id] = parseSettings(settings) }
  if (!Array.isArray(row.saved) || row.saved.length > MAX_SAVED_PROFILES) throw Error('Too many saved profiles')
  const ids = new Set<string>()
  const saved = row.saved.map((value): SavedProfile => {
    const one = record(value, 'saved profile')
    if (typeof one.id !== 'string' || !PROFILE_ID.test(one.id) || ids.has(one.id)) throw Error('Invalid profile id')
    ids.add(one.id)
    return { id: one.id, name: profileName(one.name), settings: parseSettings(one.settings) }
  })
  return { current, saved }
}
function revisionOf(value: unknown) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value >= Number.MAX_SAFE_INTEGER) throw Error('Invalid profile revision')
  return value
}
export function parseShelf(value: unknown): ProfileShelf {
  const row = record(value, 'profiles')
  if (row.version !== 1) throw Error('Unsupported profile version')
  return { version: 1, revision: revisionOf(row.revision), ...parts(row) }
}
export function parseProfileUpdate(value: unknown): ProfileUpdate {
  const row = record(value, 'profile update')
  return { baseRevision: revisionOf(row.baseRevision), ...parts(row) }
}
