// Which of the Holodeck's objects are worth a look in this frame. Babylon asks
// every mesh there is, for each eye, whether it is ready, enabled and in view: 568 of
// them, twice, when 49 are drawn, which took over half of the page's own time a frame
// (t-032, measured after the owner's Quest 2 run of 2026-12-22). This hands it a list
// worked out once a frame for both eyes, without what is switched off, what
// is invisible, and what stands in a room too far away to be seen from here.
import type { AbstractMesh, Scene } from '@babylonjs/core'

/** Metres to an object's nearest side. No room of the Holodeck can be seen across this: the gallery is 200 from the hub, and nothing in it reaches this far. What can be seen from further, like the Superfamous city's own streets, says so in `metadata.seenFrom`. */
export const FAR = 150
/** What is left out for being far or invisible is looked at again after this many frames, a few each frame. */
const ROUNDS = 40
/** After a jump to another room everything is looked at for this many frames, until what travels along has arrived. */
const ARRIVING = 20
const JUMP = 3
/** Switched-off objects asked each frame whether they are ready, so that a room's materials are still made before its door opens. */
const WARM = 4

type Point = { x: number; y: number; z: number }

export class DrawList {
  readonly #scene: Scene
  readonly #list: { data: AbstractMesh[]; length: number } = { data: [], length: 0 }
  /** Left out until its next look. */
  readonly #resting = new WeakSet<AbstractMesh>()
  readonly #known = new WeakSet<AbstractMesh>()
  readonly #was = { x: NaN, y: 0, z: 0 }
  #frame = -1
  #round = 0
  #arriving = ARRIVING
  #warm = 0

  /** Tells what a closed door hides from here, or null while nothing is. */
  #hidden: ((mesh: AbstractMesh) => boolean) | null = null

  constructor(scene: Scene) { this.#scene = scene }
  /** Leave out what stands on the far side of a closed door. */
  hide(hidden: ((mesh: AbstractMesh) => boolean) | null) {
    if (this.#hidden === hidden) return
    this.#hidden = hidden
    this.#arriving = Math.max(this.#arriving, 1)
  }
  /** Give the scene this list in place of all its meshes. */
  attach() { this.#scene.getActiveMeshCandidates = () => this.candidates() }

  candidates(): { data: AbstractMesh[]; length: number } {
    const scene = this.#scene, camera = scene.activeCamera, frame = scene.getFrameId(), list = this.#list
    if (frame === this.#frame || !camera) return camera ? list : { data: scene.meshes, length: scene.meshes.length }
    this.#frame = frame
    const at = camera.globalPosition, was = this.#was
    if (!(Math.abs(at.x - was.x) + Math.abs(at.y - was.y) + Math.abs(at.z - was.z) < JUMP)) this.#arriving = ARRIVING
    was.x = at.x; was.y = at.y; was.z = at.z
    const all = this.#arriving > 0
    if (all) this.#arriving--
    const round = this.#round = (this.#round + 1) % ROUNDS
    const meshes = scene.meshes, data = list.data
    let n = 0
    for (let i = 0; i < meshes.length; i++) {
      const mesh = meshes[i]!
      if (!mesh.isEnabled()) continue
      if (all || i % ROUNDS === round || !this.#known.has(mesh)) this.#look(mesh, at)
      if (!this.#resting.has(mesh) || (seen(mesh) && !this.#far.has(mesh))) data[n++] = mesh
    }
    data.length = n; list.length = n
    for (let k = 0; k < WARM && meshes.length; k++) {
      const mesh = meshes[this.#warm = (this.#warm + 1) % meshes.length]!
      if (!mesh.isEnabled()) mesh.isReady()
    }
    return list
  }
  readonly #far = new WeakSet<AbstractMesh>()
  #look(mesh: AbstractMesh, at: Point) {
    this.#known.add(mesh)
    // Where it is now: nobody else works that out while it is left out.
    mesh.computeWorldMatrix()
    const far = !mesh.infiniteDistance && !mesh.alwaysSelectAsActiveMesh && (distance(mesh, at) > ((mesh.metadata as { seenFrom?: number } | null)?.seenFrom ?? FAR) || !!this.#hidden?.(mesh))
    if (far) this.#far.add(mesh); else this.#far.delete(mesh)
    // What people bump into, or what reacts to being touched, is kept up to date every frame.
    if (far || (!seen(mesh) && !mesh.checkCollisions && !mesh.actionManager)) this.#resting.add(mesh); else this.#resting.delete(mesh)
  }
}
const seen = (mesh: AbstractMesh) => mesh.isVisible && mesh.visibility > 0
function distance(mesh: AbstractMesh, at: Point) {
  const { centerWorld: c, radiusWorld } = mesh.getBoundingInfo().boundingSphere
  return Math.hypot(c.x - at.x, c.y - at.y, c.z - at.z) - radiusWorld
}
