// The painter of Nuclear Sunset's signs (Conductor resonance-worlds t-033): everything that never
// changes on one picture and one mesh; the board of presets, the bingo cloth and the caller's
// board on pictures of their own, painted again only when what they say is new.
import { Color3, DynamicTexture, Mesh, StandardMaterial, Texture, VertexData } from '@babylonjs/core'
import type { Scene, TransformNode } from '@babylonjs/core'
import type { PresetId } from '../../../packages/resonance/profiles.ts'
import { LETTERS, FREE, callOf, letterOf } from '../../../packages/sunset/bingo.ts'
import type { Bingo } from '../../../packages/sunset/bingo.ts'
import { BINGO } from '../../../packages/sunset/plan.ts'
import type { Vec3 } from '../../../packages/sunset/plan.ts'
import { CALLS, LAST_SONG, POST, SIGNS } from '../../../packages/sunset/signs.ts'

type Ink = CanvasRenderingContext2D
export const BOARDS = [
  { id: 'low', text: 'Low tide', preset: 'ambient' }, { id: 'high', text: 'High tide', preset: 'immersive' }, { id: 'tsunami', text: 'Tsunami!', preset: 'rave' }, { id: 'band', text: 'Strike up the band' }, { id: 'deep', text: 'Call the deep' },
] as const satisfies readonly { id: string; text: string; preset?: PresetId }[]
export type Board = typeof BOARDS[number]['id'] | 'out' | 'last-song'
const FONT = '"Trebuchet MS", "Arial Rounded MT Bold", system-ui, sans-serif'
const words = (c: Ink, text: string, x: number, y: number, size: number, tone: string, wide: number, weight = 800) => { c.font = `${weight} ${size}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = tone; c.fillText(text, x, y, wide) }
/** Planes that look along their yaws, each with its own piece of a picture. */
function planes(name: string, list: readonly { at: Vec3; yaw: number; wide: number; high: number; uv?: readonly [number, number, number, number]; flat?: boolean }[], picture: Texture, scene: Scene, root: TransformNode, glow = 0.96) {
  const positions: number[] = [], uvs: number[] = [], indices: number[] = [], normals: number[] = []
  for (const { at, yaw, wide, high, uv = [0, 0, 1, 1], flat } of list) {
    const right = [-Math.cos(yaw), 0, Math.sin(yaw)] as const, up = flat ? [-Math.sin(yaw), 0, -Math.cos(yaw)] as const : [0, 1, 0] as const, n = positions.length / 3
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { positions.push(...[0, 1, 2].map(i => at[i]! + right[i]! * a * wide / 2 + up[i]! * b * high / 2)); uvs.push(uv[0] + uv[2] * (a + 1) / 2, 1 - (uv[1] + uv[3] * (1 - b) / 2)); normals.push(...(flat ? [0, 1, 0] : [Math.sin(yaw), 0, Math.cos(yaw)])) }
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }
  const mesh = new Mesh('sunset-' + name, scene), data = new VertexData(), material = new StandardMaterial('sunset-' + name, scene); data.positions = positions; data.uvs = uvs; data.indices = indices; data.normals = normals; data.applyToMesh(mesh)
  material.disableLighting = true; material.emissiveColor = material.diffuseColor = material.specularColor = Color3.Black(); picture.level = glow; material.emissiveTexture = picture; material.backFaceCulling = false; mesh.material = material; mesh.parent = root; mesh.isPickable = false; mesh.metadata = { seenFrom: 90 }; mesh.computeWorldMatrix(true); mesh.freezeWorldMatrix(); return mesh
}
const sheet = (name: string, width: number, height: number, scene: Scene) => { const t = new DynamicTexture('sunset-' + name, { width, height }, scene, true, Texture.TRILINEAR_SAMPLINGMODE); t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE; t.anisotropicFilteringLevel = 4; return t }
const pen = (t: DynamicTexture) => t.getContext() as unknown as Ink

export class BeachSigns {
  private readonly made: { dispose(): void }[] = []
  private readonly board: DynamicTexture; private readonly cloth: DynamicTexture; private readonly call: DynamicTexture
  private readonly song: DynamicTexture
  private songAs = ''
  private boardAs = ''; private bingoAs = -1; private lit = -1
  constructor(scene: Scene, root: TransformNode) {
    const W = 2048, H = 1024, still = sheet('signs', W, H, scene), c = pen(still); c.fillStyle = '#1a1030'; c.fillRect(0, 0, W, H)
    // Shelves of signs, the tallest first.
    let x = 0, y = 0, shelf = 0; const placed = [...SIGNS].map(s => ({ s, w: 0, h: 0 })).map(p => { const px = p.s.id === 'title' ? 250 : p.s.id === 'rules' ? 300 : p.s.wide > 4 ? 196 : p.s.wide > 2 ? 208 : 250; return { ...p, w: Math.min(W, Math.round(p.s.wide * px / (p.s.wide > 4 ? 1.6 : 1))), h: Math.round(p.s.high * px / (p.s.wide > 4 ? 1.6 : 1)) } }).sort((a, b) => b.h - a.h).map(p => { if (x + p.w > W) { x = 0; y += shelf + 6; shelf = 0 } const at = [x, y] as const; x += p.w + 6; shelf = Math.max(shelf, p.h); return { ...p, at } })
    for (const { s, w, h, at: [ax, ay] } of placed) {
      c.save(); c.translate(ax, ay); c.beginPath(); c.rect(0, 0, w, h); c.clip(); c.fillStyle = s.ground; c.fillRect(0, 0, w, h); const b = Math.max(3, h * 0.035); c.lineWidth = b; c.strokeStyle = s.edge; c.beginPath(); c.roundRect(b * 1.6, b * 1.6, w - b * 3.2, h - b * 3.2, b * 3); c.stroke()
      if (s.lines.length > 2) { words(c, s.lines[0]!, w / 2, h * 0.16, h * 0.11, s.ink, w * 0.76); s.lines.slice(1).forEach((l, i) => { c.font = `700 ${h * 0.062}px ${FONT}`; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = '#2b1330'; c.fillText(l, w * 0.13, h * (0.31 + i * 0.132), w * 0.75) }) }
      else { const one = s.lines.length === 1; if (s.neon) { c.shadowColor = s.ink; c.shadowBlur = h * 0.18 } words(c, s.lines[0]!, w / 2, h * (one ? 0.53 : s.id === 'televisions' ? 0.33 : 0.40), h * (one ? 0.56 : s.id === 'televisions' ? 0.30 : 0.50), s.ink, w * 0.9); c.shadowBlur = 0; if (!one) words(c, s.lines[1]!, w / 2, h * (s.id === 'televisions' ? 0.69 : 0.78), h * (s.id === 'televisions' ? 0.30 : 0.17), s.id === 'televisions' ? s.ink : s.edge, w * 0.88) }
      c.restore()
    }
    still.update(); this.made.push(planes('signs', placed.map(({ s, w, h, at }) => ({ at: s.at, yaw: s.yaw, wide: s.wide, high: s.high, uv: [at[0] / W, at[1] / H, w / W, h / H] as const })), still, scene, root))
    this.song = sheet('last-song', 512, 192, scene)
    this.made.push(planes('last-song', [{ at: LAST_SONG.at, yaw: LAST_SONG.yaw, wide: LAST_SONG.width, high: LAST_SONG.high }], this.song, scene, root), this.song)
    this.board = sheet('presets', 512, 690, scene); this.cloth = sheet('bingo-cloth', 640, 640, scene); this.call = sheet('bingo-calls', 768, 384, scene)
    this.made.push(planes('presets', [{ at: POST.at, yaw: POST.yaw, wide: POST.width, high: POST.high }], this.board, scene, root), planes('bingo-cloth', [{ at: [BINGO.at[0], 0.055, BINGO.at[2]], yaw: Math.PI, wide: BINGO.half * 2, high: BINGO.half * 2, flat: true }], this.cloth, scene, root, 0.9), planes('bingo-calls', [{ at: CALLS.at, yaw: CALLS.yaw, wide: CALLS.width, high: CALLS.high }], this.call, scene, root), still, this.board, this.cloth, this.call)
  }
  lastSong(active: boolean, name: string, canStart: boolean) {
    const as = String(active) + name + canStart; if (this.songAs === as) return; this.songAs = as
    const c = pen(this.song); c.fillStyle = '#19213d'; c.fillRect(0, 0, 512, 192)
    c.lineWidth = 5; c.strokeStyle = active ? '#b4eaaf' : '#dda86a'; c.strokeRect(8, 8, 496, 176)
    words(c, 'LAST SONG ON EARTH', 256, 44, 37, '#fff0cb', 467)
    words(c, active ? name : 'An optional sunset for the current track', 256, 94, 25, '#fff0cb', 459)
    words(c, active ? 'Select to end the visuals' : canStart ? 'Select to begin the visuals' : 'Play music, then select here', 256, 143, 26, '#b4eaaf', 459)
    this.song.update()
  }
  /** Surfboards one under the other, the chosen one bright. */
  presets(now: string | null, plays: boolean, can: boolean) {
    const as = now + ' ' + plays + ' ' + can; if (as === this.boardAs) return; this.boardAs = as
    const c = pen(this.board); c.fillStyle = '#0e4a58'; c.fillRect(0, 0, 512, 690); BOARDS.forEach((row, i) => {
      const y = i * 138 + 69, on = 'preset' in row ? row.preset === now : row.id === 'band' && plays, off = row.id === 'deep' && !can, tone = ['#46e6c8', '#ffd23f', '#ff5a7d', '#ff9a3d', '#c77dff'][i]!; c.beginPath(); c.moveTo(20, y); c.bezierCurveTo(60, y - 66, 330, y - 62, 492, y); c.bezierCurveTo(330, y + 62, 60, y + 66, 20, y); c.closePath(); c.fillStyle = off ? '#44606a' : on ? '#fff6d8' : tone; c.fill(); c.lineWidth = on ? 10 : 5; c.strokeStyle = on ? tone : '#0a2a34'; c.stroke(); c.beginPath(); c.moveTo(34, y); c.lineTo(474, y); c.lineWidth = 3; c.strokeStyle = 'rgba(20,10,40,.18)'; c.stroke(); words(c, row.id === 'band' && plays ? 'That will do, band' : row.text, 248, y + 2, 44, off ? '#9db4ba' : '#20102e', 380)
    }); this.board.update()
  }
  /** The card on the sand and what has been called. `beat` lets the squares that wait blink, slowly. */
  bingo(game: Bingo, seconds: number) {
    const lit = game.won || game.card.some((_, i) => game.waits(i)) ? Math.floor(seconds * 1.6) % 2 : 0
    if (game.version === this.bingoAs && lit === this.lit) return
    const fresh = game.version !== this.bingoAs; this.bingoAs = game.version; this.lit = lit
    const c = pen(this.cloth), n = 640 / 5; for (let i = 0; i < 25; i++) {
      const x = (i % 5) * n, y = Math.floor(i / 5) * n, waits = game.waits(i), won = game.won?.includes(i), tones = ['#ff5a7d', '#ff9a3d', '#ffd23f', '#46d6b8', '#a77dff'], tone = tones[i % 5]!; c.fillStyle = (i + Math.floor(i / 5)) % 2 ? '#fff1cf' : '#ffe0b8'; c.fillRect(x, y, n, n); c.fillStyle = tone; c.fillRect(x, y, n, 7); c.fillRect(x, y, 7, n)
      if (waits || won) { c.fillStyle = lit ? '#b9ff4a' : '#eaffb0'; c.fillRect(x + 7, y + 7, n - 7, n - 7) }
      if (i === FREE) { words(c, 'FREE', x + n / 2 + 3, y + n * 0.40, 34, '#a3231a', n * 0.8); words(c, 'as fallout', x + n / 2 + 3, y + n * 0.68, 20, '#a3231a', n * 0.8) } else { words(c, LETTERS[i % 5]!, x + 26, y + 28, 24, tone, 30); words(c, String(game.card[i]), x + n / 2 + 4, y + n * 0.57, 60, '#2b1330', n * 0.8) }
      // A stamp: a starfish somebody stood on.
      if (game.stamped[i]) { c.save(); c.translate(x + n / 2 + 3, y + n / 2 + 3); c.rotate(i * 1.3); c.globalAlpha = 0.72; c.fillStyle = won && lit ? '#ff3f86' : '#ff6a3d'; c.beginPath(); for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2, r = k % 2 ? 24 : 56; c.lineTo(Math.sin(a) * r, Math.cos(a) * r) } c.closePath(); c.fill(); c.restore() }
    } this.cloth.update()
    if (!fresh) return
    const k = pen(this.call); k.fillStyle = '#23104a'; k.fillRect(0, 0, 768, 384); LETTERS.forEach((l, i) => { k.beginPath(); k.arc(52 + i * 58, 44, 25, 0, 7); k.fillStyle = ['#ff5a7d', '#ff9a3d', '#ffd23f', '#46d6b8', '#a77dff'][i]!; k.fill(); words(k, l, 52 + i * 58, 46, 32, '#23104a', 50) }); words(k, 'BEACH BLANKET', 540, 46, 42, '#fff1cf', 400)
    const { last } = game; if (game.won) { words(k, 'BINGO!', 384, 192, 150, '#b9ff4a', 720); words(k, 'You win the sunset. Please take it home before it cools.', 384, 326, 28, '#ffd23f', 720) }
    else if (last === null) { words(k, 'Stand on the card.', 384, 168, 62, '#ffd23f', 700); words(k, 'He calls, you step. Five in a row and everybody hears.', 384, 250, 28, '#fff1cf', 700) }
    else { k.beginPath(); k.arc(150, 206, 104, 0, 7); k.fillStyle = '#fff6d8'; k.fill(); k.lineWidth = 14; k.strokeStyle = ['#ff5a7d', '#ff9a3d', '#ffd23f', '#46d6b8', '#a77dff'][LETTERS.indexOf(letterOf(last))]!; k.stroke(); words(k, letterOf(last), 150, 150, 50, '#2b1330', 90); words(k, String(last), 150, 224, 104, '#2b1330', 170); const line = callOf(last), cut = line.length > 24 ? line.lastIndexOf(' ', Math.ceil(line.length / 2) + 4) : -1; (cut > 0 ? [line.slice(0, cut), line.slice(cut + 1)] : [line]).forEach((l, i, all) => words(k, l, 506, 200 + (i - (all.length - 1) / 2) * 56, 44, '#fff1cf', 470)); game.called.slice(-9, -1).reverse().forEach((b, i) => words(k, letterOf(b) + b, 316 + i * 58, 344, 24, i ? '#9a86c8' : '#ffd23f', 54)) }
    this.call.update()
  }
  dispose() { for (const m of this.made) m.dispose() }
}
