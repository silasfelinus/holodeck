// The paintings inside the globes. They are Kind Robots' (public/alchemy-lab/art) and more of
// them come every week, so nothing here knows which there are: each globe that has been found
// asks for its own, once, and keeps its felt figure when there is none. All of them share two
// textures, a small picture for each element and a few large ones for whatever is near.
import { Constants, RawTexture, Texture } from '@babylonjs/core'
import type { Engine, Scene } from '@babylonjs/core'
import { ELEMENTS } from '../../../packages/alchemy-lab/rules/catalog/index.ts'
import { elementOf } from '../../../packages/alchemy-lab/rules/engine.ts'
import { lookOf } from '../../../packages/alchemy-lab/rules/looks.ts'
import { rgb, shrunk, standIn } from './labPaint'
import { LARGE, SMALL, WORDS } from './labShaders'

const AT = 'alchemy-lab/art/', FROM = ['/kr-play/' + AT, 'https://raw.githubusercontent.com/silasfelinus/kind_robots/main/public/' + AT]
/** One of the lab's paintings by its name, from Kind Robots by way of this site or, where that has no way through or has not got it yet, from where Kind Robots is written. */
export async function labArt(name: string): Promise<Blob> {
  let why: unknown
  for (const from of FROM) try {
    const answer = await fetch(from + name + '.webp', { credentials: 'omit' })
    if (answer.ok && /^image\//.test(answer.headers.get('content-type') ?? '')) return await answer.blob()
    why = answer.status
  } catch (error) { why = error }
  throw new Error(String(why))
}
const AT_ONCE = 4
/** How many sizes of each tile there are. Graphics chips read rows of whole fours of bytes, so words stop where a row would not be. */
const LEVELS = { 1: 4, 4: 5 } as const
type Sheet = { across: number; down: number }
/** Which part of its sheet a tile is: x, y, and how much of it. */
export const tileOf = (sheet: Sheet, tile: number): [number, number, number, number] => [tile % sheet.across / sheet.across, Math.floor(tile / sheet.across) / sheet.down, 1 / sheet.across, 1 / sheet.down]

/** One big texture written tile by tile, with the smaller copies of each tile made here, so that no tile bleeds into the next. */
export class TileSheet {
  readonly texture: RawTexture
  private readonly engine: Engine; private readonly bytes: 1 | 4; readonly wide: number; readonly high: number
  constructor(scene: Scene, name: string, across: number, down: number, wide: number, high: number, bytes: 1 | 4) {
    this.engine = scene.getEngine() as Engine; this.wide = wide; this.high = high; this.bytes = bytes
    this.texture = new RawTexture(new Uint8Array(across * wide * down * high * bytes), across * wide, down * high, bytes === 1 ? Constants.TEXTUREFORMAT_R : Constants.TEXTUREFORMAT_RGBA, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE)
    this.texture.name = 'alchemy-lab-' + name; this.texture.wrapU = this.texture.wrapV = Texture.CLAMP_ADDRESSMODE; this.across = across
  }
  private readonly across: number
  write(tile: number, data: Uint8Array | Uint8ClampedArray) {
    const inner = this.texture.getInternalTexture(); if (!inner) return
    shrunk(data, this.wide, this.high, this.bytes, LEVELS[this.bytes]).forEach((level, l) => { if (level.wide && level.high) this.engine.updateTextureData(inner, level.data, tile % this.across * level.wide, Math.floor(tile / this.across) * level.high, level.wide, level.high, 0, l, false) })
  }
}

export class LabPictures {
  readonly small: TileSheet; readonly large: TileSheet; readonly words: TileSheet
  /** Pictures as they came, for the book: the newest few. */
  private readonly kept = new Map<string, ImageBitmap>()
  private readonly asked = new Set<string>(); private readonly without = new Set<string>(); private readonly queue: string[] = []; private busy = 0
  private readonly near: ({ id: string; since: number } | null)[] = Array.from({ length: LARGE.across * LARGE.down }, () => null); private readonly coming = new Set<string>()
  private readonly canvas = document.createElement('canvas'); private readonly paper: CanvasRenderingContext2D
  private readonly blobs = new Map<string, Blob>(); private frame = 0; private readonly slow: string[] = []; private gone = false
  /** What is written in each place of `words`: its riddle (0), its name (1) or nothing yet. */
  readonly told = new Int8Array(ELEMENTS.length).fill(-1)
  /** Goes up when a picture has come. */
  version = 0

  constructor(scene: Scene) {
    this.small = new TileSheet(scene, 'small', SMALL.across, SMALL.down, SMALL.size, SMALL.size, 4); this.large = new TileSheet(scene, 'large', LARGE.across, LARGE.down, LARGE.size, LARGE.size, 4); this.words = new TileSheet(scene, 'words', WORDS.across, WORDS.down, WORDS.wide, WORDS.high, 1)
    this.canvas.width = this.canvas.height = LARGE.size; this.paper = this.canvas.getContext('2d', { willReadFrequently: true })!
  }
  private pixels(picture: CanvasImageSource, size: number) { this.paper.clearRect(0, 0, size, size); this.paper.imageSmoothingQuality = 'high'; this.paper.drawImage(picture, 0, 0, size, size); return this.paper.getImageData(0, 0, size, size).data }
  /** This one has been found: its picture is wanted, before others when it is in sight. */
  want(id: string, first = false) {
    if (this.asked.has(id)) return
    this.asked.add(id); const own = lookOf(id), bright = rgb(own.bright), deep = rgb(own.deep), S = SMALL.size, plain = new Uint8Array(S * S * 4)
    // Its colors at once.
    for (let j = 0, k = 0; j < S; j++) for (let i = 0; i < S; i++, k += 4) { const m = Math.max(0, 1 - Math.hypot(i / S - 0.42, j / S - 0.4) * 1.9); for (let c = 0; c < 3; c++) plain[k + c] = 255 * (deep[c]! * 0.8 + (bright[c]! - deep[c]! * 0.8) * m * m); plain[k + 3] = 255 }
    this.small.write(elementOf(id)!.slot, plain); if (first) this.queue.unshift(id); else this.queue.push(id)
  }
  private async load(id: string) {
    this.busy++
    try {
      const blob = await labArt('globe/' + id), picture = await createImageBitmap(blob); if (this.gone) { picture.close(); return }
      // The backdrop's corners never show, so it fills the glass a little better drawn a little larger.
      this.small.write(elementOf(id)!.slot, this.pixels(picture, SMALL.size)); this.blobs.set(id, blob); picture.close(); this.version++
    } catch { this.without.add(id); this.slow.push(id) } finally { this.busy-- }
  }
  /** Where to find a globe's picture. `close` asks for a large one, and takes the small until it is there. */
  find(id: string, close: boolean): { pick: [number, number, number, number]; large: boolean } {
    const small = { pick: tileOf(SMALL, elementOf(id)?.slot ?? 0), large: false }
    if (!close) return small
    const at = this.near.findIndex(n => n?.id === id)
    if (at >= 0) { this.near[at]!.since = this.frame; return { pick: tileOf(LARGE, at), large: true } }
    if (!this.coming.has(id) && this.coming.size < 2 && (this.blobs.has(id) || this.without.has(id))) void this.enlarge(id)
    return small
  }
  private async enlarge(id: string) {
    this.coming.add(id)
    try {
      const blob = this.blobs.get(id), picture = blob ? await createImageBitmap(blob) : null; if (this.gone) { picture?.close(); return }
      let at = this.near.findIndex(n => n === null); if (at < 0) { at = 0; for (let i = 1; i < this.near.length; i++) if (this.near[i]!.since < this.near[at]!.since) at = i; if (this.near[at]!.since >= this.frame - 1) { picture?.close(); return } }
      this.large.write(at, picture ? this.pixels(picture, LARGE.size) : standIn(id, LARGE.size)); this.near[at] = { id, since: this.frame }; if (picture) this.keep(id, picture)
    } catch { /* the small one stays */ } finally { this.coming.delete(id) }
  }
  private keep(id: string, picture: ImageBitmap) { this.kept.get(id)?.close(); this.kept.delete(id); this.kept.set(id, picture); if (this.kept.size > 24) { const [old, bitmap] = this.kept.entries().next().value!; this.kept.delete(old); bitmap.close() } }
  private readonly forBook = new Set<string>()
  /** For the book, which is drawn again when it has come. */
  picture(id: string): CanvasImageSource | null {
    const have = this.kept.get(id); if (have) return have
    const blob = this.blobs.get(id); if (blob && !this.forBook.has(id)) { this.forBook.add(id); void createImageBitmap(blob, { resizeWidth: 256, resizeHeight: 256, resizeQuality: 'high' }).then(p => { if (this.gone) p.close(); else { this.keep(id, p); this.version++ } }).catch(() => { /* its colors do */ }).finally(() => this.forBook.delete(id)) }
    return null
  }
  private readonly links = new Map<string, string>()
  /** The painting as the page can show it, or nothing until it has come. */
  link(id: string): string | null { const blob = this.blobs.get(id); if (!blob) return null; let link = this.links.get(id); if (!link) this.links.set(id, link = URL.createObjectURL(blob)); return link }
  /** Once a frame while somebody is in the room. */
  update() { this.frame++; while (this.busy < AT_ONCE && this.queue.length) void this.load(this.queue.shift()!); const id = this.slow.shift(); if (id) { this.small.write(elementOf(id)!.slot, standIn(id, SMALL.size)); this.version++ } }
  get waiting() { return this.queue.length + this.busy + this.slow.length }
  dispose() { this.gone = true; for (const link of this.links.values()) URL.revokeObjectURL(link); for (const p of this.kept.values()) p.close(); for (const s of [this.small, this.large, this.words]) s.texture.dispose() }
}
/** The tower and somebody's own room show the same globes, never at the same moment: one set of pictures serves both. */
const shared = new WeakMap<Scene, LabPictures>()
export function picturesOf(scene: Scene): LabPictures { let own = shared.get(scene); if (!own) { shared.set(scene, own = new LabPictures(scene)); const made = own; scene.onDisposeObservable.addOnce(() => { made.dispose() }) } return own }
export const ALL = ELEMENTS.length
