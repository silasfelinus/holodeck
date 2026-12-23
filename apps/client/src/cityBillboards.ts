// Art on the city's billboards: pictures from the visitor's own folders, chosen,
// timed and drawn by the Infinite Gallery's own parts (galleryMedia.ts,
// galleryScreenSheets.ts). Every picture hangs a hand in front of its screen, so an ad
// is there again the moment one is not: a hit, a shout or a party shows through.
import { TransformNode } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import type { GalleryFolder } from '../../../packages/gallery-core/catalog.ts'
import type { SurfacePose } from '../../../packages/gallery-core/screens.ts'
import { Billboards, MOST_FOLDERS, PACES, PACE_NAMES, SHARES, SHARE_NAMES, readBillboards, toggled, uses } from '../../../packages/superfamous/billboards.ts'
import type { BillboardSettings } from '../../../packages/superfamous/billboards.ts'
import type { CityPlan } from '../../../packages/superfamous/plan.ts'
import type { DeckPage, Tile } from './cityDeck'
import { GalleryDenied } from './galleryMedia'
import type { GalleryMedia, LibraryChoice } from './galleryMedia'
import { ScreenSheets } from './galleryScreenSheets'

export type ArtLibrary = Pick<GalleryMedia, 'available' | 'allows' | 'items' | 'image' | 'libraries' | 'folders' | 'folderName'>
/** Where the art comes from: the visitor's media, and the folders the Infinite Gallery shows. */
export type CityArt = { media: ArtLibrary; gallery: () => readonly GalleryFolder[] }

const KEY = 'holodeck-superfamous-billboards'
/** Picture sizes, for the six giants and for the rest: near enough to read, and 65 MB in all. */
const SIZES = { giant: [768, 432], other: [448, 252] } as const
const LOADS = 4, ASK_AGAIN = 120, TRY_AGAIN = 15, LOOK = 0.25
/** Metres in front of the ad. */
const OUT = 0.09
const ROWS = 4
type Status = 'none' | 'loading' | 'ready' | 'empty' | 'denied' | 'many'
type Board = { pose: SurfacePose; giant: boolean; wanted: string; drawn: string }

export class CityBillboards {
  settings: BillboardSettings
  /** Something on the deck's page has changed by itself. */
  onChange: () => void = () => {}
  /** Whether the folder list is open in place of the settings. */
  browsing = false
  /** Someone is reading a comic here: what hangs stays, and no new picture is asked for meanwhile. */
  resting = false
  private readonly node: TransformNode
  private readonly boards: Board[]
  private show: Billboards
  private sheets?: ScreenSheets
  private status: Status = 'none'
  private signature = ''
  private asked = -Infinity
  private clock = 0
  private looked = 0
  private loads = 0
  private turn = 0
  // The folder list.
  private libraries: LibraryChoice[] = []
  private library = 0
  private trail: { id: string; name: string }[] = []
  private list: { id: string; name: string }[] = []
  private listed: 'idle' | 'loading' | 'ready' | 'failed' = 'idle'
  private page = 0
  private request = 0

  constructor(private readonly scene: Scene, root: TransformNode, plan: CityPlan, private readonly art: CityArt, private readonly storage?: Storage) {
    this.settings = readBillboards(storage?.getItem(KEY))
    this.node = new TransformNode('city-art', scene); this.node.parent = root
    this.boards = plan.screens.map((s, i) => ({ giant: !!s.giant, wanted: '', drawn: '', pose: { id: String(i), tier: s.giant ? 'giant' : 'small', position: [s.at[0] + Math.sin(s.yaw) * OUT, s.at[1], s.at[2] + Math.cos(s.yaw) * OUT], yaw: s.yaw + Math.PI, pitch: 0, width: s.width, height: s.height } }))
    this.show = this.fresh()
  }
  private fresh() { return new Billboards(this.boards.length, Math.floor(Math.random() * 0xffffffff), this.settings) }
  /** The city's own folders, or else the gallery's. */
  private get chosen(): readonly GalleryFolder[] { return this.settings.folders ?? this.art.gallery() }
  /** Those of them this device may show just now: with mature media off, a mature one waits and the others stay up. */
  get folders(): readonly GalleryFolder[] { return this.chosen.filter(f => this.art.media.allows(f.libraryId)) }
  get hung() { return this.sheets ? this.boards.filter(b => b.drawn).length : 0 }

  /** Another account, other libraries, or what may be shown has changed: everything comes down and is asked for again. */
  forget() {
    this.turn++; this.signature = ''; this.asked = -Infinity; this.status = 'none'
    this.takeDown()
    this.unlist()
  }
  /** What may be shown on this device may have changed: whatever may not is gone at once, and the folders are looked at again. */
  recheck() {
    for (const board of this.boards) if (board.wanted && !this.art.media.allows(board.wanted.split(':')[0]!)) board.wanted = board.drawn = ''
    this.asked = -Infinity
    this.unlist()
  }
  /** The folder list goes back to the start: a library, and the names in it, may have come or gone. */
  private unlist() {
    this.libraries = []; this.trail = []; this.list = []; this.listed = 'idle'; this.library = this.page = 0; this.request++
    if (this.browsing) void this.browse()
    this.onChange()
  }
  private takeDown() {
    this.sheets?.dispose(); this.sheets = undefined
    for (const board of this.boards) board.wanted = board.drawn = ''
    this.show = this.fresh()
  }
  private hang() {
    const sheets = this.sheets = new ScreenSheets(this.scene, this.node)
    sheets.build(this.boards.map(({ pose, giant }) => { const [width, height] = SIZES[giant ? 'giant' : 'other']; return { id: pose.id, width, height } }))
    sheets.onLost = () => { for (const board of this.boards) board.wanted = board.drawn = '' }
    // Seen from the far end of the street and from the air.
    for (const mesh of this.node.getChildMeshes()) mesh.metadata = { seenFrom: 2000 }
  }
  /** One frame inside the city. `covered` says which screens have something of their own to show just now. */
  update(seconds: number, covered: (i: number) => boolean) {
    this.clock += seconds; this.looked += seconds
    if (this.resting) this.looked = 0; else this.ask()
    if (this.looked >= LOOK) {
      const images = this.show.step(this.looked)
      this.looked = 0
      if (!this.sheets && images.some(Boolean)) this.hang()
      images.forEach((image, i) => {
        const board = this.boards[i]!, key = image ? image.libraryId + ':' + image.itemId : ''
        if (!key) { board.wanted = board.drawn = ''; return }
        if (key === board.wanted || this.loads >= LOADS) return
        board.wanted = key; this.loads++
        const turn = this.turn
        void this.art.media.image(image!, board.giant).then(bitmap => {
          if (turn !== this.turn || board.wanted !== key || !this.sheets) return
          // One that cannot be opened: the ad, until the next one's turn.
          if (!bitmap) { board.drawn = ''; return }
          this.sheets.paint(board.pose.id, (c, w, h) => {
            if (board.wanted !== key) return
            try { hangIn(c, w, h, bitmap); board.drawn = key } catch { board.drawn = board.wanted = '' /* closed by the cache: ask again */ }
          }, !!board.drawn)
        }).finally(() => { this.loads-- })
      })
    }
    if (!this.sheets) return
    this.boards.forEach((board, i) => this.sheets!.place(board.pose.id, board.pose, !!board.drawn && !covered(i)))
    this.sheets.update(seconds * 1000)
  }
  /** What the folders hold, now and then. */
  private ask() {
    const folders = this.settings.share ? this.folders : [], signature = JSON.stringify(folders)
    if (signature !== this.signature) { this.signature = signature; this.asked = -Infinity; if (!folders.length) { this.status = 'none'; this.show.pool([]) } }
    if (!folders.length || !this.art.media.available || this.clock - this.asked < ASK_AGAIN) return
    this.asked = this.clock
    if (this.status !== 'ready') this.status = 'loading'
    const turn = this.turn, mine = () => turn === this.turn && signature === this.signature
    this.art.media.items(folders, 'image').then(items => {
      if (!mine()) return
      this.show.pool(items); this.status = items.length ? 'ready' : 'empty'; this.onChange()
    }, error => {
      if (!mine()) return
      if (error instanceof GalleryDenied) { this.show.pool([]); this.status = 'denied'; this.onChange() }
      // More than the gallery can shuffle: it says so, and asking again would not help.
      else if (/limit|budget/.test(String((error as Error)?.message))) { this.show.pool([]); this.status = 'many'; this.onChange() } else this.asked = this.clock - ASK_AGAIN + TRY_AGAIN
    })
  }

  // --- the deck ----------------------------------------------------------------
  private keep(change: Partial<BillboardSettings>) {
    this.settings = { ...this.settings, ...change }
    try { this.storage?.setItem(KEY, JSON.stringify(this.settings)) } catch { /* for this visit only */ }
    this.show.choose(this.settings)
  }
  /** True when the press was one of ours. */
  press(id: string): boolean {
    const [kind, what = ''] = id.split('|') as [string, string?]
    if (kind === 'bb-share') this.keep({ share: Number(what) })
    else if (kind === 'bb-pace') this.keep({ pace: Number(what) })
    else if (kind === 'bb-next') this.show.again()
    else if (kind === 'bb-gallery') this.keep({ folders: null })
    else if (kind === 'bb-folders') { this.browsing = true; if (this.listed !== 'ready') void this.browse() }
    else if (kind === 'bb-back') this.browsing = false
    else if (kind === 'bb-page') this.page = Math.max(0, this.page + Number(what))
    else if (kind === 'bb-library') { this.library = (this.library + 1) % Math.max(1, this.libraries.length); this.trail = []; void this.browse() }
    else if (kind === 'bb-into') { const folder = this.list.find(f => f.id === what); if (folder) { this.trail.push(folder); void this.browse() } }
    else if (kind === 'bb-up') { this.trail.pop(); void this.browse() }
    else if (kind === 'bb-retry') { this.libraries = []; this.trail = []; void this.browse() }
    else if (kind === 'bb-use') { const library = this.libraries[this.library]; if (library) this.keep({ folders: toggled(this.settings.folders, { libraryId: library.id, folderId: what, recursive: true }) }) }
    else return false
    return true
  }
  private async browse() {
    const mine = ++this.request
    this.page = 0; this.list = []
    if (!this.art.media.available) { this.listed = 'idle'; return }
    this.listed = 'loading'
    try {
      if (!this.libraries.length) { const all = await this.art.media.libraries(); if (mine !== this.request) return; this.libraries = all.filter(l => !l.kinds.length || l.kinds.includes('image')); this.library = 0 }
      const library = this.libraries[this.library], list = library ? await this.art.media.folders(library.id, this.trail.at(-1)?.id ?? 'root') : []
      if (mine !== this.request) return
      this.list = list; this.listed = 'ready'
    } catch { if (mine !== this.request) return; this.listed = 'failed' }
    this.onChange()
  }
  private get words(): string {
    const { folders } = this, first = folders[0] && this.art.media.folderName(folders[0]), names = first ? short(first, 34) + (folders.length > 1 ? ` and ${folders.length - 1} more` : '') : `${folders.length} ${folders.length === 1 ? 'folder' : 'folders'}`
    if (!this.settings.share) return 'Only ads just now.'
    if (!this.art.media.available) return 'Join your private room, and your art goes up.'
    if (!folders.length) return this.chosen.length ? 'Your folders are not available on this device just now.' : 'No folders yet. Choose some, or give the Infinite Gallery some.'
    const from = `${this.settings.folders ? 'From' : 'The gallery\'s folders:'} ${names}`
    return this.status === 'denied' ? `${from}. Not available on this device.` : this.status === 'empty' ? `${from}. No pictures in there.` : this.status === 'many' ? `${from}. Over 4,000 pictures: pick folders inside it.` : this.status === 'loading' ? `${from}. Looking...` : from
  }
  /** The deck's page, below its tabs. */
  tiles(): { tiles: Tile[]; notes: NonNullable<DeckPage['notes']> } {
    const tiles: Tile[] = [], notes: NonNullable<DeckPage['notes']>[number][] = [], say = (text: string, y: number, size = 25) => notes.push({ text, x: 30, y, size, color: '#ffd23f' })
    if (!this.browsing) {
      say('How many billboards show your art', 188)
      SHARES.forEach((share, i) => tiles.push({ id: 'bb-share|' + share, x: 28 + i * 194.4, y: 208, w: 186, h: 84, title: SHARE_NAMES[share]!, color: '#ff9a3b', on: this.settings.share === share }))
      say('How long each picture stays, more or less', 326)
      PACES.forEach((pace, i) => tiles.push({ id: 'bb-pace|' + pace, x: 28 + i * 194.4, y: 346, w: 186, h: 84, title: PACE_NAMES[pace]!, color: '#5fe0e6', on: this.settings.pace === pace }))
      say(this.words, 466)
      tiles.push({ id: 'bb-folders', x: 28, y: 490, w: 316, h: 110, title: 'Choose folders', line: `Up to ${MOST_FOLDERS}, just for the city`, color: '#7dff9a' }, { id: 'bb-gallery', x: 354, y: 490, w: 316, h: 110, title: 'Like the gallery', line: 'Shares its folders', color: '#d9b3ff', on: !this.settings.folders }, { id: 'bb-next', x: 680, y: 490, w: 316, h: 110, title: 'New art now', line: 'Swap every picture', color: '#ff5fa2' })
      return { tiles, notes }
    }
    const library = this.libraries[this.library], pages = Math.max(1, Math.ceil(this.list.length / (ROWS * 2))), page = Math.min(this.page, pages - 1)
    this.page = page
    say(!this.art.media.available ? 'Join your private room to see your folders.' : this.listed === 'loading' ? 'Looking...' : this.listed === 'failed' ? 'Could not open that just now.' : !library ? 'No libraries on this device.' : [short(library.label, 26), ...this.trail.map(f => short(f.name, 22))].slice(-3).join('  >  ') + (this.list.length ? '' : ': no folders in here'), 188)
    this.list.slice(page * ROWS * 2, (page + 1) * ROWS * 2).forEach((folder, i) => {
      const x = 28 + (i % 2) * 488, y = 210 + Math.floor(i / 2) * 88, on = !!library && uses(this.settings.folders, { libraryId: library.id, folderId: folder.id, recursive: true })
      tiles.push({ id: 'bb-into|' + folder.id, x, y, w: 344, h: 80, title: short(folder.name, 24), color: '#5fe0e6' }, { id: 'bb-use|' + folder.id, x: x + 350, y, w: 130, h: 80, title: on ? 'Showing' : 'Show', color: '#7dff9a', on })
    })
    const row: Omit<Tile, 'x' | 'y' | 'w' | 'h'>[] = [{ id: 'bb-back', title: 'Done', color: '#ffd23f' }]
    if (this.trail.length) row.push({ id: 'bb-up', title: 'Up', color: '#ff9a3b' })
    if (this.libraries.length > 1) row.push({ id: 'bb-library', title: 'Next library', color: '#d9b3ff' })
    if (this.listed === 'failed') row.push({ id: 'bb-retry', title: 'Try again', color: '#ff5fa2' })
    if (page > 0) row.push({ id: 'bb-page|-1', title: 'Before', color: '#ffffff' })
    if (page < pages - 1) row.push({ id: 'bb-page|1', title: 'More', color: '#ffffff' })
    row.forEach((t, i) => tiles.push({ ...t, x: 28 + i * 968 / row.length, y: 570, w: 968 / row.length - 10, h: 78 }))
    return { tiles, notes }
  }
  dispose() { this.turn++; this.request++; this.sheets?.dispose(); this.node.dispose() }
}
const short = (text: string, most: number) => text.length > most ? text.slice(0, most - 1).trimEnd() + '…' : text

let haze: HTMLCanvasElement | undefined
/** The whole picture, never cropped, over a soft dim copy of itself where the shapes differ. */
function hangIn(c: CanvasRenderingContext2D, w: number, h: number, picture: ImageBitmap) {
  const fit = Math.min(w / picture.width, h / picture.height), fill = Math.max(w / picture.width, h / picture.height), pw = picture.width * fit, ph = picture.height * fit
  c.fillStyle = '#0d0620'; c.fillRect(0, 0, w, h)
  if (fill / fit > 1.02) {
    haze ??= Object.assign(document.createElement('canvas'), { width: 24, height: 14 })
    const soft = haze.getContext('2d')!, k = Math.max(24 / picture.width, 14 / picture.height)
    soft.drawImage(picture, (24 - picture.width * k) / 2, (14 - picture.height * k) / 2, picture.width * k, picture.height * k)
    c.globalAlpha = 0.45; c.imageSmoothingEnabled = true; c.drawImage(haze, 0, 0, w, h); c.globalAlpha = 1
  }
  c.drawImage(picture, (w - pw) / 2, (h - ph) / 2, pw, ph)
}
