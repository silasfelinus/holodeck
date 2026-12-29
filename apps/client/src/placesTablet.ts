// The tablet's Places tab (Conductor holodeck/t-153; the owner on 2026-12-23: "We need
// a teleportation tab on the tablet anyway. We should be able to teleport to any main
// locale"): a picture for every place there is, the main ones first, then the city's
// streets. The same list as the page's (placesList.ts). Layout, drawing and hit test only.
import type { ListedPlace, PlaceGroup } from './placesList.ts'
import { MUSIC_WORLDS } from './placesList.ts'
import type { WayWorld } from '../../../packages/resonance/wayfinding.ts'
import { drawMap, mapAt, mapSpots } from './wayDraw.ts'
import type { WayNow, You } from './wayDraw.ts'

/** The music world somebody is in, what there is to say of it, and where they are. */
export type WorldHere = { world: WayWorld; now: WayNow; you: You | null }

export type PlacesControls = {
  groups: readonly PlaceGroup[] | (() => readonly PlaceGroup[])
  /** The id of the place somebody is in, if it is on the list. */
  here(): string
  go(id: string): void
  /** In a music world: its map comes first on the tab (Conductor resonance-worlds t-029). */
  world?(): WorldHere | null
  /** A press on the map's music player, or on its screen. */
  way?(what: 'player' | 'screen'): void
}
/** A picture that can be drawn, or null while there is none. */
export type PlacePicture = (place: ListedPlace) => CanvasImageSource & { width: number; height: number } | null
export type Rect = { x: number; y: number; width: number; height: number }

/** Everything under the tabs of the 768 x 512 face but the row that turns the page. */
const VIEW: Rect = { x: 32, y: 158, width: 704, height: 296 }, GAP = 8
export const PLACES_BACK: Rect = { x: 32, y: 462, width: 130, height: 42 }
export const PLACES_NEXT: Rect = { x: 606, y: 462, width: 130, height: 42 }
const MOST = 12

export type PlacesPage = { title: string; places: readonly ListedPlace[]; /** The map of this world, with the other ones beside it. */ here?: WorldHere; catalog?: { tiles: readonly { place: ListedPlace; rect: Rect }[]; headings: readonly { text: string; y: number }[]; offset: number; max: number } }
/** In a music world: its map, large, and a picture of each of the others. */
export const worldPage = (here: WorldHere): PlacesPage => ({ title: here.world.name, places: MUSIC_WORLDS.filter(p => p.id !== here.world.id), here })
export const PLACES_SCROLL_STEP = 196
export const PLACES_MAP: Rect = { x: VIEW.x, y: VIEW.y, width: VIEW.height, height: VIEW.height }
/** What of the map changes it: a step or a turn, not a sway. */
export const worldNow = (here: WorldHere | null | undefined) => here ? [here.world.id, here.now.screen.at, here.now.screen.on, here.you && [Math.round(here.you.x * 2), Math.round(here.you.z * 2), Math.round(here.you.yaw * 8)]].join('|') : ''
/** One group a page; a group too long for one takes more. */
export function placesPages(groups: readonly PlaceGroup[]): PlacesPage[] {
  return groups.flatMap(({ title, places }) => Array.from({ length: Math.ceil(places.length / MOST) }, (_, i) => ({ title, places: places.slice(i * MOST, (i + 1) * MOST) })))
}
/** Where each picture is: fewer places have larger ones, and beside a map they stand over one another. */
export function placesLayout(places: readonly ListedPlace[], map = false): { place: ListedPlace; rect: Rect }[] {
  if (map) { const x = VIEW.x + VIEW.height + 14, height = (VIEW.height - (places.length - 1) * GAP) / places.length; return places.map((place, i) => ({ place, rect: { x, y: VIEW.y + i * (height + GAP), width: VIEW.x + VIEW.width - x, height } })) }
  const columns = places.length <= 6 ? 3 : 4, rows = Math.max(1, Math.ceil(places.length / columns))
  const width = (VIEW.width - (columns - 1) * GAP) / columns, height = Math.min(200, (VIEW.height - (rows - 1) * GAP) / rows)
  return places.map((place, i) => ({ place, rect: { x: VIEW.x + i % columns * (width + GAP), y: VIEW.y + Math.floor(i / columns) * (height + GAP), width, height } }))
}
/** Continuous catalog geometry. Selection and drawing share the same clipped rows. */
export function placesCatalog(groups: readonly PlaceGroup[], scroll: number): PlacesPage {
  const width = (VIEW.width - 3 * GAP) / 4, height = (VIEW.height - 2 * GAP) / 3
  const tiles: { place: ListedPlace; rect: Rect }[] = [], headings: { text: string; y: number }[] = []
  let y = VIEW.y
  for (const [i, group] of groups.entries()) {
    if (!group.places.length) continue
    if (i > 0) { headings.push({ text: group.title, y: y + 21 }); y += 36 }
    for (const [j, place] of group.places.entries()) {
      tiles.push({ place, rect: { x: VIEW.x + j % 4 * (width + GAP), y: y + Math.floor(j / 4) * (height + GAP), width, height } })
    }
    y += Math.ceil(group.places.length / 4) * (height + GAP) + 10
  }
  const max = Math.max(0, y - VIEW.y - VIEW.height), offset = Math.max(0, Math.min(max, Number.isFinite(scroll) ? scroll : 0))
  const visible = tiles.map(({ place, rect }) => ({ place, rect: { ...rect, y: rect.y - offset } })).filter(({ rect }) => rect.y < VIEW.y + VIEW.height && rect.y + rect.height > VIEW.y)
  const labels = headings.map(label => ({ ...label, y: label.y - offset })).filter(label => label.y > VIEW.y && label.y < VIEW.y + VIEW.height)
  return { title: 'Places', places: visible.map(({ place }) => place), catalog: { tiles: visible, headings: labels, offset, max } }
}
const pageLayout = (page: PlacesPage) => page.catalog?.tiles ?? placesLayout(page.places, !!page.here)
export const inPlacesCatalog = ({ x, y }: { x: number; y: number }) => within(VIEW, x, y)
const within = ({ x, y, width, height }: Rect, px: number, py: number) => px >= x && px < x + width && py >= y && py < y + height
/** What a press at this pixel means: a place, the page before or after, or nothing. */
export function placesAt(page: PlacesPage, x: number, y: number): { go: string } | { turn: 1 | -1 } | { way: 'player' | 'screen' } | null {
  if (within(PLACES_BACK, x, y)) return { turn: -1 }
  if (within(PLACES_NEXT, x, y)) return { turn: 1 }
  const on = (!page.catalog || within(VIEW, x, y)) ? pageLayout(page).find(({ rect }) => within(rect, x, y)) : undefined, way = page.here && mapAt(page.here.world, page.here.now, PLACES_MAP, x, y)
  return on ? (on.place.preview ? null : { go: on.place.id }) : way ? { way } : null
}

/** Everything there is to press, for a highlight a thumbstick moves. */
export const placesSpots = (page: PlacesPage) => [...pageLayout(page).filter(({ place }) => !place.preview).map(({ place, rect }) => ({ ...rect, y: page.catalog ? Math.max(VIEW.y, rect.y) : rect.y, height: page.catalog ? Math.min(VIEW.y + VIEW.height, rect.y + rect.height) - Math.max(VIEW.y, rect.y) : rect.height, key: place.id })), ...(page.here ? mapSpots(page.here.world, page.here.now, PLACES_MAP) : []), { ...PLACES_BACK, key: 'back' }, { ...PLACES_NEXT, key: 'next' }]

export function drawPlaces(c: CanvasRenderingContext2D, page: PlacesPage, at: number, of: number, here: string, picture: PlacePicture) {
  c.save()
  c.textBaseline = 'alphabetic'
  if (page.here) drawMap(c, page.here.world, PLACES_MAP, page.here.now, page.here.you)
  c.save()
  if (page.catalog) {
    c.beginPath(); c.rect(VIEW.x, VIEW.y, VIEW.width, VIEW.height); c.clip()
    c.textAlign = 'left'; c.font = 'bold 21px sans-serif'; c.fillStyle = '#c6eaf0'
    for (const heading of page.catalog.headings) c.fillText(heading.text, VIEW.x + 3, heading.y, VIEW.width - 8)
  }
  for (const { place, rect: { x, y, width, height } } of pageLayout(page)) {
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
    if (place.preview) {
      c.fillStyle = 'rgba(12,8,18,.86)'; c.fillRect(x, y + height - 51, width, 24)
      c.fillStyle = '#ebd6a8'; c.textAlign = 'center'; c.font = 'bold 14px sans-serif'
      c.fillText(place.line, x + width / 2, y + height - 35, width - 12)
    }
    c.fillStyle = 'rgba(12, 8, 18, 0.78)'; c.fillRect(x, y + height - 27, width, 27)
    c.textAlign = 'center'; c.font = 'bold 19px sans-serif'; c.fillStyle = place.id === here ? '#65e6cf' : '#ffffff'
    c.fillText(place.name, x + width / 2, y + height - 8, width - 10)
    c.restore()
    if (place.id === here) { c.strokeStyle = '#65e6cf'; c.lineWidth = 5; c.strokeRect(x + 2, y + 2, width - 4, height - 4) }
  }
  c.restore()
  c.textAlign = 'center'
  for (const [{ x, y, width, height }, label] of [[PLACES_BACK, '◀'], [PLACES_NEXT, '▶']] as const) {
    c.fillStyle = '#28566a'; c.fillRect(x, y, width, height)
    c.fillStyle = '#ffffff'; c.font = 'bold 24px sans-serif'; c.fillText(label, x + width / 2, y + 30)
  }
  c.fillStyle = '#ffffff'; c.font = 'bold 24px sans-serif'; c.fillText(page.title, 384, 481, 420)
  c.fillStyle = '#a6c5d8'; c.font = '17px sans-serif'; c.fillText(page.here ? 'Press ♪ to go to the music, ▶ for the screen' : page.catalog ? 'Scroll, drag or use the arrows' : `${at + 1} of ${of}`, 384, 502)
  c.restore()
}
