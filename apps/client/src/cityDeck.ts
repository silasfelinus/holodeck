// A panel of tiles that hangs in the air until one is pressed: the city's deck of
// powers and games, and the page of best scores after a run.
import { DynamicTexture, Mesh, Quaternion, Vector3, VertexData } from '@babylonjs/core'
import type { PickingInfo, Ray, Scene } from '@babylonjs/core'
import { paperMaterial } from './cityShaders'
import type { Ctx } from './streetArt'

export type Tile = { id: string; x: number; y: number; w: number; h: number; title: string; line?: string; color: string; on?: boolean; faint?: boolean }
export type DeckPage = { title: string; notes?: readonly { text: string; x: number; y: number; size: number; color?: string; align?: CanvasTextAlign }[]; tiles: readonly Tile[] }
/** The picture is square and the panel shows the upper `height` of it. */
export const DECK = { width: 1024, height: 768, sheet: 1024, metres: 1.5, far: 1.35 }
const DISPLAY = 'Impact, "Arial Narrow Bold", sans-serif', BODY = '"Trebuchet MS", Arial, sans-serif'

export class CityDeck {
  readonly mesh: Mesh
  page: DeckPage | null = null
  private readonly texture: DynamicTexture
  private readonly offset = new Vector3()
  constructor(scene: Scene) {
    this.texture = new DynamicTexture('city-deck', { width: DECK.width, height: DECK.sheet }, scene, true)
    this.texture.anisotropicFilteringLevel = 4
    const w = DECK.metres / 2, h = w * DECK.height / DECK.width, data = new VertexData()
    this.mesh = new Mesh('city-deck', scene)
    data.positions = [-w, -h, 0, w, -h, 0, w, h, 0, -w, h, 0]; const foot = 1 - DECK.height / DECK.sheet
    data.uvs = [0, foot, 1, foot, 1, 1, 0, 1]; data.indices = [0, 1, 2, 0, 2, 3]
    data.applyToMesh(this.mesh)
    const material = paperMaterial(scene, 'deck')
    material.setTexture('picture', this.texture); material.setVector2('shift', { x: 0, y: 0 } as never); material.backFaceCulling = false
    this.mesh.material = material; this.mesh.renderingGroupId = 2; this.mesh.isPickable = true
    this.mesh.setEnabled(false)
  }
  get open() { return this.mesh.isEnabled(false) }
  show(page: DeckPage, eyes: Vector3, look: Vector3) {
    if (!this.open) {
      const flat = Math.hypot(look.x, look.z) || 1, x = look.x / flat, z = look.z / flat
      this.offset.set(x * DECK.far, -0.16, z * DECK.far)
      this.mesh.rotationQuaternion = Quaternion.RotationYawPitchRoll(Math.atan2(x, z), 0.1, 0)
      this.mesh.setEnabled(true); this.tell(true)
    }
    this.follow(eyes); this.page = page; this.draw(page)
  }
  /** It keeps its place beside whoever opened it, so a fall does not leave it behind. */
  follow(eyes: Vector3) { this.mesh.position.set(eyes.x + this.offset.x, eyes.y + this.offset.y, eyes.z + this.offset.z) }
  hide() { this.mesh.setEnabled(false); this.page = null; this.tell(false) }
  /** The page moves what floats over the picture out of an open deck's way (style.css). */
  private tell(open: boolean) { const canvas = this.mesh.getScene().getEngine().getRenderingCanvas(); if (canvas) canvas.dataset.cityDeck = open ? 'open' : '' }
  aim(ray: Ray): PickingInfo | null {
    if (!this.open) return null
    this.mesh.computeWorldMatrix(true)
    const hit = ray.intersectsMesh(this.mesh as never)
    if (!hit.hit) return null
    hit.pickedMesh ??= this.mesh
    return hit
  }
  /** The tile under a press, if it was on one. */
  tile(info: PickingInfo): Tile | null {
    const uv = info.getTextureCoordinates()
    if (!uv || !this.page) return null
    const x = uv.x * DECK.width, y = (1 - uv.y) * DECK.sheet
    return this.page.tiles.find(t => x >= t.x && x < t.x + t.w && y >= t.y && y < t.y + t.h) ?? null
  }
  private draw(page: DeckPage) {
    const c = this.texture.getContext() as Ctx, { width: w, height: h } = DECK
    c.fillStyle = '#1a0a34'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffd23f'; c.lineWidth = 14; c.strokeRect(7, 7, w - 14, h - 14)
    c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillStyle = '#ffd23f'; c.font = `900 62px ${DISPLAY}`; c.fillText(page.title, w / 2, 58, w - 80)
    for (const { text, x, y, size, color = '#ffffff', align = 'left' } of page.notes ?? []) { c.textAlign = align; c.fillStyle = color; c.font = `700 ${size}px ${BODY}`; c.fillText(text, x, y, w - 60) }
    for (const t of page.tiles) {
      c.fillStyle = t.on ? t.color : t.faint ? '#2a1650' : '#3a1f70'; c.fillRect(t.x, t.y, t.w, t.h)
      c.fillStyle = t.color; c.fillRect(t.x, t.y, 12, t.h)
      if (t.on) { c.strokeStyle = '#ffffff'; c.lineWidth = 6; c.strokeRect(t.x + 3, t.y + 3, t.w - 6, t.h - 6) }
      const middle = t.x + t.w / 2 + 6, ink = t.on ? '#120626' : t.faint ? '#8f7cc0' : '#ffffff'
      c.textAlign = 'center'; c.fillStyle = ink; c.font = `900 ${t.line ? 42 : 46}px ${DISPLAY}`; c.fillText(t.title, middle, t.y + (t.line ? 38 : t.h / 2 + 2), t.w - 36)
      if (!t.line) continue
      // Up to three short lines of what it does.
      c.font = `600 ${t.w < 200 ? 21 : 23}px ${BODY}`
      const words = t.line.split(' '), lines = ['']
      for (const word of words) { const next = (lines[lines.length - 1] + ' ' + word).trim(); if (c.measureText(next).width > t.w - 34 && lines[lines.length - 1]) lines.push(word); else lines[lines.length - 1] = next }
      lines.slice(0, Math.floor((t.h - 62) / 26)).forEach((line, i) => c.fillText(line, middle, t.y + 76 + i * 26, t.w - 30))
    }
    this.texture.update(true)
  }
  dispose() { this.texture.dispose(); this.mesh.dispose(false, true) }
}
