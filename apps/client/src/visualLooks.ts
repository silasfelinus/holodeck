// Original, bounded material color grades. No imported Unreal shader code,
// arbitrary shader source, temporal effects or remote room changes.
export const LOOKS = {
  original: { label: 'Original', exposure: 1, contrast: 1, saturation: 0 },
  vivid: { label: 'Vivid', exposure: 1.05, contrast: 1.18, saturation: 30 },
  cinema: { label: 'Cinema', exposure: 0.88, contrast: 1.2, saturation: -15 },
  monochrome: { label: 'Monochrome', exposure: 1, contrast: 1.08, saturation: -100 },
} as const

export type LookId = keyof typeof LOOKS

export function isLookId(value: unknown): value is LookId {
  return typeof value === 'string' && Object.hasOwn(LOOKS, value)
}
