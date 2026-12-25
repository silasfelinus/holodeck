import { Color3, DynamicTexture, MeshBuilder, StandardMaterial, Texture, TransformNode } from '@babylonjs/core'
import type { AssetContainer, Mesh, Scene } from '@babylonjs/core'
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader'
import '@babylonjs/loaders/glTF/2.0'
import type { GameSurface } from './gameSurface'
import { CABINETS } from '../../../packages/scene-protocol/arcade-bank.ts'
import type { CabinetEntry } from '../../../packages/scene-protocol/arcade-bank.ts'

const SHELL_BYTES = 44_304
export const DUNE_PILOT = 'arcade-dune-digger-dash' as const

type CabinetPart = 'shell' | 'left' | 'right'

export async function fetchArcadeVisual(origin: string, part: CabinetPart, slug?: string, signal?: AbortSignal): Promise<Blob | null> {
  try {
    const url = new URL('/games/arcade-cabinet/visual/' + (slug && part !== 'shell' ? slug + '/' : '') + part, origin)
    const response = await fetch(url, {
      credentials: 'omit', redirect: 'error', signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15_000)]) : AbortSignal.timeout(15_000),
    })
    if (!response.ok) return null
    const blob = await response.blob()
    return blob.size <= 4 * 1024 * 1024 ? blob : null
  } catch { return null }
}

/** Public cabinet visuals, with the existing game session controlling play. */
export class ArcadePilot {
  private readonly root: TransformNode
  private model: AssetContainer | null = null
  private ready = false
  private generation = 0
  private controls: Mesh[] = []
  private sides: StandardMaterial[] = []
  private sign: DynamicTexture | null = null
  private shellPivot: TransformNode | null = null
  private paint: AbortController | null = null
  private shown: CabinetEntry | null = null
  private stalls: { root: TransformNode; x: number; z: number; yaw: number; entry: CabinetEntry }[] = []
  private press: Mesh[] = []
  private pinball: Mesh[] = []

  constructor(private readonly scene: Scene, private readonly surface: GameSurface, private readonly origin: string) {
    this.root = new TransformNode('dune-arcade-shell', scene)
    this.root.parent = surface.root.parent
    this.root.setEnabled(false)
  }

  async load(): Promise<boolean> {
    const generation = ++this.generation
    let set: AssetContainer | null = null
    try {
      const shell = await fetchArcadeVisual(this.origin, 'shell')
      if (!shell || shell.size !== SHELL_BYTES || generation !== this.generation) return false
      const data = new Uint8Array(await shell.arrayBuffer())
      set = await LoadAssetContainerAsync(data, this.scene, { pluginExtension: '.glb', name: 'Dune Digger cabinet' })
      if (generation !== this.generation) { set.dispose(); return false }
      this.model = set
      const pivot = new TransformNode('cabinet-front', this.scene)
      pivot.parent = this.root; this.shellPivot = pivot
      pivot.rotation.y = Math.PI
      set.addAllToScene()
      for (const node of set.rootNodes) node.parent = pivot
      for (const mesh of set.meshes) { mesh.isPickable = false; mesh.checkCollisions = false }
      const face = (id: string, color: Color3) => {
        const m = new StandardMaterial(id, this.scene)
        m.diffuseColor = color
        m.emissiveColor = color.scale(.26)
        m.specularColor = Color3.Black()
        return m
      }
      const side = (which: 'left' | 'right', x: number) => {
        const name = 'dune-cabinet-' + which
        const panel = MeshBuilder.CreatePlane(name, { width: .49, height: .86 }, this.scene)
        panel.parent = this.root; panel.position.set(x, .59, 0); panel.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2
        panel.isPickable = false
        const m = face(name, Color3.FromHexString('#21162b'))
        panel.material = m; this.sides.push(m)
      }
      side('left', -.283); side('right', .283)
      const marquee = MeshBuilder.CreatePlane('dune-cabinet-marquee', { width: .43, height: .12 }, this.scene)
      marquee.parent = this.root; marquee.position.set(0, 1.63, -.219); marquee.isPickable = false
      const sign = this.sign = new DynamicTexture('dune-cabinet-title', { width: 512, height: 144 }, this.scene, false)
      const pen = sign.getContext() as unknown as CanvasRenderingContext2D
      pen.fillStyle = '#291246'; pen.fillRect(0, 0, 512, 144)
      pen.fillStyle = '#ffe391'; pen.font = '900 51px sans-serif'; pen.textAlign = 'center'; pen.textBaseline = 'middle'
      pen.fillText('DUNE DIGGER DASH', 256, 72, 474); sign.update()
      const board = face('dune-marquee', Color3.White())
      board.emissiveTexture = sign; board.disableLighting = true; marquee.material = board
      const key = (name: string, x: number, z: number, code: string, color: string, size = .052) => {
        const mesh = MeshBuilder.CreateCylinder(name, { height: .021, diameter: size, tessellation: 12 }, this.scene)
        mesh.parent = this.root; mesh.position.set(x, .91, z); mesh.material = face(name, Color3.FromHexString(color))
        this.controls.push(mesh); this.surface.addPhysicalKey(mesh, code); return mesh
      }
      const stick = MeshBuilder.CreateCylinder('joystick', { height: .08, diameter: .023, tessellation: 10 }, this.scene)
      stick.parent = this.root; stick.position.set(-.124, .94, -.207); stick.isPickable = false
      const cap = MeshBuilder.CreateSphere('joystick-head', { diameter: .048, segments: 8 }, this.scene)
      cap.parent = this.root; cap.position.set(-.124, .99, -.207); cap.isPickable = false
      cap.material = face('dune-joystick', Color3.FromHexString('#ee476d'))
      key('Joystick left', -.19, -.207, 'ArrowLeft', '#7741a9')
      key('Joystick right', -.061, -.207, 'ArrowRight', '#7741a9')
      key('Joystick up', -.124, -.153, 'ArrowUp', '#7741a9')
      key('Joystick down', -.124, -.258, 'ArrowDown', '#7741a9')
      this.press = [key('A', .028, -.234, 'Space', '#ee476d'), key('B', .086, -.234, 'KeyX', '#d675bc'), key('X', .028, -.166, 'KeyC', '#7866db'), key('Y', .086, -.166, 'KeyV', '#3ba8ca')]
      this.pinball = [key('Left flipper', -.244, -.16, 'ArrowLeft', '#da5467'), key('Right flipper', .244, -.16, 'ArrowRight', '#da5467')]
      key('Start', .176, -.204, 'Enter', '#d0eb47')
      this.ready = true
      return true
    } catch { set?.dispose(); return false }
  }

  /** Low-cost idle shells reuse the same model geometry. Only the one at
   * the visitor's feet owns a streamed game and a loaded pair of textures. */
  bank(x: number, z: number, yaw: number) {
    if (!this.ready || this.stalls.length) return
    const cos = Math.cos(yaw), sin = Math.sin(yaw)
    CABINETS.forEach((entry, index) => {
      const column = index % 9, row = Math.floor(index / 9)
      const across = (column === 0 ? 0 : Math.ceil(column / 2) * (column % 2 ? -1 : 1)) * 1.02
      const forward = .95 + row * 1.35
      const cx = x + cos * across + sin * forward, cz = z - sin * across + cos * forward
      const root = new TransformNode('arcade-idle-' + entry.slug, this.scene)
      root.parent = this.root.parent
      root.position.set(cx, 0, cz); root.rotation.y = yaw + Math.PI
      this.shellPivot?.clone('arcade-shared-shell-' + entry.slug, root)
      const panel = MeshBuilder.CreatePlane('arcade-idle-label-' + entry.slug, { width: .44, height: .12 }, this.scene)
      panel.parent = root; panel.position.set(0, 1.63, -.219); panel.isPickable = false
      const sign = new DynamicTexture('arcade-idle-text-' + entry.slug, { width: 256, height: 72 }, this.scene, false)
      this.label(sign, entry)
      const mat = new StandardMaterial('arcade-idle-label-material-' + entry.slug, this.scene)
      mat.emissiveTexture = sign; mat.disableLighting = true; panel.material = mat
      this.stalls.push({ root, x: cx, z: cz, yaw: yaw + Math.PI, entry })
    })
  }

  private label(sign: DynamicTexture, entry: CabinetEntry) {
    const { width, height } = sign.getSize(), pen = sign.getContext() as unknown as CanvasRenderingContext2D
    pen.fillStyle = '#291246'; pen.fillRect(0, 0, width, height)
    pen.textAlign = 'center'; pen.textBaseline = 'middle'
    pen.fillStyle = '#ffe391'; pen.font = '900 ' + (height * .32) + 'px sans-serif'
    pen.fillText(entry.title.toUpperCase(), width / 2, height * .41, width * .94)
    pen.fillStyle = '#e4b9ff'; pen.font = '700 ' + (height * .18) + 'px sans-serif'
    pen.fillText(entry.kind === 'preview' ? 'SOURCE PREVIEW' : entry.kind === 'linked' ? 'LINKED GAME' : 'KIND ARCADE', width / 2, height * .74)
    sign.update()
  }

  attend(here: readonly [number, number, number], active: boolean) {
    if (!this.stalls.length) return
    for (const stall of this.stalls) stall.root.setEnabled(active)
    if (!active) { if (this.shown) this.sleep(); return }
    const range = (stall: typeof this.stalls[number]) => {
      const dx = here[0] - stall.x, dz = here[2] - stall.z
      return dx * Math.sin(stall.yaw) + dz * Math.cos(stall.yaw) > .15 ? Infinity : Math.hypot(dx, dz)
    }
    const previous = this.stalls.find(stall => stall.entry === this.shown)
    const winner = previous && this.surface.playing && range(previous) < 2 ? previous
      : this.stalls.reduce<(typeof this.stalls)[number] | null>((best, stall) => range(stall) < (best ? range(best) : 2.4) ? stall : best, null)
    if (!winner) { if (this.shown) this.sleep(); return }
    if (winner.entry !== this.shown) {
      this.sleep()
      for (const stall of this.stalls) stall.root.setEnabled(stall !== winner)
      this.select(winner.entry)
      this.place(winner.x, 0, winner.z, winner.yaw)
    } else winner.root.setEnabled(false)
    this.surface.active = true
  }

  private select(entry: CabinetEntry) {
    this.shown = entry
    this.surface.show(entry.game, (ctx, card) => {
      ctx.fillStyle = '#221435'; ctx.fillRect(0, 0, 1280, 800)
      ctx.textAlign = 'center'; ctx.fillStyle = '#ffe391'; ctx.font = 'bold 82px sans-serif'
      ctx.fillText(entry.title, 640, 285, 1120)
      ctx.fillStyle = '#fff'; ctx.font = 'bold 48px sans-serif'; ctx.fillText(card.line, 640, 460, 1100)
      ctx.font = '32px sans-serif'
      ctx.fillText(entry.kind === 'preview' ? 'Opens the original work-in-progress preview.' : entry.kind === 'linked' ? 'Opens the original linked game.' : card.note, 640, 575, 1090)
    })
    if (this.sign) this.label(this.sign, entry)
    const directions = this.controls.slice(0, 4)
    for (const control of directions) control.setEnabled(entry.deck !== 'pinball' || control.name === 'Joystick down' || control.name === 'Joystick up')
    this.pinball.forEach(control => control.setEnabled(entry.deck === 'pinball'))
    const keys = entry.deck === 'fighter' ? ['KeyU','KeyI','KeyJ','KeyK'] : ['Space','KeyX','KeyC','KeyV']
    this.press.forEach((control, i) => {
      control.setEnabled(entry.deck !== 'pinball' && (i < 2 || entry.deck === 'fighter' || entry.deck === 'four' || entry.kind === 'native'))
      this.surface.addPhysicalKey(control, keys[i]!)
    })
    const current = this.paint = new AbortController()
    for (const [index, material] of this.sides.entries()) {
      const side = index === 0 ? 'left' : 'right'
      void fetchArcadeVisual(this.origin, side, entry.slug, current.signal).then(blob => {
        if (!blob || this.paint !== current || current.signal.aborted) return
        const url = URL.createObjectURL(blob)
        const done = () => URL.revokeObjectURL(url)
        material.diffuseTexture = new Texture(url, this.scene, true, true, Texture.TRILINEAR_SAMPLINGMODE, done, done)
        material.diffuseColor = Color3.White(); material.emissiveColor = new Color3(.25, .25, .25)
      })
    }
  }

  private sleep() {
    this.shown = null
    this.paint?.abort(); this.paint = null
    for (const material of this.sides) {
      material.diffuseTexture?.dispose(); material.diffuseTexture = null
      material.diffuseColor = Color3.FromHexString('#21162b')
      material.emissiveColor = material.diffuseColor.scale(.26)
    }
    this.hide()
  }

  place(x: number, floor: number, z: number, yaw: number) {
    if (!this.ready) return
    this.root.setEnabled(true)
    this.surface.root.setEnabled(true)
    this.root.position.set(x, floor, z); this.root.rotation.y = yaw
    this.surface.root.position.copyFrom(this.root.position)
    this.surface.root.position.x -= Math.sin(yaw) * .151
    this.surface.root.position.z -= Math.cos(yaw) * .151
    this.surface.root.position.y += 1.245
    this.surface.root.rotation.y = yaw
    this.surface.root.scaling.setAll(.41 / this.surface.options.width)
  }

  hide() {
    this.surface.releaseCabinetKeys()
    this.root.setEnabled(false)
    this.surface.active = false
    this.surface.root.setEnabled(false)
    this.surface.games.release(this.surface)
    this.surface.root.scaling.setAll(1)
  }
  dispose() {
    this.generation++; this.sleep()
    for (const stall of this.stalls) stall.root.dispose(false, true)
    this.stalls = []
    this.surface.removePhysicalKeys(this.controls)
    for (const m of this.sides) m.dispose(false, true)
    this.model?.dispose(); this.root.dispose(false, true)
  }
}
