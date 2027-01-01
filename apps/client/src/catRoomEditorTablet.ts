import type { CatBoxMeasure, CatWalls } from '../../../packages/hidden-worlds/cat-room-layout.ts'
import type { CatRoomEditor } from './catRoomEditor.ts'

export const CAT_EDIT_ENTRY={x:190,y:462,width:190,height:42}
type Rect=typeof CAT_EDIT_ENTRY
type Button=(label:string,x:number,y:number,width:number,height:number,active?:boolean,disabled?:boolean,size?:number)=>void
type Row=Rect&{label:string;run:()=>void;active?:boolean;disabled?:boolean}
const measures:readonly [CatBoxMeasure,string][]=[['width','Width'],['height','Height'],['depth','Depth'],['x','Left / right'],['y','Lift'],['z','Front / back']]
const walls:readonly [keyof CatWalls,string][]=[['left','Left wall'],['right','Right wall'],['front','Front wall'],['back','Back wall'],['ceiling','Ceiling']]
const hit=(r:Rect,x:number,y:number)=>x>=r.x&&x<r.x+r.width&&y>=r.y&&y<r.y+r.height
export const catEditEntryAt=(x:number,y:number)=>hit(CAT_EDIT_ENTRY,x,y)
export function catEditorRows(editor:CatRoomEditor,back:()=>void) {
  const s=editor.view(), rows:Row[]=[]
  const row=(label:string,x:number,y:number,width:number,height:number,run:()=>void,disabled=false,active=false)=>{
    rows.push({label,x,y,width,height,run,disabled,active})
  }
  row('Back',32,157,96,43,back)
  row(s.editingWalls?'Edit boxes':'Edit walls',142,157,124,43,()=>editor.tab(),false,s.editingWalls)
  if(s.editingWalls) {
    walls.forEach(([side],i)=>{
      const x=32+i%2*360,y=268+Math.floor(i/2)*53
      row('-',x,y,62,43,()=>editor.bumpWall(side,-1))
      row('+',x+282,y,62,43,()=>editor.bumpWall(side,1))
    })
  } else {
  row('Add box',280,157,106,43,()=>editor.add(),s.boxes>=32)
  row('Previous',400,157,116,43,()=>editor.select(-1),s.boxes<2)
  row('Next',530,157,74,43,()=>editor.select(1),s.boxes<2)
  row('Remove',618,157,118,43,()=>editor.remove(),!s.box)
  if(s.box) {
    row(s.box.solid?'Solid · make open':'Open · make solid',420,214,316,40,()=>editor.toggle(),false,s.box.solid)
    measures.forEach(([axis],i)=>{
      const x=32+i%2*360,y=268+Math.floor(i/2)*53
      row('-',x,y,62,43,()=>editor.bump(axis,-1))
      row('+',x+282,y,62,43,()=>editor.bump(axis,1))
    })
  }
  }
  row('Save layout',32,454,223,48,()=>editor.save(),false,s.dirty)
  row('Load last save',272,454,224,48,()=>editor.load())
  row('Export saved',513,454,223,48,()=>editor.exportSaved())
  return rows
}
export function drawCatRoomEditor(c:CanvasRenderingContext2D,button:Button,editor:CatRoomEditor,back:()=>void){
  const view=editor.view()
  for(const r of catEditorRows(editor,back))button(r.label,r.x,r.y,r.width,r.height,r.active,r.disabled,22)
  c.save();c.textAlign='left';c.fillStyle='#f4f1ee';c.font='bold 23px sans-serif'
  if(view.editingWalls) {
    c.fillText('Room envelope · wall positions in metres',32,242,700)
    c.font='21px sans-serif'
    walls.forEach(([side,label],i)=>{
      const x=109+i%2*360,y=296+Math.floor(i/2)*53
      c.fillText(label+' '+view.walls[side].toFixed(2)+' m',x,y,190)
    })
  } else {
  c.fillText(view.box?'Box '+(view.selected+1)+' of '+view.boxes:'No boxes yet · Add box to start',32,242,370)
  if(view.box) {
    c.font='21px sans-serif'
    measures.forEach(([axis,label],i)=>{
      const x=109+i%2*360,y=296+Math.floor(i/2)*53
      c.fillText(label+' '+view.box![axis].toFixed(2)+' m',x,y,190)
    })
  }
  }
  c.font='19px sans-serif';c.fillStyle='#a9d9e5'
  c.fillText(view.status,32,441,704)
  c.restore()
}
export function pressCatRoomEditor(editor:CatRoomEditor,back:()=>void,x:number,y:number){
  const r=catEditorRows(editor,back).find(e=>hit(e,x,y))
  if(!r)return false
  if(!r.disabled)r.run()
  return true
}
