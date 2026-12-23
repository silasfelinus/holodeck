// What playing along looks like (owner direction 2026-12-23: "training in sync
// with playing for reals"): coloured discs fall onto the pads themselves and
// close on their rims on the beat, a bar falls for the kick, and over the
// keyboard bars as long as their notes slide down to the very keys to press.
// It follows the layout, so over a lined-up kit it marks the real one. Three
// draws of thin instances and one small score panel.
import { Color3, DynamicTexture, Matrix, Mesh, MeshBuilder, Quaternion, StandardMaterial, Vector3, VertexData } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import { DRUM_PARTS, KEY_DEPTH, WHITE_KEYS, axes, keyMiddles, outerRadius } from '../../../packages/band/rig.ts'
import type { DrumPart, Pose, Vec3 } from '../../../packages/band/rig.ts'
import { rigNoteTime, rigResult } from '../../../packages/band/rig-trainer.ts'
import type { RigRun, RigTarget } from '../../../packages/band/rig-trainer.ts'
import { stepSeconds } from '../../../packages/band/clock.ts'
import { multiplier } from '../../../packages/hero/scoring.ts'
import type { Judgement } from '../../../packages/hero/scoring.ts'
import type { BandRig } from './bandRig.ts'

type Rgb = [number, number, number]
const rgb = (hex: string): Rgb => { const c = Color3.FromHexString(hex); return [c.r, c.g, c.b] }
const PAD_COLOR: Record<DrumPart, Rgb> = {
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
const PANEL = { drums: [0.06, 1.72, 2.1] as Vec3, keys: [0.62, 1.62, 1.35] as Vec3 }
const PANEL_PX = { width: 640, height: 256 }, PANEL_SIZE = { width: 1.0, height: 0.4 }

class Pool {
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

export class BandFall {
  private readonly discs: Pool
  private readonly bars: Pool
  private readonly keyBars: Pool
  private readonly panel: Mesh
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
    this.discs = new Pool(disc); this.bars = new Pool(bars); this.keyBars = new Pool(keyBars)
    this.texture = new DynamicTexture('band-fall-panel', PANEL_PX, scene, true)
    this.panel = MeshBuilder.CreatePlane('band-fall-panel', PANEL_SIZE, scene)
    const glass = new StandardMaterial('band-fall-panel', scene)
    glass.emissiveTexture = this.texture
    glass.opacityTexture = this.texture
    glass.diffuseColor = Color3.Black()
    glass.disableLighting = true
    this.panel.material = glass
    this.panel.isPickable = false
    this.panel.checkCollisions = false
    this.panel.setEnabled(false)
    this.owned.push(light, glass, this.texture, this.panel, disc, bars, keyBars)
  }

  start(station: 'drums' | 'keys') {
    this.bursts = []
    this.drawn = ''
    this.panel.parent = this.rig.station(station)
    this.panel.position.copyFromFloats(...PANEL[station])
    this.panel.setEnabled(true)
  }
  clear() { for (const pool of [this.discs, this.bars, this.keyBars]) { pool.count = 0; pool.show() } }
  hide() { this.clear(); this.panel.setEnabled(false) }
  burst(target: RigTarget, judgement: Judgement, at: number) { this.bursts.push({ target, judgement, at }); if (this.bursts.length > 16) this.bursts.shift() }

  /** Everything where it is at audio time `now`, as the player hears it. */
  update(run: RigRun, now: number) {
    for (const pool of [this.discs, this.bars, this.keyBars]) pool.count = 0
    this.bursts = this.bursts.filter(b => now - b.at < BURST_SECONDS)
    if (run.chart.station === 'drums') this.drums(run, now)
    else this.keys(run, now)
    for (const pool of [this.discs, this.bars, this.keyBars]) pool.show()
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
  private kick(up: number, wide: number, color: Rgb, alpha: number) {
    const { snare, 'tom-1': one, 'tom-2': two, 'tom-3': floor } = this.rig.rig.parts
    const x = (snare.x + floor.x) / 2, y = Math.min(snare.y, one.y, two.y) + 0.05, z = (snare.z + (one.z + two.z) / 2) / 2 + 0.05
    this.at.set(x, y + FALL[1] * up, z + FALL[2] * up)
    this.size.set((Math.abs(floor.x - snare.x) + 0.4) * wide, 0.012, 0.03)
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
      if (part === 'kick') this.kick(0, 1.04, PAD_COLOR.kick, glow * 0.7)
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

  /** The score panel; `count` is the beats left before the first note, and `best` marks the end. */
  draw(run: RigRun, title: string, count: number, best: number | null) {
    const key = JSON.stringify([title, count, run.score, run.combo, run.last?.judgement, run.last?.at, best])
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
      if (count > 0) write(String(count), W / 2, 146, 'bold 130px sans-serif', '#ffffff')
      else {
        write(run.score.toLocaleString('en-US'), 28, 118, 'bold 78px sans-serif', '#ffffff', 'left')
        const times = multiplier(run.combo)
        write('×' + times, W - 28, 112, 'bold 84px sans-serif', times > 1 ? '#ffd43b' : '#56648c', 'right')
        write(run.combo > 1 ? run.combo + ' in a row' : '', 28, 206, 'bold 36px sans-serif', '#7fd1ff', 'left')
        const last = run.last?.judgement
        if (last) write(last === 'perfect' ? 'Perfect' : last === 'good' ? 'Good' : 'Miss', W - 28, 206, 'bold 40px sans-serif', last === 'perfect' ? '#7df0b0' : last === 'good' ? '#ffd43b' : '#ff7a7f', 'right')
      }
    }
    this.texture.update(true)
  }
  dispose() { for (const thing of this.owned) thing.dispose() }
}
