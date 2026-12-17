// Measurements from the trusted asset validation pipeline, not from a
// client or the kit itself. This checks declared fit; it does not inspect
// artifact bytes, grant catalog access, or establish physical comfort.
import { parseScene } from './index.ts'
import type { AssetRef, Pose, Vec3 } from './index.ts'
import type { Manifestation } from './manifestation.ts'
import { bindStyleKit, parseStyleKit, resolveEquipmentVisual } from './style-kit.ts'
import type { EquipmentSlot, StyleKit, VisualChoice } from './style-kit.ts'

export type FitReceipt = {
  schemaVersion: 1
  asset: AssetRef
  artifactSha256: string
  kitId: string
  kitRevision: number
  slot: EquipmentSlot
  dimensions: Vec3
  mount: Pose | null
  surface: { width: number; height: number } | null
  handedness: 'left' | 'right' | null
  rigged: boolean
}
const slots = ['display', 'mirror', 'tablet', 'suit', 'left-glove', 'right-glove']
function record(v: unknown, keys: readonly string[]): Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(v))) throw Error('Invalid fit receipt')
  const row = v as Record<string, unknown>
  if (Object.keys(row).length !== keys.length || keys.some(k => !Object.hasOwn(row, k))) throw Error('Invalid fit fields')
  return row
}
function positive(v: unknown, max = 20): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0 || v > max) throw Error('Invalid measured dimension')
  return v
}
function matchesPose(measured: Pose, authored: Pose) {
  const distance = Math.hypot(...measured.position.map((v, i) => v - authored.position[i]!))
  const dot = Math.abs(measured.rotation.reduce((sum, v, i) => sum + v * authored.rotation[i]!, 0))
  // 1 cm and approximately 3 degrees. Quaternion signs are equivalent.
  return distance <= 0.01 && dot >= Math.cos(1.5 * Math.PI / 180)
}
function near(value: number, target: number, relative: number) {
  return Math.abs(value - target) <= target * relative
}

export function equipmentFitMatches(kit: StyleKit, slot: EquipmentSlot, asset: AssetRef,
    expectedDigest: string, value: unknown): boolean {
  try {
    const k = parseStyleKit(kit)
    const r = record(value, ['schemaVersion', 'asset', 'artifactSha256', 'kitId', 'kitRevision',
      'slot', 'dimensions', 'mount', 'surface', 'handedness', 'rigged'])
    const ref = record(r.asset, ['id', 'revision'])
    const bound = k.slots[slot]?.asset
    if (!slots.includes(slot) || !bound || bound.id !== asset.id || bound.revision !== asset.revision ||
        r.schemaVersion !== 1 || ref.id !== asset.id || ref.revision !== asset.revision ||
        typeof expectedDigest !== 'string' || !/^[0-9a-f]{64}$/.test(expectedDigest) ||
        r.artifactSha256 !== expectedDigest || r.kitId !== k.id || r.kitRevision !== k.revision ||
        r.slot !== slot || typeof r.rigged !== 'boolean' ||
        !Array.isArray(r.dimensions) || r.dimensions.length !== 3) return false
    const dimensions = Array.from(r.dimensions, v => positive(v))
    const mount = r.mount === null ? null : parseScene({
      spawn: r.mount, environment: { background: '#000000', ambient: 0 }, lights: [], objects: [],
    }).spawn
    const surface = r.surface === null ? null : record(r.surface, ['width', 'height'])
    const width = surface ? positive(surface.width) : 0
    const height = surface ? positive(surface.height) : 0
    // Necessary rotation-independent bounds for a planar rectangle inside
    // the measured box. A diagonal alone accepts a long needle as a screen.
    // The maximum orthogonal projection area of an axis-aligned box is
    // hypot(x*y, x*z, y*z). Inflate each dimension by the existing 1 cm
    // envelope tolerance, not the claimed surface. This is not a sufficient
    // fit proof; actual surface orientation/containment remains a mesh check.
    if (surface) {
      const [x, y, z] = dimensions.map(v => v + 0.01) as Vec3
      if (Math.hypot(width, height) > Math.hypot(x, y, z) ||
          width * height > Math.hypot(x * y, x * z, y * z)) return false
    }
    if (slot === 'display') {
      return r.handedness === null && !!mount && !!surface &&
        matchesPose(mount, k.screenMount.pose) && near(width / height, 16 / 9, 0.02) &&
        width >= 1.5 && width <= 6
    }
    if (slot === 'tablet') {
      return r.handedness === null && !!mount && !!surface &&
        matchesPose(mount, k.gripOffsets.tablet) &&
        near(width, 0.226, 0.05) && near(height, 0.156, 0.05) &&
        Math.max(...dimensions) <= 0.45
    }
    if (slot === 'left-glove' || slot === 'right-glove') {
      return r.handedness === (slot === 'left-glove' ? 'left' : 'right') &&
        !!mount && matchesPose(mount, k.gripOffsets[slot]) &&
        surface === null && Math.max(...dimensions) <= 0.3
    }
    if (slot === 'mirror') {
      return r.handedness === null && mount === null && !!surface &&
        width >= 0.3 && width <= 2.5 && height >= 0.6 && height <= 3.5 && height > width
    }
    return slot === 'suit' && r.handedness === null && mount === null &&
      surface === null && r.rigged === true && Math.max(...dimensions) <= 3
  } catch { return false }
}

// Existing entitlement and fallback policy stays authoritative. A trusted
// lookup must bind the verified artifact digest and measured receipt to the
// current asset revision; never accept a receipt supplied by the client.
export async function resolveFittedEquipment(
  manifestation: Manifestation, value: unknown, slot: EquipmentSlot, explicitlySelected: boolean,
  authorize: (asset: AssetRef) => Promise<boolean>,
  verifiedFit: (asset: AssetRef, slot: EquipmentSlot) => Promise<{ digest: string; receipt: unknown } | null>,
): Promise<VisualChoice> {
  const kit = bindStyleKit(manifestation, value)
  return resolveEquipmentVisual(kit, slot, explicitlySelected, authorize, async (name, asset) => {
    const fit = await verifiedFit(asset, name)
    if (fit === null || !equipmentFitMatches(kit, name, asset, fit.digest, fit.receipt)) return false
    // The fit lookup can be slow. Recheck current entitlement before returning
    // even the optional visual reference; this is not a persistent grant.
    return await authorize({ ...asset }) === true
  })
}
