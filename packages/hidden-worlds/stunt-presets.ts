import { openCatPlayground } from './cat-playground.ts'
import { openReluctantPinball } from './reluctant-pinball.ts'
import { PRACTICE_WALL } from './plumber-controller.ts'
import type { RoomPlane } from './room-model.ts'
import { parseLevel } from './stunt-layout.ts'
import type { Level } from './stunt-layout.ts'

export const STUNT_PRESETS = {
  'cat-room-playground': {
    name:'Cat Room Playground',
    hint:'No timer. Follow the ramps and ropes, or use the gold rings to climb, swing and swim.',
  },
  'reluctant-pinball': {
    name:'The Reluctant Pinball',
    hint:'Walk left into the clear ball. Hold left or right at the fork, flip her up into the target, and the car wash opens.',
  },
  warmup: {
    name: 'Wall-to-Pad Warm-up',
    hint: 'Jump toward the right wall. Let go as she rebounds and drift onto the red pad.',
    start: [1.18,0],
    pad: [.77,0],
  },
  cannon: {
    name: 'Across the Big Top',
    hint: 'Enter the cannon, aim, then launch across the room. Straight ahead lines up with the red pad.',
    start: [-1.19,0],
    pad: [.90,0],
  },
  corner: {
    name: 'Two-Wall Rebound',
    hint: 'Jump diagonally forward and right into the corner. After both rebounds, steer back and left toward the red pad.',
    start: [1.03,.85],
    pad: [.64,.74],
  },
} as const
export type StuntPreset = keyof typeof STUNT_PRESETS

export function openStuntPreset(id: StuntPreset): Level {
  if (id === 'cat-room-playground') return openCatPlayground()
  if (id === 'reluctant-pinball') return openReluctantPinball()
  const spec=STUNT_PRESETS[id]
  return parseLevel({version:1,name:spec.name,start:[...spec.start],
    pieces:[{id:'finish-pad',kind:'crash',x:spec.pad[0],y:0,z:spec.pad[1],turn:0},
      ...(id === 'cannon' ? [{id:'stunt-cannon',kind:'cannon',x:-1.01,y:0,z:0,turn:1}] : [])]})
}

export function stuntRoomWalls(): RoomPlane[] {
  return [
    { id:'back',label:'wall',center:[0,.5,PRACTICE_WALL],normal:[0,0,-1],width:3,height:1 },
    { id:'left',label:'wall',center:[-PRACTICE_WALL,.5,0],normal:[1,0,0],width:3,height:1 },
    { id:'right',label:'wall',center:[PRACTICE_WALL,.5,0],normal:[-1,0,0],width:3,height:1 },
  ]
}
