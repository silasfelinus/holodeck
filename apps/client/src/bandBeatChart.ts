// The rhythm as a drummer reads it (owner direction 2026-12-23: "this should
// function as best as possible for training drum rhythms"): two bars of the
// part as a grid over the kit, a line for each pad and one for the foot, the
// count along the top, and a line that sweeps it with the band. Where each hit
// landed stays marked beside its note until the sweep comes round again, so a
// hi-hat that always runs ahead can be seen. The grid is drawn only when its
// notes change; the sweep and the marks are thin instances.
import { Color3, DynamicTexture, Matrix, Mesh, MeshBuilder, Quaternion, StandardMaterial, Vector3 } from '@babylonjs/core'
import type { Scene, TransformNode } from '@babylonjs/core'
import { STEPS_PER_BEAT, stepSeconds } from '../../../packages/band/clock.ts'
import { RIG_LABELS } from '../../../packages/band/rig.ts'
import type { DrumPart, Vec3 } from '../../../packages/band/rig.ts'
import { rigStep } from '../../../packages/band/rig-trainer.ts'
import type { RigRun } from '../../../packages/band/rig-trainer.ts'
import { PAD_COLOR, Pool } from './bandFall.ts'
import type { Rgb } from './bandFall.ts'

const PX = { width: 1200, height: 480 }, SIZE = { width: 1.55, height: 0.62 }
/** Over the toms, behind the falling notes. */
const AT: Vec3 = [0.06, 1.56, 2.12]
/** From the top of the page down, as they hang; the foot is always last. */
const ORDER: readonly DrumPart[] = ['crash', 'ride', 'hat', 'tom-1', 'tom-2', 'tom-3', 'snare', 'kick']
const LEFT = 204, RIGHT = 24, TOP = 62, BOTTOM = 18, BARS = 2
const ON: Rgb = [0.49, 0.94, 0.69], OFF: Rgb = [1, 0.83, 0.23], MISSED: Rgb = [1, 0.35, 0.37], WHITE: Rgb = [1, 1, 1]
const css = (c: Rgb) => 'rgb(' + c.map(v => Math.round(v * 255)).join(',') + ')'

export class BandBeatChart {
  private readonly page: Mesh
  private readonly texture: DynamicTexture
  private readonly marks: Pool
  private readonly owned: { dispose(): void }[]
  private rows: DrumPart[] = []
  private drawn = ''
  private readonly at = new Vector3()
  private readonly size = new Vector3()
  private readonly still = Quaternion.Identity()
  private readonly matrix = new Matrix()

  constructor(scene: Scene, parent: TransformNode) {
    this.texture = new DynamicTexture('band-beat-chart', PX, scene, true)
    const material = new StandardMaterial('band-beat-chart', scene), light = new StandardMaterial('band-beat-marks', scene)
    material.emissiveTexture = material.opacityTexture = this.texture
    material.diffuseColor = light.diffuseColor = Color3.Black()
    material.disableLighting = light.disableLighting = true
    light.emissiveColor = Color3.White()
    this.page = MeshBuilder.CreatePlane('band-beat-chart', SIZE, scene)
    this.page.material = material
    this.page.parent = parent
    this.page.position.copyFromFloats(...AT)
    this.page.isPickable = false
    this.page.checkCollisions = false
    const mark = MeshBuilder.CreateBox('band-beat-marks', { size: 1 }, scene)
    mark.material = light
    mark.parent = this.page
    // Nearer than the page, so it is drawn after it.
    mark.position.z = -0.02
    this.marks = new Pool(mark)
    this.owned = [this.texture, material, light, this.page, mark]
    this.hide()
  }
  start() { this.drawn = ''; this.page.setEnabled(true) }
  hide() { this.page.setEnabled(false) }

  /** Everything where it is at audio time `now`, as the player hears it. */
  update(run: RigRun, now: number) {
    const { stepsInBar, notes } = run.chart, steps = BARS * stepsInBar, step = rigStep(run, now)
    const from = Math.max(0, Math.floor(step / steps)) * steps
    this.draw(run, from, steps)
    const cell = (PX.width - LEFT - RIGHT) / steps, tall = this.tall(), scale = SIZE.width / PX.width
    const place = (x: number, y: number, w: number, h: number, color: Rgb, alpha: number) => {
      this.at.set((x - PX.width / 2) * scale, (PX.height / 2 - y) * scale, -0.006)
      this.size.set(w * scale, h * scale, 0.002)
      Matrix.ComposeToRef(this.size, this.still, this.at, this.matrix)
      this.marks.add(this.matrix, color, alpha)
    }
    this.marks.count = 0
    const second = stepSeconds(run.transport), whole = steps * second
    const seen = new Set<string>()
    for (let i = run.log.length - 1; i >= 0; i--) {
      const hit = run.log[i]!, age = now - hit.at
      // One pass of the page and no more: then it is played again.
      if (age > whole - 0.25 * second) break
      const row = this.rows.indexOf(hit.target as DrumPart), key = hit.target + ':' + hit.step % steps
      if (row < 0 || seen.has(key)) continue
      seen.add(key)
      const x = LEFT + (hit.step % steps + 0.5) * cell, y = TOP + (row + 0.5) * tall
      if (hit.late === null) place(x, y + tall * 0.34, cell * 0.8, 6, MISSED, 0.95)
      else place(x + Math.max(-0.9, Math.min(0.9, hit.late / second)) * cell, y + tall * 0.34, 6, tall * 0.3, Math.abs(hit.late) <= 0.035 ? ON : OFF, 0.95)
    }
    if (step >= 0) {
      const x = LEFT + (step - from + 0.5) * cell
      place(x, TOP + this.rows.length * tall / 2, 4, this.rows.length * tall, WHITE, 0.85)
      // What sounds now lights up as the sweep meets it.
      for (const note of notes) {
        if (note.step > step) break
        const since = (step - note.step) * second
        if (since < 0.14) place(LEFT + (note.step - from + 0.5) * cell, TOP + (this.rows.indexOf(note.target as DrumPart) + 0.5) * tall, note.cue && note.target === 'kick' ? cell * 1.6 : cell * 0.95, tall * 0.8, WHITE, 0.55 * (1 - since / 0.14))
      }
    }
    this.marks.show()
  }
  private tall() { return Math.min(82, (PX.height - TOP - BOTTOM) / Math.max(1, this.rows.length)) }

  private draw(run: RigRun, from: number, steps: number) {
    const notes = run.chart.notes.filter(n => n.step >= from && n.step < from + steps)
    const key = steps + '|' + notes.map(n => n.step - from + ':' + n.target + (n.stick ?? '')).join()
    if (key === this.drawn) return
    this.drawn = key
    this.rows = ORDER.filter(part => run.chart.notes.some(n => n.target === part))
    const ctx = this.texture.getContext() as CanvasRenderingContext2D, { width: W, height: H } = PX, tall = this.tall(), end = TOP + tall * this.rows.length
    const cell = (W - LEFT - RIGHT) / steps, middle = (step: number) => LEFT + (step + 0.5) * cell
    ctx.clearRect(0, 0, W, H)
    ctx.fillStyle = 'rgba(9,14,32,0.9)'
    ctx.beginPath(); ctx.roundRect(4, 4, W - 8, end + BOTTOM - 8, 24); ctx.fill()
    ctx.textBaseline = 'middle'
    const bar = run.chart.stepsInBar, fine = notes.some(n => n.step % 2)
    ctx.fillStyle = 'rgba(255,176,32,0.14)'
    ctx.fillRect(12, end - tall, W - 24, tall)
    for (let s = 0; s < steps; s++) {
      const beat = s % STEPS_PER_BEAT === 0
      // The count, as it is said out loud: 1 e and a.
      const word = beat ? String(s % bar / STEPS_PER_BEAT + 1) : s % 2 === 0 ? '&' : fine ? (s % 4 === 1 ? 'e' : 'a') : ''
      ctx.textAlign = 'center'
      ctx.font = beat ? 'bold 34px sans-serif' : '24px sans-serif'
      ctx.fillStyle = beat ? '#ffffff' : '#8fa0c8'
      if (word) ctx.fillText(word, middle(s), 36)
      ctx.strokeStyle = s % bar === 0 ? 'rgba(201,212,242,0.75)' : beat ? 'rgba(143,160,200,0.45)' : 'rgba(143,160,200,0.14)'
      ctx.lineWidth = s % bar === 0 ? 3 : 2
      ctx.beginPath(); ctx.moveTo(LEFT + s * cell, TOP); ctx.lineTo(LEFT + s * cell, end); ctx.stroke()
    }
    this.rows.forEach((part, row) => {
      const y = TOP + (row + 0.5) * tall
      ctx.textAlign = 'left'
      ctx.font = 'bold 31px sans-serif'
      ctx.fillStyle = css(PAD_COLOR[part])
      ctx.fillText(part === 'kick' ? 'Kick (foot)' : RIG_LABELS[part], 24, y, LEFT - 34)
      ctx.strokeStyle = 'rgba(143,160,200,0.22)'; ctx.lineWidth = 2
      ctx.beginPath(); ctx.moveTo(LEFT, y); ctx.lineTo(W - RIGHT, y); ctx.stroke()
      for (const note of notes) {
        if (note.target !== part) continue
        const x = middle(note.step - from), r = Math.min(cell * 0.47, tall * 0.4)
        ctx.fillStyle = css(PAD_COLOR[part])
        ctx.beginPath()
        // The foot's are wide bars, as they fall over the kit.
        if (part === 'kick') ctx.roundRect(x - cell * 0.75, y - tall * 0.26, cell * 1.5, tall * 0.52, 8)
        else ctx.arc(x, y, r, 0, Math.PI * 2)
        ctx.fill()
        if (note.stick) { ctx.fillStyle = '#0a0f20'; ctx.textAlign = 'center'; ctx.font = 'bold ' + Math.round(r * 1.5) + 'px sans-serif'; ctx.fillText(note.stick, x, y + 1) }
      }
    })
    this.texture.update(true)
  }
  dispose() { for (const thing of this.owned) thing.dispose() }
}
