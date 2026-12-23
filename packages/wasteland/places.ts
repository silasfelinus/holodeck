// Where Zuzu's games are played now (owner direction 2026-12-23: "We should have the
// Zuzu content there"): each at a place in Dustwater Crossing that belongs to it. The
// city's test counts these with its own, so no game is ever without an address.
import type { Vec3 } from './cast.ts'
import { GULCH } from './gulch.ts'
import { RANGE } from './range.ts'

const E = Math.PI / 2, S = Math.PI, W = -Math.PI / 2
export type WastePlaceId = 'showdown' | 'ghost-trail' | 'pinball' | 'shifting-lands' | 'gamebook' | 'emperor' | 'gallery' | 'shootout' | 'rift'
/** `yaw` is the way the picture looks; `lean` how far it lies back, a quarter turn being flat on a table. */
export type Screen = { at: Vec3; yaw: number; width: number; lean: number }
export type WastePlace = {
  id: WastePlaceId; name: string; line: string; game?: string; screen?: Screen
  /** Where somebody stands to be at it, and what they look at. */
  feet: Vec3; look: Vec3
  /** Kind Robots' own picture for its card, without the ending. */
  art?: string
  /** What the signpost calls it. */
  board: string
}
const M = GULCH.mid
export const WASTE_PLACES: readonly WastePlace[] = [
  { id: 'shifting-lands', name: 'Zuzu Shifting Lands', line: 'Five lands that will not hold still', game: 'zuzu-shifting-lands', screen: { at: [-12.8, 0.99, -20.5], yaw: E, width: 1.75, lean: 1.12 }, feet: [-11.1, 0, -20.5], look: [-12.8, 0.9, -20.5], art: 'images/channels/arcade/zuzu-shifting-lands', board: 'SHIFTING LANDS' },
  { id: 'showdown', name: 'Zuzu Showdown', line: 'Nine fighters, one koala', game: 'zuzu-showdown', screen: { at: [18.72, 1.97, -19.5], yaw: W, width: 3.9, lean: 0 }, feet: [14.4, 0, -19.5], look: [18.7, 1.9, -19.5], art: 'zuzu-showdown-art/hall-card', board: 'SHOWDOWN' },
  { id: 'pinball', name: 'Zuzu Pinball', line: 'The Last Bell, on a full tilt', game: 'zuzu-pinball', screen: { at: [-12.7, 1.42, -13.08], yaw: 0, width: 1.5, lean: 0.24 }, feet: [-12.7, 0, -11.4], look: [-12.7, 1.4, -13.1], art: 'zuzu-pinball/last-bell-cover', board: 'PINBALL' },
  { id: 'ghost-trail', name: 'Zuzu Ghost Trail', line: 'A lantern and a haunted path', game: 'zuzu-ghost-trail', screen: { at: [-8.5, 1.72, 22.5], yaw: E, width: 2.9, lean: 0 }, feet: [-4.9, 0, 22.5], look: [-8.5, 1.7, 22.5], art: 'images/arcade/games/zuzu-ghost-trail-title', board: 'GHOST TRAIL' },
  { id: 'gamebook', name: 'Zuzu Gamebook', line: 'The bell that never rang', game: 'zuzu-gamebook', screen: { at: [0, 1.27, 43.9], yaw: S, width: 1.5, lean: 0.62 }, feet: [0, 0, 42.2], look: [0, 1.3, 43.9], art: 'zuzu-gamebook/scenes/waterhole', board: 'THE BELL' },
  { id: 'emperor', name: 'Emperor of Dust', line: 'Fifty days, one fortress', game: 'emperor-of-dust', screen: { at: [-45.72, 2.12, 1], yaw: E, width: 4.2, lean: 0 }, feet: [-41.6, 0, 1], look: [-45.7, 2.1, 1], art: 'images/channels/arcade/emperor-of-dust', board: 'FIFTY DAYS' },
  { id: 'gallery', name: 'Dustwater Shooting Gallery', line: 'Shoot the crooked, spare the neighbours', feet: [11.9, 0, RANGE.mid], look: [RANGE.end, 1.65, RANGE.mid], board: 'GALLERY' },
  { id: 'shootout', name: 'Boot Hill', line: 'It is not as full as it was', feet: [12, 0, M], look: [30, 1.5, M], board: 'BOOT HILL' },
  { id: 'rift', name: 'Slime City', line: 'Back through the accident', feet: [0, 0, -40.6], look: [0, 1.7, -45], board: 'SLIME CITY' },
]
export const wastePlace = (id: WastePlaceId) => WASTE_PLACES.find(place => place.id === id)!
/** The post by the road in: a board for every place, on the side its place lies and in the order somebody comes to them. */
export const POST = { at: [3.5, 0, -36.2] as Vec3, yaw: S, wide: 2.3, tall: 0.31, foot: 0.72, step: 0.36 }
export type PostBoard = { place: WastePlace; at: Vec3; metres: number; text: string; left: boolean }
export function postBoards(): PostBoard[] {
  const [px, , pz] = POST.at, far = (p: WastePlace) => Math.hypot(p.feet[0] - px, p.feet[2] - pz)
  return [...WASTE_PLACES].sort((a, b) => far(b) - far(a)).map((place, i) => {
    // Read from the south, east is to the right.
    const left = place.feet[0] < px, metres = Math.round(far(place) / 5) * 5
    return { place, left, metres, at: [px + (left ? -0.22 : 0.22), POST.foot + i * POST.step + POST.tall / 2, pz - 0.13] as Vec3, text: left ? `< ${place.board}` : `${place.board} >` }
  })
}
