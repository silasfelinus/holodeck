// False Front Alley as it is seen and heard: the cutouts, the bottles, and the board
// over the counter. gallery.ts has the rules.
import { Mesh, TransformNode, VertexData } from '@babylonjs/core'
import type { DynamicTexture, InstancedMesh, ShaderMaterial } from '@babylonjs/core'
import { castThing } from '../../../packages/wasteland/cast.ts'
import type { Vec3 } from '../../../packages/wasteland/cast.ts'
import { CUTOUT, Gallery } from '../../../packages/wasteland/gallery.ts'
import type { Cutout, GalleryEvent } from '../../../packages/wasteland/gallery.ts'
import { BOTTLES, RANGE, SLOTS } from '../../../packages/wasteland/range.ts'
import { DRAW } from '../../../packages/wasteland/shootout.ts'
import type { Side } from '../../../packages/wasteland/shootout.ts'
import { wasteSign } from './wasteMaterials'
import { CUTOUT_SHEET, cutoutCell, paintCutouts } from './wasteCutouts'
import { WastePlate, bare, board, centred, heart, p } from './wasteGuns'
import type { WasteStage } from './wasteShootout'

type Ctx = CanvasRenderingContext2D
type Shown = { root: TransformNode; mesh: Mesh; one: Cutout | null; key: string }

/** The people, painted a few at a time. */
export function* cutoutSheet(texture: DynamicTexture): Generator<void> {
  const scratch = document.createElement('canvas')
  scratch.width = CUTOUT_SHEET.cell; scratch.height = 512
  yield* paintCutouts(texture.getContext() as unknown as Ctx, { canvas: scratch, context: scratch.getContext('2d')! })
  texture.update(true)
  yield
}

export class FalseFront {
  readonly game: Gallery
  private readonly shown: Shown[] = []
  private readonly bottles: InstancedMesh[] = []
  private readonly board: WastePlate
  private pops: { left: number; at: Vec3 } | null = null
  private best = 0
  private news = ''
  private seconds = 0
  /** How large the sheet came out. */
  private readonly paper: { width: number; height: number }
  constructor(private readonly stage: WasteStage, sheets: { cutouts: DynamicTexture; board: DynamicTexture }, eyed: ShaderMaterial[], best: number, seed = Math.floor(Math.random() * 1e6)) {
    this.game = new Gallery(seed); this.best = best; this.paper = sheets.cutouts.getSize()
    const { scene, root } = stage
    const paint = wasteSign(scene); paint.setTexture('sheet', sheets.cutouts); paint.backFaceCulling = false; eyed.push(paint)
    for (let i = 0; i < 6; i++) {
      const hinge = new TransformNode('waste-cutout-' + i, scene), mesh = new Mesh('waste-cutout-' + i, scene), data = new VertexData(), w = CUTOUT.wide / 2, h = CUTOUT.high
      data.positions = [-w, 0, 0, w, 0, 0, w, h, 0, -w, h, 0]; data.uvs = [0, 0, 1, 0, 1, 1, 0, 1]; data.indices = [0, 1, 2, 0, 2, 3]; data.applyToMesh(mesh, true); mesh.setVerticesData('lights', [0.52, 0.48, 0.44, 1, 0.52, 0.48, 0.44, 1, 0.72, 0.62, 0.5, 1, 0.72, 0.62, 0.5, 1], false, 4)
      hinge.parent = root; mesh.parent = hinge; mesh.material = paint; mesh.isPickable = false; mesh.metadata = { seenFrom: 60 }; hinge.setEnabled(false)
      this.shown.push({ root: hinge, mesh, one: null, key: '' })
    }
    const glass = stage.meshOf(castThing('bottle', [p('tube', [0, 0, 0], [0.1, 0.17, 0.1], '#5f9a3a', 'plain'), p('tube', [0, 0.17, 0], [0.1, 0.05, 0.1], '#5f9a3a', 'plain', { top: 0.4 }), p('tube', [0, 0.22, 0], [0.036, 0.09, 0.036], '#7fba4a', 'plain'), p('box', [-0.045, 0.05, 0], [0.02, 0.08, 0.07], '#e8d8b0')]), 'waste-bottle')
    glass.isVisible = false; glass.metadata = { seenFrom: 60 }
    BOTTLES.forEach((at, i) => { const one = glass.createInstance('waste-bottle-' + i); one.parent = root; one.position.set(...at); one.isPickable = false; one.metadata = { seenFrom: 60 }; this.bottles.push(one) })
    this.board = new WastePlate('alley', sheets.board, scene, root, RANGE.board.width, eyed)
    this.board.mesh.position.set(...RANGE.board.at); this.board.mesh.rotation.y = Math.PI / 2; this.board.mesh.setEnabled(true)
  }
  get small() { return this.stage.small }
  fire(side: Side, from: Vec3, way: Vec3) { return this.game.fire(side, from, way) }

  update(dt: number, here: Vec3, down: Readonly<Record<Side, boolean>>) {
    this.seconds += dt
    for (const event of this.game.step(dt, here, down)) this.tell(event, here)
    const { game } = this, live = new Set(game.up)
    for (const show of this.shown) if (show.one && !live.has(show.one)) { show.one = null; show.root.setEnabled(false) }
    for (const one of game.up) { const show = this.shown.find(s => s.one === one) ?? this.shown.find(s => !s.one); if (show) this.pose(show, one) }
    this.bottles.forEach((mesh, i) => mesh.setEnabled(game.bottles.has(i)))
    this.write(); this.plates(dt, here)
  }
  /** Nobody is at the counter: what is up goes down again. */
  away(here: Vec3 | null, dt: number) { if (this.game.phase === 'on' || this.game.up.length) this.update(dt, here ?? [0, 1.65, 0], { left: false, right: false }) }
  private pose(show: Shown, one: Cutout) {
    const { root, mesh } = show, slot = SLOTS[one.slot]!, key = `${one.who} ${one.crooked}`
    if (show.one !== one) {
      show.one = one; root.setEnabled(true)
      if (show.key !== key) { show.key = key; const [x, y, w, h] = cutoutCell(one.who, one.crooked), { width, height } = this.paper, u0 = (x + 1) / width, u1 = (x + w - 1) / width, v0 = 1 - (y + h - 1) / height, v1 = 1 - (y + 1) / height; mesh.updateVerticesData('uv', [u0, v0, u1, v0, u1, v1, u0, v1]) }
      root.position.set(slot.at[0], slot.at[1] + 0.02, slot.at[2])
    }
    const k = Gallery.rise(one), over = one.state === 'up' && one.t < 0.4 ? Math.sin(one.t * 26) * 0.1 * Math.max(0, 1 - one.t / 0.4) : 0
    // Hinged at the foot or down one side; shot, it goes over backwards, spinning if it was a good one.
    if (one.state === 'hit') { mesh.position.x = 0; root.rotation.set((1 - k * k) * 1.5, Math.PI / 2, 0) }
    else if (slot.how === 'rise') { mesh.position.x = 0; root.rotation.set((1 - k) * 1.5 + over, Math.PI / 2, 0) }
    else { const s = slot.how === 'left' ? -1 : 1; root.rotation.set(0, Math.PI / 2 + s * (1 - k) * 1.5 + over, 0) }
  }
  private tell(event: GalleryEvent, here: Vec3) {
    const { splinters, sound, haptic } = this.stage, both = (much: number, ms: number) => { haptic('left', much, ms); haptic('right', much, ms) }, say = (at: Vec3, text: string, color: string) => { this.pops = { left: 0.8, at }; this.stage.big.draw(text + color, (c, w, h) => { centred(c, text, w / 2, h * 0.26, h * 0.48, w - 60, '#1b1214'); centred(c, text, w / 2 - 6, h * 0.24, h * 0.48, w - 60, color) }) }
    switch (event.kind) {
      case 'begins': this.news = ''; sound.toll(); break
      case 'flips': sound.flip(SLOTS[event.one.slot]!.at, here); break
      case 'hit': splinters.burst('wood', event.at, 9, 3, 0.07); sound.bell(); say(event.at, `${event.points}${event.times > 1 ? ' X' + event.times : ''}`, '#ffd45a'); break
      case 'wrong': splinters.burst('wood', event.at, 9, 3, 0.07); sound.buzz(); both(0.8, 150); say(event.at, 'HONEST!', '#ff6a4a'); this.news = 'That one was only carrying the shopping.'; break
      case 'bang': { const at = SLOTS[event.one.slot]!.at; sound.shot(at, here, 'theirs'); sound.ouch(); both(1, 180); splinters.burst('fire', [at[0] - 0.4, at[1] + 1, at[2]], 8, 3); say([at[0], at[1] + 1.2, at[2]], 'TOO SLOW', '#ff6a4a'); this.news = 'They had time to shoot back.'; break }
      case 'spared': this.news = 'Good. That one owes nobody anything.'; break
      case 'bottle': splinters.burst('slime', event.at, 8, 2.6, 0.04); sound.glass(event.at, here); break
      case 'miss': splinters.burst('wood', event.at, 4, 1.6, 0.05); sound.ping(event.at, here); break
      case 'over': case 'left': { const { best, first } = this.stage.best(event.score); this.best = best; this.news = first ? 'Nobody has done better.' : best ? `The best is ${best}.` : 'The alley wins.'; if (event.kind === 'over') sound.won(); break }
      case 'round': sound.load(event.full); break
      case 'dry': sound.click(); break
      case 'wave': break
    }
  }
  /** What the board over the counter says. */
  private write() {
    const { game } = this, blink = game.phase !== 'on' && Math.floor(this.seconds * 1.6) % 2 === 0
    this.board.draw([game.phase, game.score, game.wave, game.strikes, game.times, this.best, this.news, blink].join('|'), (c, w, h) => {
      board(c, w, h, '#2c1c1c')
      if (game.phase === 'on') {
        centred(c, String(game.score), w / 2, h * 0.17, h * 0.4, w * 0.4, '#f0dcae'); centred(c, `ROUND ${game.wave}`, w * 0.16, h * 0.26, h * 0.2, w * 0.24, '#e0a04a'); if (game.times > 1) centred(c, `X${game.times}`, w * 0.29, h * 0.52, h * 0.24, w * 0.12, '#ffd45a')
        for (let i = 0; i < CUTOUT.strikes; i++) heart(c, w * 0.78 + i * h * 0.27, h * 0.36, h * 0.11, i < CUTOUT.strikes - game.strikes)
        c.fillStyle = '#d8c094'; c.font = `600 ${Math.round(h * 0.13)}px "Trebuchet MS", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(this.news, w / 2, h * 0.76, w * 0.86)
        return
      }
      centred(c, game.phase === 'over' ? `${game.score} POINTS` : 'HIT THE CROOKED', w / 2, h * 0.15, h * 0.32, w * 0.8, '#f0dcae'); centred(c, 'SHOOT THIS BOARD TO START', w / 2, h * 0.56, h * 0.17, w * 0.66, blink ? '#ffd45a' : '#b87a3a')
      c.fillStyle = '#d8c094'; c.font = `600 ${Math.round(h * 0.11)}px "Trebuchet MS", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(game.phase === 'over' ? this.news : this.best ? `The best is ${this.best}.` : 'It is what is in the hand that counts.', w / 2, h * 0.82, w * 0.8)
    })
  }
  private plates(dt: number, here: Vec3) {
    const { game, stage: { big, small } } = this
    if (this.pops && (this.pops.left -= dt) <= 0) this.pops = null
    big.mesh.setEnabled(!!this.pops)
    if (this.pops) { const { at, left } = this.pops; big.face([at[0] - 0.3, at[1] + 0.7 + (0.8 - left) * 0.7, at[2]], here); big.mesh.scaling.setAll(0.2 + 0.018 * Math.hypot(at[0] - here[0], at[2] - here[2])) }
    small.mesh.setEnabled(Gallery.inside(here))
    small.draw(['alley', game.wave, game.score, game.strikes, game.rounds.left, game.rounds.right, game.phase].join(), (c, w, h) => {
      board(c, w, h)
      for (let i = 0; i < CUTOUT.strikes; i++) heart(c, 78 + i * 62, h * 0.32, 24, i < CUTOUT.strikes - game.strikes)
      centred(c, String(game.score), w - 118, h * 0.2, h * 0.24, 170, '#f0dcae'); centred(c, game.phase === 'on' ? `ROUND ${game.wave}` : 'SHOOT THE BOARD', w / 2, h * 0.67, h * 0.15, 160, '#e0a04a')
      for (const [side, x] of [['left', 48], ['right', w - 48 - 5 * 19]] as const) for (let i = 0; i < DRAW.rounds; i++) { c.fillStyle = i < game.rounds[side] ? '#e8b850' : 'rgba(20,10,12,.6)'; c.beginPath(); c.arc(x + i * 19, h * 0.75, 7.5, 0, 7); c.fill(); c.lineWidth = 2; c.strokeStyle = '#170f12'; c.stroke() }
    })
  }
}
