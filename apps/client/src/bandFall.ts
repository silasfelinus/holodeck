// What playing along looks like (owner direction 2026-12-23: "training in sync
// with playing for reals"): coloured discs fall onto the pads themselves and
// close on their rims on the beat, a bar falls for the foot, and over the
// keyboard bars as long as their notes slide down to the very keys to press.
// It follows the layout, so over a lined-up kit it marks the real one. A
// ukulele is held where the player likes, so its strums run to a line beside
// it, under the shape to hold. A few draws of thin instances and a panel or two.
import { Color3, DynamicTexture, Matrix, Mesh, MeshBuilder, Quaternion, StandardMaterial, Vector3, VertexData } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import { DRUM_PARTS, KEY_DEPTH, WHITE_KEYS, axes, keyMiddles, outerRadius } from '../../../packages/band/rig.ts'
import type { DrumPart, Pose, RigStation, Vec3 } from '../../../packages/band/rig.ts'
import { NOTE_NAMES, UKE_STRINGS, pitchClass, ukeShape } from '../../../packages/band/theory.ts'
import { rigNoteTime, rigResult } from '../../../packages/band/rig-trainer.ts'
import type { RigNote, RigRun, RigTarget } from '../../../packages/band/rig-trainer.ts'
import { stepSeconds } from '../../../packages/band/clock.ts'
import { multiplier } from '../../../packages/hero/scoring.ts'
import type { Judgement } from '../../../packages/hero/scoring.ts'
import type { BandRig } from './bandRig.ts'

export type Rgb = [number, number, number]
const rgb = (hex: string): Rgb => { const c = Color3.FromHexString(hex); return [c.r, c.g, c.b] }
export const PAD_COLOR: Record<DrumPart, Rgb> = {
  snare: rgb('#ff4d5e'), hat: rgb('#ffd43b'), 'tom-1': rgb('#4f9dff'), 'tom-2': rgb('#2fd08a'), 'tom-3': rgb('#b27bff'), crash: rgb('#ff944d'), ride: rgb('#5fe3f2'), kick: rgb('#ffb020'), 'hat-pedal': rgb('#ffd43b'),
}
const HAND_COLOR = { right: { white: rgb('#4fb0ff'), black: rgb('#2673d9') }, left: { white: rgb('#4fe08a'), black: rgb('#1f9d56') } }
const BURST: Record<Judgement, Rgb> = { perfect: rgb('#fff2b0'), good: rgb('#a9d7ff'), miss: rgb('#ff5a5f') }

/** Seconds of notes in sight, and the metres they fall in that time: up and away from the player, so each pad's own are told apart. */
export const LEAD = 1.7
const DROP = 1.25, KEY_DROP = 0.95
const FALL: Vec3 = [0, 0.82, 0.572]
const KEY_TILT = 0.38
const MAX = 96
const BURST_SECONDS = 0.32
/** The score panel, from each station's spot. */
const PANEL = { drums: [0.06, 2.09, 2.1] as Vec3, keys: [0.62, 1.62, 1.35] as Vec3, uke: [0.86, 2.02, 1.6] as Vec3 }
/** The ukulele's chords, and the lane its strums run along, from its spot. */
const SHAPES = { at: [0.86, 1.58, 1.6] as Vec3, width: 640, height: 270 }, LANE = { x: 0.46, y: 1.26, z: 1.58, length: 0.92 }
const STRUM_COLOR = { down: rgb('#4fb0ff'), up: rgb('#4fe08a') }
const PANEL_PX = { width: 640, height: 256 }, PANEL_SIZE = { width: 1.0, height: 0.4 }

export class Pool {
  readonly matrices = new Float32Array(16 * MAX)
  readonly colors = new Float32Array(4 * MAX)
  count = 0
  constructor(readonly mesh: Mesh) {
    mesh.isPickable = false
    mesh.checkCollisions = false
    mesh.alwaysSelectAsActiveMesh = true
    mesh.hasVertexAlpha = true
    mesh.thinInstanceSetBuffer('matrix', this.matrices, 16, false)
    mesh.thinInstanceSetBuffer('color', this.colors, 4, false)
    mesh.setEnabled(false)
  }
  add(matrix: Matrix, color: Rgb, alpha: number) {
    if (this.count >= MAX) return
    matrix.copyToArray(this.matrices, this.count * 16)
    this.colors.set([...color, alpha], this.count * 4)
    this.count++
  }
  show() {
    this.mesh.setEnabled(this.count > 0)
    if (!this.count) return
    this.mesh.thinInstanceCount = this.count
    this.mesh.thinInstanceBufferUpdated('matrix')
    this.mesh.thinInstanceBufferUpdated('color')
  }
}

/** A disc of radius 1 facing up: a bright rim round a faint middle, so what is under it stays in view. */
function discData() {
  const rings: [number, number][] = [[0, 0.16], [0.78, 0.3], [0.86, 1], [1, 1]], around = 40
  const positions: number[] = [], colors: number[] = [], indices: number[] = []
  for (const [r, a] of rings) for (let i = 0; i < around; i++) {
    const t = i / around * Math.PI * 2
    positions.push(Math.cos(t) * r, 0, Math.sin(t) * r); colors.push(1, 1, 1, a)
  }
  for (let ring = 0; ring + 1 < rings.length; ring++) for (let i = 0; i < around; i++) {
    const a = ring * around + i, b = ring * around + (i + 1) % around, c = a + around, d = b + around
    indices.push(a, c, b, b, c, d)
  }
  const data = new VertexData()
  data.positions = positions; data.colors = colors; data.indices = indices
  data.normals = positions.map((_, i) => i % 3 === 1 ? 1 : 0)
  return data
}

/** An arrow pointing down, one unit tall. */
function arrowData() {
  const at: [number, number][] = [[-0.12, 0.5], [0.12, 0.5], [0.12, -0.02], [-0.12, -0.02], [-0.36, -0.02], [0.36, -0.02], [0, -0.5]]
  const data = new VertexData()
  data.positions = at.flatMap(([x, y]) => [x, y, 0])
  data.normals = at.flatMap(() => [0, 0, -1])
  data.indices = [0, 1, 2, 0, 2, 3, 4, 5, 6]
  return data
}

export class BandFall {
  private readonly arrows: Pool
  private readonly lane: Pool
  private readonly pools: readonly Pool[]
  private readonly shapes: Mesh
  private readonly shapesTexture: DynamicTexture
  private shapesDrawn = ''
  private readonly discs: Pool
  private readonly bars: Pool
  private readonly keyBars: Pool
  private readonly panel: Mesh
  /** Says that the long bar is the foot's, at the end of the line it lands on. */
  private readonly foot: Mesh
  private readonly texture: DynamicTexture
  private readonly owned: { dispose(): void }[] = []
  private bursts: { target: RigTarget; judgement: Judgement; at: number }[] = []
  private drawn = ''
  private readonly at = new Vector3()
  private readonly size = new Vector3()
  private readonly turn = new Quaternion()
  private readonly matrix = new Matrix()

  constructor(scene: Scene, private readonly rig: BandRig) {
    const light = new StandardMaterial('band-fall', scene)
    light.emissiveColor = Color3.White()
    light.diffuseColor = Color3.Black()
    light.disableLighting = true
    light.backFaceCulling = false
    const disc = new Mesh('band-fall-discs', scene)
    discData().applyToMesh(disc)
    const box = (name: string) => { const mesh = MeshBuilder.CreateBox(name, { size: 1 }, scene); mesh.material = light; return mesh }
    const bars = box('band-fall-bars'), keyBars = box('band-fall-keys')
    disc.material = light
    disc.parent = bars.parent = rig.station('drums')
    keyBars.parent = rig.partNode('keys')
    const arrow = new Mesh('band-fall-strums', scene)
    arrowData().applyToMesh(arrow)
    arrow.material = light
    arrow.parent = rig.station('uke')
    this.arrows = new Pool(arrow)
    this.discs = new Pool(disc); this.bars = new Pool(bars); this.keyBars = new Pool(keyBars)
    const lane = box('band-fall-lane')
    lane.parent = rig.station('uke')
    this.lane = new Pool(lane)
    this.pools = [this.discs, this.bars, this.keyBars, this.arrows, this.lane]
    this.texture = new DynamicTexture('band-fall-panel', PANEL_PX, scene, true)
    this.shapesTexture = new DynamicTexture('band-fall-shapes', { width: SHAPES.width, height: SHAPES.height }, scene, true)
    const glass = (name: string, texture: DynamicTexture, size: { width: number; height: number }) => {
      const mesh = MeshBuilder.CreatePlane(name, size, scene), material = new StandardMaterial(name, scene)
      material.emissiveTexture = texture
      material.opacityTexture = texture
      material.diffuseColor = Color3.Black()
      material.disableLighting = true
      mesh.material = material
      mesh.isPickable = false
      mesh.checkCollisions = false
      mesh.setEnabled(false)
      this.owned.push(texture, mesh, material)
      return mesh
    }
    this.panel = glass('band-fall-panel', this.texture, PANEL_SIZE)
    const word = new DynamicTexture('band-fall-foot', { width: 256, height: 96 }, scene, true), ctx = word.getContext() as CanvasRenderingContext2D
    ctx.fillStyle = 'rgba(9,14,32,0.85)'; ctx.beginPath(); ctx.roundRect(4, 4, 248, 88, 24); ctx.fill()
    ctx.fillStyle = '#ffb020'; ctx.font = 'bold 60px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('KICK', 128, 50)
    word.update(true)
    this.foot = glass('band-fall-foot', word, { width: 0.2, height: 0.075 })
    this.foot.parent = rig.station('drums')
    this.shapes = glass('band-fall-shapes', this.shapesTexture, { width: 1, height: SHAPES.height / SHAPES.width })
    this.shapes.parent = rig.station('uke')
    this.shapes.position.copyFromFloats(...SHAPES.at)
    this.owned.push(light, disc, bars, keyBars, arrow, lane)
  }

  start(station: RigStation) {
    this.bursts = []
    this.drawn = this.shapesDrawn = ''
    this.shapes.setEnabled(station === 'uke')
    this.foot.setEnabled(station === 'drums')
    this.panel.parent = this.rig.station(station)
    this.panel.position.copyFromFloats(...PANEL[station])
    this.panel.setEnabled(true)
  }
  clear() { for (const pool of this.pools) { pool.count = 0; pool.show() } }
  hide() { this.clear(); this.panel.setEnabled(false); this.shapes.setEnabled(false); this.foot.setEnabled(false) }
  burst(target: RigTarget, judgement: Judgement, at: number) { this.bursts.push({ target, judgement, at }); if (this.bursts.length > 16) this.bursts.shift() }

  /** Everything where it is at audio time `now`, as the player hears it. */
  update(run: RigRun, now: number) {
    for (const pool of this.pools) pool.count = 0
    this.bursts = this.bursts.filter(b => now - b.at < BURST_SECONDS)
    if (run.chart.station === 'drums') this.drums(run, now)
    else if (run.chart.station === 'uke') this.strums(run, now)
    else this.keys(run, now)
    for (const pool of this.pools) pool.show()
  }

  private disc(p: Pose, part: DrumPart, up: number, scale: number, color: Rgb, alpha: number) {
    const r = outerRadius(part, p) * scale, lift = 0.014
    const face = axes(p).up
    this.at.set(p.x + face[0] * lift + FALL[0] * up, p.y + face[1] * lift + FALL[1] * up, p.z + face[2] * lift + FALL[2] * up)
    Quaternion.FromEulerAnglesToRef(-p.tilt * Math.PI / 180, p.turn * Math.PI / 180, p.lean * Math.PI / 180, this.turn)
    this.size.set(r, 1, r)
    Matrix.ComposeToRef(this.size, this.turn, this.at, this.matrix)
    this.discs.add(this.matrix, color, alpha)
  }
  /** The kick's bar crosses the kit where the hands are, since the pad itself is out of sight. */
  private kick(up: number, wide: number, color: Rgb, alpha: number, thick = 1) {
    const { snare, 'tom-1': one, 'tom-2': two, 'tom-3': floor } = this.rig.rig.parts
    const x = (snare.x + floor.x) / 2, y = Math.min(snare.y, one.y, two.y) + 0.05, z = (snare.z + (one.z + two.z) / 2) / 2 + 0.05
    if (!up) this.foot.position.copyFromFloats(x + (Math.abs(floor.x - snare.x) + 0.4) / 2 + 0.13, y + 0.02, z)
    this.at.set(x, y + FALL[1] * up, z + FALL[2] * up)
    this.size.set((Math.abs(floor.x - snare.x) + 0.4) * wide, 0.016 * thick, 0.04 * thick)
    this.turn.copyFromFloats(0, 0, 0, 1)
    Matrix.ComposeToRef(this.size, this.turn, this.at, this.matrix)
    this.bars.add(this.matrix, color, alpha)
  }
  private drums(run: RigRun, now: number) {
    const parts = this.rig.rig.parts, speed = DROP / LEAD
    // Where each pad's notes land: its rim, brighter as one comes in.
    const soon = new Map<DrumPart, number>()
    for (let i = run.from; i < run.chart.notes.length; i++) {
      const note = run.chart.notes[i]!, ahead = rigNoteTime(run, note) - now, part = note.target as DrumPart
      if (ahead > LEAD) break
      if (run.judged[i] || ahead < -0.14) continue
      soon.set(part, Math.min(soon.get(part) ?? Infinity, Math.abs(ahead)))
      const alpha = Math.min(1, (LEAD - ahead) / 0.3) * (ahead < 0 ? 0.5 : 0.95), up = Math.max(0, ahead) * speed
      if (part === 'kick') this.kick(up, 1, PAD_COLOR.kick, alpha)
      else this.disc(parts[part], part, up, 0.96, PAD_COLOR[part], alpha)
    }
    for (const part of DRUM_PARTS) {
      if (!run.chart.notes.some(n => n.target === part)) continue
      const glow = 0.28 + 0.6 * Math.max(0, 1 - (soon.get(part) ?? 9) / 0.25)
      if (part === 'kick') {
        // The line swells as the foot goes down, to be caught in the corner of the eye.
        const due = Math.max(0, 1 - (soon.get(part) ?? 9) / 0.12)
        this.kick(0, 1.04 + due * 0.1, PAD_COLOR.kick, Math.min(1, glow * 0.7 + due * 0.4), 1 + due * 2)
      }
      else this.disc(parts[part], part, 0, 1.06, PAD_COLOR[part], glow)
    }
    for (const b of this.bursts) {
      const t = (now - b.at) / BURST_SECONDS, part = b.target as DrumPart, color = BURST[b.judgement]
      if (part === 'kick') this.kick(0, 1 + t * 0.35, color, 1 - t)
      else if (parts[part]) this.disc(parts[part], part, t * 0.05, b.judgement === 'miss' ? 1 - t * 0.4 : 1 + t * 0.7, color, 1 - t)
    }
  }
  private keys(run: RigRun, now: number) {
    const width = this.rig.rig.parts.keys.size, pitch = width / WHITE_KEYS, keys = keyMiddles(width), speed = KEY_DROP / LEAD
    const key = (midi: number) => keys[midi - 21]
    const up = Math.cos(KEY_TILT), far = Math.sin(KEY_TILT)
    const bar = (midi: number, from: number, to: number, color: Rgb, alpha: number) => {
      const k = key(midi)
      if (!k || to <= from) return
      const middle = (from + to) / 2
      this.at.set(k.x, 0.02 + up * middle, KEY_DEPTH + 0.012 + far * middle)
      this.size.set(pitch * (k.black ? 0.52 : 0.84), to - from, 0.008)
      Quaternion.RotationAxisToRef(Vector3.Right(), KEY_TILT, this.turn)
      Matrix.ComposeToRef(this.size, this.turn, this.at, this.matrix)
      this.keyBars.add(this.matrix, color, alpha)
    }
    const press = (midi: number, color: Rgb, alpha: number, grow = 0) => {
      const k = key(midi)
      if (!k) return
      this.at.set(k.x, k.black ? 0.016 : 0.005, k.black ? KEY_DEPTH - 0.045 : 0.03)
      this.size.set(pitch * (k.black ? 0.5 : 0.8) * (1 + grow), 0.004, (k.black ? 0.08 : 0.055) * (1 + grow))
      this.turn.copyFromFloats(0, 0, 0, 1)
      Matrix.ComposeToRef(this.size, this.turn, this.at, this.matrix)
      this.keyBars.add(this.matrix, color, alpha)
    }
    const second = stepSeconds(run.transport)
    for (let i = 0; i < run.chart.notes.length; i++) {
      const note = run.chart.notes[i]!, midi = note.target as number, ahead = rigNoteTime(run, note) - now
      if (ahead > LEAD) break
      const end = ahead + note.length * second * 0.94
      if (end < 0) continue
      const hand = HAND_COLOR[note.hand === 'left' ? 'left' : 'right'], color = key(midi)?.black ? hand.black : hand.white
      bar(midi, Math.max(0, ahead) * speed, Math.min(LEAD, end) * speed, color, run.judged[i] === 'miss' ? 0.3 : 0.95)
      // The key itself lights a moment before it is due, and while it is held.
      if (ahead < 0.25) press(midi, color, ahead > 0 ? 0.75 * (1 - ahead / 0.25) : 0.75)
    }
    // The line the notes slide down to.
    this.at.set(0, 0.018, KEY_DEPTH + 0.012)
    this.size.set(width, 0.006, 0.014)
    this.turn.copyFromFloats(0, 0, 0, 1)
    Matrix.ComposeToRef(this.size, this.turn, this.at, this.matrix)
    this.keyBars.add(this.matrix, [1, 1, 1], 0.7)
    for (const b of this.bursts) { const t = (now - b.at) / BURST_SECONDS; press(b.target as number, BURST[b.judgement], 1 - t, t * 0.8) }
  }

  /** Strums come in from the right and are played at the bright line. */
  private strums(run: RigRun, now: number) {
    const place = (ahead: number, tall: number, wide: number) => {
      this.at.set(LANE.x + ahead / LEAD * LANE.length, LANE.y, LANE.z)
      this.size.set(wide, tall, 1)
      this.turn.copyFromFloats(0, 0, 0, 1)
      Matrix.ComposeToRef(this.size, this.turn, this.at, this.matrix)
    }
    let here: RigNote | undefined, next: RigNote | undefined
    for (let i = run.from; i < run.chart.notes.length; i++) {
      const note = run.chart.notes[i]!, ahead = rigNoteTime(run, note) - now
      if (ahead > -0.2 && !here) here = note
      if (here && note.chord!.name !== here.chord!.name) { next = note; break }
    }
    for (let i = run.from; i < run.chart.notes.length; i++) {
      const note = run.chart.notes[i]!, ahead = rigNoteTime(run, note) - now
      if (ahead > LEAD) break
      if (run.judged[i] || ahead < -0.16) continue
      const alpha = Math.min(1, (LEAD - ahead) / 0.25) * (ahead < 0 ? 0.5 : 1)
      place(ahead, note.up ? -0.15 : 0.19, note.up ? 0.12 : 0.15)
      this.arrows.add(this.matrix, note.up ? STRUM_COLOR.up : STRUM_COLOR.down, alpha)
      // The chord changes under this strum.
      const before = run.chart.notes[i - 1]
      if (before && before.chord!.name !== note.chord!.name) { this.at.set(LANE.x + (ahead / LEAD) * LANE.length - 0.05, LANE.y, LANE.z); this.size.set(0.004, 0.22, 0.002); Matrix.ComposeToRef(this.size, this.turn, this.at, this.matrix); this.lane.add(this.matrix, [1, 1, 1], 0.55 * alpha) }
    }
    this.at.set(LANE.x, LANE.y, LANE.z); this.size.set(0.012, 0.26, 0.004)
    Matrix.ComposeToRef(this.size, this.turn.copyFromFloats(0, 0, 0, 1), this.at, this.matrix)
    this.lane.add(this.matrix, [1, 1, 1], 0.9)
    for (const b of this.bursts) { const t = (now - b.at) / BURST_SECONDS; place(0, 0.2 * (1 + t), 0.16 * (1 + t)); this.arrows.add(this.matrix, BURST[b.judgement], 1 - t) }
    if (here) this.drawShapes(here, next)
  }
  private drawShapes(here: RigNote, next: RigNote | undefined) {
    const capo = this.rig.rig.capo, key = [here.chord!.name, next?.chord!.name, capo].join()
    if (key === this.shapesDrawn) return
    this.shapesDrawn = key
    const ctx = this.shapesTexture.getContext() as CanvasRenderingContext2D, { width: W, height: H } = SHAPES
    ctx.clearRect(0, 0, W, H)
    ctx.fillStyle = 'rgba(9,14,32,0.9)'
    ctx.beginPath(); ctx.roundRect(4, 4, W - 8, H - 8, 28); ctx.fill()
    ctx.textBaseline = 'middle'
    for (const [i, note] of [here, next].entries()) {
      if (!note?.chord) continue
      // The fingers make the shape that sounds this chord above the capo.
      const { name, notes } = note.chord, shape = ukeShape({ notes: notes.map(n => n - capo) }), root = NOTE_NAMES[pitchClass(notes[0]!)]
      const held = NOTE_NAMES[pitchClass(notes[0]! - capo)] + name.slice(root.length), x = i ? 392 : 40, k = i ? 0.8 : 1, bright = i ? '#8fa0c8' : '#ffffff'
      ctx.textAlign = 'left'
      ctx.fillStyle = '#8fa0c8'; ctx.font = '24px sans-serif'; ctx.fillText(i ? 'Next' : 'Now', x, 38)
      ctx.fillStyle = bright; ctx.font = 'bold ' + Math.round(64 * k) + 'px sans-serif'; ctx.fillText(held, x, 98, 120)
      if (capo) { ctx.fillStyle = '#8fa0c8'; ctx.font = '20px sans-serif'; ctx.fillText('sounds ' + name, x, 148, 130); if (!i) ctx.fillText('capo ' + capo, x, 176, 130) }
      const left = x + 138, top = 46, gap = 34 * k, fret = 38 * k
      ctx.strokeStyle = i ? '#55648f' : '#c9d4f2'; ctx.lineWidth = 3
      for (let s = 0; s < UKE_STRINGS.length; s++) { ctx.beginPath(); ctx.moveTo(left + s * gap, top); ctx.lineTo(left + s * gap, top + fret * 5); ctx.stroke() }
      for (let f = 0; f <= 5; f++) { ctx.lineWidth = f ? 2 : 8; ctx.beginPath(); ctx.moveTo(left - 2, top + f * fret); ctx.lineTo(left + 3 * gap + 2, top + f * fret); ctx.stroke() }
      ctx.fillStyle = i ? '#b98d2c' : '#ffd43b'
      shape.frets.forEach((f, s) => { if (f) { ctx.beginPath(); ctx.arc(left + s * gap, top + (f - 0.5) * fret, 13 * k, 0, Math.PI * 2); ctx.fill() } })
    }
    this.shapesTexture.update(true)
  }

  /** The score panel; `count` is the beats left before the first note, and `best` marks the end. */
  draw(run: RigRun, title: string, count: number, best: number | null, training: 0 | { round: number; heard: boolean; /** The part is being played to them. */ listen: boolean; report: string } = 0) {
    const key = JSON.stringify([title, count, training, run.score, run.combo, run.last?.judgement, run.last?.at, best])
    if (key === this.drawn) return
    this.drawn = key
    const ctx = this.texture.getContext() as CanvasRenderingContext2D, { width: W, height: H } = PANEL_PX
    ctx.clearRect(0, 0, W, H)
    ctx.fillStyle = 'rgba(9,14,32,0.9)'
    ctx.beginPath(); ctx.roundRect(4, 4, W - 8, H - 8, 28); ctx.fill()
    ctx.textBaseline = 'middle'
    const write = (text: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'center') => { ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align; ctx.fillText(text, x, y, W - 48) }
    if (best !== null) {
      const result = rigResult(run)
      write('★'.repeat(result.stars) + '☆'.repeat(3 - result.stars), W / 2, 62, 'bold 72px sans-serif', '#ffd43b')
      write(Math.round(result.accuracy * 100) + '% · ' + run.score.toLocaleString('en-US') + ' points', W / 2, 136, 'bold 42px sans-serif', '#ffffff')
      write(run.score >= best && run.score > 0 ? 'Your best yet' : 'Best ' + best.toLocaleString('en-US') + ' · longest run ' + run.bestCombo, W / 2, 200, '30px sans-serif', '#b9c6e6')
    } else {
      write(title, 28, 38, '26px sans-serif', '#b9c6e6', 'left')
      if (training && training.report) write(training.report, W - 28, 38, 'bold 26px sans-serif', '#ffd43b', 'right')
      if (count > 0) write(String(count), W / 2, 146, 'bold 130px sans-serif', '#ffffff')
      else if (training) {
        const { last } = run, late = last?.late
        // Nothing heard is not a mistake here: the real instrument may not be connected.
        const word = training.listen ? 'Listen' : !training.heard || !last ? training.round > 1 ? 'Follow along' : 'Your turn' : last.heard ? 'Sounds like ' + last.heard : late === undefined ? 'Missed one' : Math.abs(late) <= 0.035 ? 'On the beat' : late > 0 ? 'A little late' : 'A little early'
        write(word, W / 2, 126, 'bold 66px sans-serif', word === 'On the beat' ? '#7df0b0' : word === 'Follow along' || word === 'Your turn' || word === 'Listen' ? '#ffffff' : '#ffd43b')
        write('Training · round ' + training.round, 28, 206, 'bold 32px sans-serif', '#7fd1ff', 'left')
        if (run.combo > 1) write(run.combo + ' in a row', W - 28, 206, 'bold 32px sans-serif', '#7fd1ff', 'right')
      } else {
        write(run.score.toLocaleString('en-US'), 28, 118, 'bold 78px sans-serif', '#ffffff', 'left')
        const times = multiplier(run.combo)
        write('×' + times, W - 28, 112, 'bold 84px sans-serif', times > 1 ? '#ffd43b' : '#56648c', 'right')
        write(run.combo > 1 ? run.combo + ' in a row' : '', 28, 206, 'bold 36px sans-serif', '#7fd1ff', 'left')
        const last = run.last?.judgement
        if (run.last?.heard) write('Sounds like ' + run.last.heard, W - 28, 206, 'bold 34px sans-serif', '#ffd43b', 'right')
        else if (last) write(last === 'perfect' ? 'Perfect' : last === 'good' ? 'Good' : 'Miss', W - 28, 206, 'bold 40px sans-serif', last === 'perfect' ? '#7df0b0' : last === 'good' ? '#ffd43b' : '#ff7a7f', 'right')
      }
    }
    this.texture.update(true)
  }
  dispose() { for (const thing of this.owned) thing.dispose() }
}
