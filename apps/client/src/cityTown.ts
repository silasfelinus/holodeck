// The town in the city: a front for every Kind Robots game and Holodeck room, and
// a ring of signs round the middle of the crossing (packages/superfamous/town.ts
// says what stands where). Every picture of the town is on three sheets, so all of
// it is a handful of meshes; the real game is played on one screen that waits at
// whichever front the visitor is nearest.
import { DynamicTexture, Mesh, Quaternion, Texture, VertexData } from '@babylonjs/core'
import type { PickingInfo, Ray, Scene, ShaderMaterial, TransformNode } from '@babylonjs/core'
import type { GameId } from '../../../packages/scene-protocol/games.ts'
import type { CityPlan, Panel, Part, Vec3 } from '../../../packages/superfamous/plan.ts'
import { castCity } from '../../../packages/superfamous/shape.ts'
import type { Cast } from '../../../packages/superfamous/shape.ts'
import { AVENUES, PLACES, RING, spotOf } from '../../../packages/superfamous/town.ts'
import type { Avenue, TownPlace } from '../../../packages/superfamous/town.ts'
import { FRONT, town } from '../../../packages/superfamous/townFronts.ts'
import type { Cell, Ctx } from './cityArt'
import { paperMaterial } from './cityShaders'
import type { GameCard, GameSurface } from './gameSurface'

const DISPLAY = 'Impact, "Arial Narrow Bold", sans-serif', BODY = '"Trebuchet MS", Arial, sans-serif'
const DARK = '#120626', MAX_BYTES = 1024 * 1024
/** One sheet each for the fronts' pictures, the names and the ring's signs: a cell is `w` by `h`, `across` of them to a row. */
const SHEETS = {
  scenes: { w: 256, h: 160, across: 8, extra: 0 },
  names: { w: 512, h: 113, across: 4, extra: 4 },
  ring: { w: 341, h: 196, across: 6, extra: 0 },
} as const
type SheetName = keyof typeof SHEETS
const sizeOf = (name: SheetName) => { const { w, h, across, extra } = SHEETS[name]; return { width: w * across, height: h * Math.ceil((PLACES.length + extra) / across) } }
const cellOf = (name: SheetName, i: number): Cell => { const { w, h, across } = SHEETS[name]; return [i % across * w, Math.floor(i / across) * h, w, h] }

const AVENUE_ORDER = Object.keys(AVENUES) as Avenue[]

/** Kind Robots' own pictures, through this page's /kr-play proxy. One that does not come leaves the painted card. */
async function picture(path: string): Promise<ImageBitmap | null> {
  try {
    const res = await fetch(`/kr-play/${path}.webp`, { credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(25_000) })
    if (!res.ok || !res.headers.get('Content-Type')?.startsWith('image/webp')) return null
    const blob = await res.blob()
    return blob.size && blob.size <= MAX_BYTES ? await createImageBitmap(blob) : null
  } catch { return null }
}
/** Fills a cell with a picture, its middle kept. */
function cover(c: Ctx, image: ImageBitmap, [x, y, w, h]: Cell) {
  const k = Math.max(w / image.width, h / image.height), sw = w / k, sh = h / k
  c.drawImage(image, (image.width - sw) / 2, (image.height - sh) * 0.4, sw, sh, x, y, w, h)
}
/** Letters that are never wider than this. */
function fit(c: Ctx, text: string, size: number, width: number, weight = '900', face = DISPLAY) {
  c.font = `${weight} ${size}px ${face}`
  const wide = c.measureText(text).width
  if (wide > width) c.font = `${weight} ${Math.floor(size * width / wide)}px ${face}`
}
function wash(c: Ctx, color: string, [x, y, w, h]: Cell) {
  c.fillStyle = DARK; c.fillRect(x, y, w, h)
  const g = c.createLinearGradient(x, y, x + w, y + h)
  g.addColorStop(0, color + 'cc'); g.addColorStop(1, color + '22'); c.fillStyle = g; c.fillRect(x, y, w, h)
  // Rays, as on a comic's cover.
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = '#ffffff14'
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; c.beginPath(); c.moveTo(x + w / 2, y + h * 0.55); c.arc(x + w / 2, y + h * 0.55, w, a, a + Math.PI / 12); c.fill() }
  c.restore()
}

/** A look into a room that has no picture of its own: a corridor of its colour, with what it is for at the end. */
function vista(c: Ctx, place: TownPlace, cell: Cell) {
  wash(c, place.color, cell)
  const [x, y, w, h] = cell, cx = x + w / 2, cy = y + h * 0.46
  c.strokeStyle = place.color; c.lineWidth = Math.max(1, h / 90)
  for (const k of [1, 0.72, 0.52, 0.38]) c.strokeRect(cx - h * 0.62 * k, cy - h * 0.56 * k, h * 1.24 * k, h * 1.1 * k)
  const box = (dx: number, dy: number, size: number, color: string, wide = 1) => { c.fillStyle = color; c.fillRect(cx + dx * h - size * wide * h / 2, cy + dy * h - size * h / 2, size * wide * h, size * h) }
  if (place.id === 'media-room') { box(0, -0.04, 0.24, '#fff6e8', 1.6); c.fillStyle = place.color; c.beginPath(); c.moveTo(cx - h * 0.045, cy - h * 0.11); c.lineTo(cx + h * 0.075, cy - h * 0.04); c.lineTo(cx - h * 0.045, cy + h * 0.03); c.fill() }
  else if (place.id === 'cube-world') for (const [dx, dy, size, color] of [[-0.13, 0.1, 0.15, '#5fe0e6'], [0.12, 0.12, 0.13, '#ffd23f'], [0, -0.09, 0.14, '#ff7a59'], [0.17, -0.16, 0.08, '#fff6e8'], [-0.18, -0.2, 0.07, '#fff6e8']] as const) box(dx, dy, size, color)
  else for (let i = 0; i < 9; i++) box((i % 3 - 1) * 0.14, (Math.floor(i / 3) - 1) * 0.13 - 0.04, 0.1, ['#ffdca3', '#5fe0e6', '#ff5fa2', '#b06cff'][i * 5 % 4]!, 1.2)
}

export type TownHost = {
  scene: Scene; root: TransformNode; plan: CityPlan
  wall(): ShaderMaterial
  mesh(cast: Cast, name: string): Mesh
  /** Something that moves, from its parts. */
  thing(name: string, parts: readonly Part[]): Mesh
}

export class CityTown {
  readonly plan = town()
  /** The real game, at whichever front they are. */
  surface: GameSurface | null = null
  private at: TownPlace | null = null
  private ring: Mesh | null = null
  private frame: Mesh | null = null
  private readonly home: Record<'roof' | 'shut' | 'ajar', Mesh[]> = { roof: [], shut: [], ajar: [] }
  private homeIs = ''
  private pointed = -1
  private pointedAt = 0
  private readonly sheets = {} as Record<SheetName, DynamicTexture>
  private readonly stale = new Set<SheetName>()
  private loading: Promise<void> | null = null
  private poster: { id: string; image: ImageBitmap | null } | null = null
  private seconds = 0
  /** Pictures that have come, for support and the smoke test. */
  hung = 0

  private readonly host: TownHost
  constructor(host: TownHost) { this.host = host }

  *build(): Generator<void, Mesh[]> {
    const { host, plan } = this, still: Mesh[] = []
    for (const cast of castCity({ ...host.plan, parts: plan.parts, lamps: plan.lamps, screens: [] })) { const mesh = host.mesh(cast, 'city-town-' + cast.name); mesh.material = host.wall(); mesh.metadata = { seenFrom: 150 }; still.push(mesh); yield }
    for (const piece of ['roof', 'shut', 'ajar'] as const) {
      this.home[piece] = [...castCity({ ...host.plan, parts: plan.house[piece], lamps: plan.lamps, screens: [] })].map(cast => { const mesh = host.mesh(cast, 'city-house-' + piece); mesh.material = host.wall(); mesh.metadata = { seenFrom: piece === 'roof' ? 250 : 90 }; return mesh })
      still.push(...this.home[piece])
    }
    this.house('shut')
    yield
    for (const name of ['scenes', 'names', 'ring'] as const) { this.sheets[name] = this.sheet(name); yield }
    const index = (id: string) => PLACES.findIndex(place => place.id === id)
    // A doorway shows an upright slice of its picture.
    const upright = ([x, y, w, h]: Cell, panel: Panel): Cell => { const wide = Math.min(w, h * panel.width / panel.height); return [x + (w - wide) / 2, y, wide, h] }
    still.push(
      this.panels('scenes', plan.screens.map(panel => ({ panel, cell: upright(cellOf('scenes', index(panel.place)), panel) })), 90),
      this.panels('names', [...plan.names.map(panel => ({ panel, cell: cellOf('names', index(panel.place)) })), ...plan.avenues.map(panel => ({ panel, cell: cellOf('names', PLACES.length + AVENUE_ORDER.indexOf(panel.avenue)) }))], 170),
    )
    yield
    this.ring = this.panels('ring', plan.ring.map(({ place, at, yaw }) => ({ panel: { at, yaw, width: RING.wide, height: RING.tall }, cell: cellOf('ring', index(place.id)) })), 60, RING.tilt)
    this.ring.isPickable = true
    still.push(this.ring)
    const w = RING.wide / 2 + 0.06, h = RING.tall / 2 + 0.06, bar = (at: Vec3, size: Vec3): Part => ({ shape: 'box', at, size, color: '#ffffff', look: 'glow' })
    this.frame = host.thing('town-frame', [bar([0, h, 0], [w * 2 + 0.08, 0.07, 0.05]), bar([0, -h - 0.07, 0], [w * 2 + 0.08, 0.07, 0.05]), bar([w, -h, 0], [0.07, h * 2, 0.05]), bar([-w, -h, 0], [0.07, h * 2, 0.05])])
    this.frame.setEnabled(false)
    return still
  }
  private sheet(name: SheetName) {
    const { width, height } = sizeOf(name), texture = new DynamicTexture('city-town-' + name, { width, height }, this.host.scene, true)
    texture.anisotropicFilteringLevel = 4; texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE
    const c = texture.getContext() as Ctx
    c.fillStyle = DARK; c.fillRect(0, 0, width, height)
    PLACES.forEach((_, i) => this.paint(c, name, i, null))
    if (name === 'names') AVENUE_ORDER.forEach((avenue, i) => {
      const [x, y, w, h] = cellOf('names', PLACES.length + i), { name: said, color } = AVENUES[avenue]
      c.fillStyle = DARK; c.fillRect(x, y, w, h); c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle'; fit(c, said, 84, w - 40); c.fillText(said, x + w / 2, y + h / 2 + 4)
    })
    texture.update(true)
    return texture
  }
  private paint(c: Ctx, name: SheetName, i: number, image: ImageBitmap | null) {
    const place = PLACES[i]!, cell = cellOf(name, i), [x, y, w, h] = cell
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip()
    c.textAlign = 'center'; c.textBaseline = 'middle'
    if (name === 'names') {
      c.fillStyle = DARK; c.fillRect(x, y, w, h)
      if (image) { const k = Math.min((w - 12) / image.width, (h - 8) / image.height); c.drawImage(image, x + (w - image.width * k) / 2, y + (h - image.height * k) / 2, image.width * k, image.height * k) }
      else { fit(c, place.name, 88, w - 36); c.lineWidth = 7; c.strokeStyle = place.color; c.shadowColor = place.color; c.shadowBlur = 18; c.strokeText(place.name, x + w / 2, y + h / 2 + 4); c.shadowBlur = 0; c.fillStyle = '#fff6e8'; c.fillText(place.name, x + w / 2, y + h / 2 + 4) }
      c.restore(); return
    }
    if (image) cover(c, image, cell); else if (place.door.kind === 'room') vista(c, place, cell); else wash(c, place.color, cell)
    if (name === 'scenes') {
      if (!image && place.door.kind !== 'room') { fit(c, place.name, 44, w - 24); c.fillStyle = '#ffffff'; c.fillText(place.name, x + w / 2, y + h * 0.5) }
      c.restore(); return
    }
    const g = c.createLinearGradient(x, y + h * 0.36, x, y + h); g.addColorStop(0, '#12062600'); g.addColorStop(0.55, '#120626e0'); g.addColorStop(1, DARK); c.fillStyle = g; c.fillRect(x, y + h * 0.36, w, h * 0.64)
    fit(c, place.name, 50, w - 22); c.fillStyle = '#ffffff'; c.fillText(place.name, x + w / 2, y + h - 34)
    const far = `${this.plan.ring.find(sign => sign.place.id === place.id)!.metres} m`
    c.font = `700 25px ${BODY}`; const wide = c.measureText(far).width + 20
    c.fillStyle = place.color; c.fillRect(x + w - wide, y, wide, 36); c.fillStyle = DARK; c.fillText(far, x + w - wide / 2, y + 19)
    c.restore()
  }
  private panels(name: SheetName, list: readonly { panel: Panel; cell: Cell }[], seenFrom: number, tilt = 0) {
    const positions: number[] = [], uvs: number[] = [], indices: number[] = [], { width, height } = sizeOf(name), up = Math.cos(tilt), out = Math.sin(tilt)
    for (const { panel: { at, yaw, width: w, height: h }, cell: [cx, cy, cw, ch] } of list) {
      const rx = -Math.cos(yaw), rz = Math.sin(yaw), base = positions.length / 3
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        // Tilted, the top edge leans out over whoever looks up at it.
        const lean = b * h / 2 * out
        positions.push(at[0] + rx * a * w / 2 + Math.sin(yaw) * lean, at[1] + b * h / 2 * up, at[2] + rz * a * w / 2 + Math.cos(yaw) * lean)
        uvs.push((cx + (a > 0 ? cw - 1 : 1)) / width, 1 - (cy + (b > 0 ? 1 : ch - 1)) / height)
      }
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
    }
    const mesh = new Mesh('city-town-' + name, this.host.scene), data = new VertexData()
    data.positions = positions; data.uvs = uvs; data.indices = indices; data.applyToMesh(mesh)
    mesh.parent = this.host.root; mesh.isPickable = false; mesh.metadata = { seenFrom }
    const material = paperMaterial(this.host.scene, 'town-' + name, 1.08)
    material.setTexture('picture', this.sheets[name]); material.setVector2('shift', { x: 0, y: 0 } as never)
    mesh.material = material
    return mesh
  }

  /** Fetches the pictures, near places first and a few at a time. */
  private hang() {
    this.loading ??= (async () => {
      const near = this.plan.ring.map(({ place, metres }) => ({ i: PLACES.indexOf(place), metres })).sort((a, b) => a.metres - b.metres), next = near.values()
      const one = async () => {
        for (const { i } of next) {
          const { art, title } = PLACES[i]!, scene = art ? await picture(art) : null, name = title ? await picture(title) : null
          if (scene) { for (const sheet of ['scenes', 'ring'] as const) { this.paint(this.sheets[sheet].getContext() as Ctx, sheet, i, scene); this.stale.add(sheet) } scene.close(); this.hung++ }
          if (name) { this.paint(this.sheets.names.getContext() as Ctx, 'names', i, name); this.stale.add('names'); name.close() }
        }
      }
      await Promise.all(Array.from({ length: 4 }, one))
      this.sentAt = -99
    })()
  }
  private sentAt = 0
  /** A changed sheet goes to the graphics chip whole, which a headset can feel: one at a time, and seldom. */
  private send() {
    if (!this.stale.size || this.seconds - this.sentAt < 2.5) return
    const [name] = this.stale
    this.stale.delete(name!); this.sheets[name!].update(true); this.sentAt = this.seconds
  }

  /** The Space Couch's house: shut up from far off, its door open on the room, or with its roof out of the couch's way. */
  house(now: 'shut' | 'open' | 'round') {
    if (this.homeIs === now) return
    this.homeIs = now
    const show = { roof: now !== 'round', shut: now === 'shut', ajar: now !== 'shut' }
    for (const piece of ['roof', 'shut', 'ajar'] as const) for (const mesh of this.home[piece]) mesh.setEnabled(show[piece])
  }
  /** The front they stand at, if it plays a game. */
  get playing() { return this.at }
  update(here: Vec3, seconds: number, away: boolean) {
    this.seconds += seconds
    this.hang(); this.send()
    if (this.frame && this.seconds - this.pointedAt > 0.12 && this.pointed >= 0) { this.pointed = -1; this.frame.setEnabled(false) }
    this.attend(here, away)
  }
  private attend(here: Vec3, away: boolean) {
    const { surface } = this
    if (!surface) return
    const far = (id: string) => { const screen = this.plan.screens.find(s => s.place === id)!, dx = here[0] - screen.at[0], dz = here[2] - screen.at[2]; return dx * Math.sin(screen.yaw) + dz * Math.cos(screen.yaw) < 0 ? Infinity : Math.hypot(dx, here[1] - screen.at[1], dz) }
    const now = this.at ? far(this.at.id) : Infinity
    if (!this.at || (now > 9 && !(surface.playing && now < 14))) {
      let best: TownPlace | null = null, least = 8
      for (const { place: id } of this.plan.screens) { const place = PLACES.find(p => p.id === id)!; if (place.door.kind !== 'game') continue; const metres = far(id); if (metres < least) { least = metres; best = place } }
      if (best !== this.at) this.open(best)
    }
    surface.active = !!this.at && !away && far(this.at.id) < 6
  }
  private open(place: TownPlace | null) {
    const surface = this.surface!
    this.at = place
    surface.root.setEnabled(!!place)
    this.poster?.image?.close(); this.poster = null
    if (!place || place.door.kind !== 'game') return
    const { at: [x, y, z], yaw } = this.plan.screens.find(s => s.place === place.id)!
    surface.root.position.set(x + Math.sin(yaw) * 0.02, y, z + Math.cos(yaw) * 0.02)
    // A surface is seen from its own -z.
    surface.root.rotation.set(0, yaw + Math.PI, 0)
    this.poster = { id: place.id, image: null }
    surface.show(place.door.game as GameId, (c, card) => this.card(c as unknown as Ctx, place, card))
    if (place.art) void picture(place.art).then(image => { if (this.poster?.id !== place.id) { image?.close(); return } this.poster.image = image; if (image) surface.repaint() })
  }
  private card(c: Ctx, place: TownPlace, card: GameCard) {
    const cell: Cell = [0, 0, 1280, 800], image = this.poster?.image
    if (image) cover(c, image, cell); else wash(c, place.color, cell)
    const g = c.createLinearGradient(0, 430, 0, 800); g.addColorStop(0, '#12062600'); g.addColorStop(0.5, '#120626d8'); g.addColorStop(1, DARK); c.fillStyle = g; c.fillRect(0, 430, 1280, 370)
    c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = '#ffffff'; fit(c, card.title, 104, 760); c.fillText(card.title, 48, 650)
    c.fillStyle = '#e8dcff'; fit(c, place.line, 38, 760, '600', BODY); c.fillText(place.line, 50, 735)
    c.font = `900 50px ${DISPLAY}`; const wide = Math.min(420, c.measureText(card.line).width + 64)
    c.fillStyle = place.color; c.fillRect(1240 - wide, 610, wide, 92); c.textAlign = 'center'; c.fillStyle = DARK; c.fillText(card.line, 1240 - wide / 2, 658, wide - 30)
    c.fillStyle = '#e8dcff'; fit(c, card.note, 26, 430, '600', BODY); c.textAlign = 'right'; c.fillText(card.note, 1240, 742)
  }

  /** The sign of the ring under a ray, for somebody who stands inside it. */
  aim(ray: Ray, here: Vec3 | null): PickingInfo | null {
    if (!this.ring?.isEnabled() || !here || Math.hypot(here[0], here[2]) > RING.radius - 0.5 || here[1] > 9) return null
    const hit = ray.intersectsMesh(this.ring as never)
    if (!hit.hit) return null
    hit.pickedMesh ??= this.ring
    return hit
  }
  signOf(info: PickingInfo | null | undefined, here: Vec3 | null): TownPlace | null {
    if (!info?.hit || info.pickedMesh !== this.ring || !here || Math.hypot(here[0], here[2]) > RING.radius - 0.5) return null
    return this.plan.ring[Math.floor(info.faceId / 2)]?.place ?? null
  }
  /** Lights the frame of the sign somebody points at. */
  point(info: PickingInfo | null | undefined) {
    if (!info?.hit || info.pickedMesh !== this.ring || !this.frame) return
    const i = Math.floor(info.faceId / 2), sign = this.plan.ring[i]
    this.pointedAt = this.seconds
    if (!sign || i === this.pointed) return
    this.pointed = i
    this.frame.position.set(...sign.at)
    this.frame.rotationQuaternion = Quaternion.RotationYawPitchRoll(sign.yaw, RING.tilt, 0)
    this.frame.setEnabled(true)
  }
  /** The doorway of a room somebody has just walked into. */
  entered([x, y, z]: Vec3): TownPlace | null {
    if (y > 4) return null
    for (const place of PLACES) {
      if (place.door.kind !== 'room') continue
      const dx = x - place.at[0], dz = z - place.at[1], s = Math.sin(place.yaw), c = Math.cos(place.yaw)
      if (Math.abs(dx * c - dz * s) < FRONT.door.width / 2 && dx * s + dz * c < 0.85 && dx * s + dz * c > -0.5) return place
    }
    return null
  }
  /** Out in front of a room's door, its back to it. */
  outside(place: TownPlace) { const { feet, look } = spotOf(place); return { feet, look: [feet[0] * 2 - look[0], look[1], feet[2] * 2 - look[2]] as Vec3 } }
  dispose() { for (const sheet of Object.values(this.sheets)) sheet.dispose(); this.poster?.image?.close() }
}
