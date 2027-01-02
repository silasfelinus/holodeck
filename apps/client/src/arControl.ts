import type { ArGymSetup } from './arGymSetup.ts'
import type { ArRoomControl } from './arRoomTablet.ts'
import type { ArTargetsControl } from './arTargetsTablet.ts'

/** Primary tablet mode control. Starting an immersive session always needs its own gesture. */
export const AR_BUTTON = { x: 220, y: 18, width: 68, height: 54 } as const
export type ArButtonState = 'checking' | 'unavailable' | 'ready' | 'switching' | 'active' | 'active-ar-only' | 'in-vr' | 'to-ar' | 'to-vr' | 'failed'
export type ArHorror = 'off' | 'eerie' | 'frightening'
export type ArComfort = { reducedMotion: boolean; creatureDensity: number; horror: ArHorror; flashes: boolean }
export type ArControls = {
  state(): ArButtonState
  press(): void
  clearEffects?(): void
  room?(): ArRoomControl
  /** Whether the tablet shows the room's page just now. */
  roomOpen?(open: boolean): void
  gym?: Pick<ArGymSetup, 'open' | 'press' | 'view'>
  scan?(): { label: string; press(): void; canSave: boolean; save(): void }
  targets?(): ArTargetsControl
  comfort?(): ArComfort
  setComfort?(value: Partial<ArComfort>): void
}
export const isActiveAR = (state: ArButtonState) => state === 'active' || state === 'active-ar-only'
export const arButtonLabel = (state: ArButtonState) => ({
  checking: 'AR', unavailable: 'AR', ready: 'AR', switching: 'AR', active: 'VR',
  'active-ar-only': 'AR', 'in-vr': 'AR', 'to-ar': 'AR', 'to-vr': 'VR', failed: 'AR',
}[state])
export function arButtonHit(x: number, y: number) {
  const { x: left, y: top, width, height } = AR_BUTTON
  return x >= left && x < left + width && y >= top && y < top + height
}
export function arIntent(supported: boolean, busy: boolean, session: 'none' | 'vr' | 'ar', next?: 'vr' | 'ar') {
  if (!supported || busy) return 'wait'
  return session === 'none' ? (next === 'vr' ? 'enter-vr' : 'enter-ar') : session === 'vr' ? 'end-vr' : 'end-ar'
}
export const hasPassthrough = (blend: string | undefined) => blend === 'alpha-blend' || blend === 'additive'
/** Default camera masks do not contain this bit. Normal rendering stays unchanged. */
export const AR_LAYER = 0x10000000
