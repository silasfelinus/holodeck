// Every place the page's Places list and the tablet's Places tab can put somebody down in: the rooms first,
// then the rest of the city street by street, as packages/superfamous/town.ts has
// them. A place added to the city is on the list without another word here.
import { AVENUES, PLACES } from '../../../packages/superfamous/town.ts'
import type { Avenue } from '../../../packages/superfamous/town.ts'

export type ListedPlace = { id: string; name: string; line: string; color: string; art?: string }
export type PlaceGroup = { title: string; places: readonly ListedPlace[] }

/** Places the city's own list does not have. */
const CITY: ListedPlace = { id: 'city', name: 'Slime City', line: 'The middle of the crossing', color: '#d5ff22', art: 'images/slime-city/slime-city-02-gene-riot-laboratory-desktop' }
const HALL: ListedPlace = { id: 'hall', name: 'The old hall', line: 'A doorway to every room', color: '#4fd8c8', art: 'images/channels/projects/holodeck' }
const HUNT: ListedPlace = { id: 'finders-keepers', name: 'Finders Keepers', line: 'Something is lost in the hay', color: '#f2bd2e' }
const WARD: ListedPlace = { id: 'alien-midwife', name: 'Alien Midwife', line: 'Your first delivery', color: '#ff9c7a', art: 'alien-midwife/alien-midwife-highlight' }
const NEON: ListedPlace = { id: 'neon', name: 'Neon Neko Underground', line: 'Follow the pink light in Chimera Heights', color: '#ed7abc' }
const FAERIE: ListedPlace = { id: 'faerie', name: 'The Faerie Frequency', line: 'Where music wakes Overflow Wood', color: '#97db93' }
/** Rooms that have an address in the city too: from this list somebody lands inside. */
export const ROOMS = ['media-room', 'infinite-gallery', 'cube-world', 'band-stage', 'space-couch', 'slime-city', 'zuzu-wasteland', 'superfamous', 'abyssal', 'dream-theatre'] as const

const from = (id: string): ListedPlace => {
  const place = PLACES.find(p => p.id === id)!, { name, line, color, art } = place
  // The room under the manhole and the city round it share a name.
  return { id, name: id === 'slime-city' ? 'Slime City sewer' : name, line, color, ...(art ? { art } : {}) }
}
export function placeGroups(): PlaceGroup[] {
  const rooms = new Set<string>(ROOMS)
  return [
    { title: 'Main places', places: [CITY, HALL, ...ROOMS.map(from), FAERIE, NEON, HUNT, WARD] },
    ...(Object.keys(AVENUES) as Avenue[]).map(avenue => ({ title: AVENUES[avenue].name, places: PLACES.filter(p => p.avenue === avenue && !rooms.has(p.id)).map(p => from(p.id)) })),
  ]
}
/** These have no picture on Kind Robots' site, and one of their own on its media host. */
const DRAWN = new Set(['media-room', 'infinite-gallery', 'cube-world', 'finders-keepers', 'farm', 'wood'])
/** Where this page reads a place's picture; null when it has none, and its colour stands in. */
export const placePicture = ({ id, art }: ListedPlace): string | null => art ? `/kr-play/${art}.webp` : DRAWN.has(id) ? `/kr-place/${id}.webp` : null
/** Whether a place answers to these words: every one of them, anywhere in its name, line or street. */
export function matches(place: ListedPlace, group: string, words: string): boolean {
  const text = `${place.name} ${place.line} ${group}`.toLowerCase()
  return words.toLowerCase().split(/\s+/).every(word => text.includes(word))
}
/** The entry to mark as where somebody is. */
export const HERE: Readonly<Record<string, string>> = { hub: 'hall', superfamous: 'city', 'band-stage': 'band-stage', wasteland: 'zuzu-wasteland', abyssal: 'abyssal', faerie: 'faerie', neon: 'neon', 'dream-theatre': 'dream-theatre', wizbattle: 'cube-world' }
