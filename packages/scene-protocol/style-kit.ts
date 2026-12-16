import { parseScene, SceneError } from './index.ts'
import type { AssetRef, Pose } from './index.ts'
import { parseManifestation } from './manifestation.ts'
import type { Manifestation } from './manifestation.ts'
import type { ModelFamily } from './nexus-port.ts'

export const STYLE_SLOTS = [
  'arrival', 'workstation', 'seating', 'architecture', 'focal', 'display', 'mirror',
  'tablet', 'suit', 'left-glove', 'right-glove',
] as const
export type StyleSlot = typeof STYLE_SLOTS[number]
export type EquipmentSlot = Exclude<StyleSlot, Exclude<ModelFamily, 'display' | 'mirror'>>
export type SlotBinding = { label: string; asset: AssetRef | null }
export type StyleKit = {
  schemaVersion: 1
  id: string
  revision: number
  palette: { base: string; accent: string; trim: string }
  slots: Record<StyleSlot, SlotBinding>
  screenMount: { pose: Pose; aspect: '16:9' }
  gripOffsets: Record<'tablet' | 'left-glove' | 'right-glove', Pose>
}
export type Fallback = 'existing-screen' | 'existing-tablet' | 'controller-glove' |
  'unchanged-avatar' | 'no-mirror-model'
const equipmentFallbacks: Record<EquipmentSlot, Fallback> = {
  display: 'existing-screen', mirror: 'no-mirror-model', tablet: 'existing-tablet',
  suit: 'unchanged-avatar', 'left-glove': 'controller-glove', 'right-glove': 'controller-glove',
}
export type VisualChoice =
  { kind: 'asset'; asset: AssetRef } |
  { kind: 'fallback'; fallback: Fallback; reason: 'unassigned' | 'unavailable' | 'not-selected' }
function invalid(message: string): never { throw new SceneError('invalid', message) }
function exact(value: unknown, fields: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(value))) invalid('Expected style-kit object')
  const row = value as Record<string, unknown>
  if (Object.keys(row).length !== fields.length ||
      fields.some(key => !Object.hasOwn(row, key))) invalid('Missing or unknown style-kit fields')
  return row
}
function identifier(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(value)) invalid('Invalid style-kit identifier')
  return value
}
function revision(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) invalid('Invalid style-kit revision')
  return value
}
function label(value: unknown): string {
  if (typeof value !== 'string' || !value.trim() || value.length > 100 ||
      /[\u0000-\u001f\u007f]/.test(value)) invalid('Invalid style-kit label')
  return value.trim()
}
function color(value: unknown): string {
  if (typeof value !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(value)) invalid('Invalid material color')
  return value.toLowerCase()
}
function binding(value: unknown): SlotBinding {
  const b = exact(value, ['label', 'asset'])
  const a = b.asset === null ? null : exact(b.asset, ['id', 'revision'])
  return { label: label(b.label), asset: a === null ? null : { id: identifier(a.id), revision: revision(a.revision) } }
}
function localPose(value: unknown, limit: number): Pose {
  const p = parseScene({
    spawn: value, environment: { background: '#000000', ambient: 0 }, lights: [], objects: [],
  }).spawn
  if (Math.hypot(...p.position) > limit) invalid('Style-kit local offset outside bounds')
  return p
}
export function parseStyleKit(value: unknown): StyleKit {
  const k = exact(value, ['schemaVersion', 'id', 'revision', 'palette', 'slots', 'screenMount', 'gripOffsets'])
  if (k.schemaVersion !== 1) invalid('Unsupported style-kit schema')
  const palette = exact(k.palette, ['base', 'accent', 'trim'])
  const slots = exact(k.slots, STYLE_SLOTS)
  const screen = exact(k.screenMount, ['pose', 'aspect'])
  if (screen.aspect !== '16:9') invalid('Unsupported screen aspect')
  const grips = exact(k.gripOffsets, ['tablet', 'left-glove', 'right-glove'])
  return {
    schemaVersion: 1, id: identifier(k.id), revision: revision(k.revision),
    palette: { base: color(palette.base), accent: color(palette.accent), trim: color(palette.trim) },
    slots: Object.fromEntries(STYLE_SLOTS.map(slot => [slot, binding(slots[slot])])) as StyleKit['slots'],
    screenMount: { pose: localPose(screen.pose, 2), aspect: '16:9' },
    gripOffsets: {
      tablet: localPose(grips.tablet, 0.3), 'left-glove': localPose(grips['left-glove'], 0.3),
      'right-glove': localPose(grips['right-glove'], 0.3),
    },
  }
}
export function bindStyleKit(manifestation: Manifestation, value: unknown): StyleKit {
  const m = parseManifestation(manifestation)
  const k = parseStyleKit(value)
  if (m.styleKit.id !== k.id || m.styleKit.revision !== k.revision) {
    throw new SceneError('conflict', 'Style-kit revision does not match manifestation')
  }
  return k
}
// Optional VISUAL selection only. The caller supplies fresh catalog entitlement
// and verified fit/rig/surface compatibility for the exact slot and asset revision.
// Do not use this to activate world geometry or authorize media or avatar state.
export async function resolveEquipmentVisual(
  value: unknown, slot: EquipmentSlot, explicitlySelected: boolean,
  authorize: (asset: AssetRef) => Promise<boolean>,
  compatible: (slot: EquipmentSlot, asset: AssetRef) => Promise<boolean>,
): Promise<VisualChoice> {
  const kit = parseStyleKit(value)
  if (!Object.hasOwn(equipmentFallbacks, slot)) invalid('Unknown equipment slot')
  const fallback = equipmentFallbacks[slot]
  if (slot === 'suit' && explicitlySelected !== true) {
    return { kind: 'fallback', fallback, reason: 'not-selected' }
  }
  const asset = kit.slots[slot].asset
  if (asset === null) return { kind: 'fallback', fallback, reason: 'unassigned' }
  try {
    if (await authorize({ ...asset }) === true && await compatible(slot, { ...asset }) === true) {
      return { kind: 'asset', asset: { ...asset } }
    }
  } catch {
    // A failed entitlement/compatibility lookup must never expose the asset.
  }
  return { kind: 'fallback', fallback, reason: 'unavailable' }
}

const identityPose = (): Pose => ({ position: [0, 0, 0], rotation: [0, 0, 0, 1] })
function draft(id: string, palette: StyleKit['palette'], labels: Record<StyleSlot, string>): StyleKit {
  // No fake asset identifiers. Neutral local poses preserve existing input
  // geometry until the delivered meshes have measured grip and surface fit.
  return parseStyleKit({
    schemaVersion: 1, id, revision: 1, palette,
    slots: Object.fromEntries(STYLE_SLOTS.map(slot => [slot, { label: labels[slot], asset: null }])),
    screenMount: { pose: identityPose(), aspect: '16:9' },
    gripOffsets: { tablet: identityPose(), 'left-glove': identityPose(), 'right-glove': identityPose() },
  })
}
export function nexusStyleKits(): StyleKit[] {
  return [
    draft('storybook-cottage', { base: '#79563e', accent: '#6c9a68', trim: '#d9ad64' }, {
      arrival: 'Carved enchanted doorway', workstation: 'Handcrafted worktable',
      seating: 'Fireplace reading bench', architecture: 'Crooked timber bay',
      focal: 'Lantern tree', display: 'Enchanted viewing window', mirror: 'Ornate dressing mirror',
      tablet: 'Illustrated grimoire', suit: 'Woodland adventurer outfit',
      'left-glove': 'Left adventurer glove', 'right-glove': 'Right adventurer glove',
    }),
    draft('kind-robots-nexus', { base: '#263c58', accent: '#58dbc6', trim: '#e0f3d9' }, {
      arrival: 'Petal-shell portal', workstation: 'Living seedpod console',
      seating: 'Curved pod lounge', architecture: 'Ribbed organic bay',
      focal: 'Botanical reactor', display: 'Organic display membrane', mirror: 'Reflective dressing pod',
      tablet: 'Living touchscreen', suit: 'Biotech exploration suit',
      'left-glove': 'Left biomechanical gauntlet', 'right-glove': 'Right biomechanical gauntlet',
    }),
    draft('cyberpunk-operations', { base: '#21273e', accent: '#70caff', trim: '#ff6ac8' }, {
      arrival: 'Industrial elevator gate', workstation: 'Wraparound monitor desk',
      seating: 'Modular sectional', architecture: 'Steel-glass bay',
      focal: 'Stacked holo-sign', display: 'Wall-sized monitor', mirror: 'Digital dressing station',
      tablet: 'Futuristic datapad', suit: 'Neon streetwear',
      'left-glove': 'Left illuminated tech glove', 'right-glove': 'Right illuminated tech glove',
    }),
  ]
}
