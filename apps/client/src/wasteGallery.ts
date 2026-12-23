// The Dustwater Shooting Gallery as it is seen and heard: whoever comes up, the lids
// they come up from, the button, and the count over the gate. gallery.ts has the rules.
import { Mesh, TransformNode, VertexData } from '@babylonjs/core'
import type { DynamicTexture, InstancedMesh, ShaderMaterial } from '@babylonjs/core'
import { castThing } from '../../../packages/wasteland/cast.ts'
import type { Vec3 } from '../../../packages/wasteland/cast.ts'
import { CARD, EXTRA, Gallery, ROUNDS } from '../../../packages/wasteland/gallery.ts'
import type { GalleryEvent, Target } from '../../../packages/wasteland/gallery.ts'
import { BOTTLES, HATCH, RANGE, SLOTS } from '../../../packages/wasteland/range.ts'
import { DRAW } from '../../../packages/wasteland/shootout.ts'
import type { Side } from '../../../packages/wasteland/shootout.ts'
import { wasteSign } from './wasteMaterials'
import { CUTOUT_SHEET, SCRATCH, cutoutCell, paintCutouts } from './wasteCutouts'
import type { Extra } from './wasteCutouts'
import { WastePlate, bare, board, centred, heart, p } from './wasteGuns'
import type { WasteStage } from './wasteShootout'

type Ctx = CanvasRenderingContext2D
type Shown = { root: TransformNode; mesh: Mesh; one: Target | null; key: string }

/** All of them, painted a few at a time. */
export function* cutoutSheet(texture: DynamicTexture): Generator<void> {
  const scratch = () => { const canvas = document.createElement('canvas'); canvas.width = SCRATCH.width; canvas.height = SCRATCH.height; return canvas.getContext('2d')! }
  yield* paintCutouts(texture.getContext() as unknown as Ctx, [scratch(), scratch()])
  texture.update(true)
  yield
}

export class DustwaterRange {
  readonly game: Gallery
  private readonly shown: Shown[] = []
  private readonly lids: { mesh: Mesh | InstancedMesh; slot: number; open: number }[] = []
  private readonly bottles: InstancedMesh[] = []
  private readonly eyes: (Mesh | InstancedMesh)[] = []
  private readonly dome: Mesh
  private readonly start: Mesh
  private readonly thing: Mesh
  private readonly board: WastePlate
  private readonly paint: ShaderMaterial
  /** How large the sheet came out. */
  private readonly paper: { width: number; height: number }
  private pops: { left: number; long: number; at: Vec3; big: number } | null = null
  private best = 0
  private news = ''
  private seconds = 0
  private pressed = 0
  private near = false
  constructor(private readonly stage: WasteStage, sheets: { cutouts: DynamicTexture; board: DynamicTexture }, eyed: ShaderMaterial[], best: number, seed = Math.floor(Math.random() * 1e6)) {
    this.game = new Gallery(seed); this.best = best; this.paper = sheets.cutouts.getSize()
    const { scene, root } = stage, paint = this.paint = wasteSign(scene)
    paint.setTexture('sheet', sheets.cutouts); paint.backFaceCulling = false; eyed.push(paint)
    for (let i = 0; i < 9; i++) {
      const hinge = new TransformNode('waste-card-' + i, scene), mesh = this.quad('waste-card-' + i, 1, 1, 0.92)
      hinge.parent = root; mesh.parent = hinge; hinge.setEnabled(false); this.shown.push({ root: hinge, mesh, one: null, key: '' })
    }
    // One plank lid for all of them, hinged at its far edge.
    const { long, wide } = HATCH, lid = stage.meshOf(castThing('gallery-lid', [p('box', [0, 0, -long / 2], [wide + 0.1, 0.07, long + 0.08], '#6a5044', 'plank'), ...[-0.55, 0.55].map(x => p('box', [x, -0.05, -long / 2], [0.12, 0.05, long], '#3a2a28', 'plank')), p('ring', [0, 0.07, -long + 0.18], [0.2, 0.03, 0.2], '#4a4648', 'iron')]), 'waste-lid')
    SLOTS.forEach(({ how, at }, slot) => { if (how !== 'hatch') return; const mesh = this.lids.length ? lid.createInstance('waste-lid-' + slot) : lid; mesh.parent = root; mesh.position.set(at[0] + 0.2 + long / 2, HATCH.high, at[2]); mesh.rotation.y = Math.PI / 2; mesh.isPickable = false; mesh.metadata = { seenFrom: 60 }; this.lids.push({ mesh, slot, open: 0 }) })
    const glass = stage.meshOf(castThing('bottle', [p('tube', [0, 0, 0], [0.1, 0.17, 0.1], '#5f9a3a', 'plain'), p('tube', [0, 0.17, 0], [0.1, 0.05, 0.1], '#5f9a3a', 'plain', { top: 0.4 }), p('tube', [0, 0.22, 0], [0.036, 0.09, 0.036], '#7fba4a', 'plain'), p('box', [-0.045, 0.05, 0], [0.02, 0.08, 0.07], '#e8d8b0')]), 'waste-bottle')
    glass.isVisible = false; glass.metadata = { seenFrom: 60 }
    BOTTLES.forEach((at, i) => { const one = glass.createInstance('waste-bottle-' + i); one.parent = root; one.position.set(...at); one.isPickable = false; one.metadata = { seenFrom: 60 }; this.bottles.push(one) })
    this.dome = stage.meshOf(castThing('gallery-button', [p('ball', [0, -0.075, 0], [0.19, 0.15, 0.19], '#ff2a1e', 'glow')]), 'waste-button'); this.dome.parent = root; this.dome.metadata = { seenFrom: 40 }
    this.start = this.quad('waste-start', RANGE.start.wide, RANGE.start.wide, 1); this.cell(this.start, 'target'); this.start.parent = root; this.start.position.set(RANGE.start.at[0], RANGE.start.at[1] - RANGE.start.wide / 2, RANGE.start.at[2]); this.start.rotation.y = Math.PI / 2
    const { thing } = RANGE
    this.thing = this.quad('waste-thing', thing.wide, thing.high, 0.72); this.cell(this.thing, 'thing'); this.thing.parent = root; this.thing.rotation.y = Math.PI / 2; this.thing.setEnabled(false)
    const eye = stage.meshOf(bare(castThing('gallery-eye', [p('ball', [0, -0.3, 0], [0.9, 0.6, 0.12], '#7a1408', 'glow'), p('ball', [0, -0.24, -0.05], [0.68, 0.48, 0.12], '#ff7a14', 'glow'), p('ball', [0, -0.21, -0.1], [0.13, 0.42, 0.1], '#120608', 'plain')])), 'waste-eye')
    thing.eyes.forEach((_, i) => { const one = i ? eye.createInstance('waste-eye-' + i) : eye; one.parent = root; one.rotation.y = Math.PI / 2; one.isPickable = false; one.metadata = { seenFrom: 90 }; one.setEnabled(false); this.eyes.push(one) })
    // She stands outside, and shows people in.
    const hostess = this.quad('waste-hostess', 1.63, 2.03, 0.8); this.cell(hostess, 'hostess'); hostess.parent = root; hostess.position.set(7.75, 0.1, RANGE.mid + 5.1); hostess.rotation.y = Math.PI / 2
    this.board = new WastePlate('range', sheets.board, scene, root, RANGE.board.width, eyed)
    this.board.mesh.position.set(...RANGE.board.at); this.board.mesh.rotation.y = Math.PI / 2; this.board.mesh.setEnabled(true)
  }
  /** Something flat, its foot at nought, lit by the lanterns and darker below. */
  private quad(name: string, width: number, height: number, light: number): Mesh {
    const mesh = new Mesh(name, this.stage.scene), data = new VertexData(), w = width / 2, low = [light * 0.82, light * 0.68, light * 0.58, 1], top = [light, light * 0.9, light * 0.78, 1]
    data.positions = [-w, 0, 0, w, 0, 0, w, height, 0, -w, height, 0]; data.uvs = [0, 0, 1, 0, 1, 1, 0, 1]; data.indices = [0, 1, 2, 0, 2, 3]; data.applyToMesh(mesh, true); mesh.setVerticesData('lights', [...low, ...low, ...top, ...top], true, 4)
    mesh.material = this.paint; mesh.isPickable = false; mesh.metadata = { seenFrom: 70 }
    return mesh
  }
  private cell(mesh: Mesh, ...who: Parameters<typeof cutoutCell>) { const [x, y, w, h] = cutoutCell(...who), { width, height } = this.paper, u0 = (x + 1) / width, u1 = (x + w - 1) / width, v0 = 1 - (y + h - 1) / height, v1 = 1 - (y + 1) / height; mesh.updateVerticesData('uv', [u0, v0, u1, v0, u1, v1, u0, v1]) }

  fire(side: Side, from: Vec3, way: Vec3) { return this.game.fire(side, from, way) }
  /** A hand that comes down on the button. */
  touch(at: Vec3) { const near = Math.hypot(...at.map((v, i) => v - RANGE.button[i]!)) < 0.13; if (near && !this.near && this.game.press()) this.pressed = 1; this.near = near }

  update(dt: number, here: Vec3, down: Readonly<Record<Side, boolean>>) {
    this.seconds += dt
    for (const event of this.game.step(dt, here, down)) this.tell(event, here)
    const { game } = this, live = new Set(game.up)
    for (const show of this.shown) if (show.one && !live.has(show.one)) { show.one = null; show.root.setEnabled(false) }
    for (const one of game.up) { const show = this.shown.find(s => s.one === one) ?? this.shown.find(s => !s.one); if (show) this.pose(show, one) }
    for (const lid of this.lids) { const who = game.up.find(one => one.slot === lid.slot && one.state === 'up'), up = who ? Gallery.rise(who) : 0; lid.open += (up - lid.open) * (1 - Math.exp(-dt * (up > lid.open ? 40 : 12))); lid.mesh.rotation.x = lid.open * 1.92 }
    this.bottles.forEach((mesh, i) => mesh.setEnabled(game.bottles.has(i)))
    this.pressed = Math.max(0, this.pressed - dt * 3); const [bx, by, bz] = RANGE.button; this.dome.position.set(bx, by - 0.035 * this.pressed, bz); this.dome.scaling.setAll(game.playing ? 1 : 1 + 0.07 * Math.sin(this.seconds * 6))
    this.start.setEnabled(!game.playing); this.start.rotation.z = Math.sin(this.seconds * 1.7) * 0.07
    this.loom(); this.write(); this.plates(dt, here)
  }
  /** Nobody is at the counter: what is up goes down again. */
  away(here: Vec3 | null, dt: number) { if (this.game.playing || this.game.up.length || this.game.thing.up > 0) this.update(dt, here ?? [0, 1.65, 0], { left: false, right: false }) }
  private pose(show: Shown, one: Target) {
    const { root, mesh } = show, { how, size } = SLOTS[one.slot]!, extra: Extra | null = one.who === 'mark' ? 'target' : one.who === 'hand' ? 'hand' : null, key = `${one.who} ${one.mood}`
    const [wide, high] = extra === 'target' ? [1, 1] : extra === 'hand' ? [1.08, 2.03] : [CARD.wide, CARD.high]
    if (show.one !== one) {
      show.one = one; root.setEnabled(true); mesh.scaling.set(wide * size, high * size, 1)
      if (show.key !== key) { show.key = key; if (extra) this.cell(mesh, extra); else this.cell(mesh, one.who as Exclude<Target['who'], 'mark' | 'hand'>, one.mood) }
    }
    const k = Gallery.rise(one), [x, y, z] = Gallery.foot(one), rock = one.state === 'up' && one.t < 0.5 ? Math.sin(one.t * 24) * 0.12 * (1 - one.t / 0.5) : 0
    root.scaling.set(1, 1, 1); mesh.position.set(0, 0, 0)
    // A board falls over backwards; what is alive goes back where it came from, faster than it came.
    if (extra === 'target') { root.position.set(x - 0.75, y, z); mesh.position.y = -size / 2; root.scaling.set(1, Math.max(0.02, one.state === 'hit' ? Math.abs(Math.cos((1 - k) * 9)) : k), 1); root.rotation.set(0, Math.PI / 2, 0) }
    else if (one.state === 'hit' && how !== 'hatch' && !extra) { root.position.set(x, y, z); root.rotation.set((1 - k * k) * 1.5, Math.PI / 2, 0) }
    else { const shake = one.state === 'hit' ? Math.sin(one.t * 70) * 0.09 * k : 0; root.position.set(x, y - (1 - k) * high * size * 1.04, z + shake); root.rotation.set(0, Math.PI / 2, rock + shake + (one.mood === 'live' && !extra ? Math.sin(one.t * 7 + one.id) * 0.035 : 0)) }
  }
  /** What stands before the moon. */
  private loom() {
    const { thing } = this.game, { at, high, down } = RANGE.thing, up = thing.up, sway = Math.sin(this.seconds * 0.9) * 0.12
    this.thing.setEnabled(up > 0)
    if (up > 0) { this.thing.position.set(at[0], at[1] - high * 146 / 480 - (1 - up) * down, at[2] + sway + (thing.hurt > 0 ? Math.sin(thing.hurt * 90) * 0.2 : 0)); this.thing.rotation.z = Math.sin(this.seconds * 0.6) * 0.02 }
    this.eyes.forEach((mesh, n) => { const open = thing.eyes.find(eye => eye.n === n); mesh.setEnabled(!!open && open.t > 0); if (open && open.t > 0) { const [x, y, z] = this.game.eye(n); mesh.position.set(x, y, z + sway); mesh.scaling.set(1, Math.max(0.05, Math.min(1, open.t * 8, (EXTRA.thing.open - open.t) * 6)), 1) } })
  }
  private say(at: Vec3, text: string, color: string, long = 0.8, big = 1) { this.pops = { left: long, long, at, big }; this.stage.big.draw(text + color, (c, w, h) => { centred(c, text, w / 2, h * 0.26, h * 0.48, w - 60, '#1b1214'); centred(c, text, w / 2 - 6, h * 0.24, h * 0.48, w - 60, color) }) }
  private shout(text: string, color = '#ffb84e') { this.say([20, 3.1, RANGE.mid], text, color, 1.7, 1.5) }
  private tell(event: GalleryEvent, here: Vec3) {
    const { splinters, sound, haptic } = this.stage, both = (much: number, ms: number) => { haptic('left', much, ms); haptic('right', much, ms) }
    switch (event.kind) {
      case 'begins': this.pressed = 1; this.news = ''; sound.toll(); break
      case 'round-starts': this.shout(`ROUND ${event.n}`); this.news = ['', 'Fire in the eyes: shoot. Shopping: do not.', 'The boards have begun to move.', 'Purple hands undo everything crooked at once.', 'They have stopped pretending to be boards.', 'It has heard you.'][event.n] ?? ''; sound.toll(); break
      case 'cleared': this.news = `Round ${event.n} is cleared.`; sound.bell(); break
      case 'bonus': this.shout('BONUS ROUND', '#ffd45a'); this.news = 'Everything is worth shooting. Nothing bites.'; sound.organ(); break
      case 'healed': this.news = 'And a heart back.'; break
      case 'pops': { const { one } = event, at = SLOTS[one.slot]!.at; if (one.who === 'mark') sound.bell(); else if (one.who === 'hand') sound.haunt('whisper', at, here); else if (one.mood === 'live') { sound.lid(at, here); sound.snarl(at, here); splinters.burst('dust', [at[0], 0.4, at[2]], 5, 2, 0.06) } else sound.flip(at, here); break }
      case 'hit': { const { one, at } = event; splinters.burst(one.who === 'ghoul' ? 'slime' : one.mood === 'live' && one.who !== 'mark' && one.who !== 'hand' ? 'bone' : 'wood', at, 9, 3, 0.07); if (one.mood === 'live' && one.who !== 'mark') sound.groan(at, here); sound.bell(); this.say(at, `${event.points}${event.times > 1 ? ' X' + event.times : ''}`, one.who === 'mark' ? '#ffffff' : '#ffd45a'); break }
      case 'wrong': splinters.burst('wood', event.at, 9, 3, 0.07); sound.buzz(); both(0.8, 150); this.say(event.at, 'A NEIGHBOUR!', '#ff6a4a'); this.news = 'That one was only carrying the shopping.'; break
      case 'bitten': { const at = Gallery.foot(event.one); if (event.one.mood === 'live') sound.snarl(here, here); else sound.shot(at, here, 'theirs'); sound.ouch(); both(1, 180); splinters.burst('fire', [at[0] - 0.4, at[1] + 1, at[2]], 8, 3); this.say([at[0], at[1] + 1.2, at[2]], event.one.mood === 'live' ? 'BITTEN' : 'TOO SLOW', '#ff6a4a'); this.news = event.one.mood === 'live' ? 'It got to you first.' : 'They had time to shoot back.'; break }
      case 'spared': this.news = 'Good. That one owes nobody anything.'; break
      case 'magic': { sound.magic(event.at, here); both(0.9, 300); this.news = 'Dark magic: everything counts twice.'; for (const one of event.struck) { const at = Gallery.foot(one); splinters.line(this.start.position.clone().set(...event.at), [at[0], at[1] + 0.8, at[2]]) } this.shout('DARK MAGIC X2', '#d08aff'); break }
      case 'bottle': splinters.burst('slime', event.at, 8, 2.6, 0.04); sound.glass(event.at, here); break
      case 'miss': splinters.burst('wood', event.at, 4, 1.6, 0.05); sound.ping(event.at, here); break
      case 'thing': this.shout('THAT IS NOT OURS', '#ff4a2a'); this.news = 'Shoot what it looks at you with.'; sound.boom(RANGE.thing.at, here); sound.haunt('breath', RANGE.thing.at, here); both(1, 500); break
      case 'eye': splinters.burst('fire', event.at, 12, 5, 0.22); sound.groan(event.at, here); sound.glass(event.at, here); break
      case 'banished': sound.boom(RANGE.thing.at, here); splinters.burst('fire', RANGE.thing.at, 12, 9, 0.5); both(1, 700); break
      case 'over': case 'left': { const { best, first } = this.stage.best(event.score); this.best = best; this.news = first ? 'Nobody has done better.' : best ? `The best is ${best}.` : 'The house wins.'; if (event.kind === 'over') { if (event.won) { sound.won(); this.shout('IT WENT HOME', '#ffd45a') } else { sound.hum(); this.shout('THE HOUSE WINS', '#ff6a4a') } } break }
      case 'round': sound.load(event.full); break
      case 'dry': sound.click(); break
    }
  }
  /** What is written in the bulbs over the gate. */
  private write() {
    const { game } = this, blink = !game.playing && Math.floor(this.seconds * 1.6) % 2 === 0, long = game.phase === 'bonus' || game.phase === 'thing' ? Math.ceil(game.left) : 0
    this.board.draw([game.phase, game.score, game.round, game.hearts, game.times, game.stars, game.thing.hits, long, this.best, this.news, blink].join('|'), (c, w, h) => {
      board(c, w, h, '#1c1218')
      const small = (text: string, y: number) => { c.fillStyle = '#d8c094'; c.font = `600 ${Math.round(h * 0.13)}px "Trebuchet MS", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, y, w * 0.86) }
      if (game.playing) {
        centred(c, String(game.score).padStart(6, '0'), w / 2, h * 0.15, h * 0.42, w * 0.34, game.magic > 0 ? '#d08aff' : '#ffd45a'); centred(c, game.phase === 'bonus' ? `BONUS ${long}` : game.phase === 'thing' ? `RUN OUT ${long}` : `ROUND ${Math.max(1, game.round)} OF ${ROUNDS}`, w * 0.17, h * 0.17, h * 0.17, w * 0.22, '#f08a3a'); centred(c, `COMBO X${game.times}`, w * 0.83, h * 0.17, h * 0.17, w * 0.22, '#f08a3a')
        for (let i = 0; i < CARD.hearts; i++) heart(c, w * 0.17 + (i - 1) * h * 0.24, h * 0.5, h * 0.09, i < game.hearts)
        for (let i = 0; i < ROUNDS; i++) star(c, w * 0.83 + (i - 2) * h * 0.2, h * 0.5, h * 0.09, i < game.stars)
        small(this.news, h * 0.78); return
      }
      centred(c, game.phase === 'over' ? `${game.score} POINTS` : 'SHOOT THE CROOKED', w / 2, h * 0.14, h * 0.34, w * 0.6, '#ffd45a'); if (game.phase === 'over') for (let i = 0; i < ROUNDS; i++) star(c, w * 0.86 + (i - 2) * h * 0.2, h * 0.34, h * 0.09, i < game.stars)
      centred(c, 'SHOOT THE TARGET TO START', w / 2, h * 0.55, h * 0.15, w * 0.56, blink ? '#ff5a3a' : '#a8482a'); small(this.news || (this.best ? `The best is ${this.best}.` : 'Look at the eyes, then at what is in the hand.'), h * 0.82)
    })
  }
  private plates(dt: number, here: Vec3) {
    const { game, stage: { big, small } } = this
    if (this.pops && (this.pops.left -= dt) <= 0) this.pops = null
    big.mesh.setEnabled(!!this.pops)
    if (this.pops) { const { at, left, long, big: size } = this.pops; big.face([at[0] - 0.3, at[1] + 0.7 + (long - left) * 0.5, at[2]], here); big.mesh.scaling.setAll((0.2 + 0.018 * Math.hypot(at[0] - here[0], at[2] - here[2])) * size) }
    small.mesh.setEnabled(Gallery.inside(here))
    small.draw(['range', game.round, game.score, game.hearts, game.times, game.magic > 0, game.rounds.left, game.rounds.right, game.phase].join(), (c, w, h) => {
      board(c, w, h)
      for (let i = 0; i < CARD.hearts; i++) heart(c, 78 + i * 62, h * 0.32, 24, i < game.hearts)
      centred(c, String(game.score), w - 118, h * 0.2, h * 0.24, 170, game.magic > 0 ? '#d08aff' : '#f0dcae'); if (game.times > 1) centred(c, `X${game.times}`, w * 0.53, h * 0.2, h * 0.24, 70, '#ffd45a')
      centred(c, !game.playing ? 'SHOOT THE TARGET' : game.phase === 'bonus' ? 'BONUS ROUND' : game.phase === 'thing' ? 'SHOOT ITS EYES' : `ROUND ${Math.max(1, game.round)} OF ${ROUNDS}`, w / 2, h * 0.67, h * 0.15, 170, '#e0a04a')
      for (const [side, x] of [['left', 48], ['right', w - 48 - 5 * 19]] as const) for (let i = 0; i < DRAW.rounds; i++) { c.fillStyle = i < game.rounds[side] ? '#e8b850' : 'rgba(20,10,12,.6)'; c.beginPath(); c.arc(x + i * 19, h * 0.75, 7.5, 0, 7); c.fill(); c.lineWidth = 2; c.strokeStyle = '#170f12'; c.stroke() }
    })
  }
}
function star(c: Ctx, x: number, y: number, r: number, full: boolean) { c.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, k = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.sin(a) * k, y - Math.cos(a) * k) } c.closePath(); c.fillStyle = full ? '#ffb52e' : 'rgba(255,220,160,.12)'; c.fill(); c.lineWidth = r * 0.16; c.strokeStyle = '#e0a04a'; c.stroke() }
