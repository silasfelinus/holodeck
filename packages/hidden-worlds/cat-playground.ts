import type { V3 } from './plumber-motion.ts'
import { parseLevel } from './stunt-layout.ts'
import type { Level } from './stunt-layout.ts'

export const CAT_STAGE_CEILING=2.85
export const CAT_PLAYGROUND_ID = 'cat-room-playground'

/** Authored positions in a fictional, tabletop-scale circus set; not mapped from a house. */
export const CAT_APPARATUS = {
  pole: {origin:[.94,0,.46],scale:.8,entry:[1.09,0,.46]},
  trapeze: {origin:[0,0,.94],scale:.70,entry:[0,0,.54]},
  pool: {origin:[.81,0,-.89],scale:.47,entry:[.81,0,-.35]},
} satisfies Record<'pole' | 'trapeze' | 'pool',{origin:V3;scale:number;entry:V3}>

export function openCatPlayground(): Level {
  return parseLevel({
    version:1,theme:'cat-playground',name:'Cat Room Playground',start:[-1.19,0],
    pieces:[
      {id:'cat-cannon',kind:'cannon',x:-1.01,y:0,z:0,turn:1},
      {id:'cat-cannon-pad',kind:'crash',x:.90,y:0,z:0,turn:0},
      {id:'cat-little-ramp',kind:'ramp',x:-1.03,y:0,z:.63,turn:0},
      {id:'cat-loft-step',kind:'platform',x:-1.02,y:.09,z:1.13,turn:0},
      {id:'cat-high-ledge',kind:'platform',x:.97,y:.24,z:1.12,turn:0},
      {id:'cat-high-dive',kind:'ceilingBoard',x:.81,y:0,z:-.09,turn:2},
      {id:'cat-spring',kind:'spring',x:0,y:0,z:-.47,turn:0},
      {id:'cat-balance-rope',kind:'rope',x:-.66,y:0,z:-.88,turn:1},
      {id:'cat-rope-pad',kind:'crash',x:-.61,y:0,z:-1.16,turn:1},
    ],
  })
}
