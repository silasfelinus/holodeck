// A room's sky (Conductor holodeck t-105). Additive to the v1 scene contract:
// `environment.sky` is optional, so rooms saved before it still load, and the
// room's background colour stays the fallback whenever a sky is absent, newer
// than this build understands, or switched off by the person looking at it.
// Only the look is stored; no audio or analysis data ever enters room state.
export const SKY_VERSION = 1 as const
/** Calm skies first, then the psychedelic ones. Order is the wire-stable preset index. */
export const SKY_PRESETS = ['day', 'sunset', 'starfield', 'aurora', 'kaleidoscope', 'plasma', 'tunnel', 'bloom'] as const
export type SkyPreset = typeof SKY_PRESETS[number]
export type SkyFollow = { music: boolean; video: boolean }
export type SkySpec = {
  version: typeof SKY_VERSION
  preset: SkyPreset
  /** Room seed: with the shared clock it gives everyone in the room the same sky. */
  seed: number
  /** Room default for reacting to sound; each person can still turn it down or off. */
  reactive: boolean
  /** Room default strength of the reaction, 0..1. */
  intensity: number
  /** Which sounds the sky follows: music (music player, jukebox) and film or shared video sound. */
  follow: SkyFollow
}

export function isSkyPreset(value: unknown): value is SkyPreset {
  return typeof value === 'string' && (SKY_PRESETS as readonly string[]).includes(value)
}

function refuse(message: string): never { throw new Error(message) }

/**
 * Strict for version 1. A newer version returns undefined, so an older build
 * shows the background colour instead of refusing the whole room.
 */
export function parseSky(value: unknown, invalid: (message: string) => never = refuse): SkySpec | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(value))) invalid('Invalid sky')
  const row = value as Record<string, unknown>
  if (typeof row.version !== 'number' || !Number.isSafeInteger(row.version) || row.version < 1) invalid('Invalid sky version')
  if (row.version !== SKY_VERSION) return undefined
  const fields = ['version', 'preset', 'seed', 'reactive', 'intensity', 'follow']
  if (Object.keys(row).length !== fields.length || fields.some(key => !Object.hasOwn(row, key))) invalid('Missing or unknown sky fields')
  if (!isSkyPreset(row.preset)) invalid('Unknown sky preset')
  if (typeof row.seed !== 'number' || !Number.isSafeInteger(row.seed) || row.seed < 0 || row.seed > 0xffffffff) invalid('Invalid sky seed')
  if (typeof row.reactive !== 'boolean') invalid('Invalid sky reactive flag')
  if (typeof row.intensity !== 'number' || !Number.isFinite(row.intensity) || row.intensity < 0 || row.intensity > 1) invalid('Invalid sky intensity')
  const follow = row.follow as Record<string, unknown> | null
  if (!follow || typeof follow !== 'object' || Array.isArray(follow) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(follow)) || Object.keys(follow).length !== 2 ||
      typeof follow.music !== 'boolean' || typeof follow.video !== 'boolean') invalid('Invalid sky follow')
  return { version: SKY_VERSION, preset: row.preset as SkyPreset, seed: row.seed as number, reactive: row.reactive as boolean,
    intensity: row.intensity as number, follow: { music: follow!.music as boolean, video: follow!.video as boolean } }
}

/** FNV-1a, so a room without a saved sky still gets a stable seed from its id. */
export function skySeed(text: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) { hash ^= text.charCodeAt(i) & 0xff; hash = Math.imul(hash, 0x01000193) >>> 0 }
  return hash >>> 0
}

/**
 * The sky a room shows before its owner picks one: a calm sky chosen from how
 * dark the room's background colour is. Music is followed; film sound is not,
 * so a film is not upstaged unless someone asks for that.
 */
export function defaultSky(background: string, seedText: string): SkySpec {
  const hex = /^#[0-9a-fA-F]{6}$/.test(background) ? background : '#101828'
  const [r, g, b] = [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return { version: SKY_VERSION, preset: light > 0.45 ? 'day' : light > 0.2 ? 'sunset' : 'starfield', seed: skySeed(seedText),
    reactive: true, intensity: 0.6, follow: { music: true, video: false } }
}
