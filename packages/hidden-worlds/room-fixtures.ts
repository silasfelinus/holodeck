// Invented rooms only. Coordinates deliberately do not reproduce any home.
import type { RoomBox, RoomInput, RoomPlane } from './room-model.ts'
const shell=(w:number,d:number,h=2.5):RoomPlane[]=>[
  {id:'floor',label:'floor',center:[0,0,0],normal:[0,1,0],width:w,height:d,u:[1,0,0]},
  {id:'ceiling',label:'ceiling',center:[0,h,0],normal:[0,-1,0],width:w,height:d,u:[1,0,0]},
  {id:'north',label:'wall',center:[0,h/2,d/2],normal:[0,0,-1],width:w,height:h,u:[1,0,0]},
  {id:'south',label:'wall',center:[0,h/2,-d/2],normal:[0,0,1],width:w,height:h,u:[1,0,0]},
  {id:'east',label:'wall',center:[w/2,h/2,0],normal:[-1,0,0],width:d,height:h,u:[0,0,1]},
  {id:'west',label:'wall',center:[-w/2,h/2,0],normal:[1,0,0],width:d,height:h,u:[0,0,1]},
]
const table:RoomBox={id:'table',label:'table',center:[0,.38,0],size:[1.3,.76,.8],tags:['wood','platform']}
const chair:RoomBox={id:'chair',label:'chair',center:[1.05,.25,0],size:[.45,.5,.45],tags:['seat']}
const couch:RoomBox={id:'couch',label:'couch',center:[-1.2,.35,-.8],size:[.85,.7,1.5],tags:['fabric']}
export const ROOM_FIXTURES: Record<string,RoomInput>={
  tidy:{seed:11,planes:shell(4.5,4),boxes:[table,chair,couch]},
  cluttered:{seed:12,planes:shell(4.5,4),boxes:[table,chair,couch,{id:'chest',label:'storage',center:[1.4,.45,-1.2],size:[.6,.9,.6]},{id:'stool',label:'stool',center:[-.3,.2,1.3],size:[.4,.4,.4],yaw:.4}]},
  narrow:{seed:13,planes:shell(2,6),boxes:[{...table,center:[0,.38,-1.6],size:[1.2,.76,.65]},{...chair,center:[0,.25,1.2]}]},
  floorOnly:{seed:14,planes:[shell(4,4)[0]!]},
  missedFurniture:{seed:15,planes:shell(4.5,4),boxes:[couch]},
}
