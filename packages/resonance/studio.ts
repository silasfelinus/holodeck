import type { Channel } from './effects.ts'

// Only existing, reviewed channels. Geometry, event cadence and draw/particle
// budgets are owned by the mounted effect, never by a saved Studio profile.
export const STUDIO_CHANNELS = {
  'room-light': 'brightness',
  'living-sky': 'brightness',
  'glowing-trim': 'glow',
  'abyss-deep-swell': 'swell',
  'faerie-ferns-unfurl': 'open',
  'neon-neko': 'roof',
  'dream-cloud-sea': 'swell',
} as const
export type StudioTarget = keyof typeof STUDIO_CHANNELS
export const STUDIO_TARGETS = Object.keys(STUDIO_CHANNELS) as StudioTarget[]
export const STUDIO_LABELS: Readonly<Record<StudioTarget, string>> = {
  'room-light': 'Room lighting',
  'living-sky': 'Living sky',
  'glowing-trim': 'Glowing trim',
  'abyss-deep-swell': 'Abyssal kelp sway',
  'faerie-ferns-unfurl': 'Faerie fern unfurl',
  'neon-neko': 'Neon roof motion',
  'dream-cloud-sea': 'Theatre cloud swell',
}
export const STUDIO_SIGNALS = ['energy', 'intensity', 'build', 'height', 'calm', 'noteSure', 'active', 'beatSure'] as const
export type StudioChannelBinding = Readonly<{
  version: 1
  target: StudioTarget
  signal: typeof STUDIO_SIGNALS[number]
  gain: number
  smoothMs: number
  /** Fraction of the effect's original permitted swing, never an absolute peak. */
  limit?: number
}>
/** The selected binding plus independent overrides for the other channels.
 * Old single-binding profiles stay valid without migration. */
export type StudioBinding = StudioChannelBinding & Readonly<{ others?: readonly StudioChannelBinding[] }>
export const DEFAULT_STUDIO: StudioChannelBinding = { version: 1, target: 'room-light', signal: 'energy', gain: 1, smoothMs: 600 }

function parseChannel(input: unknown): StudioChannelBinding {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error('Invalid Studio binding')
  const b = input as StudioChannelBinding
  if (b.version !== 1 || !STUDIO_TARGETS.includes(b.target) || !STUDIO_SIGNALS.includes(b.signal)
    || !Number.isFinite(b.gain) || b.gain < 0 || b.gain > 1
    || !Number.isInteger(b.smoothMs) || b.smoothMs < 300 || b.smoothMs > 3000
    || (b.limit !== undefined && (!Number.isFinite(b.limit) || b.limit < 0 || b.limit > 1))) throw Error('Invalid Studio binding')
  return { version: 1, target: b.target, signal: b.signal, gain: b.gain, smoothMs: b.smoothMs,
    ...(b.limit === undefined ? {} : { limit: b.limit }) }
}

export function parseStudioBinding(input: unknown): StudioBinding | null {
  if (input === null) return null
  const first = parseChannel(input), others = (input as StudioBinding).others
  if (others === undefined) return first
  if (!Array.isArray(others) || others.length >= STUDIO_TARGETS.length) throw Error('Invalid Studio bindings')
  const parsed = others.map(value => {
    if (value && typeof value === 'object' && 'others' in value) throw Error('Nested Studio binding')
    return parseChannel(value)
  })
  if (new Set([first.target, ...parsed.map(b => b.target)]).size !== parsed.length + 1) throw Error('Duplicate Studio target')
  return parsed.length ? { ...first, others: parsed } : first
}

function allBindings(binding: StudioBinding | null | undefined): StudioChannelBinding[] {
  return binding ? [parseChannel(binding), ...(binding.others ?? [])] : []
}

/** Select a channel for editing without discarding already tuned channels. */
export function selectStudioTarget(binding: StudioBinding | null | undefined, target: StudioTarget): StudioBinding {
  const all = allBindings(binding), selected = all.find(b => b.target === target) ?? { ...DEFAULT_STUDIO, target }
  const others = all.filter(b => b.target !== target)
  return others.length ? { ...selected, others } : selected
}

/** Restore only the current channel; other overrides are preserved. */
export function resetStudioTarget(binding: StudioBinding | null | undefined): StudioBinding | null {
  const [first, ...others] = binding?.others ?? []
  return first ? (others.length ? { ...first, others } : first) : null
}

/** Only remaps existing budgeted channels. Preserve the original rest and
 * cap the peak inside its original range; smoothing can only slow a channel. */
export function studioChannel(id: string, name: string, channel: Channel, binding?: StudioBinding | null): Channel {
  const selected = binding?.target === id ? binding : binding?.others?.find(b => b.target === id)
  if (!selected || name !== STUDIO_CHANNELS[selected.target]) return channel
  const rest = channel.rest ?? 0
  const peak = rest + ((channel.peak ?? 1) - rest) * (selected.limit ?? 1)
  return { ...channel, peak, mix: { [selected.signal]: selected.gain }, up: Math.max(channel.up ?? 0, selected.smoothMs), down: Math.max(channel.down ?? 0, selected.smoothMs) }
}
