// The tablet's page for the room the toys are in: one button that finds it, then says yes to
// all of it, and a smaller one for each part. Pure layout; arRoomToys.ts does the work.
type Rect = { x: number; y: number; width: number; height: number }
export type ArRoomPart = { id: string; name: string; on: boolean; /** They are looking at it. */ seen: boolean }
export type ArRoomControl = { phase: 'off' | 'looking' | 'found' | 'on'; /** What there is, or what to do, in a line. */ line: string; parts: readonly ArRoomPart[]; press(): void; flip(id: string): void }
export type ArRoomPress = { kind: 'main' | 'back' } | { kind: 'part'; id: string }
export type ArRoomSpot = Rect & { label: string; active: boolean; small: boolean; press: ArRoomPress }

const MAIN: Rect = { x: 32, y: 150, width: 704, height: 58 }, BACK: Rect = { x: 32, y: 456, width: 704, height: 46 }
export const AR_ROOM_LINE = { x: 32, y: 236 } as const
const ACROSS = 4, DOWN = 4, TOP = 252
/** As many parts as the page has room for. */
export const AR_ROOM_PARTS = ACROSS * DOWN
export const arRoomLabel = ({ phase, parts }: Pick<ArRoomControl, 'phase' | 'parts'>) =>
  phase === 'off' ? 'Find my room' : phase === 'looking' ? 'Looking for your room · tap to stop' : phase === 'found' ? `Use all ${parts.length} for toys` : 'Stop using my room'
/** What the button that leads here says. */
export const arRoomEntry = ({ phase, parts }: Pick<ArRoomControl, 'phase' | 'parts'>) => phase === 'on' ? `Room: ${parts.filter(part => part.on).length} on ▸` : 'Room for toys ▸'
export function arRoomSpots(state: ArRoomControl): ArRoomSpot[] {
  const gap = 8, width = (704 - gap * (ACROSS - 1)) / ACROSS, height = 42
  return [
    { ...MAIN, label: arRoomLabel(state), active: state.phase === 'found' || state.phase === 'on', small: false, press: { kind: 'main' } },
    ...(state.phase === 'on' || state.phase === 'found' ? state.parts : []).slice(0, AR_ROOM_PARTS).map((part, i): ArRoomSpot => ({
      x: 32 + (i % ACROSS) * (width + gap), y: TOP + Math.floor(i / ACROSS) * (height + gap), width, height,
      label: (part.seen ? '👁 ' : '') + part.name + (part.on ? '' : ': off'), active: part.on, small: true, press: { kind: 'part', id: part.id },
    })),
    { ...BACK, label: '← Room comfort', active: false, small: false, press: { kind: 'back' } },
  ]
}
export const arRoomAt = (state: ArRoomControl, x: number, y: number): ArRoomPress | null =>
  arRoomSpots(state).find(s => x >= s.x && x < s.x + s.width && y >= s.y && y < s.y + s.height)?.press ?? null
