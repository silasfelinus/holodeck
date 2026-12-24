// A room's models, light and pictures, made in Blender (tools/*-set) and kept
// with Kind Robots' public files, never in this repository. They come from the
// Kind Robots site when it has them, and otherwise from the same files in its
// public repository, so a room does not wait for that site's next update.
// Every file is checked against its digest before it is used.
import { fetchSet } from '../../../packages/hero/nam/pieces.ts'
import type { SetFiles } from '../../../packages/hero/nam/pieces.ts'

const SITE = '/kr-room'
const REPOSITORY = 'https://raw.githubusercontent.com/silasfelinus/kind_robots/main/public/holodeck/sets'

/** Where the files of one set might be, the nearest first. */
export const placesOf = (name: string) => [`${SITE}/${name}`, `${REPOSITORY}/${name}`]

/** Everything of a room's set that arrived whole, or null when a core file did not: the room then stands as built in code. */
export async function fetchRoomSet(name: string, fetcher: typeof fetch = fetch): Promise<SetFiles | null> {
  if (!/^[a-z0-9-]+$/.test(name)) return null
  return await fetchSet(`${SITE}/${name}`, name, fetcher) ?? await fetchSet(`${REPOSITORY}/${name}`, name, fetcher)
}
