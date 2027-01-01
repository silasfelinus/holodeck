import { Color3, MeshBuilder, StandardMaterial, type Mesh, type Scene } from '@babylonjs/core'
import { CAT_ROOM, catRoomPoint } from '../../../packages/hidden-worlds/cat-room-starter.ts'
import { CAT_LAYOUT_KEY, CAT_LAYOUT_LIMIT, CAT_WALLS, catBoxContains, decodeCatLayout, encodeCatLayout, roomHasPoint, validCatBox, validCatWalls, type CatBox, type CatBoxMeasure, type CatWalls } from '../../../packages/hidden-worlds/cat-room-layout.ts'
import type { V3 } from '../../../packages/hidden-worlds/plumber-motion.ts'

export class CatRoomEditor {
  private boxes:CatBox[]=[]
  private walls={...CAT_WALLS}
  private editingWalls=false
  private meshes:Mesh[]=[]
  private selected=-1
  private dirty=false
  private editing=false
  private status='Saved only in this browser'
  private solid?:StandardMaterial
  private open?:StandardMaterial
  private selectedMaterial?:StandardMaterial
  constructor(private scene:Scene,private storage:()=>Storage,private player:()=>V3,private report:(status:string,count:number)=>void,private shell:(walls:CatWalls)=>void,private immersive:()=>boolean) {}
  contains(x:number,z:number,margin=.15){return roomHasPoint(this.walls,x,z-CAT_ROOM.center[2],margin)}
  tab(){this.editingWalls=!this.editingWalls;this.refresh()}
  private mats(){
    if(this.solid)return
    const make=(name:string,hex:string,alpha=1)=>{
      const m=new StandardMaterial('cat-layout-'+name,this.scene)
      m.diffuseColor=Color3.FromHexString(hex)
      m.emissiveColor=m.diffuseColor.scale(.21)
      m.alpha=alpha
      return m
    }
    this.solid=make('solid','#c88658')
    this.open=make('open','#5acbed',.34)
    this.selectedMaterial=make('selected','#ffdc80')
  }
  view(){return {editingWalls:this.editingWalls,walls:{...this.walls},boxes:this.boxes.length,selected:this.selected,box:this.boxes[this.selected],dirty:this.dirty,status:this.status}}
  show(editing:boolean){if(this.editing===editing)return;this.editing=editing;this.refresh()}
  private render(){
    this.mats()
    this.meshes.forEach(m=>m.dispose());this.meshes=[]
    this.boxes.forEach((p,i)=>{
      const m=MeshBuilder.CreateBox('cat-layout-'+i,{width:p.width,height:p.height,depth:p.depth},this.scene)
      m.position.copyFromFloats(...catRoomPoint(p.x,p.y+p.height/2,p.z))
      m.material=p.solid?(this.editing&&i===this.selected?this.selectedMaterial!:this.solid!):this.open!
      m.checkCollisions=p.solid
      m.isPickable=false
      m.setEnabled(p.solid||this.editing)
      if(this.editing&&i===this.selected){m.renderOutline=true;m.outlineColor=Color3.FromHexString('#ffdc80');m.outlineWidth=.012}
      this.meshes.push(m)
    })
    this.refresh()
  }
  private refresh(){
    this.meshes.forEach((m,i)=>{
      const p=this.boxes[i]!
      m.setEnabled(p.solid||this.editing)
      m.material=p.solid?(this.editing&&i===this.selected?this.selectedMaterial!:this.solid!):this.open!
      m.renderOutline=this.editing&&i===this.selected
      if(m.renderOutline){m.outlineColor=Color3.FromHexString('#ffdc80');m.outlineWidth=.012}
    })
    this.report(this.status,this.boxes.length)
  }
  private clearOfPlayer(p:CatBox){
    const [x,y,z]=this.player()
    return !p.solid||!this.contains(x,z)||!catBoxContains(p,x,y-1.65,z-CAT_ROOM.center[2],.35,2.0)
  }
  start(){try{this.load(false)}catch{/* empty starter stays usable */}}
  load(explicit=true){
    try {
      const raw=this.storage().getItem(CAT_LAYOUT_KEY)
      const layout=decodeCatLayout(raw)
      if(!layout){this.status='Saved layout could not be read';this.refresh();return}
      if(explicit&&(!this.canStand(layout.walls)||!layout.boxes.every(p=>this.clearOfPlayer(p)))){this.status='Step clear of the blocks before loading';this.refresh();return}
      this.walls=layout.walls;this.shell(this.walls)
      this.boxes=layout.boxes;this.selected=this.boxes.length?0:-1;this.dirty=false
      this.status=raw?'Saved layout loaded':'No saved layout on this browser'
      this.render()
    } catch {this.status='Browser storage is unavailable';this.refresh()}
  }
  save(){
    try {
      this.storage().setItem(CAT_LAYOUT_KEY,encodeCatLayout(this.boxes,this.walls))
      this.status='Saved in this browser';this.dirty=false
    } catch {this.status='Save failed; edits are still here'}
    this.refresh()
  }
  exportSaved(){
    try {
      const raw=this.storage().getItem(CAT_LAYOUT_KEY)
      const layout=raw===null?null:decodeCatLayout(raw)
      if(raw===null)this.status='Save a layout before exporting'
      else if(!layout)this.status='Saved layout could not be read'
      else if(this.immersive())this.status='Exit VR, then tap Export saved on the browser tablet'
      else {
        const url=URL.createObjectURL(new Blob([encodeCatLayout(layout.boxes,layout.walls)],{type:'application/json'}))
        const link=document.createElement('a')
        link.href=url;link.download='holodeck-cat-room-layout.json';link.hidden=true
        document.body.append(link)
        try {link.click();this.status='Download requested for the saved layout'}
        finally {link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),30_000)}
      }
    } catch {this.status='Could not export; your save is unchanged'}
    this.refresh()
  }
  private change(){
    this.status='Unsaved changes';this.dirty=true;this.render()
  }
  add(){
    if(this.boxes.length>=CAT_LAYOUT_LIMIT){this.status='32-piece limit reached';this.refresh();return}
    const open={x:0,y:0,z:0,width:.6,height:.6,depth:.6,solid:false}
    const i=this.boxes.length
    open.x=(i%5-2)*.62
    open.z=(Math.floor(i/5)%5-2)*.65
    this.boxes.push(open);this.selected=i;this.change()
  }
  select(step:number){
    if(this.boxes.length){this.selected=(this.selected+step+this.boxes.length)%this.boxes.length;this.refresh()}
  }
  remove(){
    if(this.selected<0)return
    this.boxes.splice(this.selected,1)
    this.selected=Math.min(this.selected,this.boxes.length-1);this.change()
  }
  private set(p:CatBox){
    if(!validCatBox(p,this.walls)){this.status='Keep the box inside the room and clear of the entrance';this.refresh();return}
    if(!this.clearOfPlayer(p)){this.status='Step clear before making this piece solid';this.refresh();return}
    this.boxes[this.selected]=p
    this.change()
  }
  private canStand(w:CatWalls){
    const [x,y,z]=this.player(), localZ=z-CAT_ROOM.center[2]
    if(!this.contains(x,z))return true
    return roomHasPoint(w,x,localZ,-.38)&&y+.24<=w.ceiling
  }
  bumpWall(side:keyof CatWalls,step:number){
    const w={...this.walls,[side]:Math.round((this.walls[side]+step*.1)*100)/100}
    if(!validCatWalls(w)||!this.boxes.every(p=>validCatBox(p,w))||!this.canStand(w)){
      this.status='That wall would crowd the entrance, a box, or you'
      this.refresh()
      return
    }
    this.walls=w;this.shell(w);this.change()
  }
  toggle(){const box=this.boxes[this.selected];if(box)this.set({...box,solid:!box.solid})}
  bump(axis:CatBoxMeasure,step:number){
    const box=this.boxes[this.selected]
    if(box)this.set({...box,[axis]:Math.round((box[axis]+step*.1)*100)/100})
  }
}
