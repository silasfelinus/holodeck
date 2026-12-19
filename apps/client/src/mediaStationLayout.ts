// Styled media stations: simple primitive geometry around the cinema screen,
// one look per Nexus Port style kit (owner direction 2026-12-19: simple
// geometry, a rectangular prism is a fine screen). Pure data so the Quest 2
// budget can be unit tested; mediaStation.ts turns it into merged meshes.
import { nexusStyleKits } from '../../../packages/scene-protocol/style-kit.ts'
import type { StyleKit } from '../../../packages/scene-protocol/style-kit.ts'

export const STATION_STYLES = ['kind-robots-nexus', 'storybook-cottage', 'cyberpunk-operations', 'plain'] as const
export type StationStyle = typeof STATION_STYLES[number]
export const DEFAULT_STATION: StationStyle = 'kind-robots-nexus'
/** Quest 2 floor (72 FPS): few parts, and one draw call per material after merging. */
export const STATION_BUDGET = { parts: 24, materials: 4 }

export type StationMaterial = 'base' | 'accent' | 'trim' | 'glow'
type Vec3 = [number, number, number]
export type StationPart = {
  shape: 'box' | 'cylinder' | 'sphere'
  /** box: width/height/depth; cylinder: top diameter, height, bottom diameter; sphere: diameter x/y/z */
  size: Vec3
  /** Screen-local metres: x right, y up from the screen centre, z away from the viewer. */
  position: Vec3
  /** Euler radians. */
  rotation?: Vec3
  material: StationMaterial
}
export type StationLayout = { style: StationStyle; label: string; colors: Record<StationMaterial, string>; parts: StationPart[] }

export function isStationStyle(value: unknown): value is StationStyle {
  return typeof value === 'string' && (STATION_STYLES as readonly string[]).includes(value)
}
export function nextStationStyle(style: StationStyle): StationStyle {
  return STATION_STYLES[(STATION_STYLES.indexOf(style) + 1) % STATION_STYLES.length]!
}

const SCREEN_W = 4, SCREEN_H = 2.25
const kits = () => new Map(nexusStyleKits().map(kit => [kit.id, kit] as [string, StyleKit]))

export function stationLabel(style: StationStyle) {
  return style === 'plain' ? 'Plain screen' : kits().get(style)?.slots.display.label ?? style
}

/**
 * Parts for one station. `centreHeight` is how far the screen centre sits
 * above the floor (the room spawn's eye height); stands reach the floor.
 */
export function stationLayout(style: StationStyle, centreHeight: number): StationLayout {
  const kit = kits().get(style)
  const palette = kit?.palette ?? { base: '#1b1e26', accent: '#3a3f4c', trim: '#5a6070' }
  const colors = { base: palette.base, accent: palette.accent, trim: palette.trim, glow: palette.accent }
  const label = stationLabel(style)
  const h = Number.isFinite(centreHeight) ? Math.min(3, Math.max(SCREEN_H / 2 + 0.1, centreHeight)) : 1.6
  const floor = -h
  const bottom = -SCREEN_H / 2
  const standHeight = Math.max(0.05, bottom - floor - 0.06)
  const standY = floor + standHeight / 2
  // Every style keeps a dark prism behind the screen, so an idle station reads as a screen that is off.
  const bezel = (w: number, hgt: number, d: number, material: StationMaterial = 'base'): StationPart =>
    ({ shape: 'box', size: [SCREEN_W + w, SCREEN_H + hgt, d], position: [0, 0, d / 2 + 0.012], material })
  let parts: StationPart[]
  if (style === 'storybook-cottage') {
    const towerH = h + SCREEN_H / 2 + 0.35
    parts = [
      bezel(0.36, 0.36, 0.16),
      // Arched window crown over the frame, a cabinet below and two bookcases.
      { shape: 'cylinder', size: [SCREEN_W + 0.36, 0.16, SCREEN_W + 0.36], position: [0, SCREEN_H / 2 + 0.05, 0.09], rotation: [Math.PI / 2, 0, 0], material: 'base' },
      { shape: 'box', size: [SCREEN_W + 0.2, 0.1, 0.22], position: [0, bottom - 0.12, -0.02], material: 'trim' },
      { shape: 'box', size: [SCREEN_W + 0.4, standHeight, 0.6], position: [0, standY, 0.26], material: 'base' },
      ...[-1, 1].flatMap(side => [
        { shape: 'box', size: [0.72, towerH, 0.5], position: [side * 2.75, floor + towerH / 2, 0.2], material: 'base' } as StationPart,
        ...[0.25, 0.55, 0.85].map(f => ({ shape: 'box', size: [0.62, 0.05, 0.46], position: [side * 2.75, floor + towerH * f, 0.17], material: 'trim' }) as StationPart),
        { shape: 'sphere', size: [0.22, 0.28, 0.22], position: [side * 2.75, floor + towerH + 0.14, 0.2], material: 'glow' } as StationPart,
      ]),
      { shape: 'cylinder', size: [3.2, 0.02, 3.2], position: [0, floor + 0.01, -2.2], material: 'accent' },
    ]
    colors.glow = '#ffcf7a'
  } else if (style === 'kind-robots-nexus') {
    const pillarH = h + SCREEN_H / 2 + 0.2
    // A cinema lounge with a dark screen, warm timber, soft lamps and plant green.
    Object.assign(colors, { base: '#262e31', trim: '#ad8968', accent: '#638c66', glow: '#ffd6a0' })
    parts = [
      bezel(0.3, 0.3, 0.12, 'base'),
      // Glowing membrane rim, a seedpod pedestal and two ribbed pillars with leaf fins.
      { shape: 'box', size: [SCREEN_W + 0.42, 0.06, 0.08], position: [0, SCREEN_H / 2 + 0.17, -0.01], material: 'glow' },
      { shape: 'box', size: [SCREEN_W + 0.42, 0.06, 0.08], position: [0, bottom - 0.17, -0.01], material: 'glow' },
      { shape: 'cylinder', size: [1.3, standHeight, 1.9], position: [0, standY, 0.3], material: 'trim' },
      { shape: 'cylinder', size: [1.5, 0.08, 1.5], position: [0, bottom - 0.08, 0.3], material: 'glow' },
      ...[-1, 1].flatMap(side => [
        { shape: 'cylinder', size: [0.36, pillarH, 0.5], position: [side * 2.6, floor + pillarH / 2, 0.15], material: 'trim' } as StationPart,
        { shape: 'sphere', size: [0.42, 0.42, 0.42], position: [side * 2.6, floor + pillarH, 0.15], material: 'glow' } as StationPart,
        { shape: 'cylinder', size: [0.74, 0.48, 0.55], position: [side * 3.1, floor + 0.24, 0.3], material: 'trim' } as StationPart,
        { shape: 'sphere', size: [0.88, 1.28, 0.76], position: [side * 3.1, floor + 1.03, 0.3], material: 'accent' } as StationPart,
        { shape: 'sphere', size: [0.57, 0.72, 0.5], position: [side * 3.48, floor + 0.85, 0.27], material: 'accent' } as StationPart,
      ]),
      { shape: 'cylinder', size: [2.8, 0.015, 2.8], position: [0, floor + 0.008, -2.2], material: 'trim' },
      { shape: 'cylinder', size: [2.6, 0.02, 2.6], position: [0, floor + 0.012, -2.2], material: 'base' },
    ]
  } else if (style === 'cyberpunk-operations') {
    const panelH = SCREEN_H + 0.6
    parts = [
      bezel(0.3, 0.3, 0.18),
      // Neon top and bottom rails, angled side monitors, a low operator desk
      // (below the sightline to the screen's bottom edge) and a floor plate.
      { shape: 'box', size: [SCREEN_W + 0.3, 0.05, 0.06], position: [0, SCREEN_H / 2 + 0.17, -0.02], material: 'trim' },
      { shape: 'box', size: [SCREEN_W + 0.3, 0.05, 0.06], position: [0, bottom - 0.17, -0.02], material: 'glow' },
      { shape: 'box', size: [1.2, standHeight, 0.5], position: [0, standY, 0.3], material: 'base' },
      ...[-1, 1].flatMap(side => [
        { shape: 'box', size: [0.95, panelH, 0.1], position: [side * 2.62, 0.1, -0.25], rotation: [0, side * 0.5, 0], material: 'base' } as StationPart,
        { shape: 'box', size: [0.75, panelH - 0.3, 0.02], position: [side * 2.6, 0.1, -0.31], rotation: [0, side * 0.5, 0], material: 'accent' } as StationPart,
        { shape: 'box', size: [0.04, panelH, 0.06], position: [side * 3.1, 0.1, -0.02], rotation: [0, side * 0.5, 0], material: side < 0 ? 'trim' : 'glow' } as StationPart,
      ]),
      { shape: 'box', size: [3, 0.06, 0.7], position: [0, floor + 0.72, -1.25], material: 'base' },
      { shape: 'box', size: [3, 0.03, 0.04], position: [0, floor + 0.76, -1.6], material: 'glow' },
      { shape: 'box', size: [0.12, 0.7, 0.5], position: [-1.3, floor + 0.35, -1.25], material: 'base' },
      { shape: 'box', size: [0.12, 0.7, 0.5], position: [1.3, floor + 0.35, -1.25], material: 'base' },
      { shape: 'box', size: [5.6, 0.02, 3.4], position: [0, floor + 0.01, -1.6], material: 'base' },
      { shape: 'box', size: [5.6, 0.025, 0.03], position: [0, floor + 0.02, -3.3], material: 'glow' },
    ]
  } else parts = []
  return { style, label, colors, parts }
}
