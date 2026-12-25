import { Color3, DynamicTexture, MeshBuilder, StandardMaterial, Texture, TransformNode } from '@babylonjs/core'
import type { AssetContainer, Mesh, Scene } from '@babylonjs/core'
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader'
import '@babylonjs/loaders/glTF/2.0'
import type { GameSurface } from './gameSurface'

const SHELL_BYTES = 44_304
export const DUNE_PILOT = 'arcade-dune-digger-dash' as const

type CabinetPart = 'shell' | 'left' | 'right'

export async function fetchArcadeVisual(origin: string, part: CabinetPart): Promise<Blob | null> {
  try {
    const url = new URL('/games/arcade-cabinet/visual/' + part, origin)
    const response = await fetch(url, {
      credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(15_000),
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
      pivot.parent = this.root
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
        void fetchArcadeVisual(this.origin, which).then(blob => {
          if (!blob || generation !== this.generation) return
          const url = URL.createObjectURL(blob)
          const done = () => URL.revokeObjectURL(url)
          const texture = new Texture(url, this.scene, true, true, Texture.TRILINEAR_SAMPLINGMODE, done, done)
          m.diffuseColor = Color3.White(); m.emissiveColor = new Color3(.25, .25, .25)
          m.diffuseTexture = texture
        })
      }
      side('left', -.283); side('right', .283)
      const marquee = MeshBuilder.CreatePlane('dune-cabinet-marquee', { width: .43, height: .12 }, this.scene)
      marquee.parent = this.root; marquee.position.set(0, 1.63, -.219); marquee.isPickable = false
      const sign = new DynamicTexture('dune-cabinet-title', { width: 512, height: 144 }, this.scene, false)
      const pen = sign.getContext() as unknown as CanvasRenderingContext2D
      pen.fillStyle = '#291246'; pen.fillRect(0, 0, 512, 144)
      pen.fillStyle = '#ffe391'; pen.font = '900 51px sans-serif'; pen.textAlign = 'center'; pen.textBaseline = 'middle'
      pen.fillText('DUNE DIGGER DASH', 256, 72, 474); sign.update()
      const board = face('dune-marquee', Color3.White())
      board.emissiveTexture = sign; board.disableLighting = true; marquee.material = board
      const key = (name: string, x: number, z: number, code: 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown' | 'Space' | 'Enter', color: string, size = .052) => {
        const mesh = MeshBuilder.CreateCylinder(name, { height: .021, diameter: size, tessellation: 12 }, this.scene)
        mesh.parent = this.root; mesh.position.set(x, .91, z); mesh.material = face(name, Color3.FromHexString(color))
        this.controls.push(mesh); this.surface.addPhysicalKey(mesh, code)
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
      key('Pump', .09, -.204, 'Space', '#ee476d', .07)
      key('Start', .176, -.204, 'Enter', '#d0eb47')
      this.ready = true
      return true
    } catch { set?.dispose(); return false }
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
    this.generation++
    this.surface.removePhysicalKeys(this.controls)
    for (const m of this.sides) m.dispose(false, true)
    this.model?.dispose(); this.root.dispose(false, true)
  }
}
