// The card that goes with the music worlds' speed test (Conductor resonance-worlds
// t-025): low before whoever is tested, it says what is being tried, and at the end what
// came of it. It is drawn when a step begins and never while one is measured.
import { Color3, DynamicTexture, MeshBuilder, StandardMaterial, Vector3 } from '@babylonjs/core'
import type { Mesh, Ray, Scene } from '@babylonjs/core'
import type { CardButton, CardView } from './worldSpeedWords'

const W = 1024, H = 720, WIDE = 1.1
type Box = { id: CardButton; x: number; y: number; width: number; height: number }
export class WorldSpeedCard {
  readonly #mesh: Mesh
  readonly #picture: DynamicTexture
  #boxes: Box[] = []
  #drawn = ''
  constructor(scene: Scene) {
    const mesh = this.#mesh = MeshBuilder.CreatePlane('world-speed-card', { width: WIDE, height: WIDE * H / W }, scene), paint = new StandardMaterial('world-speed-card', scene)
    const picture = this.#picture = new DynamicTexture('world-speed-card', { width: W, height: H }, scene, true)
    paint.disableLighting = true; paint.diffuseColor = paint.specularColor = paint.emissiveColor = Color3.Black(); paint.emissiveTexture = picture; paint.backFaceCulling = false
    mesh.material = paint; mesh.isPickable = false; mesh.checkCollisions = false; mesh.renderingGroupId = 1; mesh.setEnabled(false)
  }
  get shown() { return this.#mesh.isEnabled(false) }
  /** Low before somebody, so that what is tested is seen over it; at the end before their eyes. */
  stand(eyes: Vector3, ahead: Vector3, reading: boolean) {
    const way = new Vector3(ahead.x, 0, ahead.z)
    if (way.lengthSquared() < 1e-4) way.set(0, 0, 1)
    way.normalize()
    this.#mesh.position.copyFrom(eyes).addInPlace(way.scale(reading ? 1.35 : 1.25)); this.#mesh.position.y -= reading ? 0.12 : 0.82
    this.#mesh.scaling.setAll(reading ? 1 : 0.8); this.#mesh.rotationQuaternion = null; this.#mesh.rotation.set(reading ? 0.06 : 0.62, Math.atan2(way.x, way.z), 0)
  }
  show(view: CardView | null) {
    if (this.#mesh.isEnabled(false) !== !!view) this.#mesh.setEnabled(!!view)
    const key = JSON.stringify(view)
    if (!view || key === this.#drawn) return
    this.#drawn = key
    const ink = this.#picture.getContext() as unknown as CanvasRenderingContext2D
    ink.fillStyle = '#102438'; ink.fillRect(0, 0, W, H); ink.fillStyle = '#65e6cf'; ink.fillRect(0, 0, W, 8)
    ink.textBaseline = 'alphabetic'; ink.textAlign = 'left'
    ink.font = 'bold 46px sans-serif'; ink.fillText(view.title, 40, 74, W - 80)
    // As large as what there is to say allows.
    const wrap = (size: number) => { ink.font = size + 'px sans-serif'; return view.lines.map(line => { const rows: string[] = []; let row = ''; for (const word of line.text.split(' ')) { const next = row ? row + ' ' + word : word; if (row && ink.measureText(next).width > W - 80) { rows.push(row); row = word } else row = next } rows.push(row); return { rows, quiet: line.quiet } }) }
    let size = 38, blocks = wrap(size)
    const tall = () => blocks.reduce((sum, b) => sum + b.rows.length * size * 1.22 + size * 0.42, 0)
    while (size > 22 && tall() > H - 230) blocks = wrap(size -= 2)
    let y = 104
    for (const { rows, quiet } of blocks) { ink.fillStyle = quiet ? '#a6c5d8' : '#ffffff'; for (const row of rows) { y += size * 1.22; ink.fillText(row, 40, y, W - 80) } y += size * 0.42 }
    const gap = 24, width = (W - 80 - gap * (view.buttons.length - 1)) / view.buttons.length
    this.#boxes = view.buttons.map((b, i) => ({ id: b.id, x: 40 + i * (width + gap), y: H - 116, width, height: 84 }))
    view.buttons.forEach((b, i) => { const box = this.#boxes[i]!; ink.fillStyle = b.strong ? '#23796f' : '#1b3446'; ink.fillRect(box.x, box.y, box.width, box.height); ink.strokeStyle = '#65e6cf'; ink.lineWidth = 3; ink.strokeRect(box.x, box.y, box.width, box.height); ink.fillStyle = '#ffffff'; ink.font = 'bold 34px sans-serif'; ink.textAlign = 'center'; ink.fillText(b.label, box.x + width / 2, box.y + 54, width - 20) })
    this.#picture.update()
  }
  /** What a ray presses: a button, the card itself, or nothing. */
  press(ray: Ray): CardButton | 'card' | null {
    if (!this.shown) return null
    this.#mesh.computeWorldMatrix(true)
    const back = this.#mesh.getWorldMatrix().clone().invert(), from = Vector3.TransformCoordinates(ray.origin, back), way = Vector3.TransformNormal(ray.direction, back)
    if (Math.abs(way.z) < 1e-5) return null
    const far = -from.z / way.z, x = ((from.x + way.x * far) / WIDE + 0.5) * W, y = (0.5 - (from.y + way.y * far) / (WIDE * H / W)) * H
    if (far < 0 || x < 0 || x > W || y < 0 || y > H) return null
    return this.#boxes.find(b => x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height)?.id ?? 'card'
  }
}
