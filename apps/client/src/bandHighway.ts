// The highway for the sax and accordion trainers: five lanes on a board
// between the two stands, notes sliding down to a glowing line in time with
// the band, a fingering guide under each lane (which way to tilt the stick),
// and the score above. Notes are a small pool of meshes moved each frame, so
// the board's texture is redrawn only when the score changes.
import { Color3, DynamicTexture, Mesh, MeshBuilder, StandardMaterial } from '@babylonjs/core'
import type { Scene, TransformNode } from '@babylonjs/core'
import { LANES, LANE_FINGERING, multiplier, noteTime, runResult } from '../../../packages/band/trainer.ts'
import type { TrainerRun } from '../../../packages/band/trainer.ts'

import { HIGHWAY } from './bandStageLayout.ts'
const LANE_COLORS = ['#f4f7fb', '#ff6b6b', '#ffd166', '#06d6a0', '#4f9dff']
const ARROWS: Record<typeof LANE_FINGERING[number], string> = { centre: '●', left: '←', up: '↑', right: '→', down: '↓' }
const POOL = 36

export class BandHighway {
  private readonly board: Mesh
  private readonly texture: DynamicTexture
  private readonly notes: Mesh[] = []
  private readonly hitLine: Mesh
  private drawn = ''

  constructor(scene: Scene, parent: TransformNode) {
    this.texture = new DynamicTexture('band-highway', { width: 512, height: 640 }, scene, true)
    this.board = MeshBuilder.CreatePlane('band-highway', { width: HIGHWAY.width, height: HIGHWAY.height }, scene)
    this.board.parent = parent
    this.board.position.copyFromFloats(...HIGHWAY.at)
    const material = new StandardMaterial('band-highway', scene)
    material.emissiveTexture = this.texture
    material.diffuseColor = Color3.Black()
    material.disableLighting = true
    this.board.material = material
    this.board.isPickable = false
    const materials = LANE_COLORS.map((hex, i) => {
      const m = new StandardMaterial('band-highway-lane-' + i, scene)
      m.emissiveColor = Color3.FromHexString(hex)
      m.diffuseColor = Color3.Black()
      m.disableLighting = true
      return m
    })
    for (let i = 0; i < POOL; i++) {
      const note = MeshBuilder.CreatePlane('band-highway-note', { width: HIGHWAY.width / LANES * 0.8, height: 0.05 }, scene)
      note.parent = this.board
      note.position.z = -0.01
      note.material = materials[0]!
      note.isPickable = false
      note.setEnabled(false)
      note.metadata = { materials }
      this.notes.push(note)
    }
    this.hitLine = MeshBuilder.CreatePlane('band-highway-line', { width: HIGHWAY.width, height: 0.02 }, scene)
    this.hitLine.parent = this.board
    this.hitLine.position.set(0, this.lineY(), -0.012)
    const lineMaterial = new StandardMaterial('band-highway-line', scene)
    lineMaterial.emissiveColor = Color3.FromHexString('#9fd0ff')
    lineMaterial.disableLighting = true
    this.hitLine.material = lineMaterial
    this.hitLine.isPickable = false
    this.draw(null, '', '')
    this.show(false)
  }

  /** The hit line, a little above the guide row. */
  private lineY() { return -HIGHWAY.height / 2 + 0.28 }
  private laneX(lane: number) { return -HIGHWAY.width / 2 + (lane + 0.5) * HIGHWAY.width / LANES }

  show(visible: boolean) {
    this.board.setEnabled(visible)
  }

  /** Redraws the board's lanes, guide and score when they change. */
  draw(run: TrainerRun | null, title: string, note: string) {
    const result = run ? runResult(run) : null
    const key = JSON.stringify([title, note, run?.score, run?.combo, run?.last?.judgement, run?.last?.at, result?.stars])
    if (key === this.drawn) return
    this.drawn = key
    const ctx = this.texture.getContext() as CanvasRenderingContext2D
    const W = 512, H = 640, laneW = W / LANES
    ctx.fillStyle = '#070c1c'
    ctx.fillRect(0, 0, W, H)
    for (let lane = 0; lane < LANES; lane++) {
      ctx.fillStyle = lane % 2 ? '#0e1630' : '#111a38'
      ctx.fillRect(lane * laneW, 90, laneW, H - 90)
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillStyle = '#f4f7fb'
    ctx.font = 'bold 30px sans-serif'
    ctx.fillText(title, W / 2, 28, W - 16)
    ctx.font = '22px sans-serif'
    ctx.fillStyle = '#9fd0ff'
    ctx.fillText(run ? 'Score ' + run.score + ' · combo ' + run.combo + ' · x' + multiplier(run.combo) : note, W / 2, 66, W - 16)
    // The fingering guide: which way to tilt the right stick for each lane.
    for (let lane = 0; lane < LANES; lane++) {
      ctx.fillStyle = LANE_COLORS[lane]!
      ctx.font = 'bold 40px sans-serif'
      ctx.fillText(ARROWS[LANE_FINGERING[lane]!], lane * laneW + laneW / 2, H - 52)
    }
    if (run?.last) {
      ctx.fillStyle = run.last.judgement === 'perfect' ? '#06d6a0' : run.last.judgement === 'good' ? '#ffd166' : '#ff6b6b'
      ctx.font = 'bold 34px sans-serif'
      ctx.fillText(run.last.judgement === 'perfect' ? 'Perfect' : run.last.judgement === 'good' ? 'Good' : 'Miss', run.last.lane * laneW + laneW / 2, H - 120)
    }
    if (result && run && run.judged.every(j => j !== null)) {
      ctx.fillStyle = 'rgba(7,12,28,0.85)'
      ctx.fillRect(30, 200, W - 60, 220)
      ctx.fillStyle = '#ffd166'
      ctx.font = 'bold 56px sans-serif'
      ctx.fillText('★'.repeat(result.stars) + '☆'.repeat(3 - result.stars), W / 2, 260)
      ctx.fillStyle = '#f4f7fb'
      ctx.font = '28px sans-serif'
      ctx.fillText(Math.round(result.accuracy * 100) + '% · best combo ' + run.bestCombo, W / 2, 330)
      ctx.fillText(run.counts.perfect + ' perfect · ' + run.counts.good + ' good · ' + run.counts.miss + ' missed', W / 2, 378, W - 80)
    }
    this.texture.update(true)
  }

  /** Moves the notes for audio time `now`. */
  update(run: TrainerRun | null, now: number) {
    let used = 0
    if (run) {
      const top = HIGHWAY.height / 2 - 0.16, line = this.lineY()
      const speed = (top - line) / HIGHWAY.lead
      for (let i = 0; i < run.chart.notes.length && used < this.notes.length; i++) {
        if (run.judged[i]) continue
        const note = run.chart.notes[i]!
        const ahead = noteTime(run, note) - now
        if (ahead > HIGHWAY.lead || ahead < -0.15) continue
        const mesh = this.notes[used++]!
        mesh.setEnabled(true)
        mesh.position.x = this.laneX(note.lane)
        mesh.position.y = line + ahead * speed
        const materials = (mesh.metadata as { materials: StandardMaterial[] }).materials
        mesh.material = materials[note.lane]!
      }
    }
    for (let i = used; i < this.notes.length; i++) if (this.notes[i]!.isEnabled()) this.notes[i]!.setEnabled(false)
  }

  dispose() {
    this.texture.dispose()
    for (const note of this.notes) note.dispose()
    this.hitLine.dispose()
    this.board.dispose()
  }
}
