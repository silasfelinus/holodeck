/** Primary tablet mode control. Starting an immersive session always needs its own gesture. */
export const AR_BUTTON = { x: 220, y: 18, width: 68, height: 54 } as const
export type ArButtonState = 'checking' | 'unavailable' | 'ready' | 'switching' | 'active' | 'failed'
export type ArControls = { state(): ArButtonState; press(): void }
export const arButtonLabel = (state: ArButtonState) => state === 'active' ? 'Exit AR' : state === 'switching' ? 'AR…' : 'AR'
export function arButtonHit(x: number, y: number) {
  const { x: left, y: top, width, height } = AR_BUTTON
  return x >= left && x < left + width && y >= top && y < top + height
}
export function arIntent(supported: boolean, busy: boolean, session: 'none' | 'vr' | 'ar') {
  if (!supported || busy) return 'wait'
  return session === 'none' ? 'enter-ar' : session === 'vr' ? 'end-vr' : 'end-ar'
}
export const hasPassthrough = (blend: string | undefined) => blend === 'alpha-blend' || blend === 'additive'
/** Default camera masks do not contain this bit. Normal rendering stays unchanged. */
export const AR_LAYER = 0x10000000
