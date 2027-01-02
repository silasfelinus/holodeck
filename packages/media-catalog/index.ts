// Private, read-only media catalog. No public file URLs or filesystem paths
// are returned. Provisioned roots and access policy come from trusted config.
import { matureLibrary } from './maturity.ts'
import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { lstat, realpath, opendir, open, readFile, writeFile, rename, stat, unlink } from 'node:fs/promises'
import { constants, type Dirent } from 'node:fs'
import { mediaMime, parseMediaRange, MediaAccessError } from './delivery.ts'
import { MediaSnapshotCache, MediaRevisionError, MediaLibraryIndex } from './snapshot.ts'
import { readMp3Metadata } from './mp3-metadata.ts'
import { readFlacMetadata } from './flac-metadata.ts'
import { readOggMetadata } from './ogg-metadata.ts'
import { readM4aMetadata } from './m4a-metadata.ts'
import { readTrackPicture } from './track-picture.ts'
import type { MusicMetadata } from './mp3-metadata.ts'
import type { PlaylistTrack } from './playlists.ts'
import { FAVORITE_LIMIT, type FavoriteRef } from './media-favorites.ts'
import { isAbsolute, join, relative, sep, extname, basename } from 'node:path'
import type { IdentityAdapter } from '../kr-adapter/index.ts'
import { arrPoster, arrUrl, listArr } from './arr.ts'
import { libraryCategory, isCategory } from './category.ts'
import type { CategoryId } from './category.ts'
import { Gallery, letterOf, LONG_LIST, readComicName } from './gallery.ts'
import type { ComicMetadata, GalleryArt, GalleryTile } from './gallery.ts'
import { comicFormat, documentFormats, inspectDocument } from './documents.ts'
import type { DocumentInfo } from './documents.ts'
import { ComicError, ComicReader } from './comics.ts'
import type { ComicArchiver } from './comics.ts'
import { KapowarrListing } from './kapowarr.ts'
import { AudiobookshelfListing, shelfUrl, validShelfKey } from './audiobookshelf.ts'
import type { AudiobookshelfLink } from './audiobookshelf.ts'
import { chaptersOf, groupBooks } from './books.ts'
import type { BookChapter, BookMetadata, BookSpine } from './books.ts'
import type { YacLink } from './yacreader.ts'
import type { FileHandle } from 'node:fs/promises'
import { MAX_SUBTITLE_BYTES, MAX_SUBTITLE_TRACKS, parseSubtitles, sidecarLabel } from './subtitles.ts'
import type { SubtitleCue, SubtitleTrack } from './subtitles.ts'
import { extractEmbeddedSubtitles, listEmbeddedSubtitles } from './embedded-subtitles.ts'
import type { ArrService, ArrSource, VideoMetadata } from './arr.ts'
import { JellyfinIndex, jellyfinPicture, jellyfinUrl, matchJellyfin, validJellyfinKey } from './jellyfin.ts'
import type { JellyfinEntry, JellyfinSource } from './jellyfin.ts'
import { CATEGORY_PICTURES } from './category-pictures.ts'
import { NAM_PICTURES, isNamPicture } from './hero-pictures.ts'
import type { NamPicture } from './hero-pictures.ts'
import { HostPictures } from './host-pictures.ts'
import { unrealStudioSource, UNREAL_STUDIO_LIBRARY, UNREAL_STUDIO_MAX_MODEL } from './unreal-studio.ts'

export const defaultMediaLibraries = [
  { id: 'music', label: 'Music', alexandriaRoot: '/mnt/user/pc/music' },
  { id: 'pc', label: 'General media', alexandriaRoot: '/mnt/user/pc' },
  { id: 'personal', label: 'Personal media', alexandriaRoot: '/mnt/user/personal' },
] as const

type Kind = 'audio' | 'video' | 'image' | 'model' | 'document'
/** What a gallery lists: kinds of file, and `comic` for just the documents that open as pages. */
export type GalleryShow = Kind | 'comic'
type RootConfig = {
  id: string
  label: string
  root: string
  enabled: boolean
  allowedUserIds: number[]
  // Unknown and mature sources cannot be enabled until a verified maturity
  // contract is available. Only explicitly reviewed general media is eligible.
  classification: 'reviewed-general' | 'restricted'
  kinds: Kind[]
  // Adult material (owner direction 2026-12-20). A mature library is listed
  // and served only to an allowed user whose Kind Robots account may be shown
  // mature content, and clients keep it out of directories until that person
  // turns mature on. Absent: see `matureLibrary`.
  mature?: boolean
  // Kind Robots admins only (owner direction 2026-12-21: converted Unreal
  // vault packs). An allowed user must also be an admin on every request.
  adminOnly?: boolean
  // Optional Radarr/Sonarr (or, for comics, Kapowarr) listing instead of a filesystem walk. `base` is
  // the share folder the service's library maps to (e.g. ...\pc\movies);
  // this root may be that folder or a folder inside it.
  arr?: { service: ArrService; url: string; key: string; base: string }
  // Which front-page category this library opens under; worked out when absent.
  category?: CategoryId
}
type Library = { id: string; label: string; kinds: Kind[]; layout: 'files' | 'films' | 'series'; posters: boolean; category: CategoryId; mature?: true
  /** A private library: only an administrator whose own account is on its list ever sees this row. */
  adminOnly?: true }
export type Item = { id: string; kind: Kind; name: string; folder: string; bytes: number; metadata?: MusicMetadata; video?: VideoMetadata; comic?: ComicMetadata; book?: BookMetadata;
  document?: DocumentInfo
  /** The picture saved beside a 3D model, video, track or book: the item ID of `<name>_preview.<image>`, `<name>-poster.<image>` or `<name>.<image>`. */
  picture?: string }
type Folder = { id: string; name: string; parentId: string | null; poster?: boolean }
type GroupBy = 'artist' | 'album'
type MusicGroup = { id: string; name: string; count: number
  /** Whose album it is; also at the end of its name. */
  artist?: string
  /** Its first track, to draw its cover from. */
  track: string }
type Catalog = { items: Item[]; folders: Folder[]; byId: Map<string, Indexed>;
  folderPaths: Map<string, string>; revision: string; visited: number; skipped: number; covers: Map<string, number | string>
  /** Read from the folder because the service that lists it did not answer. */
  walked?: true }
// dev/ino/mtime of -1: listed by Radarr/Sonarr, fingerprinted on first read.
type Indexed = { item: Item; relativePath: string; directory: string; dev: number; ino: number; mtimeMs: number; cover?: number | string; tagged?: boolean | 2; spine?: BookSpine;
  checked?: boolean
  /** A model's picture or an album's cover: readable by its ID, not listed as a photo of its own. */
  hidden?: boolean }
type Root = RootConfig & { canonical: string; arrBase?: string }
// Snapshot-local derived lookups. Weak keys release old revisions when the
// snapshot cache evicts them; the signed disk format remains unchanged.
type FolderLookup = { items: Map<string, Item[]>; children: Map<string | null, Folder[]>; parents: Map<string, string | null> }
/** One library's videos as a watch service has to know them: by file, never shown to a client as such. */
export type VideoShelf = { id: string; folder: string; posters: boolean; videos: readonly { id: string; path: string; item: Item }[]
  /** The opaque ID of a folder below this library, if there is one. */
  folderId: (path: string) => string | undefined }
const videoLists = new WeakMap<Catalog, VideoShelf['videos']>()
const folderLookups = new WeakMap<Catalog, FolderLookup>()
const galleries = new WeakMap<Catalog, Map<string, Gallery<Item>>>()
function folderLookup(catalog: Catalog): FolderLookup {
  const existing = folderLookups.get(catalog)
  if (existing) return existing
  const result: FolderLookup = { items: new Map(), children: new Map(), parents: new Map(catalog.folders.map(folder => [folder.id, folder.parentId])) }
  for (const item of catalog.items) {
    const list = result.items.get(item.folder)
    if (list) list.push(item)
    else result.items.set(item.folder, [item])
  }
  for (const folder of catalog.folders) {
    const list = result.children.get(folder.parentId)
    if (list) list.push(folder)
    else result.children.set(folder.parentId, [folder])
  }
  folderLookups.set(catalog, result)
  return result
}

// Concurrent share operations while indexing (directory listings and stats; tag reads).
const SCAN_IO = 24
const LIVE_WALK_TTL_MS = 60_000
const LIVE_WALK_WAIT_MS = 4_000
const TAG_IO = 6
const formats: Record<string, Kind> = {
  '.mp3': 'audio', '.m4a': 'audio', '.m4b': 'audio', '.aac': 'audio', '.flac': 'audio',
  '.ogg': 'audio', '.opus': 'audio', '.wav': 'audio',
  '.mp4': 'video', '.webm': 'video', '.mkv': 'video', '.mov': 'video',
  '.jpg': 'image', '.jpeg': 'image', '.png': 'image', '.webp': 'image',
  '.avif': 'image', '.gif': 'image', '.heic': 'image', '.heif': 'image',
  // 3D models the client's Babylon loaders read from bytes alone. A .gltf
  // with external .bin or texture files is listed but may not load.
  '.glb': 'model', '.gltf': 'model', '.obj': 'model', '.stl': 'model', '.fbx': 'model',
  // Books, comics and plain text. Listed only after their bytes prove the
  // format (see documents.ts); never rendered or extracted by the catalog.
  ...Object.fromEntries(Object.keys(documentFormats).map(extension => [extension, 'document' as const])),
}
const bytesLimit: Record<Kind, number> = {
  // A long audiobook in one file runs to a few gigabytes; it is read in ranges, never whole.
  audio: 4 * 1024 ** 3, video: 32 * 1024 ** 3, image: 64 * 1024 ** 2, model: 256 * 1024 ** 2, document: 2 * 1024 ** 3,
}
const kinds = new Set<Kind>(['audio', 'video', 'image', 'model', 'document'])
// Concurrent document signature checks while indexing.
const DOCUMENT_IO = 6
const safeId = (s: unknown): s is string => typeof s === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(s)
const opaqueId = (s: unknown): s is string => typeof s === 'string' && /^[0-9a-f]{64}$/.test(s)
const validUser = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n > 0
function contains(root: string, target: string) {
  const part = relative(root, target)
  return part === '' || (!isAbsolute(part) && part !== '..' && !part.startsWith('..' + sep))
}
function deniedName(name: string) {
  return name.startsWith('.') || /[\x00-\x1f\x7f]/.test(name) ||
    /^(?:secrets?|credentials?|tokens?|keys?|config|configs|appdata|node_modules|system volume information|\$recycle\.bin)$/i.test(name)
}
function forbidden(): never { throw new MediaAccessError() }
// A picture saved beside a 3D model (as tools/open-assets.mjs saves Eidoverse's
// own preview renders) becomes that model's picture instead of a photo row.
export function attachModelPictures(rows: Pick<Indexed, 'item' | 'directory' | 'hidden'>[]) {
  const pictures = new Map<string, Pick<Indexed, 'item' | 'directory' | 'hidden'>>()
  for (const row of rows) if (row.item.kind === 'image') {
    const stem = row.item.name.slice(0, -extname(row.item.name).length).toLowerCase()
    const key = row.directory + '/' + stem
    if (!pictures.has(key)) pictures.set(key, row)
  }
  for (const row of rows) if (row.item.kind === 'model') {
    const stem = row.item.name.slice(0, -extname(row.item.name).length).toLowerCase()
    const picture = pictures.get(row.directory + '/' + stem + '_preview') ?? pictures.get(row.directory + '/' + stem)
    if (!picture) continue
    row.item.picture = picture.item.id
    picture.hidden = true
  }
}
// Album covers and film posters kept beside the files, the way music players
// and media centres save them. Read as covers in libraries that list no photos.
const coverName = /^(?:cover|folder|front|poster|album(?:[-_ ]?art)?(?:[-_ ]?(?:small|large))?|thumb(?:nail)?)$/i
const coverSuffix = /[-_. ](?:poster|cover|thumb(?:nail)?|preview)$/i
/** Whether an image file is a cover to keep with a library that has no photos of its own. */
export function sidecarCover(name: string, siblings: ReadonlySet<string>) {
  const stem = name.slice(0, -extname(name).length).toLowerCase()
  return coverName.test(stem) || siblings.has(stem) || siblings.has(stem.replace(coverSuffix, ''))
}
/** Point each file at the picture saved under its own name; folder covers stay with the folder. */
export function attachSidecarCovers(rows: Pick<Indexed, 'item' | 'directory' | 'hidden'>[]) {
  const pictures = new Map<string, Item>()
  for (const row of rows) if (row.item.kind === 'image' && row.hidden) {
    const stem = row.item.name.slice(0, -extname(row.item.name).length).toLowerCase()
    const own = row.directory + '/' + stem.replace(coverSuffix, '')
    if (!coverName.test(stem) && !pictures.has(own)) pictures.set(own, row.item)
  }
  if (pictures.size) for (const row of rows) if (row.item.kind !== 'image' && row.item.kind !== 'model') {
    const picture = pictures.get(row.directory + '/' + row.item.name.slice(0, -extname(row.item.name).length).toLowerCase())
    if (picture) row.item.picture = picture.id
  }
}
const albumCovers = new WeakMap<Catalog, Map<string, Item>>()
/** The cover picture of each folder that has one, best name first. */
function folderCovers(rows: Iterable<Indexed>) {
  const rank = (name: string) => ['cover', 'folder', 'front', 'poster'].indexOf(name.slice(0, -extname(name).length).toLowerCase()) + 1 || 9
  const covers = new Map<string, Item>()
  for (const { item, hidden } of rows) if (hidden && item.kind === 'image' && coverName.test(item.name.slice(0, -extname(item.name).length))) {
    const held = covers.get(item.folder)
    if (!held || rank(item.name) < rank(held.name)) covers.set(item.folder, item)
  }
  return covers
}
// Holodeck's private intake stores each staged asset as
// <sha256>/model.<ext> beside one source-<sha256>.json receipt. Show the
// asset's original file name from that receipt instead of a hash folder.
const intakeFolder = /^[0-9a-f]{64}$/
const intakeModel = /^model\.(?:glb|gltf|obj|stl|fbx)$/i
const intakeReceipt = /^source-[0-9a-f]{64}\.json$/
const MAX_INTAKE_RECEIPT = 64 * 1024
export function intakeDisplayName(receipt: unknown, modelFile: string) {
  const path = (receipt as { provenance?: { path?: unknown } } | null)?.provenance?.path
  if (typeof path !== 'string' || path.length > 1024) return undefined
  const name = path.split(/[\\/]/).pop() ?? ''
  if (!name || name.length > 200 || deniedName(name) || extname(name).toLowerCase() !== extname(modelFile).toLowerCase()) return undefined
  return name
}
// A filesystem failure on a sidecar reads as denied; anything else (indexing,
// access) keeps its own meaning.
function fileDenied(error: unknown): never {
  if (error && typeof error === 'object' && typeof (error as { code?: unknown }).code === 'string') forbidden()
  throw error
}
function boundedInteger(value: number, min: number, max: number) {
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new Error('Invalid media catalog bounds')
  return value
}
export { matureLibrary } from './maturity.ts'
/** A library of books, wherever its tile stands: a mature one is under Mature. */
const audiobookLibrary = (root: RootConfig) => root.kinds.every(kind => kind === 'audio') && libraryCategory({ ...root, mature: false }) === 'audiobooks'
/** A book's own words as the tags of its files, for anything that lists files. */
const bookTags = (book: BookMetadata): MusicMetadata => ({ title: book.parts > 1 ? book.title + ' · Part ' + (book.part + 1) : book.title, ...(book.author ? { artist: book.author } : {}), album: book.title })
/** One book as it is played: its files in order and its chapters. `ref` is Audiobookshelf's own ID and stays on the server. */
export type CatalogBook = { libraryId: string; item: Item; book: BookMetadata; parts: { id: string; start?: number; length?: number }[]; chapters: BookChapter[]; ref?: string }
const bookLists = new WeakMap<Catalog, Map<string, CatalogBook>>()
/** Every file of every book, to the book it belongs to. */
function booksIn(root: Root, catalog: Catalog) {
  const known = bookLists.get(catalog)
  if (known) return known
  const shelves = new Map<string, Indexed[]>(), byFile = new Map<string, CatalogBook>()
  for (const row of catalog.byId.values()) if (row.spine && row.item.book) { const list = shelves.get(row.spine.key); if (list) list.push(row); else shelves.set(row.spine.key, [row]) }
  for (const rows of shelves.values()) {
    rows.sort((a, b) => a.item.book!.part - b.item.book!.part)
    const first = rows[0]!, book: CatalogBook = { libraryId: root.id, item: first.item, book: first.item.book!, ref: first.spine!.ref,
      parts: rows.map(({ item, spine }) => ({ id: item.id, start: spine!.start, length: spine!.length })), chapters: chaptersOf(first.spine!.chapters, rows.map(row => row.item.name)) }
    for (const row of rows) byFile.set(row.item.id, book)
  }
  bookLists.set(catalog, byFile)
  return byFile
}
function publicRoot(root: Root): Library {
  const layout = root.arr ? ({ radarr: 'films', sonarr: 'series', kapowarr: 'files', audiobookshelf: 'files' } as const)[root.arr.service] : 'files' as const
  return { id: root.id, label: root.label, kinds: [...root.kinds], layout, posters: !!root.arr,
    category: libraryCategory({ id: root.id, label: root.label, kinds: root.kinds, layout, mature: root.mature, category: root.category }),
    ...(matureLibrary(root) ? { mature: true as const } : {}), ...(root.adminOnly === true ? { adminOnly: true as const } : {}) }
}
// How long Kind Robots' answer on mature content is reused for one account.
const MATURE_TTL = 10_000
const MATURE_RETRY = 5_000

export class PrivateMediaCatalog {
  #identity: IdentityAdapter
  #adultOwnerUserId?: number
  #key: Buffer
  #roots: Root[]
  #maxEntries: number
  #maxDepth: number
  #cache: MediaSnapshotCache<Catalog>
  #fetch: typeof fetch = fetch
  // Arr listings are API calls, not disk walks: index them in their own
  // cache so a long Sonarr refresh never blocks browsing another library.
  #arrCache?: MediaSnapshotCache<Catalog>
  #posters = new Map<string, { data: Buffer; mime: string }>()
  // Library mode (indexDir configured): persistent, stale-while-refreshing
  // indexes. Disk walks and Arr listings queue separately.
  #indexDir?: string
  #walkIndex?: MediaLibraryIndex<Catalog>
  #arrIndex?: MediaLibraryIndex<Catalog>
  #walkTtl = 86_400_000
  #arrTtl = 60_000
  // A small walked library (a 3D asset folder, a custom folder) is cheap to
  // walk again, so files delivered into it show within a minute instead of
  // at the next daily refresh. A browse waits briefly for that walk.
  #liveWalkEntries = 2_000
  // Titles and artwork for walked video libraries (jellyfin.ts); optional.
  #jellyfin?: JellyfinIndex
  #yacreader?: YacLink
  #matched = new WeakMap<Catalog, { stamp: number; items: Map<string, JellyfinEntry>; revision: string; poster: boolean }>()
  #categoryPictures?: HostPictures<CategoryId>
  #namPictures?: HostPictures<NamPicture>
  #comics = new ComicReader({})
  #shelf?: AudiobookshelfLink
  #pages = new Map<string, { library: string; item: string; n: number | 'cover' }>()
  // Covers taken out of music files, a few at a time: a picture is read in several pieces.
  #trackPictures = new Map<string, { data: Buffer; mime: string } | null>()
  // Document verdicts by file identity, so a refresh re-reads only new or
  // changed documents (failures included) in either catalog mode.
  #documents = new Map<string, DocumentInfo | null>()

  private constructor(identity: IdentityAdapter, key: Buffer, roots: Root[], maxEntries: number, maxDepth: number,
    cache: MediaSnapshotCache<Catalog>) {
    this.#identity = identity
    this.#key = Buffer.from(key)
    this.#roots = roots
    this.#maxEntries = maxEntries
    this.#maxDepth = maxDepth
    this.#cache = cache
  }

  static async create(options: {
    identity: IdentityAdapter
    // Stable, server-owned ID key supplied by the trusted deployment config.
    // Do not generate a new key on each process restart.
    idKey: Buffer
    roots: RootConfig[]
    /** The one operator-designated adult catalog owner; missing means adult access is off. */
    adultOwnerUserId?: number
    maxEntries?: number
    maxDepth?: number
    snapshotMs?: number
    maxCachedEntries?: number
    /** Existing private directory outside every root; enables library mode. */
    indexDir?: string
    /** How long a walked (non-Arr) index stays fresh in library mode. */
    walkSnapshotMs?: number
    /** Walked libraries up to this many entries re-walk after a minute instead (0 turns that off). */
    liveWalkEntries?: number
    /** Optional Jellyfin server, for titles and artwork only. */
    jellyfin?: JellyfinSource
    /** Optional Audiobookshelf server: lists the audiobook libraries and keeps each listener's place. */
    audiobookshelf?: AudiobookshelfLink
    /** Optional YACReaderLibrary server, for one person's place in their comics (comic-places.ts). */
    yacreader?: YacLink
    /** Opens CBR comics (comics.ts); needs indexDir for the unpacked pages. */
    comicArchiver?: ComicArchiver
    now?: () => number
    fetch?: typeof fetch
  }) {
    if ((options.adultOwnerUserId !== undefined && !validUser(options.adultOwnerUserId)) ||
      !Buffer.isBuffer(options.idKey) || options.idKey.length < 32 ||
      !Array.isArray(options.roots) || options.roots.length > 32) throw new Error('Invalid private media configuration')
    const roots: Root[] = []
    for (const value of options.roots) {
      if (!value || !safeId(value.id) || roots.some(r => r.id === value.id) ||
          typeof value.label !== 'string' || !value.label.trim() || value.label.length > 80 ||
          typeof value.root !== 'string' || !isAbsolute(value.root) ||
          typeof value.enabled !== 'boolean' ||
          !['reviewed-general', 'restricted'].includes(value.classification) ||
          (value.mature !== undefined && typeof value.mature !== 'boolean') ||
          (value.adminOnly !== undefined && typeof value.adminOnly !== 'boolean') ||
          (value.category !== undefined && !isCategory(value.category)) ||
          !Array.isArray(value.allowedUserIds) || !value.allowedUserIds.every(validUser) ||
          !Array.isArray(value.kinds) || !value.kinds.length || !value.kinds.every(k => kinds.has(k)))
        throw new Error('Invalid private media library')
      // Even disabled nested roots are boundaries. Explicitly provision their
      // canonical directories, or omit the entire ancestor until available.
      const canonical = await realpath(value.root)
      const info = await lstat(value.root)
      if (!info.isDirectory() || info.isSymbolicLink() || relative(value.root, canonical) !== '' ||
          roots.some(r => relative(r.canonical, canonical) === '')) throw new Error('Invalid or duplicate media root')
      let arrBase: string | undefined
      if (value.arr !== undefined) {
        const arr = value.arr
        if (!arr || !['radarr', 'sonarr', 'kapowarr'].includes(arr.service) || typeof arr.key !== 'string' ||
            !/^[A-Za-z0-9]{16,64}$/.test(arr.key) || typeof arr.base !== 'string' || !isAbsolute(arr.base) ||
            !value.kinds.every(kind => kind === (arr.service === 'kapowarr' ? 'document' : 'video'))) throw new Error('Invalid media library source')
        arrUrl(arr.url)
        arrBase = await realpath(arr.base)
        if (relative(arr.base, arrBase) !== '' || !contains(arrBase, canonical)) throw new Error('Invalid media library source')
      }
      roots.push({ ...value, canonical, arrBase, allowedUserIds: [...value.allowedUserIds], kinds: [...new Set(value.kinds)] })
    }
    const shelf = options.audiobookshelf
    if (shelf) {
      if (!Array.isArray(shelf.listeners) || !shelf.listeners.length || !shelf.listeners.every(row => validUser(row?.userId) && validShelfKey(row.key)) ||
          new Set(shelf.listeners.map(row => row.userId)).size !== shelf.listeners.length) throw new Error('Invalid media library source')
      const url = shelfUrl(shelf.url)
      for (const root of roots) if (!root.arr && audiobookLibrary(root)) {
        root.arr = { service: 'audiobookshelf', url, key: shelf.listeners[0]!.key, base: root.root }
        root.arrBase = root.canonical
      }
    }
    const maxEntries = boundedInteger(options.maxEntries ?? 100_000, 1, 250_000)
    const catalog = new PrivateMediaCatalog(options.identity, options.idKey, roots, maxEntries,
      boundedInteger(options.maxDepth ?? 24, 1, 48), new MediaSnapshotCache<Catalog>({
        ttlMs: boundedInteger(options.snapshotMs ?? 60_000, 1_000, 21_600_000),
        maxEntries: boundedInteger(options.maxCachedEntries ?? Math.max(250_000, maxEntries + 1), maxEntries + 1, 500_000),
        now: options.now ?? Date.now,
      }))
    catalog.#adultOwnerUserId = options.adultOwnerUserId
    if (options.fetch) catalog.#fetch = options.fetch
    catalog.#shelf = shelf
    catalog.#now = options.now ?? Date.now
    if (options.yacreader) {
      if (!validUser(options.yacreader.userId)) throw new Error('Invalid media library source')
      catalog.#yacreader = { url: arrUrl(options.yacreader.url), userId: options.yacreader.userId }
    }
    if (options.jellyfin) {
      if (!validJellyfinKey(options.jellyfin.key) || typeof options.jellyfin.url !== 'string') throw new Error('Invalid media library source')
      catalog.#jellyfin = new JellyfinIndex({ url: jellyfinUrl(options.jellyfin.url), key: options.jellyfin.key }, catalog.#fetch, catalog.#now)
    }
    catalog.#listingTtl = Math.max(1_000, boundedInteger(options.snapshotMs ?? 60_000, 1_000, 21_600_000) - 1_000)
    catalog.#arrCache = new MediaSnapshotCache<Catalog>({ ttlMs: boundedInteger(options.snapshotMs ?? 60_000, 1_000, 21_600_000),
      maxEntries: 500_000, now: options.now ?? Date.now })
    if (options.indexDir !== undefined) {
      if (typeof options.indexDir !== 'string' || !isAbsolute(options.indexDir)) throw new Error('Invalid private media configuration')
      const indexDir = await realpath(options.indexDir)
      if (!(await stat(indexDir)).isDirectory() || roots.some(root => contains(root.canonical, indexDir) || contains(indexDir, root.canonical)))
        throw new Error('Invalid private media configuration')
      catalog.#indexDir = indexDir
      catalog.#arrTtl = boundedInteger(options.snapshotMs ?? 60_000, 1_000, 21_600_000)
      catalog.#walkTtl = boundedInteger(options.walkSnapshotMs ?? 86_400_000, 1_000, 604_800_000)
      catalog.#liveWalkEntries = boundedInteger(options.liveWalkEntries ?? 2_000, 0, 20_000)
      const hooks = { now: catalog.#now, waitMs: 12_000, retryMs: 30_000,
        load: (id: string) => catalog.#loadIndex(id), save: (id: string, entry: { value: Catalog; builtAt: number }) => catalog.#saveIndex(id, entry) }
      catalog.#walkIndex = new MediaLibraryIndex<Catalog>(hooks)
      catalog.#comics = new ComicReader({ directory: indexDir, archiver: options.comicArchiver })
      catalog.#arrIndex = new MediaLibraryIndex<Catalog>(hooks)
    }
    return catalog
  }

  /** Server-only: where listeners' places are kept, when Audiobookshelf is connected. */
  get audiobookshelf() { return this.#shelf && { ...this.#shelf, fetch: this.#fetch } }
  /** Server-only: whose reading is kept in YACReader, and where that is. */
  get yacreader() { return this.#yacreader && { ...this.#yacreader, fetch: this.#fetch } }
  /** Server-only, already validated outside all library roots. */
  get photoCacheDirectory() { return this.#indexDir }

  /** Build enabled indexes in the background so the first browse is fast. */
  async prewarm(only?: string) {
    const ready = this.#roots.filter(root => root.enabled && root.classification === 'reviewed-general' && (only === undefined || root.id === only))
    const run = async (roots: Root[]) => {
      for (const root of roots) try { await this.#scan(root, true) } catch { /* reported on the next authorized browse */ }
    }
    // Arr listings and disk walks do not wait on each other.
    await Promise.all([this.#jellyfin?.settle(), run(ready.filter(root => root.arr)), run(ready.filter(root => !root.arr))])
  }

  #invalidate(root: Root) {
    if (root.arr?.service === 'kapowarr') this.#kapowarr.get(this.#listingKey(root))?.forget()
    if (root.arr?.service === 'audiobookshelf') this.#shelves.get(this.#listingKey(root))?.forget()
    if (this.#indexDir) (root.arr ? this.#arrIndex! : this.#walkIndex!).invalidate(root.id)
    else (root.arr ? this.#arrCache! : this.#cache).invalidate(root.id)
  }

  // A saved index is only trusted for the exact library shape it was built
  // for: adding a nested library (a new separately granted genre) or changing
  // kinds must never leave its files listed in the parent from an old file.
  #shape(root: Root) {
    const nested = this.#roots.filter(other => other !== root && contains(root.canonical, other.canonical)).map(other => other.canonical).sort()
    return createHmac('sha256', this.#key).update(JSON.stringify(['library-index-v1', root.id, root.canonical, [...root.kinds].sort(),
      root.arr?.service ?? null, root.arrBase ?? null, nested, this.#maxDepth])).digest('hex')
  }

  async #loadIndex(id: string): Promise<{ value: Catalog; builtAt: number } | undefined> {
    const root = this.#roots.find(row => row.id === id)
    if (!root || !this.#indexDir) return undefined
    const file = join(this.#indexDir, id + '.index')
    const info = await stat(file)
    if (!info.isFile() || info.size < 66 || info.size > 384 * 1024 ** 2) return undefined
    const raw = await readFile(file)
    // First line: HMAC of the rest under the ID key, so only this deployment's own index loads.
    const claimed = Buffer.from(raw.subarray(0, 64).toString('latin1'), 'hex')
    const actual = createHmac('sha256', this.#key).update(raw.subarray(65)).digest()
    if (raw[64] !== 10 || claimed.length !== actual.length || !timingSafeEqual(claimed, actual)) return undefined
    const data = JSON.parse(raw.subarray(65).toString('utf8'))
    if (data.shape !== this.#shape(root) || !Array.isArray(data.rows) || !Array.isArray(data.folders) ||
        typeof data.builtAt !== 'number' || data.rows.length + data.folders.length > this.#maxEntries + 1) return undefined
    const rows = data.rows as Indexed[]
    return { builtAt: data.builtAt, value: { items: rows.filter(row => !row.hidden).map(row => row.item), byId: new Map(rows.map(row => [row.item.id, row])),
      folders: data.folders, folderPaths: new Map(data.folderPaths), covers: new Map(data.covers),
      revision: data.revision, visited: data.visited, skipped: data.skipped, ...(data.walked === true ? { walked: true as const } : {}) } }
  }

  async #saveIndex(id: string, entry: { value: Catalog; builtAt: number }) {
    const root = this.#roots.find(row => row.id === id)
    if (!root || !this.#indexDir) return
    const value = entry.value
    const body = Buffer.from(JSON.stringify({ shape: this.#shape(root), builtAt: entry.builtAt, revision: value.revision,
      visited: value.visited, skipped: value.skipped, walked: value.walked, folders: value.folders, folderPaths: [...value.folderPaths],
      covers: [...value.covers], rows: [...value.byId.values()] }))
    const mac = createHmac('sha256', this.#key).update(body).digest('hex')
    const file = join(this.#indexDir, id + '.index'), temp = file + '.tmp-' + process.pid
    try {
      await writeFile(temp, Buffer.concat([Buffer.from(mac + '\n', 'latin1'), body]), { flag: 'w', mode: 0o600 })
      await rename(temp, file)
    } catch (error) { await unlink(temp).catch(() => {}); throw error }
  }

  // One Radarr/Sonarr listing serves every library mapped onto it (Movies and
  // its separately granted genre libraries), refreshed with the snapshot TTL.
  #listings = new Map<string, { until: number; files: ReturnType<typeof listArr> }>()
  #listingTtl = 60_000
  #now: () => number = Date.now
  #kapowarr = new Map<string, KapowarrListing>()
  #shelves = new Map<string, AudiobookshelfListing>()
  #listingKey(root: Root) {
    const source = this.#source(root)
    return source.service + ' ' + arrUrl(source.url) + ' ' + (source.service === 'kapowarr' || source.service === 'audiobookshelf' ? root.arrBase : source.folder)
  }
  #ownListing(root: Root, source: ArrSource) {
    const key = this.#listingKey(root)
    if (source.service === 'audiobookshelf') {
      let shelf = this.#shelves.get(key)
      if (!shelf) this.#shelves.set(key, shelf = new AudiobookshelfListing())
      return shelf.list(source, this.#fetch, segments => this.#there(root, segments))
    }
    let listing = this.#kapowarr.get(key)
    if (!listing) this.#kapowarr.set(key, listing = new KapowarrListing(this.#now))
    return listing.list(source, this.#fetch, segments => this.#there(root, segments))
  }
  #there(root: Root, segments: string[]) { return lstat(join(root.arrBase!, ...segments)).then(info => info.isFile(), () => false) }
  #listing(root: Root) {
    const source = this.#source(root), key = this.#listingKey(root)
    const cached = this.#listings.get(key)
    if (cached && cached.until > this.#now()) return cached.files
    const files = source.service === 'kapowarr' || source.service === 'audiobookshelf' ? this.#ownListing(root, source) : listArr(source, this.#fetch)
    this.#listings.set(key, { until: this.#now() + this.#listingTtl, files })
    files.catch(() => { if (this.#listings.get(key)?.files === files) this.#listings.delete(key) })
    return files
  }

  #source(root: Root): ArrSource {
    return { service: root.arr!.service, url: root.arr!.url, key: root.arr!.key, folder: basename(root.arrBase!) }
  }

  async #arrCatalog(root: Root): Promise<Catalog> {
    const listed = await this.#listing(root)
    const folders = new Map<string, Folder>(), folderPaths = new Map<string, string>(), covers = new Map<string, number | string>()
    let skipped = 0
    const folderFor = (path: string): string => {
      const id = this.#id(root, 'folder', path)
      if (!folders.has(id)) {
        const at = path.lastIndexOf('/')
        const parentId = path === '' ? null : folderFor(at < 0 ? '' : path.slice(0, at))
        folders.set(id, { id, name: path ? path.slice(at + 1) : root.label, parentId })
        folderPaths.set(id, path)
      }
      return id
    }
    folderFor('')
    const items: Indexed[] = []
    for (const file of listed) {
      const target = join(root.arrBase!, ...file.segments)
      if (!contains(root.canonical, target) || this.#nestedBoundary(root, target)) continue
      const rel = relative(root.canonical, target).split(sep).join('/')
      const parts = rel.split('/')
      if (!rel || parts.some(part => !part || deniedName(part)) || parts.length > this.#maxDepth + 1) { skipped++; continue }
      const kind = formats[extname(rel).toLowerCase()]
      if (!kind || !root.kinds.includes(kind) || file.size > bytesLimit[kind]) { skipped++; continue }
      const directory = parts.slice(0, -1).join('/')
      const folder = folderFor(directory)
      // A film's own folder and a series folder show that title's poster.
      if (directory && file.coverId !== undefined) covers.set(folder, file.coverId)
      if (file.seriesSegments) {
        const series = join(root.arrBase!, ...file.seriesSegments)
        if (contains(root.canonical, series)) {
          const seriesPath = relative(root.canonical, series).split(sep).join('/')
          if (seriesPath) {
            const shelf = folderFor(seriesPath)
            if (file.coverId !== undefined) covers.set(shelf, file.coverId)
            if (file.seriesName) folders.get(shelf)!.name = file.seriesName
          }
        }
      }
      items.push({ item: { id: this.#id(root, 'item', rel), kind, name: parts[parts.length - 1]!, folder, bytes: file.size,
        ...(file.comic ? { comic: file.comic, document: { format: documentFormats[extname(rel).toLowerCase()]! } } : file.book ? { book: file.book, metadata: bookTags(file.book) } : { video: file.video }) },
        relativePath: rel, directory, dev: -1, ino: -1, mtimeMs: -1, cover: file.coverId, ...(file.spine ? { spine: file.spine } : {}) })
      if (items.length + folders.size > this.#maxEntries) throw new Error('Media catalog exceeds indexing limit')
    }
    // A book with a file missing from the list, or of a kind that does not play here, would skip part of its story.
    const heard = new Map<string, number>()
    for (const row of items) if (row.spine) heard.set(row.spine.key, (heard.get(row.spine.key) ?? 0) + 1)
    const whole = items.filter(row => !row.spine || heard.get(row.spine.key) === row.item.book!.parts)
    skipped += items.length - whole.length
    items.splice(0, items.length, ...whole)
    items.sort((a, b) => a.relativePath < b.relativePath ? -1 : a.relativePath > b.relativePath ? 1 : 0)
    for (const [id] of covers) { const folder = folders.get(id); if (folder) folder.poster = true }
    const sortedFolders = [...folders.values()].sort((a, b) => a.id.localeCompare(b.id))
    const digest = createHmac('sha256', this.#key).update(JSON.stringify([root.id, 'arr', sortedFolders]))
    for (const row of items) digest.update(JSON.stringify([row.item, row.cover, ...(row.spine ? [row.spine] : [])]))
    return { items: items.map(row => row.item), byId: new Map(items.map(row => [row.item.id, row])), covers,
      folders: sortedFolders, folderPaths, revision: digest.digest('hex'), visited: items.length + folders.size, skipped }
  }

  // Comics and audiobooks are still there when Kapowarr or Audiobookshelf is not:
  // the folder it keeps is walked instead, unless an earlier listing can be shown.
  async #keptCatalog(root: Root): Promise<Catalog> {
    try { return await this.#arrCatalog(root) } catch (error) {
      const held = this.#arrIndex?.peek(root.id)
      if (held && !held.walked) throw error
      return { ...await this.#walkCatalog(root), walked: true }
    }
  }
  #listed(root: Root) { return root.arr!.service === 'kapowarr' || root.arr!.service === 'audiobookshelf' ? this.#keptCatalog(root) : this.#arrCatalog(root) }

  /** What Jellyfin knows about the videos of a walked library, matched to the files that are there. */
  #known(root: Root, catalog: Catalog) {
    if (!this.#jellyfin || root.arr || !root.kinds.includes('video')) return undefined
    const listing = this.#jellyfin.get()
    if (!listing) return undefined
    let held = this.#matched.get(catalog)
    if (held?.stamp !== listing.stamp) {
      const videos = [...catalog.byId.values()].filter(row => row.item.kind === 'video' && !row.hidden)
      const items = matchJellyfin(basename(root.canonical), videos.map(row => ({ id: row.item.id, path: row.relativePath })), listing.entries)
      const tall = [...items.values()].filter(entry => entry.picture && entry.aspect !== undefined)
      held = { stamp: listing.stamp, items, poster: tall.filter(entry => entry.aspect! < .9).length > tall.length * .6,
        // A list laid out before Jellyfin answered is not the list after it.
        revision: createHmac('sha256', this.#key).update(JSON.stringify([catalog.revision, listing.stamp, [...items].map(([id, entry]) => [id, entry.title, entry.picture])])).digest('hex') }
      this.#matched.set(catalog, held)
      galleries.delete(catalog)
    }
    return held.items.size ? held : undefined
  }

  /** Artwork for a film, episode or folder, proxied from Radarr, Sonarr, Kapowarr or Jellyfin. */
  async poster(bearer: string, libraryId: string, id: string) {
    const root = await this.#root(bearer, libraryId)
    if (!opaqueId(id)) forbidden()
    const catalog = await this.#scan(root)
    if (!root.arr) return this.#jellyfinPoster(bearer, root, catalog, id)
    const cover = catalog.byId.get(id)?.cover ?? catalog.covers.get(id)
    if (cover === undefined) forbidden()
    const key = root.id + ':' + cover
    let image = this.#posters.get(key)
    if (!image) {
      image = await arrPoster(this.#source(root), cover, this.#fetch)
      if (!image) forbidden()
      if (this.#posters.size >= 600) this.#posters.delete(this.#posters.keys().next().value!)
      this.#posters.set(key, image)
    }
    await this.#root(bearer, libraryId)
    return image
  }

  async #jellyfinPoster(bearer: string, root: Root, catalog: Catalog, id: string) {
    const entry = this.#known(root, catalog)?.items.get(id)
    if (!entry?.picture || !this.#jellyfin) forbidden()
    const key = 'jellyfin:' + entry.id
    let image = this.#posters.get(key)
    if (!image) {
      image = await jellyfinPicture(this.#jellyfin.source, entry.id, this.#fetch)
      if (!image) forbidden()
      if (this.#posters.size >= 600) this.#posters.delete(this.#posters.keys().next().value!)
      this.#posters.set(key, image)
    }
    // Access, or the mature switch, may have changed while it was on its way.
    await this.#root(bearer, root.id)
    return image
  }

  #id(root: Root, type: 'item' | 'folder' | 'subtitle' | 'page' | 'volume', relativePath: string) {
    return createHmac('sha256', this.#key)
      .update(JSON.stringify([root.id, type, relativePath])).digest('hex')
  }

  async #principal(bearer: string) {
    const actor = await this.#identity.identify(bearer)
    if (!actor || !validUser(actor.id)) forbidden()
    return actor
  }

  #matureAnswers = new Map<string, { result: Promise<boolean>; until: number }>()
  async #showsMature(bearer: string, actorId: number) {
    // Check identity before using this private session-scoped cache. Multiple
    // range reads can share an in-flight lookup; a different JWT cannot.
    const key = actorId + ':' + createHash('sha256').update(bearer).digest('hex')
    const known = this.#matureAnswers.get(key)
    if (known && known.until > this.#now()) return known.result
    if (this.#matureAnswers.size >= 256) this.#matureAnswers.clear()
    const result = (async () => {
      try { return await this.#identity.showsMature?.(bearer) === true }
      catch { return false }
    })()
    const entry = { result, until: this.#now() + MATURE_TTL }
    this.#matureAnswers.set(key, entry)
    void result.then(allowed => { if (!allowed) entry.until = this.#now() + MATURE_RETRY })
    return result
  }

  #granted(root: Root, actor: { id: number; admin?: boolean }) {
    return root.enabled && root.classification === 'reviewed-general' &&
      root.allowedUserIds.includes(actor.id) && (root.adminOnly !== true || actor.admin === true)
  }

  async #allowed(bearer: string, root: Root, actor: { id: number; admin?: boolean }) {
    if (!this.#granted(root, actor)) return false
    if (!matureLibrary(root)) return true
    return actor.admin === true && this.#adultOwnerUserId === actor.id && await this.#showsMature(bearer, actor.id)
  }

  /** Room presentation may never make an adult shelf into a shared source.
   * This classification is distinct from an individual's media ACL and film rating. */
  allowsRoomPresentation(libraryId: string): boolean {
    const root = this.#roots.find(row => row.id === libraryId)
    return !!root && root.enabled && root.classification === 'reviewed-general' && !matureLibrary(root)
  }

  async libraryView(bearer: string): Promise<{ actorId: number; libraries: Library[] }> {
    const actor = await this.#principal(bearer)
    const allowed = await Promise.all(this.#roots.map(root => this.#allowed(bearer, root, actor)))
    return { actorId: actor.id, libraries: this.#roots.filter((_root, index) => allowed[index]).map(publicRoot) }
  }

  /** A category's own picture, for someone with a library in it: Mature's only while they may see it. */
  async categoryPicture(bearer: string, id: string) {
    const has = async () => isCategory(id) && (await this.libraries(bearer)).some(library => library.category === id)
    if (!isCategory(id) || !await has()) forbidden()
    this.#categoryPictures ??= new HostPictures(CATEGORY_PICTURES, this.#fetch, this.#now)
    const picture = await this.#categoryPictures.get(id)
    if (!picture || !await has()) forbidden()
    return picture
  }

  /** A painting for the theatre, for anyone signed in. */
  async namPicture(bearer: string, name: string) {
    await this.#principal(bearer)
    if (!isNamPicture(name)) forbidden()
    this.#namPictures ??= new HostPictures(NAM_PICTURES, this.#fetch, this.#now)
    return await this.#namPictures.get(name) ?? forbidden()
  }

  async libraries(bearer: string): Promise<Library[]> {
    return (await this.libraryView(bearer)).libraries
  }

  async #root(bearer: string, id: string, expectedActorId?: number) {
    const actor = await this.#principal(bearer)
    const root = this.#roots.find(r => r.id === id)
    if (!root || (expectedActorId !== undefined && actor.id !== expectedActorId) || !await this.#allowed(bearer, root, actor)) forbidden()
    return root
  }

  #nestedBoundary(root: Root, target: string) {
    return this.#roots.some(other => other !== root &&
      contains(root.canonical, other.canonical) && contains(other.canonical, target))
  }

  async #verifyPath(root: Root, path: string) {
    if (!contains(root.canonical, path) || this.#nestedBoundary(root, path)) forbidden()
    // Reject symlinks/junctions and root replacements, not just a trailing
    // file symlink. Operator must also enforce read-only mounts and ACLs.
    const canonical = await realpath(path)
    if (relative(path, canonical) !== '' || !contains(root.canonical, canonical)) forbidden()
    return canonical
  }

  async #scan(root: Root, wait = false): Promise<Catalog> {
    try { await this.#verifyPath(root, root.canonical) }
    catch { if (!this.#indexDir) this.#invalidate(root); forbidden() }
    if (this.#indexDir) return root.arr
      ? this.#arrIndex!.get(root.id, () => this.#listed(root), this.#arrTtl, wait)
      : this.#walkIndex!.get(root.id, () => this.#walkCatalog(root),
          held => held.visited <= this.#liveWalkEntries ? Math.min(this.#walkTtl, LIVE_WALK_TTL_MS) : this.#walkTtl, wait,
          held => held.visited <= this.#liveWalkEntries ? LIVE_WALK_WAIT_MS : 0)
    if (root.arr) return this.#arrCache!.get(root.id, () => this.#listed(root))
    return this.#cache.get(root.id, () => this.#walkCatalog(root))
  }

  async #walkCatalog(root: Root): Promise<Catalog> {
    {
      const folders = new Map<string, Folder>()
      const folderPaths = new Map<string, string>()
      const items: Indexed[] = []
      let visited = 0, skipped = 0
      const verified = async (target: string) => {
        try { await this.#verifyPath(root, target); return true }
        catch (error) {
          if (!(error instanceof MediaAccessError) && (error as NodeJS.ErrnoException)?.code !== 'ENOENT') throw error
          skipped++; return false
        }
      }
      // Over SMB every directory listing and stat is a network round trip, so
      // the walk keeps SCAN_IO of them in flight instead of one at a time.
      // Every check below still runs for every entry; only the order changes.
      let failed: unknown, active = 0
      const waiting: (() => void)[] = []
      const io = async <T>(task: () => Promise<T>): Promise<T> => {
        if (failed) throw failed
        if (active < SCAN_IO) active++
        else await new Promise<void>(resolve => waiting.push(resolve))
        try { if (failed) throw failed; return await task() }
        finally { const next = waiting.shift(); if (next) next(); else active-- }
      }
      const fail = (error: unknown) => { failed ??= error; throw error }
      const visit = async (directory: string, entry: Dirent, depth: number, folderId: string, intakeName: string | undefined, stems: ReadonlySet<string>) => {
        if (++visited > this.#maxEntries) fail(new Error('Media catalog exceeds indexing limit'))
        if (deniedName(entry.name) || entry.isSymbolicLink()) return
        const kind = formats[extname(entry.name).toLowerCase()]
        // A known ordinary file of an irrelevant type cannot contribute to
        // this library. Avoid an SMB stat; unknown dirent types remain checked.
        // A library without photos still keeps its album covers and film posters.
        const cover = kind === 'image' && !root.kinds.includes('image') && sidecarCover(entry.name, stems)
        if (entry.isFile() && (!kind || (!root.kinds.includes(kind) && !cover))) return
        const target = join(directory, entry.name)
        if (this.#nestedBoundary(root, target)) return
        // An entry the share cannot name back to itself (Samba 8.3 mangling of
        // a trailing space or reserved character, or a vanished file) is
        // skipped and counted, never followed; one bad name must not take
        // the whole library offline.
        let info
        try { info = await io(() => lstat(target)) } catch (error) { if (failed) throw failed; skipped++; return }
        if (info.isSymbolicLink()) return
        if (info.isDirectory()) {
          if (depth >= this.#maxDepth) fail(new Error('Media catalog exceeds nesting limit'))
          if (!await io(() => verified(target))) return
          await walk(target, depth + 1, folderId)
          return
        }
        if (!kind || (!root.kinds.includes(kind) && !cover) || !info.isFile() ||
            info.nlink !== 1 || info.size <= 0 || info.size > bytesLimit[kind]) return
        if (!await io(() => verified(target))) return
        const rel = relative(root.canonical, target).split(sep).join('/')
        const name = kind === 'model' && intakeName && intakeModel.test(entry.name) ? intakeName : entry.name
        items.push({ item: { id: this.#id(root, 'item', rel), kind, name,
          folder: folderId, bytes: info.size }, relativePath: rel, directory: relative(root.canonical, directory).split(sep).join('/'),
          dev: info.dev, ino: info.ino, mtimeMs: info.mtimeMs, ...(cover ? { hidden: true } : {}) })
      }
      const walk = async (directory: string, depth: number, parentId: string | null): Promise<void> => {
        const folderPath = relative(root.canonical, directory).split(sep).join('/')
        const folderId = this.#id(root, 'folder', folderPath)
        folders.set(folderId, { id: folderId, name: folderPath ? basename(directory) : root.label, parentId })
        folderPaths.set(folderId, folderPath)
        const entries = await io(async () => {
          await this.#verifyPath(root, directory)
          const rows: Dirent[] = []
          for await (const entry of await opendir(directory)) {
            rows.push(entry)
            if (visited + rows.length > this.#maxEntries) fail(new Error('Media catalog exceeds indexing limit'))
          }
          return rows
        })
        const stems = new Set(root.kinds.includes('image') ? [] : entries.filter(entry => root.kinds.includes(formats[extname(entry.name).toLowerCase()]!))
          .map(entry => entry.name.slice(0, -extname(entry.name).length).toLowerCase()))
        let intakeName: string | undefined
        const models = entries.filter(entry => entry.isFile() && intakeModel.test(entry.name))
        const receipts = entries.filter(entry => entry.isFile() && intakeReceipt.test(entry.name))
        if (folderPath && intakeFolder.test(basename(directory)) && models.length === 1 && receipts.length === 1) {
          try {
            const receipt = join(directory, receipts[0]!.name)
            intakeName = await io(async () => {
              const info = await lstat(receipt)
              if (!info.isFile() || info.nlink !== 1 || info.size > MAX_INTAKE_RECEIPT || !await verified(receipt)) return undefined
              return intakeDisplayName(JSON.parse(await readFile(receipt, 'utf8')), models[0]!.name)
            })
          } catch { if (failed) throw failed }
          const folder = folders.get(folderId)
          if (intakeName && folder) folder.name = intakeName.slice(0, -extname(intakeName).length) || intakeName
        }
        const results = await Promise.allSettled(entries.map(entry => visit(directory, entry, depth, folderId, intakeName, stems)))
        const rejected = results.find(result => result.status === 'rejected') as PromiseRejectedResult | undefined
        if (rejected) fail(failed ?? rejected.reason)
      }
      try { await walk(root.canonical, 0, null) }
      catch (error) { throw failed ?? error }
      // Deterministic ordering across restarts; no raw relative paths in output.
      items.sort((a, b) => a.relativePath < b.relativePath ? -1 : a.relativePath > b.relativePath ? 1 : 0)
      // Optional tag indexing has an independent I/O ceiling (reserved per
      // file, so concurrent readers never exceed it). Missing tags are not
      // errors and never turn a filename into claimed metadata.
      // In library mode an unchanged file keeps the tags read last time, and
      // the ceiling covers a whole large music library across refreshes.
      const previous = this.#walkIndex?.peek(root.id)
      const tagLimit = this.#indexDir ? this.#maxEntries : 16000
      let tagBudget = (this.#indexDir ? 512 : 64) * 1024 ** 2, tagFiles = 0, next = 0
      const tagged = items.filter(row => {
        if (row.item.kind !== 'audio' || !['.mp3', '.flac', '.ogg', '.opus', '.m4a', '.m4b'].includes(extname(row.relativePath).toLowerCase())) return false
        const before = previous?.byId.get(row.item.id)
        if (!before?.tagged || before.dev !== row.dev || before.ino !== row.ino || before.mtimeMs !== row.mtimeMs || before.item.bytes !== row.item.bytes) return true
        // Read before tags with a picture in them were understood: worth one more look.
        if (before.tagged !== 2 && !before.item.metadata && extname(row.relativePath).toLowerCase() === '.mp3') return true
        if (before.item.metadata) row.item.metadata = before.item.metadata
        row.tagged = before.tagged
        return false
      })
      const tagWorker = async () => {
        while (next < tagged.length && tagFiles < tagLimit && tagBudget >= 138) {
          const row = tagged[next++]!
          tagFiles++
          const reserve = Math.min(tagBudget, 4 * 1024 ** 2)
          tagBudget -= reserve
          let used = 0
          try {
            const extension = extname(row.relativePath).toLowerCase()
            const target = join(root.canonical, ...row.relativePath.split('/'))
            const same = (stat: Awaited<ReturnType<typeof lstat>>) => stat.isFile() && stat.nlink === 1 &&
              stat.dev === row.dev && stat.ino === row.ino && stat.size === row.item.bytes && stat.mtimeMs === row.mtimeMs
            await this.#verifyPath(root, target)
            if (!same(await lstat(target))) forbidden()
            const handle = await open(target, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
            try {
              if (!same(await handle.stat())) forbidden()
              const readTags = extension === '.flac' ? readFlacMetadata : extension === '.mp3' ? readMp3Metadata : extension === '.m4a' || extension === '.m4b' ? readM4aMetadata : readOggMetadata
              const result = await readTags(handle, row.item.bytes, reserve)
              used = result.used
              if (!same(await handle.stat())) forbidden()
              await this.#verifyPath(root, target)
              if (!same(await lstat(target))) forbidden()
              if (result.metadata) row.item.metadata = result.metadata
              row.tagged = 2
            } finally { await handle.close() }
          } finally { tagBudget += reserve - Math.min(reserve, used) }
        }
      }
      await Promise.all(Array.from({ length: TAG_IO }, tagWorker))
      // Documents are listed only once their own bytes prove the format and,
      // for ZIP containers, every member is a plain safe file. Unchanged files
      // keep last time's verdict in library mode. A file that fails is dropped
      // and counted as skipped, never listed by name alone.
      const verdictKey = (row: Indexed) => JSON.stringify([row.item.id, row.dev, row.ino, row.mtimeMs, row.item.bytes])
      const unchecked = items.filter(row => {
        if (row.item.kind !== 'document') return false
        const before = previous?.byId.get(row.item.id)
        const known = this.#documents.get(verdictKey(row))
        if (known !== undefined) { if (known) { row.item.document = known; row.checked = true } return false }
        if (!before?.checked || !before.item.document || before.dev !== row.dev || before.ino !== row.ino ||
            before.mtimeMs !== row.mtimeMs || before.item.bytes !== row.item.bytes) return true
        row.item.document = before.item.document
        row.checked = true
        return false
      })
      const remember = (row: Indexed, info: DocumentInfo | null) => {
        if (this.#documents.size >= 200_000) this.#documents.delete(this.#documents.keys().next().value!)
        this.#documents.set(verdictKey(row), info)
      }
      let nextDocument = 0
      const documentWorker = async () => {
        while (nextDocument < unchecked.length) {
          const row = unchecked[nextDocument++]!
          const target = join(root.canonical, ...row.relativePath.split('/'))
          const same = (stat: Awaited<ReturnType<typeof lstat>>) => stat.isFile() && stat.nlink === 1 &&
            stat.dev === row.dev && stat.ino === row.ino && stat.size === row.item.bytes && stat.mtimeMs === row.mtimeMs
          try {
            await this.#verifyPath(root, target)
            if (!same(await lstat(target))) continue
            const handle = await open(target, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
            try {
              if (!same(await handle.stat())) continue
              const info = await inspectDocument(handle, row.item.bytes, extname(row.relativePath))
              if (!same(await handle.stat())) continue
              await this.#verifyPath(root, target)
              if (!same(await lstat(target))) continue
              if (info) { row.item.document = info; row.checked = true }
              remember(row, info ?? null)
            } finally { await handle.close() }
          } catch (error) {
            if (!(error instanceof MediaAccessError) && typeof (error as NodeJS.ErrnoException)?.code !== 'string') throw error
          }
        }
      }
      await Promise.all(Array.from({ length: DOCUMENT_IO }, documentWorker))
      if (items.some(row => row.item.kind === 'document' && !row.checked)) {
        const kept = items.filter(row => row.item.kind !== 'document' || row.checked)
        skipped += items.length - kept.length
        items.splice(0, items.length, ...kept)
      }
      attachModelPictures(items)
      if (!root.kinds.includes('image')) attachSidecarCovers(items)
      if (audiobookLibrary(root)) groupBooks(items.filter(row => row.item.kind === 'audio'))
      const sortedFolders = [...folders.values()].sort((a, b) => a.id.localeCompare(b.id))
      // Opaque content-derived revision is deterministic for an unchanged tree.
      const digest = createHmac('sha256', this.#key).update(JSON.stringify([root.id, sortedFolders]))
      for (const row of items) digest.update(JSON.stringify([row.item, row.dev, row.ino, row.mtimeMs]))
      return { items: items.filter(row => !row.hidden).map(row => row.item), byId: new Map(items.map(row => [row.item.id, row])), covers: new Map(),
        folders: sortedFolders, folderPaths, revision: digest.digest('hex'), visited: visited + 1, skipped }
    }
  }

  #musicGroup(root: Root, item: Item, by: GroupBy) {
    if (item.kind !== 'audio') return undefined
    const value = item.metadata?.[by]
    if (!value) return undefined
    const artist = by === 'album' ? item.metadata?.artist ?? '' : ''
    const normalize = (text: string) => text.normalize('NFKC').trim().toLowerCase()
    const id = createHmac('sha256', this.#key).update(JSON.stringify([
      'music-group', root.id, by, normalize(value), normalize(artist),
    ])).digest('hex')
    return { id, name: artist ? value + ' · ' + artist : value, ...(artist ? { artist } : {}) }
  }

  async musicGroups(bearer: string, libraryId: string, by: GroupBy,
    offset = 0, limit = 50, revision?: string) {
    const root = await this.#root(bearer, libraryId)
    if (!root.kinds.includes('audio') || (by !== 'artist' && by !== 'album')) forbidden()
    boundedInteger(offset, 0, this.#maxEntries)
    boundedInteger(limit, 1, 100)
    if (revision !== undefined && !opaqueId(revision)) forbidden()
    const catalog = await this.#scan(root)
    if (revision !== undefined && revision !== catalog.revision) throw new MediaRevisionError()
    const groups = new Map<string, MusicGroup>()
    for (const item of catalog.items) {
      const group = this.#musicGroup(root, item, by)
      if (!group) continue
      const existing = groups.get(group.id)
      if (existing) existing.count++
      else groups.set(group.id, { ...group, count: 1, track: item.id })
    }
    const sorted = [...groups.values()].sort((a, b) =>
      a.name.localeCompare(b.name, 'en') || a.id.localeCompare(b.id))
    const letters: { label: string; at: number }[] = []
    if (offset === 0 && sorted.length >= LONG_LIST) sorted.forEach(({ name }, at) => { const label = letterOf(name); if (!letters.some(known => known.label === label)) letters.push({ label, at }) })
    await this.#root(bearer, libraryId)
    return { revision: catalog.revision, groups: sorted.slice(offset, offset + limit), ...(letters.length > 3 ? { letters } : {}),
      total: sorted.length, nextOffset: offset + limit < sorted.length ? offset + limit : null }
  }

  // Opaque references are not grants. Resolve only currently authorized
  // audio items, once per library, without reading media payloads.
  async authorizedPlaylistTracks(bearer: string, actorId: number, refs: readonly PlaylistTrack[],
    onItem?: (ref: PlaylistTrack, item: Item) => void) {
    if (refs.length > 400) forbidden()
    const actor = await this.#principal(bearer)
    if (actor.id !== actorId) forbidden()
    const byLibrary = new Map<string, Set<string>>()
    for (const ref of refs) {
      if (!safeId(ref.libraryId) || !opaqueId(ref.itemId)) forbidden()
      if (!byLibrary.has(ref.libraryId)) byLibrary.set(ref.libraryId, new Set())
      byLibrary.get(ref.libraryId)!.add(ref.itemId)
    }
    const allowed = new Set<string>()
    for (const [libraryId, ids] of byLibrary) {
      const root = this.#roots.find(row => row.id === libraryId)
      if (!root || !root.kinds.includes('audio') || !await this.#allowed(bearer, root, actor)) continue
      const catalog = await this.#scan(root)
      await this.#root(bearer, libraryId, actorId)
      for (const id of ids) {
        const item = catalog.byId.get(id)?.item
        if (item?.kind === 'audio') {
          allowed.add(libraryId + ':' + id)
          onItem?.({ libraryId, itemId: id }, item)
        }
      }
    }
    if ((await this.#principal(bearer)).id !== actorId) forbidden()
    return refs.filter(ref => allowed.has(ref.libraryId + ':' + ref.itemId))
  }

  /**
   * The videos this person may open, for matching with a watch service
   * (plex-sync.ts). Mature libraries are never offered, whatever the switch
   * says: what is watched there stays in Holodeck. A library that is still
   * being indexed or does not answer is left out for now.
   */
  async videoShelves(bearer: string): Promise<{ actorId: number; shelves: VideoShelf[] }> {
    const actor = await this.#principal(bearer)
    const shelves: VideoShelf[] = []
    // One after another: a second folder walk at the same time would be turned away.
    for (const root of this.#roots) {
      if (!root.kinds.includes('video') || matureLibrary(root) || !this.#granted(root, actor)) continue
      let catalog: Catalog
      try { catalog = await this.#scan(root) } catch { continue }
      let videos = videoLists.get(catalog)
      if (!videos) {
        videos = [...catalog.byId.values()].filter(row => row.item.kind === 'video' && !row.hidden).map(row => ({ id: row.item.id, path: row.relativePath, item: row.item }))
        videoLists.set(catalog, videos)
      }
      shelves.push({ id: root.id, folder: basename(root.canonical), posters: !!root.arr, videos, folderId: (path: string) => { const id = this.#id(root, 'folder', path); return catalog.folderPaths.has(id) ? id : undefined } })
    }
    // Access may have changed while a listing was on its way.
    const after = await this.#principal(bearer)
    if (after.id !== actor.id) forbidden()
    return { actorId: actor.id, shelves: shelves.filter(shelf => this.#roots.some(root => root.id === shelf.id && this.#granted(root, after))) }
  }

  /** Resolve only bookmarked media visible to this caller, once per indexed library. */
  async authorizedFavorites(bearer: string, actorId: number, refs: readonly FavoriteRef[], includeMature: boolean) {
    if (refs.length > FAVORITE_LIMIT) forbidden()
    const actor = await this.#principal(bearer)
    if (actor.id !== actorId) forbidden()
    const byLibrary = new Map<string, Set<string>>()
    for (const ref of refs) {
      if (!safeId(ref.libraryId) || !opaqueId(ref.itemId)) forbidden()
      if (!byLibrary.has(ref.libraryId)) byLibrary.set(ref.libraryId, new Set())
      byLibrary.get(ref.libraryId)!.add(ref.itemId)
    }
    const rows: { libraryId: string; item: Item }[] = []
    for (const [libraryId, ids] of byLibrary) {
      const root = this.#roots.find(row => row.id === libraryId)
      if (!root || (!includeMature && matureLibrary(root)) || !await this.#allowed(bearer, root, actor)) continue
      const catalog = await this.#scan(root)
      await this.#root(bearer, libraryId, actorId)
      for (const id of ids) {
        const entry = catalog.byId.get(id)
        if (entry && !entry.hidden) rows.push({ libraryId, item: entry.item })
      }
    }
    // Do not return items if the session or a shelf grant changed during another shelf's scan.
    const current = await this.#principal(bearer)
    if (current.id !== actorId) forbidden()
    const stillVisible = new Set<string>()
    for (const root of this.#roots) {
      if (byLibrary.has(root.id) && (includeMature || !matureLibrary(root)) && await this.#allowed(bearer, root, current))
        stillVisible.add(root.id)
    }
    return rows.filter(row => stillVisible.has(row.libraryId)).sort((a, b) =>
      a.item.kind.localeCompare(b.item.kind, 'en') || a.item.name.localeCompare(b.item.name, 'en') ||
      a.libraryId.localeCompare(b.libraryId, 'en') || a.item.id.localeCompare(b.item.id, 'en'))
  }

  /** One comic this person may open. */
  /**
   * The series a comic belongs to: Kapowarr's own volume, which stays the same
   * when its files are renamed, or else what the folder and file name say.
   */
  #volumes = new WeakMap<Indexed, string>()
  #volume(root: Root, row: Indexed) {
    const held = this.#volumes.get(row)
    if (held) return held
    const { comic, name } = row.item, read = comic ? undefined : readComicName(name)
    const says = comic ? (row.cover !== undefined ? ['kapowarr', row.cover] : [row.directory, comic.series])
      : [row.directory, read!.series.toLowerCase(), read!.issue === undefined ? '' : read!.volume ?? '']
    const id = this.#id(root, 'volume', JSON.stringify(says))
    this.#volumes.set(row, id)
    return id
  }
  async comic(bearer: string, libraryId: string, itemId: string): Promise<{ libraryId: string; volume: string; item: Item }> {
    const root = await this.#root(bearer, libraryId)
    if (!opaqueId(itemId)) forbidden()
    const row = (await this.#scan(root)).byId.get(itemId)
    await this.#root(bearer, libraryId)
    if (!row || row.hidden || !this.#comic(root, row)) forbidden()
    return { libraryId, volume: this.#volume(root, row), item: row.item }
  }
  /** Every comic this person may open. A library still being indexed is left out rather than waited for. */
  async comics(bearer: string, actorId: number, includeMature: boolean): Promise<{ libraryId: string; volume: string; item: Item }[]> {
    const actor = await this.#principal(bearer)
    if (actor.id !== actorId) forbidden()
    const found: { libraryId: string; volume: string; item: Item }[] = []
    for (const root of this.#roots) {
      if (!root.kinds.includes('document') || (!includeMature && matureLibrary(root)) || !await this.#allowed(bearer, root, actor)) continue
      const catalog = await this.#scan(root).catch(error => { if (error instanceof MediaAccessError) throw error; return undefined })
      if (!catalog) continue
      await this.#root(bearer, root.id, actorId)
      for (const row of catalog.byId.values()) if (!row.hidden && this.#comic(root, row)) found.push({ libraryId: root.id, volume: this.#volume(root, row), item: row.item })
    }
    return found
  }

  async browse(bearer: string, libraryId: string, options: {
    offset?: number; limit?: number; kind?: Kind; folderId?: string;
    recursive?: boolean; query?: string; revision?: string; groupBy?: GroupBy; groupId?: string
  } = {}) {
    const root = await this.#root(bearer, libraryId)
    const offset = boundedInteger(options.offset ?? 0, 0, this.#maxEntries)
    const limit = boundedInteger(options.limit ?? 50, 1, 100)
    if (options.kind !== undefined && !kinds.has(options.kind)) throw new Error('Invalid media kind')
    if (options.folderId !== undefined && !opaqueId(options.folderId)) forbidden()
    if (options.recursive !== undefined && (typeof options.recursive !== 'boolean' || !options.folderId)) forbidden()
    if (options.revision !== undefined && !opaqueId(options.revision)) forbidden()
    if (options.query !== undefined && (typeof options.query !== 'string' || options.query.length > 120 || /[\x00-\x1f\x7f]/.test(options.query))) forbidden()
    const catalog = await this.#scan(root)
    // Revocation may occur while a slow directory scan is in progress.
    await this.#root(bearer, libraryId)
    if (options.revision !== undefined && options.revision !== catalog.revision) throw new MediaRevisionError()
    if (options.groupBy !== undefined || options.groupId !== undefined) {
      if ((options.groupBy !== 'artist' && options.groupBy !== 'album') || !opaqueId(options.groupId) ||
          options.kind !== 'audio' || options.folderId !== undefined || options.revision === undefined ||
          !catalog.items.some(item => this.#musicGroup(root, item, options.groupBy!)?.id === options.groupId)) forbidden()
    }
    const folderPath = options.folderId === undefined ? undefined : catalog.folderPaths.get(options.folderId)
    if (options.folderId !== undefined && folderPath === undefined) forbidden()
    const query = options.query?.normalize('NFKC').toLowerCase().trim()
    const candidates = options.folderId !== undefined && !options.recursive
      ? folderLookup(catalog).items.get(options.folderId) ?? []
      : catalog.items
    const items = (!options.kind && !options.groupBy && !query && !options.recursive) ? candidates : candidates.filter(item => {
      if (options.kind && item.kind !== options.kind) return false
      if (options.groupBy && this.#musicGroup(root, item, options.groupBy)?.id !== options.groupId) return false
      if (query && ![item.name, item.metadata?.title, item.metadata?.artist, item.metadata?.album]
        .some(value => value?.normalize('NFKC').toLowerCase().includes(query))) return false
      if (folderPath === undefined) return true
      if (!options.recursive) return item.folder === options.folderId
      const directory = catalog.byId.get(item.id)!.directory
      return folderPath === '' || directory === folderPath || directory.startsWith(folderPath + '/')
    })
    return { library: publicRoot(root), revision: catalog.revision,
      items: items.slice(offset, offset + limit), total: items.length,
      nextOffset: offset + limit < items.length ? offset + limit : null }
  }

  #gallery(root: Root, catalog: Catalog, show: readonly GalleryShow[]) {
    const known = this.#known(root, catalog)?.items
    const key = [...show].sort().join()
    let held = galleries.get(catalog)
    if (!held) galleries.set(catalog, held = new Map())
    let gallery = held.get(key)
    if (!gallery) {
      const covers = root.kinds.includes('image') ? undefined : folderCovers(catalog.byId.values())
      const { layout, posters } = publicRoot(root)
      const items = known ? catalog.items.map(item => {
        const entry = known.get(item.id)
        if (!entry) return item
        const { title, year, runtimeMinutes, show, season, episode } = entry
        return { ...item, video: { ...item.video, ...Object.fromEntries(Object.entries({ title, year, runtimeMinutes, show, season, episode }).filter(([, value]) => value !== undefined)) } }
      }) : catalog.items
      gallery = new Gallery<Item>({ items, folders: catalog.folders, kinds: root.kinds, layout, posters,
        books: audiobookLibrary(root), poster: item => known?.get(item.id)?.picture === true || (item.kind === 'audio' && catalog.byId.get(item.id)?.cover !== undefined),
        // A book kept as discs has its cover in the folder above them.
        cover: folder => (covers?.get(folder) ?? (audiobookLibrary(root) ? covers?.get(folderLookup(catalog).parents.get(folder) ?? '') : undefined))?.id,
        comic: item => this.#comics.opens(item.document?.format) }, new Set<string>(show))
      if (held.size >= 8) held.delete(held.keys().next().value!)
      held.set(key, gallery)
    }
    return gallery
  }

  /** One stretch of a folder (or of a search) as picture tiles, with the length of the whole list. */
  async gallery(bearer: string, libraryId: string, options: {
    folderId?: string; query?: string; offset?: number; limit?: number; revision?: string; show?: readonly GalleryShow[]
    /** Only the folders, for choosing which of them to play. */
    pick?: 'folders'
  } = {}): Promise<{ library: Library; revision: string; folder: { id: string; name: string }; trail: { id: string; name: string }[]
    tiles: GalleryTile<Item>[]; total: number; shape?: 'poster'; letters?: { label: string; at: number }[] }> {
    const root = await this.#root(bearer, libraryId)
    const offset = boundedInteger(options.offset ?? 0, 0, this.#maxEntries)
    const limit = boundedInteger(options.limit ?? 60, 1, 200)
    const show = options.show ?? root.kinds
    if (!show.length || !show.every(kind => kind === 'comic' || kinds.has(kind))) throw new Error('Invalid media kind')
    if (options.folderId !== undefined && !opaqueId(options.folderId)) forbidden()
    if (options.revision !== undefined && !opaqueId(options.revision)) forbidden()
    const query = options.query?.trim()
    if (options.query !== undefined && (!query || query.length > 120 || /[\x00-\x1f\x7f]/.test(query))) forbidden()
    const catalog = await this.#scan(root)
    // Revocation may occur while a slow directory scan is in progress.
    await this.#root(bearer, libraryId)
    const known = this.#known(root, catalog), revision = known?.revision ?? catalog.revision
    if (options.revision !== undefined && options.revision !== revision) throw new MediaRevisionError()
    const gallery = this.#gallery(root, catalog, show)
    const folderId = options.folderId ?? gallery.root
    if (!folderId || !gallery.has(folderId)) forbidden()
    const list = query ? gallery.search(query) : options.pick ? gallery.folders(folderId) : gallery.list(folderId)
    const trail = gallery.trail(folderId)
    const shown = list.tiles.slice(offset, offset + limit)
    const tiles = options.pick ? shown.map(tile => tile.type === 'folder' && !tile.art ? { ...tile, art: this.#anyArt(root, catalog, tile.id) } : tile) : shown
    return { library: publicRoot(root), revision, folder: trail[trail.length - 1]!, trail,
      tiles, total: list.tiles.length, ...(known?.poster ? { shape: 'poster' as const } : {}),
      ...(offset === 0 && list.letters.length ? { letters: list.letters } : {}) }
  }

  /** The IDs of the same kind of item around one tile, in tile order: a slideshow's photos or an album's tracks. */
  async neighbours(bearer: string, libraryId: string, itemId: string, options: { folderId?: string; show?: readonly GalleryShow[]; limit?: number } = {}) {
    const root = await this.#root(bearer, libraryId)
    if (!opaqueId(itemId) || (options.folderId !== undefined && !opaqueId(options.folderId))) forbidden()
    const limit = boundedInteger(options.limit ?? 500, 1, 2_000)
    const show = options.show ?? root.kinds
    if (!show.length || !show.every(kind => kind === 'comic' || kinds.has(kind))) throw new Error('Invalid media kind')
    const catalog = await this.#scan(root)
    await this.#root(bearer, libraryId)
    const item = catalog.byId.get(itemId)?.item
    const gallery = this.#gallery(root, catalog, show)
    const folderId = options.folderId ?? item?.folder
    if (!item || !folderId || !gallery.has(folderId)) forbidden()
    const ids: string[] = []
    for (const tile of gallery.list(folderId).tiles) if (tile.type === 'item' && tile.item.kind === item.kind) ids.push(tile.item.id)
    const at = ids.indexOf(itemId)
    const from = Math.max(0, Math.min(at - Math.floor(limit / 2), ids.length - limit))
    const near = at < 0 ? [itemId] : ids.slice(from, from + limit)
    // An album goes into the music queue with its names, not as numbers, and one music video follows another with its own.
    return { ids: near, ...(item.kind === 'video' ? { names: near.map(id => catalog.byId.get(id)!.item.name) } : {}), ...(item.kind === 'audio' ? { tracks: near.map(id => { const { name, metadata } = catalog.byId.get(id)!.item; return { id, name, ...(metadata ? { metadata } : {}) } }) } : {}) }
  }

  /** What a library or folder shows as its picture on the front page. */
  async cover(bearer: string, libraryId: string, show?: readonly GalleryShow[]): Promise<{ art?: GalleryArt; count: number; folder?: string; inside: number }> {
    const root = await this.#root(bearer, libraryId)
    if (show && (!show.length || !show.every(kind => kind === 'comic' || kinds.has(kind)))) throw new Error('Invalid media kind')
    const catalog = await this.#scan(root)
    await this.#root(bearer, libraryId)
    const gallery = this.#gallery(root, catalog, show ?? root.kinds)
    const folder = gallery.root
    return { art: folder ? gallery.folderArt(folder) ?? this.#anyArt(root, catalog, folder) : undefined, count: gallery.total, folder, inside: folder ? gallery.inside(folder) : 0 }
  }
  /** A picture from inside a folder whose videos have none of their own. */
  #anyArt(root: Root, catalog: Catalog, folderId: string) { return root.kinds.includes('image') ? this.#gallery(root, catalog, ['image']).folderArt(folderId) : undefined }

  /** A private handoff for one exact, previously converted Unreal model. */
  async unrealStudioHandoff(bearer: string, libraryId: string, itemId: string) {
    if (libraryId !== UNREAL_STUDIO_LIBRARY || !opaqueId(itemId)) forbidden()
    const root = await this.#root(bearer, libraryId)
    if (!root.adminOnly || matureLibrary(root)) forbidden()
    const row = (await this.#scan(root)).byId.get(itemId)
    if (!row || row.item.kind !== 'model' || extname(row.relativePath).toLowerCase() !== '.glb' ||
        row.item.bytes > UNREAL_STUDIO_MAX_MODEL) forbidden()
    const path = join(root.canonical, '.library.json')
    const manifest = await (async () => {
      await this.#verifyPath(root, path)
      const max = 24 * 1024 ** 2
      const info = await lstat(path)
      if (!info.isFile() || info.nlink !== 1 || info.size < 2 || info.size > max) return undefined
      const file = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
      try {
        const current = await file.stat()
        if (!current.isFile() || current.nlink !== 1 || current.size !== info.size ||
            current.ino !== info.ino || current.dev !== info.dev) return undefined
        const buf = Buffer.alloc(current.size)
        for (let n = 0; n < buf.length;) {
          const { bytesRead } = await file.read(buf, n, buf.length - n, n)
          if (!bytesRead) return undefined
          n += bytesRead
        }
        await this.#verifyPath(root, path)
        return JSON.parse(buf.toString('utf8')) as unknown
      } finally { await file.close() }
    })().catch(() => undefined)
    const source = unrealStudioSource(manifest, row.relativePath, row.item.bytes)
    if (!source) forbidden()
    return this.#reading(bearer, root, row, undefined, async file => {
      const hash = createHash('sha256'), chunk = Buffer.alloc(256 * 1024)
      for (let n = 0; n < row.item.bytes;) {
        const result = await file.read(chunk, 0, Math.min(chunk.length, row.item.bytes - n), n)
        if (!result.bytesRead) forbidden()
        hash.update(chunk.subarray(0, result.bytesRead))
        n += result.bytesRead
      }
      if (hash.digest('hex') !== source.runtimeSha256) forbidden()
      return { sourceSha256: source.sourceSha256 }
    })
  }

  // Bounded single-range reads, not whole-file buffering. The same opened
  // descriptor supplies the signature and returned bytes. Trusted read-only
  // mounts/ACLs remain mandatory; JavaScript cannot guarantee race-free
  // containment against another process that can rewrite parent directories.
  async readRange(bearer: string, libraryId: string, itemId: string, range?: string, expectedActorId?: number):
      Promise<{ data: Buffer; mime: string; size: number; version: string; start: number; end: number; partial: boolean; comic?: true; depthPhoto?: boolean; depthMovie?: boolean }> {
    const root = await this.#root(bearer, libraryId, expectedActorId)
    if (!opaqueId(itemId)) forbidden()
    const page = this.#pages.get(itemId)
    if (page) return this.#readPage(bearer, root, page, range, expectedActorId)
    const row = (await this.#scan(root)).byId.get(itemId)
    if (!row) forbidden()
    return this.#reading(bearer, root, row, expectedActorId, async (handle, version) => {
      const signature = Buffer.alloc(Math.min(row.item.bytes, 64))
      const first = await handle.read(signature, 0, signature.length, 0)
      const mime = mediaMime(extname(row.relativePath).toLowerCase(), signature.subarray(0, first.bytesRead))
      if (!mime) forbidden()
      const selection = parseMediaRange(range, row.item.bytes)
      const data = Buffer.alloc(selection.end - selection.start + 1)
      let read = 0
      while (read < data.length) {
        const result = await handle.read(data, read, data.length - read, selection.start + read)
        if (!result.bytesRead) forbidden()
        read += result.bytesRead
      }
      return { data, mime, size: row.item.bytes, version: version(), ...selection,
        depthPhoto: row.item.kind === 'image' && !/(?:^|[. _-])(?:(?:full|half|3d)[ _-]?)?(?:sbs|ou|tab|hsbs|hou)(?:[. _-]|$)/i.test(row.item.name),
        depthMovie: root.classification === 'reviewed-general' && !matureLibrary(root) && row.item.kind === 'video' && !/(?:^|[. _-])(?:(?:full|half|3d)[ _-]?)?(?:sbs|ou|tab|hsbs|hou)(?:[. _-]|$)/i.test(row.item.name) }
    })
  }

  // One opened descriptor for a listed file, checked against its listing
  // before and after whatever is read from it.
  async #reading<T>(bearer: string, root: Root, row: Indexed, expectedActorId: number | undefined, read: (handle: FileHandle, version: () => string) => Promise<T>): Promise<T> {
    const target = join(root.canonical, ...row.relativePath.split('/'))
    const same = (stat: { dev: number; ino: number; size: number; mtimeMs: number; nlink: number; isFile(): boolean }) => {
      // Kapowarr notes a file's size once and never again, so an edited comic is still that comic.
      // Audiobookshelf writes tags into a book's files, which changes their size, until it looks at them again.
      if (row.ino === -1 && row.item.book && stat.size > 0 && stat.size <= bytesLimit.audio) row.item.bytes = stat.size
      if (row.ino === -1 && row.item.comic && stat.size > 0 && stat.size <= bytesLimit.document) row.item.bytes = stat.size
      if (!stat.isFile() || stat.nlink !== 1 || stat.size !== row.item.bytes) return false
      // Listed by Radarr/Sonarr: bind to the first verified on-disk identity.
      if (row.ino === -1) { row.dev = stat.dev; row.ino = stat.ino; row.mtimeMs = stat.mtimeMs; return true }
      return stat.dev === row.dev && stat.ino === row.ino && stat.mtimeMs === row.mtimeMs
    }
    try {
      await this.#verifyPath(root, target)
      if (!same(await lstat(target))) forbidden()
    } catch (error) {
      this.#invalidate(root)
      if (!row.item.comic && !row.item.book) forbidden()
      // Whoever may read this library is told what is wrong with the file its listing named.
      throw new ComicError((error as NodeJS.ErrnoException)?.code === 'ENOENT' ? 'missing' : await lstat(target).then(info => info.nlink > 1, () => false) ? 'linked' : 'changed')
    }
    const handle = await open(target, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
    try {
      if (!same(await handle.stat())) forbidden()
      await this.#verifyPath(root, target)
      if (!same(await lstat(target))) forbidden()
      const result = await read(handle, () => createHmac('sha256', this.#key).update(JSON.stringify([
        root.id, row.relativePath, row.dev, row.ino, row.item.bytes, row.mtimeMs,
      ])).digest('hex'))
      if (!same(await handle.stat())) forbidden()
      await this.#verifyPath(root, target)
      if (!same(await lstat(target))) forbidden()
      // A previously browsed ID is not a capability. Reauthorize before any
      // bytes or range metadata are released, including after the local read.
      await this.#root(bearer, root.id, expectedActorId)
      return result
    } catch (error) {
      if (error instanceof MediaAccessError && !(error instanceof ComicError)) this.#invalidate(root)
      throw error
    } finally { await handle.close() }
  }

  // A comic's pages have IDs of their own, so a page is opened, shown, shared
  // and renewed exactly like a photo. An ID means nothing by itself: every read
  // goes back to the comic, in the library it was listed from.
  #pageId(root: Root, item: string, n: number | 'cover') {
    const id = this.#id(root, 'page', item + ':' + n)
    this.#pages.delete(id)
    this.#pages.set(id, { library: root.id, item, n })
    while (this.#pages.size > 60_000) this.#pages.delete(this.#pages.keys().next().value!)
    return id
  }
  #comic(root: Root, row: Indexed | undefined) {
    const format = row?.item.document?.format
    return row && root.kinds.includes('document') && (format === 'cbz' || format === 'cbr') && this.#comics.opens(format) ? format : undefined
  }

  async #readPage(bearer: string, root: Root, page: { library: string; item: string; n: number | 'cover' }, range: string | undefined, expectedActorId: number | undefined) {
    if (page.library !== root.id) forbidden()
    const row = (await this.#scan(root)).byId.get(page.item), format = this.#comic(root, row)
    if (row?.item.kind === 'audio') {
      const picture = await this.#trackPicture(bearer, root, row, expectedActorId)
      if (!picture) forbidden()
      const selection = parseMediaRange(range, picture.data.length)
      return { data: picture.data.subarray(selection.start, selection.end + 1), mime: picture.mime, size: picture.data.length, version: picture.version, ...selection }
    }
    if (!row || !format) forbidden()
    return this.#reading(bearer, root, row, expectedActorId, async (handle, stamp) => {
      const source = { handle, size: row.item.bytes, version: stamp(), format: await comicFormat(handle, row.item.bytes) }
      const version = this.#pageVersion(source.version, page.n)
      let found = await this.#comics.page(source, page.n, false)
      const selection = parseMediaRange(range, found.size)
      if (selection.end >= found.head.length && !found.data) found = await this.#comics.page(source, page.n, true)
      return { data: Buffer.from((found.data ?? found.head).subarray(selection.start, selection.end + 1)), mime: found.mime, size: found.size, version, ...selection, comic: true as const }
    })
  }

  /**
   * One whole page for someone reading a comic. The file is opened and its
   * reader checked once for the page, not once for each piece of it; `show`
   * says what to make of the page, and asks for its bytes only if it needs them.
   */
  async comicSheet<T>(bearer: string, libraryId: string, pageId: string, show: (version: string, read: () => Promise<{ data: Buffer; mime: string }>) => Promise<T>): Promise<T> {
    const root = await this.#root(bearer, libraryId), page = opaqueId(pageId) ? this.#pages.get(pageId) : undefined
    if (!page || page.library !== root.id) forbidden()
    const row = (await this.#scan(root)).byId.get(page.item), format = this.#comic(root, row)
    if (!row || !format) forbidden()
    return this.#reading(bearer, root, row, undefined, async (handle, stamp) => {
      const source = { handle, size: row.item.bytes, version: stamp(), format: await comicFormat(handle, row.item.bytes) }
      return show(this.#pageVersion(source.version, page.n), async () => {
        const found = await this.#comics.page(source, page.n, true)
        return { data: found.data ?? forbidden(), mime: found.mime }
      })
    })
  }
  #pageVersion(comic: string, n: number | 'cover') { return createHmac('sha256', this.#key).update(comic + ':page:' + n).digest('hex') }

  /** The pages of one comic, first to last, each an ID that reads as a picture. */
  async comicPages(bearer: string, libraryId: string, itemId: string): Promise<{ pages: string[] }> {
    const root = await this.#root(bearer, libraryId)
    if (!opaqueId(itemId)) forbidden()
    const row = (await this.#scan(root)).byId.get(itemId), format = this.#comic(root, row)
    if (!row || !format) forbidden()
    const count = await this.#reading(bearer, root, row, undefined, async (handle, version) => this.#comics.count({ handle, size: row.item.bytes, version: version(), format: await comicFormat(handle, row.item.bytes) }))
    return { pages: Array.from({ length: count }, (_, n) => this.#pageId(root, itemId, n)) }
  }

  /** The picture inside a music file, or undefined; read again only when the file changes. */
  async #trackPicture(bearer: string, root: Root, row: Indexed, expectedActorId: number | undefined) {
    return this.#reading(bearer, root, row, expectedActorId, async (handle, stamp) => {
      const version = this.#pageVersion(stamp(), 'cover')
      let held = this.#trackPictures.get(version)
      if (held === undefined) {
        held = await readTrackPicture(handle, row.item.bytes, extname(row.relativePath)) ?? null
        while (this.#trackPictures.size >= 8) this.#trackPictures.delete(this.#trackPictures.keys().next().value!)
        this.#trackPictures.set(version, held)
      }
      return held ? { ...held, version } : undefined
    })
  }

  /** What to draw a tile's picture from: a comic's cover, a track's (the one beside it, or else the one inside it), or the item itself. */
  async pictureOf(bearer: string, libraryId: string, itemId: string) {
    const root = await this.#root(bearer, libraryId)
    if (!opaqueId(itemId)) forbidden()
    const catalog = await this.#scan(root), row = catalog.byId.get(itemId)
    if (row?.item.kind === 'audio') {
      if (row.item.picture) return row.item.picture
      let covers = albumCovers.get(catalog)
      if (!covers) albumCovers.set(catalog, covers = root.kinds.includes('image') ? new Map() : folderCovers(catalog.byId.values()))
      return covers.get(row.item.folder)?.id ?? this.#pageId(root, itemId, 'cover')
    }
    return this.#comic(root, row) ? this.#pageId(root, itemId, 'cover') : itemId
  }

  /** The book a file belongs to, for someone who may open its library. */
  async book(bearer: string, libraryId: string, itemId: string): Promise<CatalogBook> {
    const root = await this.#root(bearer, libraryId)
    if (!opaqueId(itemId)) forbidden()
    const catalog = await this.#scan(root)
    await this.#root(bearer, libraryId)
    return booksIn(root, catalog).get(itemId) ?? forbidden()
  }

  /** Says what is wrong with one file of a book before anyone waits for it to play. */
  async checkBook(bearer: string, libraryId: string, partId: string) {
    const root = await this.#root(bearer, libraryId), row = opaqueId(partId) ? (await this.#scan(root)).byId.get(partId) : undefined
    if (!row?.item.book) forbidden()
    await this.#reading(bearer, root, row, undefined, async () => undefined)
  }

  /** Every audiobook this person may open. A library still being indexed is left out rather than waited for. */
  async books(bearer: string, actorId: number, includeMature: boolean): Promise<CatalogBook[]> {
    const actor = await this.#principal(bearer)
    if (actor.id !== actorId) forbidden()
    const found: CatalogBook[] = []
    for (const root of this.#roots) {
      if (!audiobookLibrary(root) || (!includeMature && matureLibrary(root)) || !await this.#allowed(bearer, root, actor)) continue
      const catalog = await this.#scan(root).catch(error => { if (error instanceof MediaAccessError) throw error; return undefined })
      if (!catalog) continue
      await this.#root(bearer, root.id, actorId)
      found.push(...new Set(booksIn(root, catalog).values()))
    }
    return found
  }

  async #videoFile(root: Root, itemId: string) {
    if (!opaqueId(itemId)) forbidden()
    const row = (await this.#scan(root)).byId.get(itemId)
    if (!row || row.item.kind !== 'video') forbidden()
    const target = join(root.canonical, ...row.relativePath.split('/'))
    await this.#verifyPath(root, target)
    const info = await lstat(target)
    if (!info.isFile() || info.nlink !== 1) forbidden()
    return { row, target }
  }

  // Sidecar subtitles beside an authorized video (Movie.srt, Movie.en.srt,
  // Movie.eng.forced.vtt). Found at request time in the video's own folder,
  // under the same containment, link and hidden-name rules as media files.
  async #sidecars(root: Root, itemId: string) {
    const { row } = await this.#videoFile(root, itemId)
    const parts = row.relativePath.split('/')
    const videoName = parts.pop()!
    const directory = join(root.canonical, ...parts)
    await this.#verifyPath(root, directory)
    const found: { track: SubtitleTrack; relativePath: string; target: string }[] = []
    const dir = await opendir(directory)
    try {
      let seen = 0
      for await (const entry of dir) {
        if (++seen > 5000 || found.length >= MAX_SUBTITLE_TRACKS) break
        if (!entry.isFile() || deniedName(entry.name)) continue
        const label = sidecarLabel(videoName, entry.name)
        if (!label) continue
        const target = join(directory, entry.name)
        const info = await lstat(target).catch(() => undefined)
        if (!info?.isFile() || info.nlink !== 1 || info.size <= 0 || info.size > MAX_SUBTITLE_BYTES) continue
        const relativePath = [...parts, entry.name].join('/')
        found.push({ relativePath, target,
          track: { id: this.#id(root, 'subtitle', relativePath), label: label.label, language: label.language, forced: label.forced } })
      }
    } finally { await dir.close().catch(() => {}) }
    return found.sort((a, b) => Number(a.track.forced) - Number(b.track.forced) || a.track.label.localeCompare(b.track.label))
  }

  async #embedded(root: Root, itemId: string) {
    const { row, target } = await this.#videoFile(root, itemId)
    return listEmbeddedSubtitles(target, stream => this.#id(root, 'subtitle', row.relativePath + '\0embedded\0' + stream))
  }

  async subtitleTracks(bearer: string, libraryId: string, itemId: string): Promise<{ tracks: SubtitleTrack[] }> {
    const root = await this.#root(bearer, libraryId)
    let tracks: SubtitleTrack[]
    try {
      const sidecars = (await this.#sidecars(root, itemId)).map(row => row.track)
      const embedded = sidecars.length >= MAX_SUBTITLE_TRACKS ? [] : await this.#embedded(root, itemId)
      tracks = [...sidecars, ...embedded].slice(0, MAX_SUBTITLE_TRACKS)
        .sort((a, b) => Number(a.forced) - Number(b.forced) || a.label.localeCompare(b.label))
    }
    catch (error) { fileDenied(error) }
    await this.#root(bearer, libraryId)
    return { tracks }
  }

  async readSubtitles(bearer: string, libraryId: string, itemId: string, trackId: string): Promise<{ cues: SubtitleCue[] }> {
    const root = await this.#root(bearer, libraryId)
    if (!opaqueId(trackId)) forbidden()
    let data: Buffer
    try {
      const row = (await this.#sidecars(root, itemId)).find(candidate => candidate.track.id === trackId)
      if (row) {
        await this.#verifyPath(root, row.target)
        const before = await lstat(row.target)
        if (!before.isFile() || before.nlink !== 1 || before.size <= 0 || before.size > MAX_SUBTITLE_BYTES) forbidden()
        const handle = await open(row.target, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
        try {
          const opened = await handle.stat()
          if (!opened.isFile() || opened.dev !== before.dev || opened.ino !== before.ino || opened.size !== before.size) forbidden()
          data = Buffer.alloc(opened.size)
          let read = 0
          while (read < data.length) {
            const result = await handle.read(data, read, data.length - read, read)
            if (!result.bytesRead) forbidden()
            read += result.bytesRead
          }
        } finally { await handle.close() }
        await this.#verifyPath(root, row.target)
      } else {
        const embedded = (await this.#embedded(root, itemId)).find(candidate => candidate.id === trackId)
        if (!embedded) forbidden()
        const video = await this.#videoFile(root, itemId)
        data = await extractEmbeddedSubtitles(video.target, embedded.stream)
        await this.#videoFile(root, itemId)
      }
    } catch (error) { fileDenied(error) }
    // Reauthorize before any cue text is released.
    await this.#root(bearer, libraryId)
    return { cues: parseSubtitles(data) }
  }

  async folders(bearer: string, libraryId: string, offset = 0, limit = 50, revision?: string,
    parentId?: string) {
    const root = await this.#root(bearer, libraryId)
    boundedInteger(offset, 0, this.#maxEntries)
    boundedInteger(limit, 1, 100)
    const catalog = await this.#scan(root)
    await this.#root(bearer, libraryId)
    if (revision !== undefined && !opaqueId(revision)) forbidden()
    if (revision !== undefined && revision !== catalog.revision) throw new MediaRevisionError()
    if (parentId !== undefined && parentId !== 'root' && (!opaqueId(parentId) || !catalog.folderPaths.has(parentId))) forbidden()
    const folders = parentId === undefined ? catalog.folders :
      folderLookup(catalog).children.get(parentId === 'root' ? null : parentId) ?? []
    return { revision: catalog.revision, folders: folders.slice(offset, offset + limit),
      nextOffset: offset + limit < folders.length ? offset + limit : null }
  }
}

