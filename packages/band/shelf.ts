// The shape of a Band Stage song shelf and its updates, shared by the room
// service's store and the headset's client. Pure: no file or network access.
import { parseSong } from './song.ts'
import type { Song } from './song.ts'

export const MAX_SONGS = 24
const MAX_SONG_BYTES = 48 * 1024
const MAX_REVISION = Number.MAX_SAFE_INTEGER
const ID = /^song-[a-z0-9]{8}$/

export type SavedSong = { id: string; savedAt: string; song: Song }
export type SongShelf = { version: 1; revision: number; songs: SavedSong[] }
export type SongUpdate =
  | { baseRevision: number; action: 'save'; id: string | null; song: Song }
  | { baseRevision: number; action: 'delete'; id: string }


function exact(value: unknown, keys: string[], what: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== keys.length || keys.some(key => !Object.hasOwn(value, key))) throw Error('Invalid ' + what)
  return value as Record<string, unknown>
}
function revision(value: unknown) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value >= MAX_REVISION) throw Error('Invalid song revision')
  return value
}
function songOf(value: unknown): Song {
  const song = parseSong(value)
  if (new TextEncoder().encode(JSON.stringify(song)).length > MAX_SONG_BYTES) throw Error('Song too large')
  return song
}

export function parseSongUpdate(value: unknown): SongUpdate {
  const action = (value as { action?: unknown } | null)?.action
  if (action === 'delete') {
    const row = exact(value, ['baseRevision', 'action', 'id'], 'song update')
    if (typeof row.id !== 'string' || !ID.test(row.id)) throw Error('Invalid song id')
    return { baseRevision: revision(row.baseRevision), action, id: row.id }
  }
  if (action !== 'save') throw Error('Invalid song action')
  const row = exact(value, ['baseRevision', 'action', 'id', 'song'], 'song update')
  if (row.id !== null && (typeof row.id !== 'string' || !ID.test(row.id))) throw Error('Invalid song id')
  return { baseRevision: revision(row.baseRevision), action, id: row.id as string | null, song: songOf(row.song) }
}

export function parseSongShelf(value: unknown): SongShelf {
  const row = exact(value, ['version', 'revision', 'songs'], 'song shelf')
  if (row.version !== 1) throw Error('Unsupported song shelf version')
  if (!Array.isArray(row.songs) || row.songs.length > MAX_SONGS) throw Error('Invalid songs')
  const songs = row.songs.map(entry => {
    const e = exact(entry, ['id', 'savedAt', 'song'], 'saved song')
    if (typeof e.id !== 'string' || !ID.test(e.id) || typeof e.savedAt !== 'string' || Number.isNaN(Date.parse(e.savedAt))) throw Error('Invalid saved song')
    return { id: e.id, savedAt: new Date(e.savedAt).toISOString(), song: songOf(e.song) }
  })
  if (new Set(songs.map(s => s.id)).size !== songs.length) throw Error('Duplicate song id')
  return { version: 1, revision: revision(row.revision), songs }
}

