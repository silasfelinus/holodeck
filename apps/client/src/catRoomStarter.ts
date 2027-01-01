import { Color3, MeshBuilder, StandardMaterial, type Mesh, type Scene } from '@babylonjs/core'
import { CAT_SOFA, catRoomPoint } from '../../../packages/hidden-worlds/cat-room-starter.ts'

import { CAT_WALLS, type CatWalls } from '../../../packages/hidden-worlds/cat-room-layout.ts'

/** A lightweight, opt-in layout that shares Holodeck's normal controls and tablet. */
export class CatRoomStarter {
  private floor?: Mesh
  private resizeShell?: (w:CatWalls)=>void
  setWalls(w:CatWalls){this.prepare();this.resizeShell!(w)}
  constructor(private scene: Scene) {}

  prepare() {
    if (this.floor) return this.floor
    const material = (name: string, color: string) => {
      const mat = new StandardMaterial('cat-starter-' + name, this.scene)
      mat.diffuseColor = Color3.FromHexString(color)
      mat.specularColor.set(.04, .04, .04)
      return mat
    }
    const wall = material('wall', '#D0C1B9'), trim = material('trim', '#9B736D')
    const fabric = material('sofa', '#666474'), cushions = material('cushions', '#828091')
    const wood = material('wood', '#926B52'), rug = material('rug', '#7E5F84')
    const box = (name: string, x: number, y: number, z: number, w: number, h: number, d: number, mat: StandardMaterial, collision = false) => {
      const mesh = MeshBuilder.CreateBox('cat-starter-' + name, { width:w,height:h,depth:d }, this.scene)
      mesh.position.copyFromFloats(...catRoomPoint(x,y,z))
      mesh.material = mat
      mesh.checkCollisions = collision
      mesh.isPickable = false
      return mesh
    }
    const floor = MeshBuilder.CreateGround('cat-starter-floor', { width:1, height:1 }, this.scene)
    floor.material = wood
    floor.checkCollisions = true
    this.floor = floor
    const ends=[-1,1].map(()=>box('end-wall',0,0,0,1,1,1,wall,true))
    const sides=[-1,1].map(()=>box('side-wall',0,0,0,1,1,1,wall,true))
    const endTrim=[-1,1].map(()=>box('end-trim',0,0,0,1,1,1,trim))
    const sideTrim=[-1,1].map(()=>box('side-trim',0,0,0,1,1,1,trim))
    const top=box('ceiling',0,0,0,1,1,1,wall,true)
    const fit=(m:Mesh,x:number,y:number,z:number,w:number,h:number,d:number)=>{
      m.position.copyFromFloats(...catRoomPoint(x,y,z));m.scaling.copyFromFloats(w,h,d);m.computeWorldMatrix(true)
    }
    this.resizeShell=({left,right,front,back,ceiling:h})=>{
      const w=right-left,d=back-front,x=(right+left)/2,z=(back+front)/2
      fit(floor,x,0,z,w,1,d)
      ;[-1,1].forEach((s,i)=>{
        const edgeZ=s<0?front:back,edgeX=s<0?left:right
        fit(ends[i]!,x,h/2,edgeZ+s*.055,w+.22,h,.11)
        fit(sides[i]!,edgeX+s*.055,h/2,z,.11,h,d)
        fit(endTrim[i]!,x,.07,edgeZ-s*.012,w,.14,.032)
        fit(sideTrim[i]!,edgeX-s*.012,.07,z,.032,.14,d)
      })
      fit(top,x,h+.05,z,w+.22,.1,d+.22)
    }
    this.resizeShell(CAT_WALLS)
    box('rug', .5,.007,.5,2.7,.014,2.35,rug)
    const { x,z,width,depth } = CAT_SOFA
    box('sofa-base', x,.24,z,width,.43,depth,fabric,true)
    box('sofa-back', x,.55,z+depth/2-.09,width,.67,.18,fabric,true)
    for (const side of [-1, 1]) {
      box('sofa-arm',x+side*(width/2-.087),.43,z,.175,.42,depth,fabric,true)
      box('sofa-seat',x+side*(width-.34)/4,.47,z-.075,(width-.37)/2,.13,depth-.18,cushions,true)
      box('sofa-back-cushion',x+side*(width-.34)/4,.67,z+.23,(width-.37)/2,.36,.15,cushions)
    }
    return floor
  }
}
