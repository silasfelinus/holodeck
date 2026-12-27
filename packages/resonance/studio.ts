import type { Channel } from './effects.ts'

export const STUDIO_TARGETS = ['room-light', 'living-sky', 'glowing-trim'] as const
export const STUDIO_SIGNALS = ['energy', 'intensity', 'build', 'height'] as const
export type StudioBinding = Readonly<{
  version: 1
  target: typeof STUDIO_TARGETS[number]
  signal: typeof STUDIO_SIGNALS[number]
  gain: number
  smoothMs: number
}>
export const DEFAULT_STUDIO: StudioBinding = { version: 1, target: 'room-light', signal: 'energy', gain: 1, smoothMs: 600 }

export function parseStudioBinding(input: unknown): StudioBinding | null {
  if (input === null) return null
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error('Invalid Studio binding')
  const b = input as StudioBinding
  if (b.version !== 1 || !STUDIO_TARGETS.includes(b.target) || !STUDIO_SIGNALS.includes(b.signal)
    || !Number.isFinite(b.gain) || b.gain < 0 || b.gain > 1
    || !Number.isInteger(b.smoothMs) || b.smoothMs < 300 || b.smoothMs > 3000) throw Error('Invalid Studio binding')
  return { version: 1, target: b.target, signal: b.signal, gain: b.gain, smoothMs: b.smoothMs }
}

/** Only remaps the input of already budgeted, flash-limited channels. */
export function studioChannel(id: string, name: string, channel: Channel, binding?: StudioBinding | null): Channel {
  if (!binding || binding.target !== id || name !== (id === 'glowing-trim' ? 'glow' : 'brightness')) return channel
  return { ...channel, mix: { [binding.signal]: binding.gain }, up: Math.max(channel.up ?? 0, binding.smoothMs), down: Math.max(channel.down ?? 0, binding.smoothMs) }
}
