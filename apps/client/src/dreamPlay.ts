// What there is to play with in the Dream Theatre, and what makes it lush, drawn (Conductor
// resonance-worlds t-030): the Toy Orchestra, roses and leaves, strings of bulbs, a paper town,
// balloons with baskets, a paper whale, the stage hand's desk, paper in the air, the great
// lamps, and overhead the show that every music world has. Where it all is and what it answers
// to is packages/dream-theatre/play.ts. Twelve draws for all of it.
import { DynamicTexture, Matrix, MeshBuilder, Quaternion, Vector3, Vector4 } from '@babylonjs/core'
import type { Mesh, Ray, Scene, ShaderMaterial, TransformNode } from '@babylonjs/core'
import { AIRSHIPS, CANNONS, DESK, LAMPS, LEVERS, ORCHESTRA } from '../../../packages/dream-theatre/plan.ts'
import type { Vec3 } from '../../../packages/dream-theatre/plan.ts'
import { DreamPlay, HANDFULS, HANDFUL_LIFE, LEVER_NAMES, PAPERS, PIECES, airshipAt, whaleAt } from '../../../packages/dream-theatre/play.ts'
import type { Found, Hand } from '../../../packages/dream-theatre/play.ts'
import * as shapes from '../../../packages/dream-theatre/playShapes.ts'
import type { DreamHearing } from '../../../packages/dream-theatre/hearing.ts'
import type { Shape } from '../../../packages/dream-theatre/shapes.ts'
import type { EffectRack } from '../../../packages/resonance/effects.ts'
import type { Floater, FloaterStyle } from '../../../packages/resonance/floaters.ts'
import { inTune } from '../../../packages/resonance/skyShow.ts'
import { SKY_STYLES } from '../../../packages/resonance/skyStyles.ts'
import type { DreamPaint } from './dreamShaders'
import { AIR, FAR_LAMP, HALOS, PAPER_IN_THE_AIR } from './dreamShaders'
import { DreamSound } from './dreamSound'
import { FloaterMesh } from './floaterMesh'
import { SkyShowMesh } from './skyShow'
import type { ShowLight } from './theatreLight'

/** Balloons on strings, let go at some party: round the seats and before the stage. */
const BALLOONS: FloaterStyle = { look: 'balloon', many: 15, size: [0.15, 0.24], middle: [0, 0.6], ring: [3.6, 9.4], high: [1.5, 2.9], glides: 1.5, lifts: 1.2 }
/** Pieces of paper that come down from the flies, for each of the three kinds. */
const DOWN = 150
type Side = 'left' | 'right'
type Aimed = { ball: Floater | null; toy: Found | null; far: number }

const MODELS = { orchestra: shapes.orchestra, strings: shapes.festoons, town: shapes.town, props: shapes.props, levers: shapes.levers, guests: shapes.guests, whale: shapes.whale, garden: shapes.garden }
type Models = { [K in keyof typeof MODELS]: ReturnType<typeof MODELS[K]> }
/** Works the large ones out one at a time, since a headset has a frame to draw in between. */
export function* models(): Generator<void, Models> { const made: Record<string, unknown> = {}; for (const [name, make] of Object.entries(MODELS)) { made[name] = make(); yield } return made as Models }

export class DreamToys {
  readonly play = new DreamPlay()
  readonly sound = new DreamSound()
  readonly sky: SkyShowMesh
  readonly balloons: FloaterMesh
  private aimed: Aimed | null = null
  private readonly whale: Mesh
  private readonly ships: Mesh
  private readonly rows: { mesh: Mesh; many: number }[]
  private readonly loose: Mesh
  private readonly matrices = new Float32Array(16 * AIRSHIPS.length)
  private readonly moods = new Float32Array(4 * AIRSHIPS.length)
  private readonly joints: number[]
  private readonly paper: ShaderMaterial
  private readonly lamp: ShaderMaterial
  private readonly halo: ShaderMaterial
  private touched = 0
  private volley = 0
  private haptic: (side: Side, strength: number) => void

  constructor(scene: Scene, private readonly root: TransformNode, home: Vector3, private readonly paint: DreamPaint, private readonly dream: DreamHearing, models: Models, mesh: (name: string, s: Shape, material: ShaderMaterial, still?: boolean, own?: number) => Mesh, haptic: (side: Side, strength: number) => void) {
    const { solid } = paint, { play, sound } = this; this.haptic = haptic
    mesh('orchestra', models.orchestra, solid.band, false); mesh('strings', models.strings, solid.string, false); mesh('town', models.town, solid.town, false); mesh('props', models.props, solid.still); mesh('levers', models.levers, solid.lever, false); mesh('guests', models.guests, solid.box, false)
    this.whale = mesh('whale', models.whale, solid.whale, false)
    const pivots = shapes.pivots(); this.joints = Array.from({ length: pivots.length / 3 }, (_, i) => [pivots[i * 3]!, pivots[i * 3 + 1]!, pivots[i * 3 + 2]!, 0]).flat()
    solid.band.setArray4('stands', ORCHESTRA.flatMap(p => [...p.at, p.yaw])); solid.lever.setArray4('stands', shapes.leverPlaces())
    // What grows: one rose and one sprig, many times over.
    const { garden } = models, up = new Vector3(), q = new Quaternion(), turn = new Quaternion(), size = new Vector3(), at = new Vector3(), m = new Matrix()
    const grown = (name: string, s: Shape, kind: 'rose' | 'sprig', all: readonly shapes.Planted[]) => {
      const made = mesh(name, s, paint.grows(kind), false), places = new Float32Array(16 * all.length), tint = new Float32Array(4 * all.length)
      all.forEach((p, i) => { up.set(...p.up); Quaternion.FromUnitVectorsToRef(Vector3.UpReadOnly, up, q); Quaternion.RotationAxisToRef(Vector3.UpReadOnly, p.turn, turn); q.multiplyInPlace(turn); Matrix.ComposeToRef(size.setAll(p.size), q, at.set(...p.at), m); m.copyToArray(places, i * 16); tint.set([...p.tone, p.note], i * 4) })
      made.thinInstanceSetBuffer('matrix', places, 16, true); made.thinInstanceSetBuffer('tint', tint, 4, true); made.thinInstanceSetBuffer('mood', new Float32Array(4 * all.length), 4, true)
      return { mesh: made, many: all.length }
    }
    this.rows = [grown('roses', shapes.rose(), 'rose', garden.roses), grown('leaves', shapes.sprig(), 'sprig', garden.leaves)]
    const ships = this.ships = mesh('balloons', shapes.airship(), paint.grows('airship'), false), dyed = new Float32Array(4 * AIRSHIPS.length)
    AIRSHIPS.forEach((a, i) => { const [one, two] = shapes.AIRSHIP_LOOKS[a.look]!; dyed.set([...one, a.note], i * 4); this.moods.set([...two, 0], i * 4) })
    ships.thinInstanceSetBuffer('matrix', this.matrices, 16, false); ships.thinInstanceSetBuffer('tint', dyed, 4, true); ships.thinInstanceSetBuffer('mood', this.moods, 4, false)
    this.paper = paint.make('paper', PAPER_IN_THE_AIR); this.paper.setArray4('handfuls', new Array(HANDFULS * 4).fill(0)); this.paper.setArray4('ways', new Array(HANDFULS * 4).fill(0)); this.paper.setArray4('dyes', new Array(HANDFULS * 4).fill(0)); this.paper.setVector3('falls', Vector3.Zero())
    this.loose = mesh('paper', AIR.paper(DOWN, HANDFULS, PIECES), this.paper, false)
    this.lamp = paint.make('great-lamps', FAR_LAMP); this.lamp.setArray4('beams', new Array(LAMPS.length * 4).fill(0)); this.lamp.setArray3('beamTones', new Array(LAMPS.length * 3).fill(1)); mesh('great-lamps', AIR.beams(LAMPS), this.lamp, false).alphaIndex = 9
    this.halo = paint.make('halos', HALOS); this.halo.setFloats('chords', new Array(12).fill(0)); mesh('halos', shapes.halos(), this.halo, false).alphaIndex = 26
    this.plate(scene)
    this.sky = new SkyShowMesh(scene, root, home, SKY_STYLES.theatre, dream.color, 12); this.balloons = new FloaterMesh(scene, root, home, 'theatre', BALLOONS, dream.color, 27)
    const { show } = this.sky, { floaters } = this.balloons
    show.onSend = at => sound.whoosh(at); show.onOpen = (at, note) => sound.opens(note, at)
    floaters.onHit = (at, note, hard, side) => { play.struck[note] = Math.max(play.struck[note]!, 0.5 + 0.5 * hard); sound.boing(note, at, hard); if (side) haptic(side as Side, 0.2 + 0.5 * hard) }
    floaters.onOpen = (at, note) => show.hang(at, note)
    dream.onConfetti = (side, strength) => play.cannon(side, strength)
    play.onPlay = (kind, id, at, note, hard) => {
      if (kind === 'player') sound.solo(ORCHESTRA[id]!.id, [note, ...[1, 2, 3, 4].map(k => inTune(this.chord, id + k))], at)
      else if (kind === 'footlight') { sound.footlight(note, at); show.flare(at, note) }
      else if (kind === 'ray') sound.ray(note, at)
      else if (kind === 'horn') { sound.horn(note, at); dream.blow(id, 0.6 + 0.4 * hard, [...dream.color.note(note)]) }
      else if (kind === 'planet') sound.planet(note, id, at)
      else if (kind === 'lamp') { for (let i = 0; i < 4; i++) sound.planet(inTune(this.chord, i), i, at); show.flare(at, note) }
      else if (kind === 'moon') { sound.yawn(note, at); dream.shower() }
      else if (kind === 'box') sound.applause(at)
      else if (kind === 'airship') { sound.burner(note, at); show.flare([at[0], at[1] + 5, at[2]], note) }
      else if (kind === 'whale') { sound.whale(note, at); show.flare([at[0], at[1] + 1.5, at[2]], note) }
      else if (kind === 'cranes') sound.flutter(note, at)
      else if (kind === 'popcorn') sound.popcorn(at)
      else if (kind === 'tree') sound.rustle(note, at)
      else { sound.lever(note, at); if (LEVERS[id] === 'encore') { for (const c of CANNONS) sound.cannon(c); sound.applause([0, 5, -6]); dream.shower(); this.volley = 0 } }
    }
  }
  private get chord() { return this.dream.heard.active > 0.2 ? this.dream.heard.harmony : null }
  /** What the levers are for, on the board behind them. */
  private plate(scene: Scene) {
    const W = 1024, H = 200, picture = new DynamicTexture('dream-levers', { width: W, height: H }, scene, true), c = picture.getContext() as unknown as CanvasRenderingContext2D
    c.fillStyle = '#2c1030'; c.fillRect(0, 0, W, H); c.strokeStyle = '#e2a33a'; c.lineWidth = 8; c.strokeRect(9, 9, W - 18, H - 18); c.textAlign = 'center'; c.textBaseline = 'middle'
    LEVER_NAMES.forEach((name, i) => { const x = W / 2 + (i - 2) * 0.3 / 1.6 * W; c.fillStyle = ['#dff0ff', '#ff8aa0', '#ffc860', '#b0a4ff', '#ff7a6a'][i]!; c.font = 'italic 700 50px Georgia, serif'; c.fillText(name, x, 84, 178); c.beginPath(); c.moveTo(x - 13, 132); c.lineTo(x + 13, 132); c.lineTo(x, 154); c.closePath(); c.fill() }); picture.update()
    const board = MeshBuilder.CreatePlane('dream-levers', { width: 1.6, height: 0.3125 }, scene), s = Math.sin(DESK.yaw), k = Math.cos(DESK.yaw), z = DESK.deep / 2 - 0.09; board.parent = this.root; board.position.set(DESK.at[0] + z * s, DESK.high + 0.46, DESK.at[2] + z * k); board.rotation.y = DESK.yaw; board.material = this.paint.sign('levers', picture); board.isPickable = false; board.metadata = { seenFrom: 60 }
  }

  /** Puts the show overhead on the rack, or takes it off again. */
  listen(rack: EffectRack, on: boolean) { this.sky.listen(rack, on) }
  light(light: ShowLight) { this.sky.light(light); this.balloons.light(light) }
  /** How much is drawn, as frames get late: 0 for all of it to 3. */
  detail(level: number, particles: number, creatures: number) {
    this.sky.detail(level); this.balloons.floaters.many = [15, 13, 9, 6][level]!
    for (const { mesh, many } of this.rows) mesh.thinInstanceCount = Math.round(many * [1, 0.85, 0.6, 0.4][level]!)
    this.paper.setFloat('share', [1, 0.75, 0.5, 0.3][level]! * Math.min(1, particles))
    const n = Math.round(AIRSHIPS.length * [1, 1, 0.75, 0.5][level]! * Math.min(1, 0.4 + creatures)); this.ships.thinInstanceCount = Math.max(1, n); this.whale.setEnabled(creatures > 0.05)
  }
  private meets(ray: Ray, from: Vec3, most = Infinity): Aimed | null {
    const way = [ray.direction.x, ray.direction.y, ray.direction.z] as const, ball = this.balloons.floaters.find(from, way), found = this.play.find(from, way), toy = found && !(found.kind === 'whale' && !this.whale.isEnabled()) ? found : null
    const near = Math.min(ball?.far ?? Infinity, toy?.far ?? Infinity); if (near >= most || near === Infinity) return null
    return ball && ball.far <= near ? { ball: ball.floater, toy: null, far: near } : { ball: null, toy, far: near }
  }
  get aims() { return !!this.aimed }
  /** What a ray rests on, if it is nearer than `most`. */
  aim(ray: Ray | null, from: Vec3, most = Infinity): boolean { this.aimed = ray ? this.meets(ray, from, most) : null; return !!this.aimed }
  press(ray: Ray, from: Vec3, side: Side | null, most = Infinity): boolean {
    const first = this.meets(ray, from, most); if (!first) return false
    if (first.toy) this.play.strike(first.toy); else this.balloons.floaters.poke(from, [ray.direction.x, ray.direction.y, ray.direction.z], side)
    if (side) this.haptic(side, 0.35)
    return true
  }
  /** Up, and at nothing else: a light of their own goes there. */
  send(ray: Ray, from: Vec3, side: Side | null): boolean { if (!this.sky.show.launch(from, [ray.direction.x, ray.direction.y, ray.direction.z])) return false; if (side) this.haptic(side, 0.4); return true }
  touch(hands: readonly Hand[]) {
    const now = performance.now(), batted = this.balloons.floaters.touch(hands, Math.min(0.1, (now - this.touched) / 1000)); this.touched = now
    for (const side of this.play.touch(hands.filter(h => !batted.includes(h.side)))) this.haptic(side as Side, 0.6)
  }
  /** They have just come in, or been put somewhere else. */
  arrived() { this.play.arrive() }

  /** Once a frame, after the music. */
  update(deltaMs: number, seconds: number, eyes: Vec3, look: Vec3, pace: number, rise: number) {
    const { play, dream, paint, paper, whale } = this, { solid } = paint, { now, heard } = dream
    play.step(deltaMs, seconds, eyes, heard, dream, rise)
    // An encore goes on for a while overhead.
    while (play.encore < 4 && this.volley < play.encore * 2.6) { this.volley++; const a = this.volley * 2.4; this.sky.show.flare([Math.sin(a) * 9, 3, 6 + Math.cos(a) * 9], inTune(this.chord, this.volley)) }
    const { angles, poses } = play, lit = Array.from(poses)
    for (let i = 0; i < angles.length; i++) this.joints[i * 4 + 3] = angles[i]!
    const toy = this.aimed?.toy; if (toy?.kind === 'player') lit[toy.id * 4 + 3]! += 0.4
    solid.band.setArray4('joints', this.joints); solid.band.setArray4('poses', lit)
    if (toy) { const { id, kind } = toy; if (kind === 'planet') play.planets[id] = Math.max(play.planets[id]!, 0.35); if (kind === 'footlight') play.struck[id] = Math.max(play.struck[id]!, 0.3); if (kind === 'whale') play.whale = Math.max(play.whale, 0.3); if (kind === 'box') play.cheers[id] = Math.max(play.cheers[id]!, 0.12); if (kind === 'airship') play.airships[id]!.lit = Math.max(play.airships[id]!.lit, 0.24) }
    const swims = whaleAt(seconds); whale.position.set(...swims.at); whale.rotation.set(swims.pitch, swims.yaw, 0.10 * Math.sin(seconds * 0.4) - 0.14)
    const m = new Matrix(), size = new Vector3(), at = new Vector3(), q = new Quaternion()
    AIRSHIPS.forEach((a, i) => { const { lit, up } = play.airships[i]!; Quaternion.RotationYawPitchRollToRef(i * 1.3 + seconds * 0.03, 0.03 * Math.sin(seconds * 0.5 + i), 0.03 * Math.cos(seconds * 0.43 + i), q); Matrix.ComposeToRef(size.setAll(a.size), q, at.set(...airshipAt(i, seconds, now.swell, up)), m); m.copyToArray(this.matrices, i * 16); this.moods[i * 4 + 3] = Math.min(1, lit * 1.2) })
    this.ships.thinInstanceBufferUpdated('matrix'); this.ships.thinInstanceBufferUpdated('mood')
    // Paper.
    const { color } = dream, falls = play.falling, any = falls.some(f => f > 0.01) || play.handfuls.some(h => h.age < HANDFUL_LIFE); this.loose.setEnabled(any)
    if (any) {
      paper.setVector3('falls', new Vector3(...falls as [number, number, number])); paper.setVector4('sides', new Vector4(eyes[0], eyes[1], eyes[2], now.spark))
      paper.setArray4('handfuls', play.handfuls.flatMap(h => [...h.at, h.age < HANDFUL_LIFE ? h.age : -1])); paper.setArray4('ways', play.handfuls.flatMap(h => [...h.way, h.wide])); paper.setArray4('dyes', play.handfuls.flatMap(h => [...color.note(h.note), PAPERS.indexOf(h.paper)]))
    }
    // The great lamps sweep to and fro, two by two.
    const sweeps = now.sweep * Math.PI * 2, glow = 0.10 + 0.9 * now.beams
    this.lamp.setArray4('beams', LAMPS.flatMap(({ yaw }, i) => { const a = yaw + 0.42 * Math.sin(sweeps + i * 1.6), high = 0.95 + 0.20 * Math.sin(sweeps * 0.5 + i * 2.2); return [Math.sin(a) * Math.cos(high), Math.sin(high), Math.cos(a) * Math.cos(high), glow * now.dusk] }))
    this.lamp.setArray3('beamTones', LAMPS.flatMap((_, i) => { const c = color.look.colors[i % color.look.colors.length]!; return [0.35 + 0.65 * c[0], 0.35 + 0.65 * c[1], 0.35 + 0.65 * c[2]] }))
    const mine = (v: number, n: number) => Math.min(1.3, v + play.struck[n]!); this.halo.setFloats('notes', Array.from(dream.strung, mine)); this.halo.setFloats('chords', Array.from(dream.chord, mine))
    this.sky.update(deltaMs, eyes, look, pace)
    this.balloons.floaters.step(deltaMs, eyes, heard, pace); this.balloons.draw(deltaMs, eyes, now.strings, this.aimed?.ball ?? null)
    this.sound.update(1, now.music, eyes, look)
  }
  /** For the browser checks: where some of each are from these eyes, and what has answered. */
  says(eyes: Vec3) {
    const from = (at: readonly number[]) => at.map((v, i) => Math.round((v - eyes[i]!) * 100) / 100), { went, blooms } = this.sky.show, { floaters } = this.balloons
    const places = Object.fromEntries(Object.entries(this.play.places()).map(([kind, all]) => [kind, all.map(from)]))
    return { sent: went.sent ?? 0, places, hung: blooms.filter(b => b.kept && b.age < b.life).length, hits: floaters.hits, played: this.play.went, falling: this.play.falling.map(f => Math.round(f * 10) / 10), ball: floaters.shown.filter(f => f.there > 0.9 && !f.flies).map(f => from(f.at)).sort((a, b) => Math.hypot(...a) - Math.hypot(...b))[0] ?? null }
  }
  broken() { return this.sky.broken() || this.balloons.broken() }
  quiet() { this.sound.update(0, 0, [0, 0, 0], [0, 0, 1]) }
  dispose() { this.sound.dispose(); this.sky.dispose(); this.balloons.dispose() }
}
