// The tablet's Places tab (Conductor holodeck/t-153; the owner on 2026-12-23: "We need
// a teleportation tab on the tablet anyway. We should be able to teleport to any main
// locale"): a picture for every place there is, the main ones first, then the city's
// streets. The same list as the page's (placesList.ts). Layout, drawing and hit test only.
import type { ListedPlace, PlaceGroup } from './placesList.ts'

export type PlacesControls = {
  groups: readonly PlaceGroup[]
  /** The id of the place somebody is in, if it is on the list. */
  here(): string
  go(id: string): void
}
/** A picture that can be drawn, or null while there is none. */
export type PlacePicture = (place: ListedPlace) => CanvasImageSource & { width: number; height: number } | null
export type Rect = { x: number; y: number; width: number; height: number }

/** Everything under the tabs of the 768 x 512 face but the row that turns the page. */
const VIEW: Rect = { x: 32, y: 158, width: 704, height: 296 }, GAP = 8
export const PLACES_BACK: Rect = { x: 32, y: 462, width: 130, height: 42 }
export const PLACES_NEXT: Rect = { x: 606, y: 462, width: 130, height: 42 }
const MOST = 12

export type PlacesPage = { title: string; places: readonly ListedPlace[] }
/** One group a page; a group too long for one takes more. */
export function placesPages(groups: readonly PlaceGroup[]): PlacesPage[] {
  return groups.flatMap(({ title, places }) => Array.from({ length: Math.ceil(places.length / MOST) }, (_, i) => ({ title, places: places.slice(i * MOST, (i + 1) * MOST) })))
}
/** Where each picture is: fewer places have larger ones. */
export function placesLayout(places: readonly ListedPlace[]): { place: ListedPlace; rect: Rect }[] {
  const columns = places.length <= 6 ? 3 : 4, rows = Math.max(1, Math.ceil(places.length / columns))
  const width = (VIEW.width - (columns - 1) * GAP) / columns, height = Math.min(200, (VIEW.height - (rows - 1) * GAP) / rows)
  return places.map((place, i) => ({ place, rect: { x: VIEW.x + i % columns * (width + GAP), y: VIEW.y + Math.floor(i / columns) * (height + GAP), width, height } }))
}
const within = ({ x, y, width, height }: Rect, px: number, py: number) => px >= x && px < x + width && py >= y && py < y + height
/** What a press at this pixel means: a place, the page before or after, or nothing. */
export function placesAt(page: PlacesPage, x: number, y: number): { go: string } | { turn: 1 | -1 } | null {
  if (within(PLACES_BACK, x, y)) return { turn: -1 }
  if (within(PLACES_NEXT, x, y)) return { turn: 1 }
  const on = placesLayout(page.places).find(({ rect }) => within(rect, x, y))
  return on ? { go: on.place.id } : null
}

/** Everything there is to press, for a highlight a thumbstick moves. */
export const placesSpots = (page: PlacesPage) => [...placesLayout(page.places).map(({ place, rect }) => ({ ...rect, key: place.id })), { ...PLACES_BACK, key: 'back' }, { ...PLACES_NEXT, key: 'next' }]

export function drawPlaces(c: CanvasRenderingContext2D, page: PlacesPage, at: number, of: number, here: string, picture: PlacePicture) {
  c.save()
  c.textBaseline = 'alphabetic'
  for (const { place, rect: { x, y, width, height } } of placesLayout(page.places)) {
    const art = picture(place)
    c.save()
    c.beginPath(); c.rect(x, y, width, height); c.clip()
    if (art) {
      const scale = Math.max(width / art.width, height / art.height), w = width / scale, h = height / scale
      c.drawImage(art, (art.width - w) / 2, (art.height - h) * 0.4, w, h, x, y, width, height)
    } else {
      const shade = c.createLinearGradient(x, y, x + width * 0.4, y + height)
      shade.addColorStop(0, place.color); shade.addColorStop(1, '#170f24')
      c.fillStyle = shade; c.fillRect(x, y, width, height)
    }
    c.fillStyle = 'rgba(12, 8, 18, 0.78)'; c.fillRect(x, y + height - 27, width, 27)
    c.textAlign = 'center'; c.font = 'bold 19px sans-serif'; c.fillStyle = place.id === here ? '#65e6cf' : '#ffffff'
    c.fillText(place.name, x + width / 2, y + height - 8, width - 10)
    c.restore()
    if (place.id === here) { c.strokeStyle = '#65e6cf'; c.lineWidth = 5; c.strokeRect(x + 2, y + 2, width - 4, height - 4) }
  }
  c.textAlign = 'center'
  for (const [{ x, y, width, height }, label] of [[PLACES_BACK, '◀'], [PLACES_NEXT, '▶']] as const) {
    c.fillStyle = '#28566a'; c.fillRect(x, y, width, height)
    c.fillStyle = '#ffffff'; c.font = 'bold 24px sans-serif'; c.fillText(label, x + width / 2, y + 30)
  }
  c.fillStyle = '#ffffff'; c.font = 'bold 24px sans-serif'; c.fillText(page.title, 384, 481, 420)
  c.fillStyle = '#a6c5d8'; c.font = '17px sans-serif'; c.fillText(`${at + 1} of ${of}`, 384, 502)
  c.restore()
}
