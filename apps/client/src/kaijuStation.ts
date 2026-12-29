import { Color3, DynamicTexture, MeshBuilder, StandardMaterial, Vector3 } from '@babylonjs/core'
import type { Mesh, Ray, Scene, TransformNode } from '@babylonjs/core'
import { KAIJU, KAIJU_BOARD, KAIJU_NAMES, KAIJU_STAND, KaijuDance, kaijuKey, nearKaiju } from '../../../packages/sunset/kaiju.ts'
import type { KaijuMove, KaijuPose } from '../../../packages/sunset/kaiju.ts'
import { KaijuSpar, visibleSparTime } from '../../../packages/sunset/kaijuSpar.ts'
import type { SparSide, SparView } from '../../../packages/sunset/kaijuSpar.ts'
import { MONSTERS } from '../../../packages/sunset/plan.ts'
import type { MonsterId, Vec3 } from '../../../packages/sunset/plan.ts'

type Side = 'left' | 'right'
const MOVES: ReadonlyArray<[KaijuMove, string]> = [['left', 'Left wave'], ['right', 'Right wave'], ['sway', 'Sway'], ['dip', 'Dip']]

/** One local puppet station. Neither camera nor room transport is exposed here. */
export class KaijuStation {
  private readonly dance = new KaijuDance()
  private readonly spar = new KaijuSpar()
  private readonly drill = document.createElement('div')
  private readonly moves = document.createElement('div')
  private readonly start: HTMLButtonElement
  private target?: Mesh
  private targetPaint?: StandardMaterial
  private gentle = false
  private roundTime = 0
  private clock() { return performance.now() / 1000 }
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
    this.choose.addEventListener('click', () => { this.open = !this.open; if (!this.open) { this.dance.release(); this.spar.leave() } this.sync() })
    const picks = document.createElement('div')
    for (const id of KAIJU) this.roles.set(id, this.button(picks, KAIJU_NAMES[id], () => { this.spar.leave(); this.dance.select(id, this.at, this.yaw); this.sync() }))
    this.status.setAttribute('role', 'status')
    for (const [move, name] of MOVES) this.button(this.moves, name, () => this.dance.move(move, this.clock()))
    this.start = this.button(this.controls, 'Start solo Brawl', () => this.toggleSpar())
    for (const [side, name] of [['left', 'Left pad'], ['right', 'Right pad']] as const)
      this.button(this.drill, name, () => this.pad(side))
    this.button(this.drill, 'Reset score', () => this.resetSpar())
    this.button(this.controls, 'Release', () => { this.spar.leave(); this.dance.release(); this.sync() })
    this.controls.prepend(this.moves); this.controls.append(this.drill)
    this.body.append(picks, this.status, this.controls)
    this.panel.append(this.choose, this.body)
    canvas.parentElement?.append(this.panel)
    this.sync()
  }
  private button(root: HTMLElement, text: string, action: () => void) {
    const button = document.createElement('button'); button.type = 'button'; button.textContent = text
    button.addEventListener('click', action); root.append(button); return button
  }
  private toggleSpar() {
    if (this.spar.view(this.roundTime).active) this.spar.leave()
    else this.resetSpar()
    this.sync()
  }
  private resetSpar() { if (this.dance.role && nearKaiju(this.at)) this.spar.start(this.roundTime, this.gentle); this.sync() }
  private pad(side: SparSide) { if (this.spar.strike(side, this.roundTime)) this.dance.move(side, this.clock()); this.sync() }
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
    this.target = MeshBuilder.CreateSphere('sunset-kaiju-sparring-buoy', { diameter: 1.9, segments: 8 }, scene)
    this.target.parent = root; this.target.isPickable = false; this.target.setEnabled(false)
    this.targetPaint = new StandardMaterial('sunset-kaiju-sparring-buoy-paint', scene)
    this.targetPaint.disableLighting = true; this.targetPaint.diffuseColor = Color3.Black(); this.target.material = this.targetPaint
    this.painted = ''; this.sync()
  }
  private sync(view: SparView = this.spar.view(this.roundTime)) {
    const id = this.dance.role
    this.moves.hidden = view.active; this.drill.hidden = !view.active
    const startLabel = view.active ? 'Back to Dance' : 'Start solo Brawl'
    if (this.start.textContent !== startLabel) this.start.textContent = startLabel
    const cue = view.done ? 'Round finished' : view.side ? (view.side === 'left' ? 'Left pad' : 'Right pad') : 'Get ready'
    const score = view.score + '/' + view.total
    if (view.active) { this.canvas.dataset.kaijuBrawl = cue; this.canvas.dataset.kaijuScore = score }
    else { delete this.canvas.dataset.kaijuBrawl; delete this.canvas.dataset.kaijuScore }
    const pad = id && view.side ? MONSTERS[id] : null
    this.target?.setEnabled(!!pad)
    if (pad && this.target && this.targetPaint) {
      this.target.position.set(pad.at[0] + (view.side === 'left' ? -2.5 : 2.5) + view.shift, Math.min(7, pad.high * 0.68), pad.at[2] - 3.5)
      if (view.side === 'left') this.targetPaint.emissiveColor.set(0.28, 0.86, 0.72)
      else this.targetPaint.emissiveColor.set(0.92, 0.54, 0.22)
    }
    this.panel.hidden = this.worn || !nearKaiju(this.at)
    this.body.hidden = !this.open
    this.controls.hidden = !id
    this.choose.setAttribute('aria-expanded', String(this.open))
    const label = view.active ? cue + ' / ' + score + ' / Match the lit pad.' : id ? KAIJU_NAMES[id] + ' is following you' : 'Choose a monster'
    if (this.status.textContent !== label) this.status.textContent = label
    for (const [name, button] of this.roles) {
      const active = String(name === id)
      if (button.getAttribute('aria-pressed') !== active) button.setAttribute('aria-pressed', active)
    }
    const key = id ?? 'none'
    if (this.canvas.dataset.kaijuRole !== key) this.canvas.dataset.kaijuRole = key
    const page = key + '|' + (view.active ? cue + score : '')
    if (!this.texture || page === this.painted) return
    this.painted = page
    const c = this.texture.getContext() as unknown as CanvasRenderingContext2D
    c.fillStyle = '#18202b'; c.fillRect(0, 0, 1024, 512)
    c.strokeStyle = '#ffa147'; c.lineWidth = 12; c.strokeRect(13, 13, 998, 486)
    c.fillStyle = '#ffcf8e'; c.textAlign = 'center'; c.font = 'bold 66px sans-serif'; c.fillText(view.active ? cue.toUpperCase() + ' / ' + score : 'KAIJU DANCE', 512, 105, 950)
    c.font = 'bold 34px sans-serif'
    for (const [i, name] of KAIJU.entries()) {
      c.fillStyle = name === id ? '#74313b' : '#294f54'; c.fillRect(i * 256 + 34, 155, 188, 139)
      c.fillStyle = '#fff0c7'; c.fillText(KAIJU_NAMES[name], i * 256 + 128, 241, 178)
    }
    c.fillStyle = '#343643'; c.fillRect(35, 338, 954, 122)
    if (view.active || id) {
      c.fillStyle = '#39625a'; c.fillRect(38, 340, view.active ? 290 : 446, 118)
      c.fillStyle = '#fff0c7'; c.font = 'bold 31px sans-serif'
      if (view.active) { c.fillText('DANCE', 170, 407); c.fillText('RESET', 512, 407); c.fillText('RELEASE', 846, 407) }
      else { c.fillText('START SOLO BRAWL', 248, 407); c.fillText('RELEASE', 758, 407) }
      c.font = '24px sans-serif'
      c.fillText(view.active ? 'Raise the matching hand. Lower it before another hit.' : 'Solo practice uses lights, not other visitors.', 512, 488)
      this.texture.update()
      return
    }
    c.fillStyle = '#fff0c7'; c.fillText(id ? 'RELEASE • BACK TO AMBIENT DANCE' : 'Choose a monster, then move your head and hands.', 512, 415)
    this.texture.update()
  }
  press(ray: Ray, local: (p: Vector3) => Vec3) {
    if (!nearKaiju(this.at) || ray.direction.z <= 0.001) return false
    const [x, y, z] = local(ray.origin), [bx, by, bz] = KAIJU_BOARD, t = (bz - z) / ray.direction.z
    if (t < 0 || t > 7) return false
    const key = kaijuKey((x + ray.direction.x * t - bx) / KAIJU_STAND.width + 0.5, 0.5 - (y + ray.direction.y * t - by) / KAIJU_STAND.height, this.spar.view(this.roundTime).active)
    if (!key) return false
    if (key === 'brawl') this.toggleSpar()
    else if (key === 'reset') this.resetSpar()
    else { this.spar.leave(); if (key === 'release') this.dance.release(); else this.dance.select(key, this.at, this.yaw) }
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
    this.worn = worn; this.at = at; this.gentle = gentle
    this.yaw = look ? Math.atan2(look.x, look.z) : 0
    const now = performance.now() / 1000
    const samples = worn && now - this.touched <= 0.22 ? this.hands : []
    const pose = this.dance.step(at, this.yaw, samples, gentle, now, dt)
    this.roundTime += visibleSparTime(dt, !document.hidden && !!pose)
    if (!pose || document.hidden) this.spar.leave()
    else if (worn) {
      const seen: Partial<Record<SparSide, number>> = {}
      for (const hand of samples) seen[hand.side] = pose[hand.side]
      this.spar.hands(seen, this.roundTime)
    }
    if (pose) this.canvas.dataset.kaijuPose = [pose.left, pose.right, pose.lean, pose.bob, pose.yaw].map(n => n.toFixed(2)).join(',')
    else delete this.canvas.dataset.kaijuPose
    this.sync(this.spar.view(this.roundTime))
    return pose
  }
  leave() {
    this.spar.leave(); this.dance.release(); this.open = false; this.touched = -Infinity; this.hands = []; this.at = [0, -9, 0]
    delete this.canvas.dataset.kaijuPose
    this.sync()
  }
}

