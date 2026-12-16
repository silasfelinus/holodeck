// Cosmetic layout only: the boss remains a single authoritative enemy ID.
// Six armor plates fall away in a deterministic order as the boss loses HP.
export type BossPlate = { x: number; y: number; z: number; visible: boolean }
const plateOffsets = [
  [0, 0.72, 0], [-0.72, 0, 0], [0.72, 0, 0],
  [0, -0.72, 0], [0, 0, -0.72], [0, 0, 0.72],
] as const
export const BOSS_PLATES = plateOffsets.length
export function bossPlates(hp: number, maxHp: number): BossPlate[] {
  const healthy = Number.isFinite(hp) && Number.isFinite(maxHp) && maxHp > 0
  const fraction = healthy ? Math.max(0, Math.min(1, hp / maxHp)) : 0
  const remaining = Math.ceil(fraction * BOSS_PLATES)
  return plateOffsets.map(([x, y, z], i) => ({ x, y, z, visible: i >= BOSS_PLATES - remaining }))
}
