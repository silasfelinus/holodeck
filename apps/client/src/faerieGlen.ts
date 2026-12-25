import {
  Color3, DynamicTexture, Mesh, MeshBuilder, Quaternion, Ray, StandardMaterial,
  TransformNode, Vector3, VertexData,
} from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import {
  GLEN, GLEN_EFFECT, GLEN_PRESETS, GLEN_REST, glenPropPose, glenScenery,
} from '../../../packages/faerie/glen.ts'
import type { GlenPreset, GlenValues } from '../../../packages/faerie/glen.ts'
import { noteColor, WORLD_PALETTES } from '../../../packages/resonance/color.ts'
import type { EffectRack } from '../../../packages/resonance/effects.ts'
import { paletteFor } from '../../../packages/resonance/profiles.ts'
import { WorldPlayer } from './worldPlayer'
import type { Pictures } from './worldPlayer'
import type { MusicDesk } from './musicDesk'
import type { PlayerBody } from './worldPlayerBody'

const ALTAR: PlayerBody = {
  face: { width: 1.04, at: [0, 1.68, -.38], opens: 3.5, lean: -.12, look: {
    ground: ['#19251f', '#261434'], rim: '#b4dc7f', corner: 28, title: '#fff6d1',
    text: '#e6edd3', soft: '#a9c9a2', key: '#2a5138', off: '#15261d', lit: '#b4dc7f',
    mark: '#d8ffb7', litMark: '#172612', bar: '#fcb373', barBack: '#354438',
    font: 'system-ui, sans-serif', titleFont: 'Georgia, serif',
  } },
  knobs: (['previous', 'toggle', 'next'] as const).map((does, i) => ({
    does, at: [(i - 1) * .32, 1.05, -.38], radius: .14,
  })),
}

type Patch = { mesh: Mesh; light: StandardMaterial; rest: Color3; y: number }
type FxName = Exclude<keyof GlenValues, 'mushrooms' | 'fairies' | 'spores' | 'ancient' | 'ferns'>
const REACTIONS: Record<FxName, string> = {
  flower: '#fa9dbd', canopy: '#71dd81', pool: '#619ec3', mist: '#9f82c8',
  crystals: '#edba6b', stepping: '#66d5b5', arch: '#c18cfa',
}

export class FaerieGlen {
  readonly floor: Mesh
  readonly player: WorldPlayer
  private readonly root: TransformNode
  private readonly structures = new Map<string, Mesh>()
  private readonly patches = new Map<FxName, Patch>()
  private readonly targets = new Map<Mesh, () => void>()
  private rackOff?: () => void
  private props?: ReturnType<typeof glenScenery>
  private values: GlenValues = GLEN_REST
  private pitch: number | null = null
  private palette = paletteFor({ palette: 'world' }, WORLD_PALETTES.faerie)
  private preset: GlenPreset = 'glow'
  private seconds = 0
  private active = false

  constructor(private readonly scene: Scene, desk: MusicDesk, pictures: Pictures, private readonly leave: () => void) {
    this.root = new TransformNode('faerie-frequency', scene)
    this.root.position.set(...GLEN.origin)
    this.floor = MeshBuilder.CreateGround('faerie-path-floor', { width: 72, height: 72 }, scene)
    this.floor.parent = this.root
    this.floor.material = this.paint('soil', '#162a22')
    this.floor.checkCollisions = true
    this.player = new WorldPlayer(scene, desk, pictures, ALTAR, 'faerie-altar')
    this.root.setEnabled(false)
  }

  private paint(name: string, hex: string, shine = .26) {
    const material = new StandardMaterial('faerie-' + name, this.scene)
    material.diffuseColor = Color3.FromHexString(hex)
    material.emissiveColor = material.diffuseColor.scale(shine)
    material.specularColor = Color3.Black()
    return material
  }

  private sign(name: string, text: string, at: readonly [number, number, number], fire: () => void) {
    const mesh = MeshBuilder.CreatePlane(name, { width: text.length > 12 ? 1.9 : .65, height: .30 }, this.scene)
    mesh.parent = this.root; mesh.position.set(...at); mesh.isPickable = true
    const picture = new DynamicTexture(name, { width: 512, height: 96 }, this.scene, false)
    const ink = picture.getContext() as unknown as CanvasRenderingContext2D
    ink.fillStyle = '#25201f'; ink.fillRect(0, 0, 512, 96)
    ink.strokeStyle = '#adc883'; ink.lineWidth = 6; ink.strokeRect(4, 4, 504, 88)
    ink.font = 'bold 42px Georgia'; ink.textAlign = 'center'; ink.textBaseline = 'middle'
    ink.fillStyle = '#fff3ce'; ink.fillText(text, 256, 50, 480); picture.update()
    const material = this.paint(name, '#ffffff'); material.disableLighting = true
    material.emissiveColor = Color3.White(); material.emissiveTexture = picture
    mesh.material = material; this.targets.set(mesh, fire)
  }

  private build() {
    this.props = glenScenery()
    for (const prop of this.props) {
      const mesh = new Mesh('faerie-' + prop.name, this.scene)
      const data = new VertexData()
      Object.assign(data, prop.mesh); data.applyToMesh(mesh)
      mesh.parent = this.root; mesh.isPickable = false
      mesh.hasVertexAlpha = prop.material === 'glow'
      const material = this.paint(prop.name, '#ffffff', prop.material === 'glow' ? .48 : .13)
      material.backFaceCulling = false; mesh.material = material
      this.structures.set(prop.name, mesh)
    }
    const wood = this.paint('altar-oak', '#705238', .31)
    const altar = MeshBuilder.CreateCylinder('faerie-altar-oak', { diameterTop: 1.43, diameterBottom: 1.08, height: .98, tessellation: 9 }, this.scene)
    altar.parent = this.root; altar.position.set(0, .49, 1); altar.material = wood; altar.checkCollisions = true
    for (const [index, x] of [-.32, 0, .32].entries()) {
      const quartz = MeshBuilder.CreatePolyhedron('faerie-quartz-' + index, { type: 1, size: .12 }, this.scene)
      quartz.parent = this.root; quartz.position.set(x, 1.05, .62); quartz.material = this.paint('quartz-' + index, ['#7dd1a3', '#ffc792', '#cf9ff7'][index]!, .61)
      quartz.isPickable = false
    }
    for (const [i, preset] of (Object.keys(GLEN_PRESETS) as GlenPreset[]).entries())
      this.sign('faerie-preset-' + preset, preset[0]!.toUpperCase() + preset.slice(1), [(i - 1) * .72, 1.14, 2.20], () => { this.preset = preset })
    this.sign('faerie-return-to-wood', 'Back to Overflow Wood', [1.8, 1.55, -12], this.leave)
    for (const [name, color] of Object.entries(REACTIONS) as [FxName, string][]) {
      const parts: Mesh[] = []
      const total = name === 'flower' ? 16 : name === 'stepping' ? 8 : name === 'mist' ? 9 : name === 'arch' ? 11 : 1
      for (let i = 0; i < total; i++) {
        const a = i / total * Math.PI * 2
        const part = name === 'pool' || name === 'canopy'
          ? MeshBuilder.CreateTorus('faerie-' + name, { diameter: name === 'pool' ? 4.2 : 5.7, thickness: .05, tessellation: 28 }, this.scene)
          : MeshBuilder.CreatePolyhedron('faerie-' + name + '-' + i, { type: name === 'flower' ? 2 : 1, size: name === 'mist' ? .67 : .15 }, this.scene)
        if (name === 'flower') part.position.set(Math.cos(a) * 5.7, .27, Math.sin(a) * 5.7)
        else if (name === 'pool') part.position.set(-7, .12, 4)
        else if (name === 'stepping') part.position.set(Math.sin(i * 1.1) * .55, .08, -9 + i * .95)
        else if (name === 'crystals') part.position.set(0, 1, 1)
        else if (name === 'arch') part.position.set(Math.cos(i / 10 * Math.PI) * 1.5 + 1.8, .15 + Math.sin(i / 10 * Math.PI) * 2.5, -12.5)
        else if (name === 'canopy') part.position.set(0, 5.5, 1)
        else part.position.set(Math.cos(a) * 16, 1.2 + Math.sin(i) * .45, Math.sin(a) * 16)
        parts.push(part)
      }
      const mesh = Mesh.MergeMeshes(parts, true)!
      mesh.parent = this.root; mesh.isPickable = false
      const light = this.paint(name, color)
      mesh.material = light
      this.patches.set(name, { mesh, light, rest: Color3.FromHexString(color), y: mesh.position.y })
    }
  }

  update(on: boolean, rack: EffectRack, eyes: Vector3 | undefined, deltaMs: number) {
    if (on !== this.active) {
      this.active = on
      if (on) {
        if (!this.props) this.build()
        this.root.setEnabled(true)
        this.player.stand(new Vector3(GLEN.origin[0] + GLEN.altar[0], 0, GLEN.origin[2] + GLEN.altar[2]), Quaternion.Identity())
        this.rackOff = rack.mount(GLEN_EFFECT, ({ values, sound, profile }) => {
          this.values = values
          this.pitch = sound.noteSure > .35 ? sound.note : null
          this.palette = paletteFor(profile.settings, WORLD_PALETTES.faerie)
        })
      } else {
        this.player.away(); this.root.setEnabled(false)
        this.rackOff?.(); this.rackOff = undefined
        this.values = GLEN_REST; this.pitch = null
      }
    }
    if (!on) return
    this.seconds += Math.min(100, deltaMs) / 1000
    const v = this.values, preset = GLEN_PRESETS[this.preset]
    for (const prop of this.props ?? []) {
      const mesh = this.structures.get(prop.name)!
      const pose = glenPropPose(prop, this.seconds, v, this.preset)
      const [x, y, z] = pose.position
      mesh.position.set(x * .58, (y + 34) * .58, z * .58)
      mesh.rotation.y = pose.yaw
      mesh.scaling.set(pose.scale[0] * .58, pose.scale[1] * .58, pose.scale[2] * .58)
      mesh.visibility = pose.opacity
      if (this.pitch !== null && prop.name.startsWith('mushrooms-')) {
        const tint = noteColor(this.pitch + Number(prop.name.at(-1)), this.palette)
        ;(mesh.material as StandardMaterial).emissiveColor.set(.13 + .28 * v.mushrooms * tint[0], .13 + .28 * v.mushrooms * tint[1], .13 + .28 * v.mushrooms * tint[2])
      } else (mesh.material as StandardMaterial).emissiveColor.setAll(prop.material === 'glow' ? .48 : .13)
    }
    for (const [name, { mesh, light, rest, y }] of this.patches) {
      const strength = v[name] * preset.strength
      const breath = .5 + .5 * Math.sin(this.seconds * .9 + y + name.length)
      light.emissiveColor.copyFrom(rest).scaleInPlace(.22 + .58 * strength + .08 * breath)
      mesh.position.y = y + strength * (name === 'mist' ? .9 : name === 'canopy' ? .55 : .09)
      if (name === 'flower' || name === 'pool') mesh.scaling.setAll(1 + .075 * strength)
    }
    this.player.update(eyes, performance.now())
  }

  press(ray: Ray) {
    if (!this.active) return false
    const hit = this.scene.pickWithRay(ray, mesh => this.targets.has(mesh as Mesh))
    if (hit?.pickedMesh && hit.distance <= 8) { this.targets.get(hit.pickedMesh as Mesh)?.(); return true }
    return this.player.press(ray)
  }
}
