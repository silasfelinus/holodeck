// A room's models, light and pictures, made in Blender (tools/*-set) and kept
// with Kind Robots' public files, never in this repository. They come from the
// Kind Robots site when it has them, and otherwise from the same files in its
// public repository, so a room does not wait for that site's next update.
// Every file is checked against its digest before it is used.
import { fetchPiece, fetchSet, readManifest } from '../../../packages/hero/nam/pieces.ts'
import type { PieceFile, SetFiles } from '../../../packages/hero/nam/pieces.ts'

const SITE = '/kr-room'
const REPOSITORY = 'https://raw.githubusercontent.com/silasfelinus/kind_robots/main/public/holodeck/sets'

/** Where the files of one set might be, the nearest first. */
export const placesOf = (name: string) => [`${SITE}/${name}`, `${REPOSITORY}/${name}`]

/** Everything of a room's set that arrived whole, or null when a core file did not: the room then stands as built in code. */
export async function fetchRoomSet(name: string, fetcher: typeof fetch = fetch): Promise<SetFiles | null> {
  if (!/^[a-z0-9-]+$/.test(name)) return null
  return await fetchSet(`${SITE}/${name}`, name, fetcher) ?? await fetchSet(`${REPOSITORY}/${name}`, name, fetcher)
}

/** A set too large to fetch whole: each file is fetched when first asked for, once, and checked the same way. */
export function lazyRoomSet(name: string, fetcher: typeof fetch = (...args) => fetch(...args)): (file: string) => Promise<ArrayBuffer | null> {
  const places = [`${SITE}/${name}`, `${REPOSITORY}/${name}`]
  const lists = new Map<string, Promise<PieceFile[] | null>>(), files = new Map<string, Promise<ArrayBuffer | null>>()
  const list = (base: string) => {
    let found = lists.get(base)
    if (!found) lists.set(base, found = fetcher(`${base}/manifest.json`, { credentials: 'omit', signal: AbortSignal.timeout(20_000) })
      .then(async answer => answer.ok ? readManifest(await answer.json(), name) : null).catch(() => null))
    return found
  }
  return file => {
    let found = files.get(file)
    if (!found) {
      found = (async () => {
        for (const base of places) {
          const piece = (await list(base))?.find(entry => entry.file === file), data = piece ? await fetchPiece(base, piece, fetcher) : null
          if (data) return data
        }
        return null
      })()
      files.set(file, found)
      // What did not come may come next time.
      void found.then(data => { if (!data) { files.delete(file); lists.clear() } })
    }
    return found
  }
}
