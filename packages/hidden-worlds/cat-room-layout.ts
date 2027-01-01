import { CAT_ARRIVAL, CAT_ROOM } from './cat-room-starter.ts'

export const CAT_LAYOUT_LIMIT=32
export const CAT_LAYOUT_KEY='holodeck.cat-room-starter.layout.v1'
export type CatBox={ x:number; y:number; z:number; width:number; height:number; depth:number; solid:boolean }
export type CatWalls={left:number;right:number;front:number;back:number;ceiling:number}
export type CatLayout={walls:CatWalls;boxes:CatBox[]}
export const CAT_WALLS:CatWalls={left:-CAT_ROOM.width/2,right:CAT_ROOM.width/2,front:-CAT_ROOM.depth/2,back:CAT_ROOM.depth/2,ceiling:CAT_ROOM.height}
export const roomHasPoint=(w:CatWalls,x:number,z:number,margin=0)=>x>=w.left-margin&&x<=w.right+margin&&z>=w.front-margin&&z<=w.back+margin
export type CatBoxMeasure=Exclude<keyof CatBox,'solid'>
const fields=['x','y','z','width','height','depth'] as const
const finite=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)
const near=(a:number,b:number,r:number)=>Math.abs(a-b)<r
export const catBoxContains=(p:CatBox,x:number,y:number,z:number,rad=0,body=0)=>
  near(p.x,x,p.width/2+rad)&&near(p.z,z,p.depth/2+rad)&&y<p.y+p.height&&y+body>p.y

export function validCatWalls(v:unknown):v is CatWalls {
  if(!v||typeof v!=='object')return false
  const w=v as CatWalls
  return [w.left,w.right,w.front,w.back,w.ceiling].every(finite)&&
    w.left>=-5&&w.left<=-2.78&&w.right>=1.88&&w.right<=5&&
    w.front>=-5&&w.front<=-2.32&&w.back>=2.03&&w.back<=5&&
    w.ceiling>=2.05&&w.ceiling<=4
}

export function validCatBox(box: unknown,w=CAT_WALLS): box is CatBox {
  if(!box||typeof box!=='object')return false
  const p=box as CatBox
  if(typeof p.solid!=='boolean'||!fields.every(k=>finite(p[k]))||Math.min(p.width,p.height,p.depth)<.1)return false
  if(!roomHasPoint(w,p.x-p.width/2,p.z-p.depth/2,1e-6)||!roomHasPoint(w,p.x+p.width/2,p.z+p.depth/2,1e-6)||
    p.y<0||p.y+p.height>w.ceiling+1e-6)return false
  const [x,,zw]=CAT_ARRIVAL.position
  return !p.solid||!catBoxContains(p,x,0,zw-CAT_ROOM.center[2],.38,1.85)
}

export function decodeCatLayout(raw:string|null):CatLayout|null {
  if(raw===null)return {walls:{...CAT_WALLS},boxes:[]}
  if(raw.length>16384)return null
  try {
    const data=JSON.parse(raw)
    const w=data?.version===1?CAT_WALLS:data?.version===2?data.walls:null
    if(!validCatWalls(w)||!Array.isArray(data.boxes)||data.boxes.length>CAT_LAYOUT_LIMIT||!data.boxes.every((p:unknown)=>validCatBox(p,w)))return null
    const {left,right,front,back,ceiling}=w
    return {walls:{left,right,front,back,ceiling},boxes:data.boxes.map(({x,y,z,width,height,depth,solid}:CatBox)=>({x,y,z,width,height,depth,solid}))}
  } catch {return null}
}
export const encodeCatLayout=(boxes:readonly CatBox[],walls=CAT_WALLS)=>JSON.stringify({version:2,walls,boxes})
