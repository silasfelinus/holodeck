// The Infinite Museum on screen (t-032): builds the hall or room the visitor
// is in and the one behind the nearest door, slides the doors between them,
// and takes both down again once a door has closed behind the visitor.
// museum.ts decides what stands where and how it is walked, museumHang.ts
// which screens hang there; galleryRoom.ts owns the screens themselves.
// Everything is unlit with its shade in the vertex colours: no live lights.
import { Color3, DynamicTexture, Matrix, Mesh, Quaternion, StandardMaterial, TransformNode, Vector3, VertexData } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import type { GalleryConfig, GalleryScreen, SurfacePose } from '../../../packages/gallery-core/screens.ts'
import { DOOR, DOOR_CLOSES, DOOR_OPENS, MuseumPlan, PALETTES, doorsNear, museumRandom } from '../../../packages/gallery-core/museum.ts'
import type { Door, Place, Spot, Vec3 } from '../../../packages/gallery-core/museum.ts'
import { MURALS, buildPlace, doorSign } from '../../../packages/gallery-core/museumBuild.ts'
import type { MuseumMesh } from '../../../packages/gallery-core/museumBuild.ts'
import { MuseumHanging } from '../../../packages/gallery-core/museumHang.ts'

/** Places kept built, the ones in use included: turning back a room or two costs nothing. */
const KEPT = 5
const SIGN = { width: 1024, height: 1024, columns: 2, rows: 16, metres: [2.6, 0.325] as const }
/** Seconds a door takes, and how far it has slid before someone may walk through. */
const SLIDE = 0.55
const AJAR = 0.6
/** Another door has to be this much nearer before the next exhibition is hung behind it instead. */
const SETTLE = 1.5

type Built = { place: Place; root: TransformNode; meshes: Mesh[]; floor: Mesh; steps?: Mesh; solid: Mesh; slots: number[]; used: number }
type Sliding = { door: Door; beyond: string; open: number; opening: boolean }
export type MuseumChange = {
  /** Every screen that hangs somewhere, and whether its place can be seen. */
  hung: { pose: SurfacePose; seen: boolean }[]
  /** Screens that have just been carried to a new place. */
  moved: string[]
}

export class MuseumView {
  /** What the visitor may teleport onto. */
  onSurfaces: (meshes: Mesh[]) => void = () => {}
  onHang: (change: MuseumChange) => void = () => {}
  /** A hall was made ready: the lectern and the way home stand in it. */
  onHall: (centre: Vec3) => void = () => {}
  onPlace: (place: Place) => void = () => {}
  #scene: Scene
  #root: TransformNode
  #plan!: MuseumPlan
  #hanging!: MuseumHanging
  #place!: Place
  #built = new Map<string, Built>()
  #doors = new Map<string, Sliding>()
  #open = new Set<string>()
  #ahead: string | null = null
  #visited = new Set<string>()
  #came: string | null = null
  #seen = ''
  #clock = 0
  #glassFloor = false
  #solid: StandardMaterial
  #floor: StandardMaterial
  #clear: StandardMaterial
  #glass: StandardMaterial
  #mural: StandardMaterial
  #sign: StandardMaterial
  #signs: DynamicTexture
  #paint?: DynamicTexture
  #slots: number[] = []
  #panels?: Mesh
  #panelMatrices = new Float32Array(0)
  #panelColors = new Float32Array(0)

  constructor(scene: Scene, parent: TransformNode) {
    this.#scene = scene
    this.#root = new TransformNode('gallery-museum', scene)
    this.#root.parent = parent
    const unlit = (name: string) => {
      const m = new StandardMaterial('gallery-museum-' + name, scene)
      m.disableLighting = true; m.fogEnabled = false
      m.diffuseColor = Color3.Black(); m.specularColor = Color3.Black(); m.emissiveColor = Color3.White()
      return m
    }
    this.#solid = unlit('solid'); this.#floor = unlit('floor'); this.#glass = unlit('glass'); this.#mural = unlit('mural'); this.#sign = unlit('sign')
    // Hidden floors stay underfoot as clear glass, from above and below.
    this.#clear = unlit('floor-clear'); this.#clear.alpha = 0.16; this.#clear.backFaceCulling = false
    this.#signs = new DynamicTexture('gallery-museum-signs', { width: SIGN.width, height: SIGN.height }, scene, true)
    this.#sign.emissiveColor = Color3.Black(); this.#sign.emissiveTexture = this.#signs
    this.#slots = Array.from({ length: SIGN.columns * SIGN.rows }, (_, i) => i)
    this.#root.setEnabled(false)
  }

  get plan() { return this.#plan }
  get place() { return this.#place }
  /** How many places have been walked into. */
  get visited() { return this.#visited.size }
  get open(): ReadonlySet<string> { return this.#open }
  get hanging() { return this.#hanging }
  /** The meshes that stop a controller's ray or a click. */
  get walls(): Mesh[] { return [...this.#built.values()].filter(b => b.root.isEnabled()).map(b => b.solid) }

  /** A new fleet or another museum. True when it is another building, so the visitor starts again at the way in. */
  configure(config: GalleryConfig, screens: readonly GalleryScreen[], at: { x: number; z: number; feet: number }) {
    const { storeys, rooms, plan } = config.museum, old = this.#plan
    const moved = !old || old.storeys !== storeys || old.rooms !== rooms || old.plan !== plan
    if (moved) {
      for (const b of [...this.#built.values()]) this.#dispose(b)
      this.#plan = new MuseumPlan(config.museum)
      this.#visited.clear()
      if (!old || old.plan !== plan) this.#drawMurals()
    }
    this.#hanging = new MuseumHanging(this.#plan, config, screens)
    this.#seen = ''
    this.enter((moved ? undefined : this.#plan.placeAt(at.x, at.z, at.feet)) ?? this.#plan.hall(0, 0))
    // The next room is hung at once, so the whole fleet is up from the start.
    const spot = moved ? this.#plan.spots(this.#place)[0]!.position : [at.x, at.feet, at.z]
    this.update({ x: spot[0]!, z: spot[2]!, feet: spot[1]! }, 0)
    return moved
  }

  setEnabled(on: boolean) { this.#root.setEnabled(on) }
  showFloor(on: boolean) {
    this.#glassFloor = !on
    for (const b of this.#built.values()) b.floor.material = on ? this.#floor : this.#clear
  }

  /** A generated model has arrived: the places already up get it too, without taking down what hangs in them. */
  refresh() {
    for (const built of this.#built.values()) {
      const data = buildPlace(this.#plan, built.place), old = built.meshes.find(m => m.metadata?.pieces)
      if (old) { built.meshes.splice(built.meshes.indexOf(old), 1); old.dispose() }
      this.#fill(built.solid, data.solid)
      // Its bounds were measured before it was put in its place: put it there again, or it is taken for out of sight.
      built.solid.unfreezeWorldMatrix(); built.solid.computeWorldMatrix(true); built.solid.freezeWorldMatrix()
      if (!data.pieces.indices.length) continue
      const pieces = this.#mesh('pieces', data.pieces, this.#solid, built.root)
      pieces.computeWorldMatrix(true); pieces.freezeWorldMatrix()
      built.meshes.push(pieces)
    }
  }

  /** Be in a place at once: by teleport, or because the visitor turned up there. */
  enter(place: Place) {
    if (this.#place && this.#place.key !== place.key) this.#came = this.#place.key
    this.#doors.clear(); this.#open.clear(); this.#ahead = null
    for (const key of this.#hanging.places) if (key !== place.key) this.#hanging.strike(key)
    const moved = this.#ready(place)
    this.#arrive(place)
    this.#look(moved)
  }
  #arrive(place: Place) {
    this.#place = place
    this.#visited.add(place.key)
    this.onPlace(place)
  }
  /** Build and hang a place if it is not up already. The screens that were carried there. */
  #ready(place: Place): string[] {
    const built = this.#built.get(place.key) ?? this.#build(place)
    built.used = ++this.#clock
    if (this.#hanging.has(place.key)) return []
    if (place.kind === 'hall') this.onHall(place.centre)
    return this.#hanging.hang(place).map(p => p.id)
  }

  /** One frame: where the visitor's feet are, and how long it has been. */
  update(at: { x: number; z: number; feet: number }, seconds: number) {
    const plan = this.#plan, here = plan.placeAt(at.x, at.z, at.feet) ?? this.#place
    if (here.key !== this.#place.key) {
      if (![...this.#doors.values()].some(d => d.beyond === here.key)) { this.enter(here); return }
      this.#came = this.#place.key
      this.#arrive(here)
      for (const d of this.#doors.values()) if (d.beyond === here.key) d.beyond = this.#came
    }
    const near = doorsNear(plan, here, at.x, at.z, at.feet)
    const nearest = near[0], ahead = near.find(d => d.key === this.#ahead)
    if (nearest && (!ahead || nearest.distance < ahead.distance - SETTLE)) this.#ahead = nearest.key
    if (!near.some(d => d.key === this.#ahead)) this.#ahead = null
    let moved: string[] = [], slid = false
    for (const d of this.#doors.values()) {
      const n = near.find(x => x.key === d.door.key)
      d.opening = !!n && n.distance < DOOR_CLOSES
    }
    // The next exhibition goes up behind the nearest door once whatever was behind another has been taken down.
    const next = near.find(d => d.key === this.#ahead && (!this.#doors.size || this.#doors.has(d.key)))
    const wanted = new Set([here.key, ...[...this.#doors.values()].map(d => d.beyond)])
    if (next) wanted.add(plan.beyond(next.door, here.key).key)
    for (const key of this.#hanging.places) if (!wanted.has(key)) this.#hanging.strike(key)
    if (next && !this.#hanging.has(plan.beyond(next.door, here.key).key)) moved = this.#ready(plan.beyond(next.door, here.key))
    if (next && next.distance < DOOR_OPENS && !this.#doors.has(next.key)) this.#doors.set(next.key, { door: next.door, beyond: plan.beyond(next.door, here.key).key, open: 0, opening: true })
    for (const [key, d] of [...this.#doors]) {
      const to = Math.min(1, Math.max(0, d.open + (d.opening ? 1 : -1) * seconds / SLIDE))
      if (to !== d.open) { d.open = to; slid = true }
      if (d.open >= AJAR) this.#open.add(key); else this.#open.delete(key)
      if (!d.opening && d.open <= 0) { this.#doors.delete(key); slid = true }
    }
    this.#look(moved, slid)
  }

  /** Show what can be seen now: this place, and whatever is behind a door that is not shut. */
  #look(moved: string[], slid = true) {
    const visible = new Set([this.#place.key, ...[...this.#doors.values()].map(d => d.beyond)])
    const seen = [...visible].sort().join(' ') + '|' + [...this.#open].sort().join(' ')
    const changed = seen !== this.#seen
    if (changed) {
      this.#seen = seen
      for (const key of visible) { const place = this.#plan.place(key)!; (this.#built.get(key) ?? this.#build(place)).used = ++this.#clock }
      for (const [key, b] of this.#built) b.root.setEnabled(visible.has(key))
      this.onSurfaces([...this.#built.entries()].filter(([key]) => key === this.#place.key || [...this.#doors].some(([k, d]) => d.beyond === key && this.#open.has(k))).flatMap(([, b]) => b.steps ? [b.floor, b.steps] : [b.floor]))
      const spare = [...this.#built.values()].filter(b => !visible.has(b.place.key) && !this.#hanging.has(b.place.key)).sort((a, b) => a.used - b.used)
      while (this.#built.size > KEPT && spare.length) this.#dispose(spare.shift()!)
    }
    if (changed || moved.length) this.onHang({ hung: this.#hanging.places.flatMap(key => this.#hanging.poses(key).map(pose => ({ pose, seen: visible.has(key) }))), moved })
    if (changed || slid) this.#slide(visible)
  }

  // ----- getting about without walking -----
  /** Through a door of this place to one not seen yet, or else simply onwards. */
  nextRoom(feet: number): Spot {
    const doors = this.#plan.doors(this.#place), level = this.#plan.storeyAt(feet)
    const score = (d: Door) => { const key = this.#plan.beyond(d, this.#place.key).key; return (this.#visited.has(key) ? 4 : 0) + (key === this.#came ? 2 : 0) + (d.storey === level ? 0 : 1) }
    const door = doors.sort((a, b) => score(a) - score(b))[0]!, place = this.#plan.beyond(door, this.#place.key)
    this.enter(place)
    return this.#plan.entry(place, door)
  }
  /** The hall this place belongs to: itself, or the nearer end of the wing. */
  #hall(): Place {
    const p = this.#place
    if (p.kind === 'hall') return p
    const far = p.index >= this.#plan.rooms / 2
    return this.#plan.hall(p.i + (far && p.axis === 'x' ? 1 : 0), p.j + (far && p.axis === 'z' ? 1 : 0))
  }
  nextLevel(feet: number) { return (this.#plan.storeyAt(feet) + 1) % this.#plan.storeys }
  /** Up to the next floor of the hall, or from the top back to the ground. */
  nextFloor(feet: number): Spot {
    const level = this.nextLevel(feet), hall = this.#hall()
    this.enter(hall)
    return this.#plan.spots(hall)[level * 2]!
  }

  // ----- drawing -----
  #fill(mesh: Mesh, data: MuseumMesh) {
    const v = new VertexData()
    v.positions = data.positions; v.colors = data.colors; v.uvs = data.uvs; v.indices = data.indices
    v.applyToMesh(mesh)
  }
  #mesh(name: string, data: MuseumMesh, material: StandardMaterial, parent: TransformNode) {
    const mesh = new Mesh('gallery-museum-' + name, this.#scene)
    if (name === 'pieces') mesh.metadata = { pieces: true }
    this.#fill(mesh, data)
    mesh.parent = parent; mesh.material = material
    mesh.hasVertexAlpha = name === 'glass'
    mesh.isPickable = false; mesh.checkCollisions = false; mesh.applyFog = false
    return mesh
  }
  #build(place: Place): Built {
    const root = new TransformNode('gallery-place-' + place.key, this.#scene)
    root.parent = this.#root
    root.position.copyFromFloats(...place.centre)
    const data = buildPlace(this.#plan, place), meshes: Mesh[] = []
    const add = (name: keyof typeof data, material: StandardMaterial) => { const m = this.#mesh(name, data[name], material, root); meshes.push(m); return m }
    const solid = add('solid', this.#solid), floor = add('floor', this.#glassFloor ? this.#clear : this.#floor)
    if (data.pieces.indices.length) add('pieces', this.#solid)
    if (data.glass.indices.length) add('glass', this.#glass)
    if (data.mural.indices.length) add('mural', this.#mural)
    let steps: Mesh | undefined
    if (data.steps.indices.length) { steps = add('steps', this.#solid); steps.visibility = 0; steps.isPickable = true }
    floor.isPickable = true
    const built: Built = { place, root, meshes, solid, floor, slots: [], used: ++this.#clock, ...(steps ? { steps } : {}) }
    // Rooms not in use give up their signs before a new place needs them.
    const doors = this.#plan.doors(place), front = place.kind === 'hall' && !doors.some(d => d.axis === 'z' && d.far === place.key)
    const spare = [...this.#built.values()].filter(b => !b.root.isEnabled() && !this.#hanging.has(b.place.key)).sort((a, b) => a.used - b.used)
    while (this.#slots.length < doors.length + 1 && spare.length) this.#dispose(spare.shift()!)
    this.#built.set(place.key, built)
    meshes.push(this.#buildSigns(built, doors, front))
    for (const m of meshes) { m.computeWorldMatrix(true); m.freezeWorldMatrix() }
    root.setEnabled(false)
    return built
  }
  /** Over every door, what is on the other side. */
  #buildSigns(built: Built, doors: Door[], front: boolean) {
    const { place } = built, data: MuseumMesh = { positions: [], colors: [], uvs: [], indices: [] }, ctx = this.#signs.getContext() as unknown as CanvasRenderingContext2D
    const cell = { w: SIGN.width / SIGN.columns, h: SIGN.height / SIGN.rows }, [w, h] = SIGN.metres
    const put = (position: Vec3, yaw: number, words: string, color: string) => {
      const slot = this.#slots.shift()
      if (slot === undefined) return
      built.slots.push(slot)
      const col = slot % SIGN.columns, row = Math.floor(slot / SIGN.columns), x = col * cell.w, y = row * cell.h
      ctx.fillStyle = color; ctx.fillRect(x, y, cell.w, cell.h)
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      ctx.font = '600 38px sans-serif'
      ctx.fillText(words, x + cell.w / 2, y + cell.h / 2 + 2, cell.w - 28)
      ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic'
      const base = data.positions.length / 3, [cx, cy, cz] = place.centre
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        data.positions.push(position[0] - cx + Math.cos(yaw) * a * w / 2, position[1] - cy + b * h / 2, position[2] - cz - Math.sin(yaw) * a * w / 2)
        data.colors.push(1, 1, 1, 1)
        data.uvs.push((x + (a + 1) / 2 * cell.w) / SIGN.width, 1 - (y + (1 - b) / 2 * cell.h) / SIGN.height)
      }
      data.indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
    }
    for (const door of doors) {
      const { position, yaw } = doorSign(door, place), next = this.#plan.beyond(door, place.key)
      put(position, yaw, next.title, PALETTES[next.palette]!.deep)
    }
    if (front) put([place.centre[0], 3.4, place.centre[2] - 11.8], Math.PI, 'The Infinite Museum', PALETTES[place.palette]!.deep)
    this.#signs.update()
    return this.#mesh('signs', data, this.#sign, built.root)
  }
  #dispose(built: Built) {
    this.#built.delete(built.place.key)
    this.#slots.push(...built.slots)
    for (const m of built.meshes) m.dispose()
    built.root.dispose()
  }

  /** Both leaves of every door of the places in sight, one mesh for all of them. */
  #slide(visible: ReadonlySet<string>) {
    const doors = new Map([...visible].flatMap(key => this.#plan.doors(this.#plan.place(key)!).map(d => [d.key, d] as const)))
    const count = doors.size * 2
    if (!this.#panels) {
      const leaf = new Mesh('gallery-museum-doors', this.#scene), v = new VertexData(), positions: number[] = [], colors: number[] = [], indices: number[] = []
      // Two faces, each a frame round a lighter pane, the leaf standing in the plane of the wall.
      const PANE = [0.41, 0.455] as const
      const rect = (face: number, x0: number, x1: number, y0: number, y1: number, tone: number) => {
        const base = positions.length / 3
        for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as const) { const t = tone * (0.93 + 0.14 * y); positions.push(x, y, face * 0.5); colors.push(t, t, Math.min(1, t * 1.03), 1) }
        indices.push(...(face < 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map(i => base + i))
      }
      for (const face of [-1, 1]) {
        rect(face, -PANE[0], PANE[0], -PANE[1], PANE[1], 1)
        rect(face, -0.5, -PANE[0], -0.5, 0.5, 0.82); rect(face, PANE[0], 0.5, -0.5, 0.5, 0.82)
        rect(face, -PANE[0], PANE[0], -0.5, -PANE[1], 0.82); rect(face, -PANE[0], PANE[0], PANE[1], 0.5, 0.82)
      }
      // The meeting edges, seen when the doors stand apart.
      for (const side of [-1, 1]) { const base = positions.length / 3; for (const [y, z] of [[-0.5, -0.5], [-0.5, 0.5], [0.5, 0.5], [0.5, -0.5]] as const) { positions.push(side * 0.5, y, z); colors.push(0.6, 0.62, 0.68, 1) } indices.push(...[0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2].map(i => base + i)) }
      v.positions = positions; v.colors = colors; v.indices = indices
      v.applyToMesh(leaf)
      leaf.parent = this.#root; leaf.material = this.#solid
      leaf.isPickable = false; leaf.checkCollisions = false; leaf.applyFog = false; leaf.alwaysSelectAsActiveMesh = true
      this.#panels = leaf
    }
    if (this.#panelMatrices.length !== count * 16) { this.#panelMatrices = new Float32Array(count * 16); this.#panelColors = new Float32Array(count * 4) }
    let n = 0
    const scale = new Vector3(DOOR.half, DOOR.height, 0.08), at = new Vector3(), turn = new Quaternion(), matrix = new Matrix()
    for (const door of doors.values()) {
      const open = this.#doors.get(door.key)?.open ?? 0, ease = open * open * (3 - 2 * open)
      const accent = Color3.FromHexString(PALETTES[this.#plan.place(door.far)!.palette]!.second)
      for (const side of [-1, 1]) {
        // Never quite all the way in: a hand's breadth of each leaf stays in sight.
        const across = side * (DOOR.half / 2 + ease * (DOOR.half - 0.08))
        at.copyFromFloats(door.position[0] + (door.axis === 'z' ? across : 0), door.position[1] + DOOR.height / 2, door.position[2] + (door.axis === 'x' ? across : 0))
        Quaternion.RotationYawPitchRollToRef(door.axis === 'x' ? Math.PI / 2 : 0, 0, 0, turn)
        Matrix.ComposeToRef(scale, turn, at, matrix)
        matrix.copyToArray(this.#panelMatrices, n * 16)
        this.#panelColors.set([0.45 + accent.r * 0.55, 0.45 + accent.g * 0.55, 0.45 + accent.b * 0.55, 1], n * 4)
        n++
      }
    }
    this.#panels.thinInstanceSetBuffer('matrix', this.#panelMatrices, 16, false)
    this.#panels.thinInstanceSetBuffer('color', this.#panelColors, 4, false)
    this.#panels.setEnabled(n > 0)
  }

  /** Four paintings of big soft shapes, one picture for the whole museum. */
  #drawMurals() {
    const W = 1024, H = 1024 / MURALS
    this.#paint ??= new DynamicTexture('gallery-museum-murals', { width: W, height: W }, this.#scene, true)
    const ctx = this.#paint.getContext() as unknown as CanvasRenderingContext2D
    for (let row = 0; row < MURALS; row++) {
      const random = museumRandom(this.#plan.plan, 'painting', row), colors: string[] = [...PALETTES.flatMap(p => [p.accent, p.second, p.deep]), '#fff4e2', '#ffffff']
      const pick = () => colors[Math.floor(random() * colors.length)]!
      ctx.save()
      ctx.beginPath(); ctx.rect(0, row * H, W, H); ctx.clip()
      ctx.fillStyle = PALETTES[(row * 2 + this.#plan.plan) % PALETTES.length]!.second; ctx.fillRect(0, row * H, W, H)
      for (let i = 0; i < 15; i++) {
        // A closed wavy outline; the wall is about twice as tall as its row, so shapes are drawn squat.
        const cx = random() * W, cy = row * H + random() * H, r = (i < 6 ? 150 : 60) * (0.6 + random()), points = 7, wave = Array.from({ length: points }, () => 0.55 + random() * 0.75)
        const at = (k: number) => { const a = k / points * 2 * Math.PI, d = r * wave[k % points]!; return [cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.55] as const }
        ctx.fillStyle = pick(); ctx.beginPath()
        const half = (k: number) => { const [ax, ay] = at(k), [bx, by] = at(k + 1); return [(ax + bx) / 2, (ay + by) / 2] as const }
        ctx.moveTo(...half(points - 1))
        for (let k = 0; k < points; k++) ctx.quadraticCurveTo(...at(k), ...half(k))
        ctx.fill()
      }
      ctx.restore()
    }
    this.#paint.update()
    this.#mural.emissiveColor = Color3.Black(); this.#mural.emissiveTexture = this.#paint
  }

  dispose() {
    for (const b of [...this.#built.values()]) this.#dispose(b)
    this.#panels?.dispose()
    this.#signs.dispose(); this.#paint?.dispose()
    for (const m of [this.#solid, this.#floor, this.#clear, this.#glass, this.#mural, this.#sign]) m.dispose()
    this.#root.dispose()
  }
}
