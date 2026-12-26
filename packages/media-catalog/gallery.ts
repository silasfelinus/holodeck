// The library as pictures: one ordered list of tiles per folder, so a client
// can lay out thousands of them, show placeholders, and ask only for the
// stretch that is near the view. Works on an index that was already
// authorized and scanned; it reads no files and names no paths.
//
// Owner direction 2026-12-21: "they don't need to show the image files in the
// folders, just one link for each asset, mostly image".
import { modelLibrary } from './category.ts'
import type { BookMetadata } from './books.ts'

export type GalleryKind = 'audio' | 'video' | 'image' | 'model' | 'document'
/** What Kapowarr knows about one comic file. */
export type ComicMetadata = {
  series: string; year?: number
  /** "12", or "1–6" for a file that holds several issues. */
  issue?: string
  /** The issue's own title. */
  title?: string
  /** `volume`: its issues are called Volume 1, Volume 2. */
  form?: 'volume' | 'Collection' | 'One-shot' | 'Hardcover' | 'Omnibus'
  /** Where it goes in its series. */
  order?: number
}
export type GalleryItem = { id: string; kind: GalleryKind; name: string; folder: string; bytes: number; picture?: string
  metadata?: { title?: string; artist?: string; album?: string }
  video?: { title?: string; show?: string; year?: number; season?: number; episode?: number }
  comic?: ComicMetadata
  /** On every file of an audiobook: the book it is part of. */
  book?: BookMetadata
  document?: { format: string; pages?: number } }
export type GalleryFolder = { id: string; name: string; parentId: string | null; poster?: boolean }
/** Where a tile's picture comes from; every one is asked for with the viewer's own sign-in. */
export type GalleryArt =
  | { source: 'poster'; of: 'items' | 'folders'; id: string }
  /** A small picture the room service makes from this item. */
  | { source: 'card'; id: string }
  /** No picture saved beside this 3D model: the client may draw one from the file. */
  | { source: 'model'; id: string; name: string; bytes: number }
export type GalleryTile<I extends GalleryItem = GalleryItem> =
  | { type: 'folder'; id: string; name: string; count: number; art?: GalleryArt
    /** How many folders are further in; only where folders are being chosen (`folders`). */
    inside?: number }
  | { type: 'item'; title?: string; item: I; art?: GalleryArt }
export type GalleryList<I extends GalleryItem = GalleryItem> = { tiles: GalleryTile<I>[]; letters: { label: string; at: number }[] }

type Source<I> = { items: I[]; folders: GalleryFolder[]; posters: boolean; layout: 'files' | 'films' | 'series'; kinds: readonly string[]
  /** Videos that have artwork in a library whose service does not cover every one. */
  poster?: (item: I) => boolean
  /** Comics whose pages this room service can open. */
  comic?: (item: I) => boolean
  /** An audiobook library: one tile per book, whatever folders it is kept in. */
  books?: boolean
  /** A folder's own cover picture, such as an album's cover.jpg. */
  cover?: (folderId: string) => string | undefined }

// The page type-checks against this file too, so it stays free of Node.
const extname = (name: string) => { const at = name.lastIndexOf('.'); return at > 0 ? name.slice(at) : '' }
const natural = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })
const stemOf = (name: string) => name.slice(0, name.length - extname(name).length)
const plain = (text: string) => text.replace(/[._]+/g, ' ').replace(/\s+/g, ' ').trim()
/** What a comic is called on its shelf, from what Kapowarr knows about it. */
export function comicName(comic: ComicMetadata) {
  return comic.series + (comic.issue === undefined ? '' : (comic.form === 'volume' ? ' · Volume ' : ' #') + comic.issue)
}
/**
 * What a comic's file name says: "Kind Tales (2020) Volume 01 Issue 003 (digital).cbz"
 * is Kind Tales, volume 1, issue 3, 2020.
 */
export function readComicName(fileName: string): { series: string; volume?: number; issue?: number; title?: string; year: string } {
  const stem = plain(fileName.replace(/\.[a-z0-9]{2,5}$/i, ''))
  const year = /\((?:[^()]*\D)?((?:19|20)\d{2})(?:\D[^()]*)?\)/.exec(stem)?.[1] ?? ''
  const bare = stem.replace(/\s*[([][^()[\]]*[)\]]/g, ' ').replace(/\s+/g, ' ').trim()
  const issue = /^(.*?)[\s-]*(?:\b(?:vol(?:ume)?|v)\.?\s*(\d+))?[\s-]*(?:\bissue\s*#?|#|\s)(\d+(?:\.\d+)?)(?:\s*of\s*\d+)?(?:\s*-\s*(.+))?$/i.exec(bare)
  const volume = /^(.*?)[\s-]*\b(?:vol(?:ume)?|v)\.?\s*(\d+)$/i.exec(bare)
  if (volume?.[1]) return { series: volume[1], volume: Number(volume[2]), year }
  if (issue?.[1] && !/^(?:19|20)\d{2}$/.test(issue[3]!)) return { series: issue[1], ...(issue[2] && { volume: Number(issue[2]) }), issue: Number(issue[3]), ...(issue[4] && { title: issue[4] }), year }
  return { series: bare || stem || fileName, year }
}
/** Where a comic goes in its series, when anything says so. */
export function comicOrder(item: Pick<GalleryItem, 'name' | 'comic'>) {
  if (item.comic) return item.comic.order
  const { issue, volume } = readComicName(item.name)
  return issue ?? volume
}
// Issues sort by their place in the series, so #½ and #1.5 stand where they belong.
const comicPlace = (comic: ComicMetadata) => comic.series + ' #' + ((comic.order ?? 0) + 1000).toFixed(3).padStart(12, '0')
const FORMAT_ORDER = ['.glb', '.gltf', '.fbx', '.obj', '.stl']
/** Lists this long get a strip of letters to jump by. */
export const LONG_LIST = 60
const GENERIC = /^(?:model|scene|mesh|asset|untitled|source|index|output|object|export|root)[-_ ]?\d*$/i
const LOD = /[-_. ]lod[-_ ]?\d+$/i
const texture = /(?:^|[-_. ])(?:diff(?:use)?|albedo|base[-_ ]?colou?r|colou?r|nor(?:mal)?|nrm|rough(?:ness)?|metal(?:lic|ness)?|ao|arm|orm|disp(?:lacement)?|height|spec(?:ular)?|gloss(?:iness)?|mask|opacity|alpha|emi(?:t|ssive|ssion)|bump|uvs?|tex(?:ture)?s?)(?:[-_. ]?(?:gl|dx|\d+k?))*$/i
const preview = /(?:^|[-_. ])(?:preview|render|thumb(?:nail)?|front|hero|beauty|cover|icon|screenshot|turntable)(?:[-_. ]|\d|$)/i

/** The letter a name is found under. */
export function letterOf(name: string) {
  const head = name.normalize('NFKD').charAt(0).toUpperCase()
  return /[A-Z]/.test(head) ? head : '#'
}
/** One entry per asset: `chair.glb`, `chair.fbx` and `chair_LOD1.glb` are the same chair. */
export function assetKey(name: string) { return stemOf(name).replace(LOD, '').toLowerCase() }

function betterModel(a: GalleryItem, b: GalleryItem) {
  const lod = (item: GalleryItem) => Number(/lod[-_ ]?(\d+)$/i.exec(stemOf(item.name))?.[1] ?? 0)
  const order = (item: GalleryItem) => { const at = FORMAT_ORDER.indexOf(extname(item.name).toLowerCase()); return at < 0 ? FORMAT_ORDER.length : at }
  return lod(a) - lod(b) || order(a) - order(b) || natural.compare(a.name, b.name)
}

/** The picture in a model's folder that shows that model, never one of its textures. */
export function assetPicture(key: string, images: readonly GalleryItem[], only: boolean) {
  let best: { item: GalleryItem; score: number } | undefined
  for (const item of images) {
    const stem = stemOf(item.name).toLowerCase()
    const own = stem === key || (stem.startsWith(key) && /^[-_. ]/.test(stem.slice(key.length)))
    const rest = own ? stem.slice(key.length) : stem
    if (texture.test(rest) || (!own && !only)) continue
    const score = (own ? 4 : 0) + (stem === key ? 2 : 0) + (preview.test(rest) ? 3 : 0)
    if (!best || score > best.score || (score === best.score && natural.compare(item.name, best.item.name) < 0)) best = { item, score }
  }
  return best?.item.id
}

function groupBy<T>(rows: readonly T[], key: (row: T) => string | null) {
  const map = new Map<string | null, T[]>()
  for (const row of rows) { const at = key(row), list = map.get(at); if (list) list.push(row); else map.set(at, [row]) }
  return map
}

export class Gallery<I extends GalleryItem> {
  #source: Source<I>
  #children: Map<string | null, GalleryFolder[]>
  #items = new Map<string, I[]>()
  #folders = new Map<string, GalleryFolder>()
  #counts = new Map<string, number>()
  #art = new Map<string, GalleryArt | null>()
  #lists = new Map<string, GalleryList<I>>()
  readonly root?: string
  readonly total: number

  constructor(source: Source<I>, show: ReadonlySet<string>) {
    this.#source = source
    for (const folder of source.folders) this.#folders.set(folder.id, folder)
    this.#children = groupBy(source.folders, folder => folder.parentId)
    this.root = this.#children.get(null)?.[0]?.id
    if (source.books) {
      const books = show.has('audio') ? source.items.filter(item => item.book?.part === 0) : []
      if (this.root && books.length) this.#items.set(this.root, books)
      this.total = books.length
      return
    }
    const models = modelLibrary(source)
    for (const [folder, items] of groupBy(source.items, item => item.folder)) {
      const shown = models ? this.#assets(items) : items.filter(item => show.has(item.kind) || (show.has('comic') && this.#comic(item)))
      if (shown.length) this.#items.set(folder!, shown)
    }
    this.total = this.root ? this.#count(this.root) : 0
  }

  // A folder of models lists the models. Everything else in it is a picture
  // of one of them, a texture, or a leftover, and gets no tile of its own.
  #assets(items: I[]): I[] {
    const images = items.filter(item => item.kind === 'image')
    const groups = [...groupBy(items.filter(item => item.kind === 'model'), item => assetKey(item.name)).entries()]
    return groups.map(([key, files]) => {
      const file = [...files].sort(betterModel)[0]!
      const picture = file.picture ?? files.find(other => other.picture)?.picture ?? assetPicture(key!, images, groups.length === 1)
      return picture && picture !== file.picture ? { ...file, picture } : file
    })
  }

  #count(id: string): number {
    const known = this.#counts.get(id)
    if (known !== undefined) return known
    this.#counts.set(id, 0)
    let total = this.#items.get(id)?.length ?? 0
    for (const child of this.#children.get(id) ?? []) total += this.#count(child.id)
    this.#counts.set(id, total)
    return total
  }

  #kids(id: string) { return (this.#children.get(id) ?? []).filter(child => this.#count(child.id) > 0) }

  #comic(item: I) { return item.kind === 'document' && this.#source.comic?.(item) === true }

  itemArt(item: I): GalleryArt | undefined {
    if (item.kind === 'image') return { source: 'card', id: item.id }
    if (item.kind === 'model') return item.picture ? { source: 'card', id: item.picture } : { source: 'model', id: item.id, name: item.name, bytes: item.bytes }
    if (item.kind === 'video' && (this.#source.posters || this.#source.poster?.(item))) return { source: 'poster', of: 'items', id: item.id }
    if (item.book && this.#source.poster?.(item)) return { source: 'poster', of: 'items', id: item.id }
    // Its own first page, not the picture its whole series shares.
    if (this.#comic(item)) return { source: 'card', id: item.id }
    const cover = this.#source.cover?.(item.folder)
    return cover ? { source: 'card', id: cover } : undefined
  }

  // A folder shows its own poster or cover, then the first picture inside it.
  // A model that still has to be drawn is the last resort: it costs a download.
  folderArt(id: string): GalleryArt | undefined {
    const known = this.#art.get(id)
    if (known !== undefined) return known ?? undefined
    this.#art.set(id, null)
    let found: GalleryArt | undefined, later: GalleryArt | undefined
    if (this.#source.posters && !this.#source.books && this.#folders.get(id)?.poster) found = { source: 'poster', of: 'folders', id }
    const cover = found ? undefined : this.#source.cover?.(id)
    if (cover) found = { source: 'card', id: cover }
    const consider = (art: GalleryArt | undefined) => {
      if (!art || found) return
      if (art.source === 'model') { if (later?.source !== 'model' || art.bytes < later.bytes) later = art } else found = art
    }
    for (const item of this.#items.get(id) ?? []) { if (found) break; consider(this.itemArt(item)) }
    for (const child of this.#kids(id)) { if (found) break; consider(this.folderArt(child.id)) }
    const art = found ?? later
    this.#art.set(id, art ?? null)
    return art
  }

  has(id: string) { return this.#folders.has(id) }

  /** Folder names from the library's top down to this one. */
  trail(id: string) {
    const trail: { id: string; name: string }[] = []
    for (let at = this.#folders.get(id); at && trail.length < 64; at = at.parentId ? this.#folders.get(at.parentId) : undefined) trail.unshift({ id: at.id, name: at.name })
    return trail
  }

  title(item: I) {
    if (item.book) return item.book.title
    if (item.kind === 'video' && item.video?.title) return item.video.title
    if (item.kind === 'audio' && item.metadata?.title && !/^\d/.test(item.name)) return item.metadata.title
    if (item.comic) return comicName(item.comic)
    return plain(stemOf(item.name))
  }

  // A folder holding one thing is that thing: a film in its own folder, an
  // asset in its own folder. A folder holding only another folder opens it.
  #tile(folder: GalleryFolder): GalleryTile<I> {
    const series = this.#source.layout === 'series'
    let at = folder
    for (let depth = 0; depth < 48; depth++) {
      const items = this.#items.get(at.id) ?? [], kids = this.#kids(at.id)
      if (!series && items.length === 1 && !kids.length) {
        const item = items[0]!
        const named = GENERIC.test(assetKey(item.name))
        return { type: 'item', item, art: this.itemArt(item), ...(named ? { title: plain(at.name) } : {}) }
      }
      if (items.length || kids.length !== 1) break
      at = kids[0]!
    }
    return { type: 'folder', id: at.id, name: folder.name, count: this.#count(at.id), art: this.folderArt(folder.id) }
  }

  #arrange(tiles: GalleryTile<I>[]): GalleryList<I> {
    const article = /^(?:the|a|an)\s+/i
    const films = this.#source.layout !== 'files' || this.#source.books === true
    const name = (tile: GalleryTile<I>) => {
      const text = tile.type === 'folder' ? plain(tile.name) : tile.title ?? this.title(tile.item)
      return films ? text.replace(article, '') : text
    }
    // Tracks and episodes keep the order their files are numbered in.
    const order = (tile: GalleryTile<I>) => tile.type === 'item' && tile.item.book ? name(tile) : tile.type === 'item' && (tile.item.kind === 'audio' || tile.item.video?.episode !== undefined) ? tile.item.name
      : tile.type === 'item' && tile.item.comic ? comicPlace(tile.item.comic) : name(tile)
    const keyed = tiles.map(tile => ({ tile, folder: tile.type === 'folder' ? 0 : 1, order: order(tile), name: name(tile) }))
    keyed.sort((a, b) => a.folder - b.folder || natural.compare(a.order, b.order))
    const letters: { label: string; at: number }[] = []
    const first = keyed.findIndex(row => row.folder === 1)
    keyed.forEach((row, at) => {
      // The jump strip follows whichever run is long enough to need one.
      if (first >= LONG_LIST ? row.folder !== 0 : row.folder === 0 && first >= 0) return
      const label = letterOf(row.name)
      if (!letters.some(known => known.label === label)) letters.push({ label, at })
    })
    return { tiles: keyed.map(row => row.tile), letters: keyed.length >= LONG_LIST && letters.length > 3 ? letters : [] }
  }

  list(id: string): GalleryList<I> {
    const known = this.#lists.get(id)
    if (known) return known
    const list = this.#arrange([
      ...this.#kids(id).map(folder => this.#tile(folder)),
      ...(this.#items.get(id) ?? []).map(item => ({ type: 'item' as const, item, art: this.itemArt(item) })),
    ])
    if (this.#lists.size >= 64) this.#lists.delete(this.#lists.keys().next().value!)
    this.#lists.set(id, list)
    return list
  }

  /** How many folders a folder opens on. */
  inside(id: string) { return this.#kids(id).length }

  /** The folders in one and nothing else, for choosing whole folders to play. A folder of one film is called by the film. */
  folders(id: string): GalleryList<I> {
    const key = '/' + id
    const known = this.#lists.get(key)
    if (known) return known
    const list = this.#arrange(this.#kids(id).map(folder => {
      let at = folder
      for (let depth = 0; depth < 48 && !this.#items.get(at.id)?.length && this.#kids(at.id).length === 1; depth++) at = this.#kids(at.id)[0]!
      const items = this.#items.get(at.id) ?? [], inside = this.inside(at.id)
      const film = this.#source.layout === 'films' && items.length === 1 && !inside ? items[0] : undefined
      return { type: 'folder' as const, id: at.id, name: film ? this.title(film) : folder.name, count: this.#count(at.id), inside, art: film ? this.itemArt(film) : this.folderArt(folder.id) }
    }))
    if (this.#lists.size >= 64) this.#lists.delete(this.#lists.keys().next().value!)
    this.#lists.set(key, list)
    return list
  }

  search(query: string): GalleryList<I> {
    const key = '?' + query
    const known = this.#lists.get(key)
    if (known) return known
    const words = query.normalize('NFKC').toLowerCase().split(/\s+/).filter(Boolean)
    const match = (...texts: (string | undefined)[]) => {
      const text = texts.filter(Boolean).join(' ').normalize('NFKC').toLowerCase()
      return words.every(word => text.includes(word))
    }
    const tiles: GalleryTile<I>[] = []
    const seen = new Set<string>()
    const add = (tile: GalleryTile<I>) => {
      const id = tile.type === 'folder' ? tile.id : tile.item.id
      if (!seen.has(id)) { seen.add(id); tiles.push(tile) }
    }
    if (words.length) {
      for (const folder of this.#folders.values()) if (folder.parentId !== null && this.#count(folder.id) > 0 && match(plain(folder.name))) add(this.#tile(folder))
      for (const items of this.#items.values()) for (const item of items)
        if (match(plain(stemOf(item.name)), item.video?.title, item.video?.show, item.comic?.series, item.comic?.title, item.metadata?.title, item.metadata?.artist, item.metadata?.album, item.book?.title, item.book?.author, item.book?.narrator, item.book?.series)) add({ type: 'item', item, art: this.itemArt(item) })
    }
    const list = this.#arrange(tiles)
    if (this.#lists.size >= 64) this.#lists.delete(this.#lists.keys().next().value!)
    this.#lists.set(key, list)
    return list
  }
}
