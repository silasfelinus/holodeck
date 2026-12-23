// Kapowarr as the comics library's index, the way Radarr and Sonarr are for
// films and series: its own list of volumes and issues, with real titles and
// covers, instead of a walk over the share. Only GET requests are made, and a
// comic is still opened and checked on the share itself.
//
// Kapowarr takes its key only in the address of a request, so an address is
// never logged, returned or put in an error here.
import { arrUrl, anchoredSegments } from './arr.ts'
import type { ArrFile, ArrSource } from './arr.ts'
import type { ComicMetadata } from './gallery.ts'

const FORMS: Record<string, ComicMetadata['form']> = { tpb: 'Collection', 'one-shot': 'One-shot', 'hard-cover': 'Hardcover', omnibus: 'Omnibus', 'volume-as-issue': 'volume' }
const LIMIT = 250_000
const VOLUMES = 20_000
const WHOLE_LISTING_MS = 6 * 3_600_000

type Fetch = typeof fetch
type Row = Record<string, any>
type Volume = { print: string; files: { path: string; size: number; comic: ComicMetadata }[]; folder?: string; name: string }
const text = (value: unknown, max = 300) => typeof value === 'string' && value.trim() && value.length <= max && !/[\x00-\x1f\x7f]/.test(value) ? value.trim() : undefined
const int = (value: unknown, max = 1_000_000_000) => Number.isSafeInteger(value) && (value as number) >= 0 && (value as number) <= max ? value as number : undefined
const yearOf = (value: unknown) => { const year = int(value, 3000); return year && year > 1800 ? year : undefined }

/** One of Kapowarr's own addresses, key included: never let it into a message. */
export function kapowarrAddress(source: Pick<ArrSource, 'url' | 'key'>, path: string) {
  return arrUrl(source.url) + '/api' + path + '?api_key=' + encodeURIComponent(source.key)
}

async function get(source: ArrSource, path: string, request: Fetch): Promise<unknown> {
  let res: Response
  try { res = await request(kapowarrAddress(source, path), { headers: { Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(60_000) }) }
  catch { throw new Error('kapowarr did not answer') }
  if (!res.ok) throw new Error('kapowarr listing unavailable (' + res.status + ')')
  const body = await res.json().catch(() => undefined) as Row | undefined
  if (!body || typeof body !== 'object' || !('result' in body)) throw new Error('Unexpected Kapowarr listing')
  return body.result
}

/** The files of one volume, each with the issues it holds. */
export function volumeFiles(volume: Row): Volume['files'] {
  const series = text(volume.title)
  if (!series) return []
  const form = FORMS[String(volume.special_version ?? '')]
  const files = new Map<string, { path: string; size: number; issues: Row[] }>()
  for (const issue of Array.isArray(volume.issues) ? volume.issues : []) for (const file of Array.isArray(issue?.files) ? issue.files : []) {
    const size = int(file?.size, Number.MAX_SAFE_INTEGER)
    if (typeof file?.filepath !== 'string' || !size) continue
    const held = files.get(file.filepath)
    if (held) held.issues.push(issue); else files.set(file.filepath, { path: file.filepath, size, issues: [issue] })
  }
  const place = (issue: Row) => typeof issue.calculated_issue_number === 'number' && Number.isFinite(issue.calculated_issue_number) ? issue.calculated_issue_number : 0
  return [...files.values()].map(({ path, size, issues }) => {
    issues.sort((a, b) => place(a) - place(b))
    const first = issues[0]!, last = issues[issues.length - 1]!, from = text(first.issue_number, 20), to = text(last.issue_number, 20)
    const comic: ComicMetadata = { series, order: place(first) }
    const year = yearOf(Number(/^(\d{4})-/.exec(text(first.date, 20) ?? '')?.[1])) ?? yearOf(volume.year)
    if (year) comic.year = year
    if (form) comic.form = form
    // A collection's only "issue" is itself, so its number says nothing.
    if (from && (!form || form === 'volume')) comic.issue = to && to !== from ? from + '–' + to : from
    const title = issues.length === 1 ? text(first.title, 200) : undefined
    if (title && title.toLowerCase() !== series.toLowerCase()) comic.title = title
    return { path, size, comic }
  })
}

const parts = (path: string) => path.split(/[\\/]+/).filter(Boolean)
/** The part of a path below one of the root folders the listing itself names. */
export function below(path: string, root: string) {
  const all = parts(path), top = parts(root)
  if (all.length <= top.length || top.some((part, at) => part !== all[at])) return undefined
  const rest = all.slice(top.length)
  return rest.some(part => part === '.' || part === '..' || /[\x00-\x1f\x7f]/.test(part)) ? undefined : rest
}

/** One Kapowarr server's listing. Volumes that have not changed are not asked for again. */
export class KapowarrListing {
  #volumes = new Map<number, Volume>()
  #whole = 0
  readonly #now: () => number
  constructor(now: () => number = Date.now) { this.#now = now }

  /** Ask for every volume again: a file was not what the listing said. */
  forget() { this.#whole = 0 }

  /** `has` answers whether a file is where the listing puts it on the share. */
  async list(source: ArrSource, request: Fetch, has: (segments: string[]) => Promise<boolean>): Promise<ArrFile[]> {
    const [listed, folders] = await Promise.all([get(source, '/volumes', request), get(source, '/rootfolder', request)])
    if (!Array.isArray(listed) || !Array.isArray(folders)) throw new Error('Unexpected Kapowarr listing')
    const everything = this.#now() - this.#whole >= WHOLE_LISTING_MS
    const queue: { id: number; print: string }[] = [], next = new Map<number, Volume>()
    for (const row of listed.slice(0, VOLUMES)) {
      const id = int(row?.id)
      if (id === undefined || row.issues_downloaded === 0) continue
      const print = JSON.stringify([row.title, row.year, row.folder, row.issue_count, row.issues_downloaded, row.total_size])
      const held = this.#volumes.get(id)
      if (held && !everything && held.print === print) next.set(id, held); else queue.push({ id, print })
    }
    const worker = async () => {
      for (let row = queue.shift(); row; row = queue.shift()) {
        const volume = await get(source, '/volumes/' + row.id, request) as Row | null
        if (!volume || typeof volume !== 'object') continue
        const title = text(volume.title), year = yearOf(volume.year)
        next.set(row.id, { print: row.print, files: volumeFiles(volume), folder: text(volume.folder, 4096), name: (title ?? '') + (title && year ? ' (' + year + ')' : '') })
      }
    }
    await Promise.all([worker(), worker(), worker(), worker()])
    this.#volumes = next
    if (everything) this.#whole = this.#now()

    // Kapowarr runs in a container, so its paths are not the share's. They are
    // read from the folder named like the library when there is one, and from
    // Kapowarr's own root folder otherwise. Whichever it is, files must be there.
    const roots = folders.map(row => text(row?.folder, 4096)).filter((folder): folder is string => !!folder)
    const place = (path: string, root: string) => anchoredSegments(path, source.folder) ?? below(path, root)
    const files: ArrFile[] = []
    for (const root of roots) {
      const own: ArrFile[] = []
      for (const [id, volume] of next) for (const file of volume.files) {
        if (!below(file.path, root) || files.length + own.length >= LIMIT) continue
        const segments = place(file.path, root), folder = volume.folder ? place(volume.folder, root) : undefined
        if (segments) own.push({ segments, size: file.size, coverId: id, comic: file.comic, ...(folder ? { seriesSegments: folder, seriesName: volume.name } : {}) })
      }
      for (const file of own.slice(0, 5)) if (await has(file.segments)) { files.push(...own); break }
    }
    // Nothing it lists is on this share: the library is better read from the folder.
    if (!files.length) throw new Error('kapowarr lists no comics in this folder')
    return files
  }
}
