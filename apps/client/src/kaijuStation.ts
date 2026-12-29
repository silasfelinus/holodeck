import { Color3, DynamicTexture, MeshBuilder, StandardMaterial, Vector3 } from '@babylonjs/core'
import type { Ray, Scene, TransformNode } from '@babylonjs/core'
import { KAIJU, KAIJU_BOARD, KAIJU_NAMES, KAIJU_STAND, KaijuDance, kaijuKey, nearKaiju } from '../../../packages/sunset/kaiju.ts'
import type { KaijuMove, KaijuPose } from '../../../packages/sunset/kaiju.ts'
import type { MonsterId, Vec3 } from '../../../packages/sunset/plan.ts'

type Side = 'left' | 'right'
const MOVES: ReadonlyArray<[KaijuMove, string]> = [['left', 'Left wave'], ['right', 'Right wave'], ['sway', 'Sway'], ['dip', 'Dip']]

/** One local puppet station. Neither camera nor room transport is exposed here. */
export class KaijuStation {
  private readonly dance = new KaijuDance()
  private readonly panel = document.createElement('section')
  private readonly choose = document.createElement('button')
  private readonly body = document.createElement('div')
  private readonly status = document.createElement('span')
  private readonly controls = document.createElement('div')
  private readonly roles = new Map<MonsterId, HTMLButtonElement>()
  private texture?: DynamicTexture
  private at: Vec3 = [0, -9, 0]
  private yaw = 0
  private open = false
  private worn = false
  private painted = ''
  private hands: { side: Side; at: Vec3 }[] = []
  private touched = -Infinity
  constructor(private readonly canvas: HTMLCanvasElement) {
    this.panel.className = 'kaiju-station'
    this.panel.hidden = true
    this.panel.setAttribute('aria-label', 'Kaiju Dance')
    this.choose.type = 'button'; this.choose.textContent = 'Kaiju Dance'; this.choose.setAttribute('aria-expanded', 'false')
    this.choose.addEventListener('click', () => { this.open = !this.open; if (!this.open) this.dance.release(); this.sync() })
    const picks = document.createElement('div')
    for (const id of KAIJU) this.roles.set(id, this.button(picks, KAIJU_NAMES[id], () => { this.dance.select(id, this.at, this.yaw); this.sync() }))
    this.status.setAttribute('role', 'status')
    for (const [move, name] of MOVES) this.button(this.controls, name, () => this.dance.move(move, performance.now() / 1000))
    this.button(this.controls, 'Release', () => { this.dance.release(); this.sync() })
    this.body.append(picks, this.status, this.controls)
    this.panel.append(this.choose, this.body)
    canvas.parentElement?.append(this.panel)
    this.sync()
  }
  private button(root: HTMLElement, text: string, action: () => void) {
    const button = document.createElement('button'); button.type = 'button'; button.textContent = text
    button.addEventListener('click', action); root.append(button); return button
  }
  hang(scene: Scene, root: TransformNode) {
    const mesh = MeshBuilder.CreatePlane('sunset-kaiju-shore-console', { width: KAIJU_STAND.width, height: KAIJU_STAND.height }, scene)
    mesh.parent = root; mesh.position.set(...KAIJU_BOARD); mesh.isPickable = false
    const texture = this.texture = new DynamicTexture('sunset-kaiju-shore-panel', { width: 1024, height: 512 }, scene, true)
    const paint = new StandardMaterial('sunset-kaiju-shore-paint', scene)
    paint.disableLighting = true; paint.diffuseColor = Color3.Black(); paint.specularColor = Color3.Black(); paint.emissiveTexture = texture
    mesh.material = paint
    const post = MeshBuilder.CreateBox('sunset-kaiju-console-post', { width: 0.22, height: 1.12, depth: 0.22 }, scene)
    post.parent = root; post.position.set(KAIJU_BOARD[0], KAIJU_BOARD[1] - 1.1, KAIJU_BOARD[2] + 0.1); post.isPickable = false
    const wood = new StandardMaterial('sunset-kaiju-console-post-paint', scene)
    wood.diffuseColor = new Color3(0.2, 0.13, 0.08); wood.specularColor = Color3.Black(); post.material = wood
    this.painted = ''; this.sync()
  }
  private sync() {
    const id = this.dance.role
    this.panel.hidden = this.worn || !nearKaiju(this.at)
    this.body.hidden = !this.open
    this.controls.hidden = !id
    this.choose.setAttribute('aria-expanded', String(this.open))
    const label = id ? KAIJU_NAMES[id] + ' is following you' : 'Choose a monster'
    if (this.status.textContent !== label) this.status.textContent = label
    for (const [name, button] of this.roles) {
      const active = String(name === id)
      if (button.getAttribute('aria-pressed') !== active) button.setAttribute('aria-pressed', active)
    }
    const key = id ?? 'none'
    if (this.canvas.dataset.kaijuRole !== key) this.canvas.dataset.kaijuRole = key
    if (!this.texture || key === this.painted) return
    this.painted = key
    const c = this.texture.getContext() as unknown as CanvasRenderingContext2D
    c.fillStyle = '#18202b'; c.fillRect(0, 0, 1024, 512)
    c.strokeStyle = '#ffa147'; c.lineWidth = 12; c.strokeRect(13, 13, 998, 486)
    c.fillStyle = '#ffcf8e'; c.textAlign = 'center'; c.font = 'bold 66px sans-serif'; c.fillText('KAIJU DANCE', 512, 105)
    c.font = 'bold 34px sans-serif'
    for (const [i, name] of KAIJU.entries()) {
      c.fillStyle = name === id ? '#74313b' : '#294f54'; c.fillRect(i * 256 + 34, 155, 188, 139)
      c.fillStyle = '#fff0c7'; c.fillText(KAIJU_NAMES[name], i * 256 + 128, 241, 178)
    }
    c.fillStyle = '#343643'; c.fillRect(35, 338, 954, 122)
    c.fillStyle = '#fff0c7'; c.fillText(id ? 'RELEASE • BACK TO AMBIENT DANCE' : 'Choose a monster, then move your head and hands.', 512, 415)
    this.texture.update()
  }
  press(ray: Ray, local: (p: Vector3) => Vec3) {
    if (!nearKaiju(this.at) || ray.direction.z <= 0.001) return false
    const [x, y, z] = local(ray.origin), [bx, by, bz] = KAIJU_BOARD, t = (bz - z) / ray.direction.z
    if (t < 0 || t > 7) return false
    const key = kaijuKey((x + ray.direction.x * t - bx) / KAIJU_STAND.width + 0.5, 0.5 - (y + ray.direction.y * t - by) / KAIJU_STAND.height)
    if (!key) return false
    if (key === 'release') this.dance.release(); else this.dance.select(key, this.at, this.yaw)
    this.sync()
    return true
  }
  touch(tips: readonly { side: Side; at: Vector3 }[], local: (p: Vector3) => Vec3) {
    if (!this.dance.role) return
    this.hands = tips.slice(0, 2).map(t => ({ side: t.side, at: local(t.at) }))
    this.touched = performance.now() / 1000
  }
  step(at: Vec3, look: Vector3 | undefined, worn: boolean, gentle: boolean, dt: number): KaijuPose | null {
    if (this.worn !== worn || !nearKaiju(at)) this.leave()
    this.worn = worn; this.at = at
    this.yaw = look ? Math.atan2(look.x, look.z) : 0
    const now = performance.now() / 1000
    const pose = this.dance.step(at, this.yaw, worn && now - this.touched <= 0.22 ? this.hands : [], gentle, now, dt)
    if (pose) this.canvas.dataset.kaijuPose = [pose.left, pose.right, pose.lean, pose.bob, pose.yaw].map(n => n.toFixed(2)).join(',')
    else delete this.canvas.dataset.kaijuPose
    this.sync()
    return pose
  }
  leave() {
    this.dance.release(); this.open = false; this.touched = -Infinity; this.hands = []; this.at = [0, -9, 0]
    delete this.canvas.dataset.kaijuPose
    this.sync()
  }
}

