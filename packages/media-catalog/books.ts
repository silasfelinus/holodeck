// An audiobook is one thing, however many files it is kept in: a single M4B,
// a folder of MP3 chapters, or discs in folders of their own. The catalog
// lists files; this says which of them are one book, in what order, and where
// its chapters begin. No file is read here, and the page type-checks against
// this file too, so it stays free of Node.
export type BookMetadata = { title: string; author?: string; narrator?: string; series?: string; year?: number
  /** The whole book in seconds, when the length of every file is known. */
  length?: number
  /** Which file of the book this is, from 0, and how many there are. */
  part: number; parts: number }
/** `part` and `seconds` into it; `fraction` of the whole book, for a progress bar. */
export type BookPlace = { part: number; seconds: number; fraction: number; finished: boolean; at: number }
/** A chapter begins `at` seconds into one file of the book. */
export type BookChapter = { title: string; part: number; at: number }
/** What the catalog keeps about one file of a book and never sends with a tile. */
export type BookSpine = {
  /** The same for every file of one book. */
  key: string
  /** Audiobookshelf's own ID for the book. */
  ref?: string
  /** Where this file begins in the book, and how long it is, in seconds. */
  start?: number; length?: number
  /** On the first file only. */
  chapters?: BookChapter[] }

const natural = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })
const DISC = /^(?:cd|dis[ck]|part|volume|vol)[-_. ]*\d{1,3}$/i
const stemOf = (name: string) => name.replace(/\.[a-z0-9]{2,5}$/i, '')
const plain = (text: string) => text.replace(/[._]+/g, ' ').replace(/\s+/g, ' ').trim()

type Row = { item: { name: string; book?: BookMetadata; metadata?: { title?: string; artist?: string; album?: string } }; relativePath: string; directory: string; spine?: BookSpine }

/** Which files of a walked folder are one book, from where they are and what they say about themselves. */
export function groupBooks(rows: readonly Row[]) {
  const shelves = new Map<string, Row[]>()
  for (const row of rows) {
    let folder = row.directory.split('/').filter(Boolean)
    while (folder.length > 1 && DISC.test(folder[folder.length - 1]!)) folder = folder.slice(0, -1)
    const key = folder.length ? folder.join('/') + '/' : row.relativePath
    const list = shelves.get(key)
    if (list) list.push(row); else shelves.set(key, [row])
  }
  for (const [key, list] of shelves) {
    list.sort((a, b) => natural.compare(a.relativePath, b.relativePath))
    // An M4B is a whole book by itself: several with names of their own are several books.
    const albums = new Set(list.map(row => row.item.metadata?.album?.toLowerCase()))
    const single = list.length > 1 && albums.size === list.length && !albums.has(undefined) && list.every(row => /\.m4b$/i.test(row.relativePath))
    for (const files of single ? list.map(row => [row]) : [list]) {
      const first = files[0]!, folder = key.split('/').filter(Boolean), loose = !key.endsWith('/'), { metadata } = first.item
      const album = files.every(row => row.item.metadata?.album === metadata?.album) ? metadata?.album : undefined
      const title = album ?? (loose || single ? metadata?.title ?? plain(stemOf(first.item.name)) : plain(folder[folder.length - 1]!))
      const author = metadata?.artist ?? (!loose && folder.length > 1 ? plain(folder[0]!) : undefined)
      files.forEach((row, part) => {
        row.item.book = { title, ...(author ? { author } : {}), part, parts: files.length }
        row.spine = { key: single ? first.relativePath : key }
      })
    }
  }
}

/** A book's chapters: its own, or one for each file when it has none. */
export function chaptersOf(own: readonly BookChapter[] | undefined, names: readonly string[]): BookChapter[] {
  if (own?.length) return [...own]
  return names.length < 2 ? [] : names.map((name, part) => ({ title: plain(stemOf(name)) || 'Part ' + (part + 1), part, at: 0 }))
}

/** Seconds from the start of the book, as a file and the seconds into it. */
export function placeAt(starts: readonly number[], seconds: number): { part: number; seconds: number } {
  let part = 0
  while (part + 1 < starts.length && starts[part + 1]! <= seconds) part++
  return { part, seconds: Math.max(0, seconds - (starts[part] ?? 0)) }
}
