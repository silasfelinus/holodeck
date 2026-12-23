// The library's front page (owner direction 2026-12-21): "a front end that
// just shows me movies, comics, or tv, or 3D assets, or music, or mature (if
// set to show)". Every library belongs to exactly one category; a mature one
// belongs to Mature and to nothing else, so no other category hints at it.
import { matureLibrary } from './maturity.ts'

export const CATEGORIES = [
  { id: 'movies', label: 'Movies' },
  { id: 'tv', label: 'TV' },
  { id: 'comics', label: 'Comics' },
  { id: 'audiobooks', label: 'Audiobooks' },
  { id: 'models', label: '3D assets' },
  { id: 'music', label: 'Music' },
  { id: 'photos', label: 'Photos' },
  { id: 'videos', label: 'Videos' },
  { id: 'folders', label: 'My folders' },
  { id: 'mature', label: 'Mature' },
] as const
export type CategoryId = typeof CATEGORIES[number]['id']
export const isCategory = (value: unknown): value is CategoryId => CATEGORIES.some(row => row.id === value)

type Shape = { id: string; label: string; kinds: readonly string[]; layout?: string; mature?: boolean; category?: string }
const audiobooks = /\baudio ?books?\b/i
const comics = /\b(?:comics?|manga|graphic ?novels?)\b/i

/** A library of 3D models: its picture files belong to the models, not beside them. */
export function modelLibrary(library: Pick<Shape, 'kinds'>) {
  return library.kinds.includes('model') && !library.kinds.includes('video') && !library.kinds.includes('audio')
}

export function libraryCategory(library: Shape): CategoryId {
  if (matureLibrary(library)) return 'mature'
  if (isCategory(library.category) && library.category !== 'mature') return library.category
  if (library.layout === 'films') return 'movies'
  if (library.layout === 'series') return 'tv'
  if (/^movies(?:-|$)/.test(library.id)) return 'movies'
  if (library.id === 'tv') return 'tv'
  if (comics.test(library.label.replace(/[_-]+/g, ' ')) || (library.kinds.length === 1 && library.kinds[0] === 'document')) return 'comics'
  if (modelLibrary(library)) return 'models'
  if (library.kinds.every(kind => kind === 'audio')) return library.id === 'audiobooks' || audiobooks.test(library.label.replace(/[_-]+/g, ' ')) ? 'audiobooks' : 'music'
  if (library.kinds.every(kind => kind === 'video')) return 'videos'
  if (library.kinds.includes('audio')) return 'folders'
  return library.kinds.includes('image') ? 'photos' : 'folders'
}
