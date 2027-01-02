// Midnight lives in Holodeck, and his file lives in the 3D assets library of the room's own
// server. It is the same file for everybody who may read that library, so unlike a cat of
// one's own it needs no private library: its name finds it, its size and digest say it is him.
// Free of Babylon, so that this can be tested.
import { namedFile, type LibraryCat } from './catShelf.ts'
import { readModelBytes, type ModelAccess } from './modelFormat.ts'

export const MIDNIGHT = { file: 'Midnight Cat.glb', bytes: 1_369_272,
  sha256: 'faacde65d41f0390a92d81c79d512619565a1d927cd1470451001a5ffddf8aad' } as const

/** A cat that lives here, for anybody signed in to a room whose server has the file. */
export type HouseCat = { name: string; sha256: string
  /** undefined: no library here has the file. Throws when a library did not answer. */
  bytes(access: ModelAccess, current: () => boolean, signal: AbortSignal): Promise<Uint8Array<ArrayBuffer> | undefined> }

export const midnight = (allows: (library: string) => boolean, fetcher: typeof fetch = (...args) => fetch(...args)): HouseCat => ({
  name: 'Midnight', sha256: MIDNIGHT.sha256,
  async bytes(access, current, signal) {
    const found: LibraryCat | undefined = await namedFile(access, current, allows, MIDNIGHT.file, MIDNIGHT.bytes, fetcher)
    return found && current() ? readModelBytes(access, found, fetcher, signal) : undefined
  },
})
