// Every place the page's Places list and the tablet's Places tab can put somebody down in: the rooms first,
// then the rest of the city street by street, as packages/superfamous/town.ts has
// them. A place added to the city is on the list without another word here.
import { AVENUES, BREAK_A_LEG_ART, PLACES } from '../../../packages/superfamous/town.ts'
import type { Avenue } from '../../../packages/superfamous/town.ts'
import { CONSTELLATION_GARDEN } from '../../../packages/resonance/studioWorld.ts'

export type ListedPlace = { id: string; name: string; line: string; color: string; art?: string; localArt?: string; preview?: boolean }
export type PlaceGroup = { title: string; places: readonly ListedPlace[] }

/** Places the city's own list does not have. */
const CITY: ListedPlace = { id: 'city', name: 'Slime City', line: 'The middle of the crossing', color: '#d5ff22', art: 'welcome-tour/slime-city' }
const CAT_STARTER: ListedPlace = { id: 'cat-room-starter', name: 'Cat Room', line: 'Starter room · Debbie and a corner couch', color: '#a897c0' }
const CAT_PLAYGROUND: ListedPlace = { id: 'cat-room-playground', name: 'Cat Room Playground', line: 'Play Break a Leg! in the browser', color: '#ff829b', art: BREAK_A_LEG_ART }
const HALL: ListedPlace = { id: 'hall', name: 'The old hall', line: 'A doorway to every room', color: '#4fd8c8', art: 'welcome-tour/holodeck' }
const HUNT: ListedPlace = { id: 'finders-keepers', name: 'Finders Keepers', line: 'Something is lost in the hay', color: '#f2bd2e' }
const WARD: ListedPlace = { id: 'alien-midwife', name: 'Alien Midwife', line: 'Your first delivery', color: '#ff9c7a', art: 'alien-midwife/alien-midwife-highlight' }
const LAB: ListedPlace = { id: 'alchemy-lab', name: 'Alchemy Lab', line: 'Three hundred little globes to find', color: '#8fdc6a', art: 'alchemy-lab/holodeck-room' }
const BRIDGE: ListedPlace = { id: 'princess-bridge', name: 'Space Princess VR', line: 'Take the captain’s chair', color: '#ff6fd0', art: 'space-princess-vr/holodeck-room' }
const CRYPT: ListedPlace = { id: 'velvet-crypt', name: 'The Velvet Crypt', line: 'Monstrique’s glam club of 1974', color: '#c65be0', art: 'monstress-convention/rooms/velvet-crypt' }
/** The music worlds, with pictures of the worlds themselves (Conductor resonance-worlds t-029). */
const worldArt = (id: string) => `holodeck-worlds/${id}`
const NEON: ListedPlace = { id: 'neon', name: 'Neon Neko Underground', line: 'Follow the pink light in Chimera Heights', color: '#ed7abc', art: worldArt('neon') }
const FAERIE: ListedPlace = { id: 'faerie', name: 'The Faerie Frequency', line: 'Where music wakes Overflow Wood', color: '#97db93', art: worldArt('faerie') }
/** Rooms that have an address in the city too: from this list somebody lands inside. */
export const ROOMS = ['break-a-leg', 'media-room', 'infinite-gallery', 'cube-world', 'band-stage', 'space-couch', 'slime-city', 'zuzu-wasteland', 'superfamous', 'abyssal', 'dream-theatre', 'sunset'] as const
/** What the first page of the tab has room for beside the city, the hall and the music worlds. */
const GARDEN: ListedPlace = { id: CONSTELLATION_GARDEN.id, name: CONSTELLATION_GARDEN.name, line: CONSTELLATION_GARDEN.line, color: CONSTELLATION_GARDEN.rim, localArt: 'constellation-garden' }
const BOG: ListedPlace = { id: 'bog-witch', name: 'Bog Witch', line: 'Preview · the table opens when the game is ready', color: '#71a853', localArt: 'bog-witch', preview: true }
const CRITICAL: ListedPlace = { id: 'critical-garden', name: 'Critical Garden', line: 'Admin preview · no trading access from Holodeck', color: '#75c5a4', localArt: 'greenhouse', preview: true }
const REPAIRED_ART: Readonly<Record<string,string>> = {
  'slime-city': 'slime-city/link-preview', superfamous: 'superfamous/city/city-street', 'save-the-plumber': 'save-the-plumber/link-preview',
  mandarin: 'mandarin/link-preview', 'space-princess': 'rainbow-princess-art/hero-pearl-palace',
  'hopeful-hues': 'hopeful-hues/front/splash', 'bespoke-abode': 'bespoke-abode/front/splash',
  hybridizer: 'hybridizer/link-preview', 'video-studio': 'video-generator/link-preview',
  'art-studio': 'title-art/projects-art', 'sliding-tile-gallery': 'sliding-tile-gallery/link-preview',
  'checkmate-chaos': 'welcome-tour/checkmate-chaos', 'ruler-hooked': 'ruler-hooked/hero',
  'downward-mobility': 'shifting-desks/link-preview', aquarium: 'aquarium-leaderboard/link-preview',
  ecotone: 'ecotone/styles/zimage/endings/juniper-stoned-hope', tarot: 'title-art/projects-tarot',
  'memory-dungeon': 'memory-dungeon/link-preview', deepheart: 'deepheart/title/deepheart-title',
}
const LOCAL_PLACES = new Set(['observatory','pond','curio'])
const FIRST: readonly string[] = ['media-room', 'infinite-gallery', 'cube-world', 'band-stage', 'zuzu-wasteland']

const from = (id: string): ListedPlace => {
  const place = PLACES.find(p => p.id === id)!, { name, line, color, art } = place
  // The room under the manhole and the city round it share a name.
  return { id, name: id === 'slime-city' ? 'Slime City sewer' : name, line, color, ...(LOCAL_PLACES.has(id) ? { localArt: id } : REPAIRED_ART[id] || art ? { art: REPAIRED_ART[id] || art } : {}) }
}
const world = (id: string): ListedPlace => ({ ...from(id), art: worldArt(id) })
/** The five of them, side by side on the first page. */
export const MUSIC_WORLDS: readonly ListedPlace[] = [world('abyssal'), FAERIE, NEON, world('dream-theatre'), world('sunset')]
export function placeGroups(admin = false, catStarter = false, catPlayground = false): PlaceGroup[] {
  const rooms = new Set<string>(ROOMS)
  return [
    { title: 'Main places', places: [...(catStarter && catPlayground ? [CAT_PLAYGROUND] : []), CITY, HALL, ...(catStarter ? [CAT_STARTER] : []), from('break-a-leg'), ...MUSIC_WORLDS, ...FIRST.map(from), GARDEN, ...ROOMS.filter(id => id !== 'break-a-leg' && !FIRST.includes(id) && !MUSIC_WORLDS.some(w => w.id === id)).map(from), HUNT, WARD, LAB, BRIDGE, CRYPT] },
    { title: 'Coming to Holodeck', places: [BOG, ...(admin ? [CRITICAL] : [])] },
    ...(Object.keys(AVENUES) as Avenue[]).map(avenue => ({ title: AVENUES[avenue].name, places: PLACES.filter(p => p.avenue === avenue && !rooms.has(p.id)).map(p => from(p.id)) })),
  ]
}
/** These have no picture on Kind Robots' site, and one of their own on its media host. */
const DRAWN = new Set(['media-room', 'infinite-gallery', 'cube-world', 'finders-keepers', 'farm', 'wood'])
/** Where this page reads a place's picture; null when it has none, and its colour stands in. */
export const placePicture = ({ id, art, localArt }: ListedPlace): string | null => localArt ? `/place-art/${localArt}.webp` : art ? `/kr-play/${art}.webp` : DRAWN.has(id) ? `/kr-place/${id}.webp` : null
/** Whether a place answers to these words: every one of them, anywhere in its name, line or street. */
export function matches(place: ListedPlace, group: string, words: string): boolean {
  const text = `${place.name} ${place.line} ${group}`.toLowerCase()
  return words.toLowerCase().split(/\s+/).every(word => text.includes(word))
}
/** The entry to mark as where somebody is. */
export const HERE: Readonly<Record<string, string>> = { hub: 'hall', superfamous: 'city', 'band-stage': 'band-stage', wasteland: 'zuzu-wasteland', abyssal: 'abyssal', faerie: 'faerie', neon: 'neon', 'dream-theatre': 'dream-theatre', sunset: 'sunset', wizbattle: 'cube-world' }
