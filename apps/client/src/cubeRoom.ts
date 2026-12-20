// Cube World as a room in the one continuous space (owner direction
// 2026-12-19): the Cubic Broadcasting Network studio stands in the wing east
// of the launch hub, and its rules apply while you stand inside it. Walk in,
// point at the scoreboard and pull the trigger (or click it) to start a
// sixty-second unranked practice, then hit the pink cube. Walking out pauses.
//
// It reuses the renderer-neutral practice rules in packages/cube-world, so a
// run scores exactly as in the flat Cube World page. Local only: no score,
// pose or shot leaves this page, and the flat page's ranked and server-replay
// modes stay there.
import { Color3, DynamicTexture, Mesh, MeshBuilder, StandardMaterial } from '@babylonjs/core'
import type { AbstractMesh, PickingInfo, Ray, Scene } from '@babylonjs/core'
import { newPractice, practiceShot, tickPractice, togglePractice } from '../../../packages/cube-world/practice'
import type { PracticeState } from '../../../packages/cube-world/practice'
import { targetPlacement } from '../../../packages/cube-world/comfort'
import { CUBE_STAGE, cubeStagePoint } from './spaceLayout'

type Vec3 = [number, number, number]
const SEED = 20261214
/** Stage-local scenery: [width, height, depth] at [x, y, z], ahead of the pad. */
const SCENERY: { size: Vec3; at: Vec3; material: 'dark' | 'neon' | 'gold' | 'crowd' }[] = [
  { size: [10, 0.06, 8], at: [0, 0.03, 5.6], material: 'dark' },
  { size: [11, 5.2, 0.4], at: [0, 2.6, 9.8], material: 'dark' },
  ...[-1, 1].flatMap(side => [
    { size: [0.35, 4, 0.35] as Vec3, at: [side * 4.4, 2, 8.4] as Vec3, material: 'neon' as const },
    { size: [0.42, 0.42, 0.42] as Vec3, at: [side * 2.7, 3.4, 7.5] as Vec3, material: 'gold' as const },
    ...Array.from({ length: 6 }, (_, i) => ({
      size: [0.42, 0.42, 0.42] as Vec3, at: [side * (3.6 + (i % 2) * 0.5), 0.3 + (i % 3) * 0.25, 4.6 + i * 0.6] as Vec3, material: 'crowd' as const,
    })),
  ]),
]
const BOARD = { at: [0, 2.75, 9.5] as Vec3, size: [3.2, 0.8] as [number, number] }

export class CubeRoom {
  private readonly target: Mesh
  private readonly board: Mesh
  private readonly boardTexture: DynamicTexture
  private readonly meshes: AbstractMesh[] = []
  private state: PracticeState = newPractice(SEED, 'standing')
  private drawn = ''
  private lastShot = -Infinity
  private lastToggle = -Infinity

  constructor(private readonly scene: Scene, private readonly canvas: HTMLCanvasElement) {
    const yaw = CUBE_STAGE.yaw
    const materials = new Map<string, StandardMaterial>()
    const surface = (name: string, hex: string, glow: boolean) => {
      const material = new StandardMaterial('cube-room-' + name, scene)
      material.diffuseColor = Color3.FromHexString(hex)
      material.specularColor = Color3.Black()
      if (glow) material.emissiveColor = Color3.FromHexString(hex).scale(0.55)
      materials.set(name, material)
      return material
    }
    surface('dark', '#352b65', false); surface('neon', '#31d9d2', true); surface('gold', '#ffc357', true); surface('crowd', '#8266bb', false)
    const groups = new Map<string, Mesh[]>()
    for (const part of SCENERY) {
      const mesh = MeshBuilder.CreateBox('cube-room-part', { width: part.size[0], height: part.size[1], depth: part.size[2] }, scene)
      mesh.position.copyFromFloats(...cubeStagePoint(part.at))
      mesh.rotation.y = yaw
      groups.set(part.material, [...(groups.get(part.material) ?? []), mesh])
    }
    for (const [name, list] of groups) {
      const merged = Mesh.MergeMeshes(list, true, true, undefined, false, false)
      if (!merged) continue
      merged.name = 'cube-room-' + name
      merged.material = materials.get(name)!
      merged.isPickable = false
      merged.checkCollisions = false
      this.meshes.push(merged)
    }
    this.target = MeshBuilder.CreateBox('cube-room-target', { size: 1 }, scene)
    this.target.rotation.y = yaw
    this.target.material = surface('target', '#ff467f', true)
    this.target.checkCollisions = false
    this.meshes.push(this.target)
    this.board = MeshBuilder.CreatePlane('cube-room-board', { width: BOARD.size[0], height: BOARD.size[1] }, scene)
    this.board.position.copyFromFloats(...cubeStagePoint([BOARD.at[0], BOARD.at[1], BOARD.at[2] - 0.25]))
    this.board.rotation.y = yaw
    const boardMaterial = new StandardMaterial('cube-room-board', scene)
    this.boardTexture = new DynamicTexture('cube-room-board', { width: 1024, height: 256 }, scene, true)
    boardMaterial.emissiveTexture = this.boardTexture
    boardMaterial.diffuseColor = Color3.Black()
    boardMaterial.disableLighting = true
    this.board.material = boardMaterial
    this.board.checkCollisions = false
    this.meshes.push(this.board)
    this.place()
    this.draw()
  }

  get phase() { return this.state.phase }

  private place() {
    const placed = targetPlacement(this.state.target, this.state.stance, 'standard', 'center')
    this.target.position.copyFromFloats(...cubeStagePoint([placed.x, placed.y, placed.z]))
    this.target.scaling.setAll(this.state.target.size)
    this.target.setEnabled(this.state.phase !== 'finished')
  }

  private draw() {
    const s = this.state
    const seconds = Math.ceil((s.durationMs - s.elapsedMs) / 1000)
    const accuracy = s.shots ? Math.round(100 * s.hits / s.shots) : 0
    const headline = s.phase === 'running' ? 'HIT THE PINK CUBE · POINT HERE TO PAUSE'
      : s.phase === 'paused' ? 'PAUSED · POINT HERE TO RESUME'
        : s.phase === 'finished' ? 'SHOW OVER · POINT HERE TO PLAY AGAIN' : 'CUBE WORLD · POINT HERE TO START'
    const score = seconds + 's  |  ' + s.hits + ' HITS  |  ' + accuracy + '%'
    const key = headline + score
    if (key !== this.drawn) {
      this.drawn = key
      this.boardTexture.drawText(headline, null, 80, 'bold 40px sans-serif', '#ffc357', '#211744', true, false)
      this.boardTexture.drawText(score, null, 190, 'bold 72px sans-serif', '#ffffff', null, true, true)
      const data = this.canvas.dataset
      data.cubeRoom = s.phase
      data.cubeRoomHits = String(s.hits)
      data.cubeRoomShots = String(s.shots)
    }
  }

  private toggle() {
    this.state = this.state.phase === 'finished' ? togglePractice(newPractice(SEED, 'standing')) : togglePractice(this.state)
    this.place()
    this.draw()
  }

  /** A shot or a press: the scoreboard starts and pauses; while running, anything else in the room is a shot. */
  pick(info: PickingInfo | null | undefined) {
    const mesh = info?.hit ? info.pickedMesh : null
    const now = performance.now()
    // A controller trigger can arrive as both a pointer pick and an XR select.
    if (mesh === this.board) {
      if (now - this.lastToggle > 800) { this.lastToggle = now; this.toggle() }
      return true
    }
    if (this.state.phase !== 'running') return mesh === this.target
    if (now - this.lastShot < 90) return true
    this.lastShot = now
    this.state = practiceShot(this.state, mesh === this.target ? this.state.target.id : null)
    this.place()
    this.draw()
    return true
  }

  pickRay(ray: Ray) {
    return this.pick(this.scene.pickWithRay(ray, mesh => mesh === this.board || mesh === this.target))
  }

  /** Runs the clock while you stand in the room; walking out pauses. */
  update(inside: boolean, deltaMs: number) {
    if (!inside && this.state.phase === 'running') this.state = togglePractice(this.state)
    else this.state = tickPractice(this.state, deltaMs)
    if (this.state.phase === 'finished') this.target.setEnabled(false)
    this.draw()
  }

  dispose() { for (const mesh of this.meshes) mesh.dispose(); this.boardTexture.dispose() }
}
