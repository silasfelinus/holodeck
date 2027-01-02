import { ROOM_SIDES, type VirtualDistances, type VirtualSide } from '../../../packages/hidden-worlds/virtual-toy-room.ts'
// The tablet's page for the room the toys are in: one button that finds it, then says yes to
// all of it, and a smaller one for each part. Pure layout; arRoomToys.ts does the work.
type Rect = { x: number; y: number; width: number; height: number }
export type ArRoomPart = { id: string; name: string; on: boolean; /** They are looking at it. */ seen: boolean }
export type VirtualWallAction = {kind:'open'|'close'|'capture'|'confirm'|'remove'}|{kind:'distance'; side:VirtualSide;delta:number}
export type VirtualWallControl = {page:boolean;phase:'off'|'preview'|'active';distances:VirtualDistances;canCapture:boolean;line:string;act(action:VirtualWallAction):void}
export type ArRoomControl = { phase: 'off' | 'looking' | 'found' | 'on'; /** What there is, or what to do, in a line. */ line: string; parts: readonly ArRoomPart[]; practice?:VirtualWallControl; press(): void; flip(id: string): void }
export type ArRoomPress = { kind: 'main' | 'back' } | { kind: 'part'; id: string } | {kind:'virtual';action:VirtualWallAction}
export type ArRoomSpot = Rect & { label: string; active: boolean; small: boolean; press: ArRoomPress }

const MAIN: Rect = { x: 32, y: 150, width: 704, height: 58 }, BACK: Rect = { x: 32, y: 456, width: 704, height: 46 }
export const AR_ROOM_LINE = { x: 32, y: 236 } as const
const ACROSS = 4, DOWN = 4, TOP = 252
/** As many parts as the page has room for. */
export const AR_ROOM_PARTS = ACROSS * DOWN
export const arRoomLabel = ({ phase, parts }: Pick<ArRoomControl, 'phase' | 'parts'>) =>
  phase === 'off' ? 'Use detected room for toys' : phase === 'looking' ? 'Looking for your room · tap to stop' : phase === 'found' ? `Use all ${parts.length} for toys` : 'Stop using my room'
/** What the button that leads here says. */
export const arRoomEntry = ({ phase, parts }: Pick<ArRoomControl, 'phase' | 'parts'>) => phase === 'on' ? `Room: ${parts.filter(part => part.on).length} on ▸` : 'Room for toys ▸'
export function arRoomSpots(state: ArRoomControl): ArRoomSpot[] {
  const practice=state.practice
  if(practice?.page) {
    const spot=(x:number,y:number,width:number,label:string,action:VirtualWallAction,active=false):ArRoomSpot=>({
      x,y,width,height:46,label,active,small:true,press:{kind:'virtual',action},
    })
    return [
      spot(32,151,345,practice.canCapture?(practice.phase==='off'?'Preview from here':'Re-anchor preview'):'Aim level with tracking',{kind:'capture'}),
      ...ROOM_SIDES.flatMap((side,i)=>{
        const x=32+(i%2)*354,y=257+Math.floor(i/2)*66
        const name=side[0]!.toUpperCase()+side.slice(1), metres=practice.distances[side]
        return [spot(x,y,59,'−',{kind:'distance',side,delta:-.25}),spot(x+67,y,211,name+' · '+metres.toFixed(2)+' m',{kind:'distance',side,delta:0}),spot(x+286,y,59,'+',{kind:'distance',side,delta:.25})]
      }),
      ...(practice.phase==='preview'?[spot(32,386,345,'Use virtual walls',{kind:'confirm'},true)]:[]),
      ...(practice.phase!=='off'?[spot(390,386,345,'Remove virtual walls',{kind:'remove'})]:[]),
      spot(32,456,704,'← Room for toys',{kind:'close'}),
    ]
  }
  const gap = 8, width = (704 - gap * (ACROSS - 1)) / ACROSS, height = 42
  return [
    { ...MAIN, label: arRoomLabel(state), active: state.phase === 'found' || state.phase === 'on', small: false, press: { kind: 'main' } },
    ...(state.phase === 'on' || state.phase === 'found' ? state.parts : []).slice(0, AR_ROOM_PARTS).map((part, i): ArRoomSpot => ({
      x: 32 + (i % ACROSS) * (width + gap), y: TOP + Math.floor(i / ACROSS) * (height + gap), width, height,
      label: (part.seen ? '👁 ' : '') + part.name + (part.on ? '' : ': off'), active: part.on, small: true, press: { kind: 'part', id: part.id },
    })),
    ...(practice?[{...BACK,x:390,width:346,label:'Virtual walls ▸',active:practice.phase==='active',small:false,press:{kind:'virtual',action:{kind:'open'}}} as ArRoomSpot]:[]),
    { ...BACK, width:practice?346:704, label: '← Room comfort', active: false, small: false, press: { kind: 'back' } },
  ]
}
export const arRoomAt = (state: ArRoomControl, x: number, y: number): ArRoomPress | null =>
  arRoomSpots(state).find(s => x >= s.x && x < s.x + s.width && y >= s.y && y < s.y + s.height)?.press ?? null
