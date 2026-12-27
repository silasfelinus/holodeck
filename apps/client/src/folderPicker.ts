// Choosing what the Infinite Gallery plays, as a wall of small posters (owner
// direction 2026-12-26): every category on one page, then its libraries and
// folders, each list as long as it is. Only what can play as the chosen kind
// of show is there at all. This holds where you are and what each tile does;
// the gallery tablet (folderShelf.ts) and the desktop panel (libraryPage.ts)
// each draw it in their own way.
import { playsAs } from '../../../packages/media-catalog/category.ts'
import type { CategoryId } from '../../../packages/media-catalog/category.ts'
import type { GalleryFolder } from '../../../packages/gallery-core/catalog.ts'
import { categoriesOf } from './libraryCategories.ts'
import type { CategoryShelf } from './libraryCategories.ts'
import { LibraryFeed } from './libraryFeed.ts'
import type { FeedPage } from './libraryFeed.ts'
import { posterHue } from './mediaLibrary.ts'
import type { ArtRef } from './libraryArt.ts'
import type { SurfaceRow, TileSource } from './mediaBrowser.ts'

export type PickKind = 'image' | 'video'
export type PickLibrary = { id: string; label: string; kinds: string[]; layout?: string; mature?: boolean; category: CategoryId }
export type PickFolder = { id: string; name: string; count: number; inside: number; art?: ArtRef }
/** A library as one tile: its folder of everything, and what that holds. */
export type PickCover = { folder?: string; count: number; inside: number; art?: ArtRef }
export type PickPage = FeedPage<PickFolder> & {
  /** From the library's top down to the open folder. */
  trail: { id: string; name: string }[] }
/** What the picker needs of the catalog; galleryMedia.ts is one. */
export type PickerMedia = {
  readonly available: boolean
  /** Every library of this account, whatever may be shown just now. */
  shelves(): Promise<PickLibrary[]>
  /** Whether a library may be shown now: a mature one only while mature media is switched on. */
  allows(libraryId: string): boolean
  cover(libraryId: string, kind: PickKind): Promise<PickCover>
  picks(libraryId: string, folderId: string | undefined, kind: PickKind, offset: number, limit: number, revision: string | undefined, signal: AbortSignal): Promise<PickPage>
  /** A category's own picture, if it has one. */
  scene?(id: CategoryId): Promise<ArtRef | undefined>
  /** What a folder is called, for wherever it is mentioned later. */
  named?(libraryId: string, folderId: string, name: string): void
}
type Folder = { at: 'folder'; library: PickLibrary; folder?: string; name: string; trail: { id: string; name: string }[]; feed: LibraryFeed<PickFolder>; back: View }
type View = { at: 'home' } | { at: 'category'; id: CategoryId } | Folder

const WORDS: Record<PickKind, readonly [string, string]> = { image: ['picture', 'pictures'], video: ['video', 'videos'] }
const NOTHING: TileSource = { key: 'none', total: 0, shape: 'wide', layout: 'home', letters: [], at: () => undefined, want: () => {} }
const AGAIN_MS = 5_000

export class FolderPicker {
  #kind: PickKind = 'image'
  #libraries: PickLibrary[] = []
  #state: 'idle' | 'loading' | 'ready' | 'failed' = 'idle'
  #view: View = { at: 'home' }
  #covers = new Map<string, PickCover | 'asked'>()
  #asking = 0
  #waiting: (() => void)[] = []
  #scenes = new Map<CategoryId, ArtRef | 'none'>()
  #request = 0
  #version = 0
  #source?: { version: number; source: TileSource }
  readonly #media: PickerMedia
  readonly #use: { chosen(): readonly GalleryFolder[]; toggle(folder: GalleryFolder): void; changed(): void }
  constructor(media: PickerMedia, use: { chosen(): readonly GalleryFolder[]; toggle(folder: GalleryFolder): void; changed(): void }) { this.#media = media; this.#use = use }

  get kind() { return this.#kind }
  /** Someone looks at it, for a show of this kind. It opens where it was left, unless that was another kind's. */
  open(kind: PickKind) {
    this.#version++
    if (kind !== this.#kind) { this.#kind = kind; this.#go({ at: 'home' }) }
    if (this.#state === 'idle' || this.#state === 'failed') void this.#load()
  }
  /** Another account, or none: nothing of the last one stays. */
  forget() {
    this.#request++
    this.#libraries = []; this.#state = 'idle'; this.#covers.clear(); this.#scenes.clear()
    this.#go({ at: 'home' })
  }
  /**
   * The mature switch or the account's libraries changed. What may be shown is
   * decided whenever something is shown, so this only looks again; the list
   * is asked for afresh too, in case the account may see more now.
   */
  recheck() {
    this.#scenes.clear()
    if (this.#state === 'ready') void this.#load(true)
    this.#moved()
  }
  /** What is chosen changed somewhere else. */
  refresh() { this.#version++ }
  retry() { const view = this.#here(); if (view.at === 'folder') this.#enter(view.library, view.folder, view.name, view.back); else void this.#load() }

  async #load(quiet = false) {
    const mine = ++this.#request
    if (!this.#media.available) { this.#state = 'idle'; return }
    if (!quiet) { this.#state = 'loading'; this.#moved() }
    try {
      const libraries = await this.#media.shelves()
      if (mine !== this.#request) return
      this.#libraries = libraries; this.#state = 'ready'
    } catch { if (mine !== this.#request || quiet) return; this.#state = 'failed' }
    this.#moved()
  }
  #moved() { this.#version++; this.#use.changed() }
  #go(view: View) {
    if (this.#view.at === 'folder' && this.#view !== view) this.#view.feed.close()
    this.#view = view
    this.#moved()
  }
  /** Where you are, if that may still be shown; the front page if not. */
  #here(): View {
    const view = this.#view
    if (view.at === 'folder' ? !this.#media.allows(view.library.id) : view.at === 'category' && this.#shelf(view.id) === undefined) {
      if (view.at === 'folder') view.feed.close()
      this.#view = { at: 'home' }; this.#version++
    }
    return this.#view
  }

  // ----- what there is -----
  get #playable() { return this.#libraries.filter(l => this.#media.allows(l.id) && playsAs(l, this.#kind) && this.#known(l)?.count !== 0) }
  get #shelves(): CategoryShelf<PickLibrary>[] { return categoriesOf(this.#playable) }
  #shelf(id: CategoryId) { return this.#shelves.find(s => s.id === id) }
  #known(library: PickLibrary) { const cover = this.#covers.get(this.#kind + ':' + library.id); return cover === 'asked' ? undefined : cover }
  /** A library's picture and size, asked for once and two at a time: the room service answers four at most. */
  #cover(library: PickLibrary) {
    const key = this.#kind + ':' + library.id, kind = this.#kind
    if (!this.#covers.has(key)) { this.#covers.set(key, 'asked'); void this.#ask(key, library.id, kind) }
    return this.#known(library)
  }
  async #ask(key: string, library: string, kind: PickKind) {
    if (this.#asking >= 2) await new Promise<void>(go => this.#waiting.push(go))
    this.#asking++
    try {
      // Another account came while this one waited its turn.
      if (this.#covers.get(key) !== 'asked') return
      const cover = await this.#media.cover(library, kind)
      if (this.#covers.get(key) !== 'asked') return
      this.#covers.set(key, cover)
      if (cover.folder) this.#media.named?.(library, cover.folder, this.#libraries.find(l => l.id === library)?.label ?? library)
      this.#moved()
    } catch { setTimeout(() => { if (this.#covers.get(key) === 'asked') { this.#covers.delete(key); this.#moved() } }, AGAIN_MS) }
    finally { this.#asking--; this.#waiting.shift()?.() }
  }
  #scene(id: CategoryId) {
    const known = this.#scenes.get(id)
    if (known) return known === 'none' ? undefined : known
    this.#scenes.set(id, 'none')
    void this.#media.scene?.(id).then(art => { if (art && this.#scenes.get(id) === 'none') { this.#scenes.set(id, art); this.#moved() } }, () => {})
    return undefined
  }

  // ----- where you are -----
  /** The way here, for a heading: empty on the front page. */
  get path(): string[] {
    const view = this.#here()
    if (view.at === 'home') return []
    if (view.at === 'category') return [this.#shelf(view.id)!.label]
    const up = view.back.at === 'folder' ? this.#names(view.back) : view.back.at === 'category' ? [this.#shelf(view.back.id)?.label ?? ''] : []
    // A category and its one namesake library are said once.
    return [...up, view.name].filter((name, at, all) => name && name !== all[at - 1])
  }
  #names(view: Folder): string[] { return [...(view.back.at === 'folder' ? this.#names(view.back) : []), view.name] }
  /** The open folder, to be chosen whole. */
  get here(): { folder: GalleryFolder; name: string } | null {
    const view = this.#here(), id = view.at === 'folder' ? view.folder ?? view.trail[0]?.id : undefined
    return view.at === 'folder' && id ? { folder: { libraryId: view.library.id, folderId: id, recursive: true }, name: view.name } : null
  }
  up(): boolean {
    const view = this.#here()
    if (view.at === 'home') return false
    this.#go(view.at === 'folder' ? this.#again(view.back) : { at: 'home' })
    return true
  }
  /** A folder come back to has its list again: it was let go when another opened. */
  #again(view: View): View { return view.at === 'folder' ? this.#folder(view.library, view.folder, view.name, view.back) : view }
  #enter(library: PickLibrary, folder: string | undefined, name: string, back: View) { this.#go(this.#folder(library, folder, name, back)) }
  #folder(library: PickLibrary, folder: string | undefined, name: string, back: View): Folder {
    const kind = this.#kind
    const feed = new LibraryFeed<PickFolder>(async (offset, limit, revision, signal) => {
      const page = await this.#media.picks(library.id, folder, kind, offset, limit, revision, signal)
      if (offset === 0) view.trail = page.trail
      for (const f of page.tiles) this.#media.named?.(library.id, f.id, f.name)
      return page
    }, () => {
      if (this.#view !== view) return
      this.#moved()
      // A library read for the first time shows by itself when that is done.
      if (feed.state === 'indexing') setTimeout(() => { if (this.#view === view) this.retry() }, AGAIN_MS)
    })
    const view: Folder = { at: 'folder', library, folder, name, trail: [], feed, back }
    void feed.start()
    return view
  }

  // ----- the tiles -----
  tiles(): TileSource {
    const view = this.#here()
    if (this.#source?.version === this.#version) return this.#source.source
    const source = this.#build(view)
    // Asking for a cover may have moved things on already.
    this.#source = { version: this.#version, source }
    return source
  }
  #build(view: View): TileSource {
    if (!this.#media.available || this.#state !== 'ready') return { ...NOTHING }
    if (view.at === 'folder') {
      const { feed } = view
      return { key: this.#kind + ':' + view.library.id + ':' + (view.folder ?? ''), total: feed.state === 'ready' ? feed.total : feed.state === 'loading' ? 24 : 0, shape: 'poster', layout: 'grid', letters: feed.letters,
        want: (first, last) => feed.want(first, last), at: index => { const f = feed.at(index); return f && this.#folderRow(view, f) } }
    }
    const rows = view.at === 'home' ? this.#shelves.map(shelf => this.#shelfRow(shelf)) : this.#shelf(view.id)!.libraries.map(library => this.#libraryRow(library, view))
    return { key: this.#kind + ':' + (view.at === 'home' ? 'home' : view.id), total: rows.length, shape: 'wide', layout: 'home', letters: [], at: index => rows[index], want: () => {} }
  }
  #count(count: number) { return count.toLocaleString('en-US') + ' ' + WORDS[this.#kind][count === 1 ? 0 : 1] }
  #shelfRow(shelf: CategoryShelf<PickLibrary>): SurfaceRow {
    const only = shelf.libraries.length === 1 ? shelf.libraries[0]! : undefined, home: View = { at: 'home' }
    if (only) { const row = this.#libraryRow(only, home); return { ...row, category: shelf.id, label: shelf.label, art: this.#scene(shelf.id) ?? row.art } }
    const covers = shelf.libraries.map(library => this.#cover(library)), count = covers.reduce((sum, c) => sum + (c?.count ?? 0), 0)
    return { key: 'category:' + shelf.id, category: shelf.id, label: shelf.label, detail: [count ? this.#count(count) : '', shelf.libraries.length + ' libraries'].filter(Boolean).join(' · '), kind: 'folder', hue: posterHue(shelf.id),
      art: this.#scene(shelf.id) ?? covers.find(c => c?.art)?.art, open: () => this.#go({ at: 'category', id: shelf.id }) }
  }
  #libraryRow(library: PickLibrary, back: View): SurfaceRow {
    const cover = this.#cover(library), label = library.label.split(' · ').pop() || library.label
    const row = { key: 'library:' + library.id, label, detail: cover ? this.#count(cover.count) : '', kind: 'folder' as const, hue: posterHue(library.id), art: cover?.art, inside: cover?.inside }
    if (!cover?.folder) return { ...row, open: () => this.#enter(library, undefined, label, back) }
    const pick = this.#pick(library.id, cover.folder, [])
    return { ...row, pick, open: cover.inside ? () => this.#enter(library, undefined, label, back) : pick.toggle }
  }
  #folderRow(view: Folder, f: PickFolder): SurfaceRow {
    const pick = this.#pick(view.library.id, f.id, view.trail)
    return { key: f.id, label: f.name, detail: this.#count(f.count), kind: 'folder', hue: posterHue(f.id), art: f.art, inside: f.inside, pick,
      open: f.inside ? () => this.#enter(view.library, f.id, f.name, view) : pick.toggle }
  }
  #pick(libraryId: string, folderId: string, around: readonly { id: string }[]): NonNullable<SurfaceRow['pick']> {
    const chosen = this.#use.chosen().filter(f => f.libraryId === libraryId)
    return { state: chosen.some(f => f.folderId === folderId) ? 'in' : chosen.some(f => f.recursive && around.some(a => a.id === f.folderId)) ? 'around' : 'out',
      toggle: () => { this.#use.toggle({ libraryId, folderId, recursive: true }); this.#moved() } }
  }
  /** What to say where there are no tiles. */
  get message(): { text: string; retry?: boolean } | null {
    if (!this.#media.available) return { text: 'Join a private room to choose from your folders.' }
    if (this.#state === 'failed') return { text: 'Your folders did not load.', retry: true }
    if (this.#state !== 'ready') return { text: 'Loading your folders…' }
    const view = this.#here()
    if (view.at !== 'folder') return this.tiles().total ? null : { text: 'Nothing here has ' + WORDS[this.#kind][1] + ' to show.' }
    const { state, total } = view.feed
    return state === 'loading' || (state === 'ready' && total) ? null : state === 'ready' ? { text: 'No folders further in: choose all of ' + view.name + '.' }
      : state === 'indexing' ? { text: 'This library is being read for the first time. It shows here by itself.' } : { text: 'This folder did not load.', retry: true }
  }
}
