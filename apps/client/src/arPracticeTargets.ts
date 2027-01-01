import { Color3, MeshBuilder, StandardMaterial, TransformNode, type Mesh, type Scene } from '@babylonjs/core'
import { PracticeTargets, type PracticeStyle, type PracticeView } from '../../../packages/hidden-worlds/practice-targets.ts'
import type { World } from '../../../packages/toys/world.ts'
import { AR_LAYER } from './arControl.ts'

/** Low-cost solid silhouettes, not a surface scan or a fake physical collider. */
export class ArPracticeTargets {
  readonly rules = new PracticeTargets()
  private root?: TransformNode
  private meshes?: Record<PracticeStyle, TransformNode>
  private visible?: number
  private scene: Scene
  private canvas: HTMLElement
  constructor(scene: Scene, canvas: HTMLElement) { this.scene = scene; this.canvas = canvas }

  private make() {
    if (this.root) return
    const scene = this.scene
    const root = this.root = new TransformNode('ar-practice-target', scene)
    const color = (name: string, hex: string) => {
      const mat = new StandardMaterial('ar-target-' + name, scene)
      mat.emissiveColor = Color3.FromHexString(hex)
      mat.diffuseColor = Color3.Black()
      mat.disableLighting = true
      mat.backFaceCulling = false
      return mat
    }
    const ink = color('ink', '#27162a'), ivory = color('ivory', '#fff1bd'), orange = color('orange', '#f04d27')
    const blue = color('blue', '#77dff6'), purple = color('purple', '#d74fa1'), gold = color('gold', '#ffe060')
    const style = (id: PracticeStyle) => { const group = new TransformNode('ar-target-' + id, scene); group.parent = root; return group }
    const bullseye = style('bullseye'), balloon = style('balloon'), mosquito = style('mosquito')
    const part = (mesh: Mesh, group: TransformNode, mat: StandardMaterial) => {
      mesh.parent = group; mesh.material = mat; mesh.layerMask = AR_LAYER; mesh.isPickable = false
      return mesh
    }
    const disc = (name: string, radius: number, z: number, mat: StandardMaterial) => {
      const mesh = part(MeshBuilder.CreateDisc(name, { radius, tessellation: 24 }, scene), bullseye, mat)
      mesh.position.z = z; mesh.rotation.y = Math.PI
    }
    const shape = (name: string, group: TransformNode, mat: StandardMaterial, x: number, y: number, z: number,
      sx: number, sy: number, sz: number) => {
      const mesh = part(MeshBuilder.CreateSphere(name, { diameter: 1, segments: 8 }, scene), group, mat)
      mesh.position.set(x, y, z); mesh.scaling.set(sx, sy, sz)
      return mesh
    }
    disc('ar-target-disc-edge', .18, 0, ink)
    disc('ar-target-disc-outer', .164, .004, ivory)
    disc('ar-target-disc-mid', .112, .008, orange)
    disc('ar-target-disc-inner', .064, .012, ivory)
    disc('ar-target-disc-center', .032, .016, orange)
    shape('ar-target-balloon-body', balloon, purple, 0, .018, 0, .28, .33, .22)
    shape('ar-target-balloon-reflection', balloon, ivory, -.054, .082, .087, .036, .081, .025).rotation.z = -.25
    shape('ar-target-balloon-knot', balloon, gold, 0, -.157, 0, .048, .033, .037)
    for (const side of [-1, 1]) {
      shape('ar-target-mosquito-wing', mosquito, blue, side * .088, .037, -.018, .158, .079, .025).rotation.z = side * .46
      shape('ar-target-mosquito-eye', mosquito, orange, side * .022, .079, .032, .035, .033, .024)
    }
    shape('ar-target-mosquito-body', mosquito, ink, 0, -.035, 0, .061, .19, .064)
    shape('ar-target-mosquito-head', mosquito, gold, 0, .07, .011, .075, .061, .07)
    shape('ar-target-mosquito-beak', mosquito, ink, 0, .098, .028, .021, .101, .021).rotation.x = -.36
    this.meshes = { bullseye, balloon, mosquito }
    root.setEnabled(false)
  }

  private hide() {
    this.root?.setEnabled(false)
    this.visible = undefined
    delete this.canvas.dataset.arPractice
  }
  toggle() { this.rules.toggle(); this.hide() }
  choose(style: PracticeStyle) {
    if (style === this.rules.style) return
    this.rules.choose(style); this.hide()
  }
  stop() { this.rules.stop(); this.hide() }
  lost() { this.rules.lost(); this.hide() }
  hit(id: number) {
    const target = this.rules.hit(id)
    if (target) this.hide()
    return target
  }
  sweep(...args: Parameters<PracticeTargets['sweep']>) {
    const target = this.rules.sweep(...args)
    if (target) this.hide()
    return target
  }
  frame(view: PracticeView, world: World) {
    this.rules.frame(view, world)
    const current = this.rules.current
    if (!current) { this.hide(); return }
    this.make()
    const root = this.root!
    if (this.visible !== current.id) {
      this.visible = current.id
      root.position.set(...current.at)
      for (const id of Object.keys(this.meshes!) as PracticeStyle[]) this.meshes![id].setEnabled(id === current.style)
      root.setEnabled(true)
      this.canvas.dataset.arPractice = JSON.stringify({ id: current.id, style: current.style, at: current.at })
    }
    root.rotation.y = Math.atan2(view.eyes[0] - current.at[0], view.eyes[2] - current.at[2])
  }
}
