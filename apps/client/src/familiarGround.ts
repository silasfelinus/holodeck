import { Ray, Vector3, type AbstractMesh, type Scene } from '@babylonjs/core'
import type { FamiliarPlayer, Surface } from '../../../packages/hidden-worlds/familiar-motion.ts'
import { familiarBody, familiarPathFits } from '../../../packages/hidden-worlds/familiar-clearance.ts'
import type { V3 } from '../../../packages/hidden-worlds/plumber-motion.ts'

const AROUND=2.4

/**
 * Where a familiar may stand and step: the walkable floors and the solid things of the
 * virtual room. The headset's safety boundary is never consulted. It gathers what is
 * near once and asks only that, so that looking for a way costs little.
 */
export class FamiliarGround {
  frame?:FamiliarPlayer
  height=.4572
  private readonly scene:Scene
  private readonly floors:ReadonlySet<AbstractMesh>
  private readonly floorList:readonly AbstractMesh[]
  private readonly pathClear:(place:string,from:V3,to:V3,height:number)=>boolean
  private readonly others:()=>readonly {at:V3;reach:number}[]
  private readonly down=new Ray(Vector3.Zero(),Vector3.Down(),1.3)
  private readonly wall=new Ray(Vector3.Zero(),Vector3.Forward(),1)
  private near:{at:V3;until:number;floors:AbstractMesh[];solids:AbstractMesh[]}|undefined

  constructor(scene:Scene,floors:readonly AbstractMesh[],pathClear:(place:string,from:V3,to:V3,height:number)=>boolean,others:()=>readonly {at:V3;reach:number}[]=()=>[]) {
    this.others=others
    this.scene=scene;this.floorList=floors;this.floors=new Set(floors);this.pathClear=pathClear
  }

  private around([x,y,z]:V3) {
    const near=this.near, now=performance.now()
    if(near&&now<near.until&&Math.hypot(near.at[0]-x,near.at[2]-z)<.9&&Math.abs(near.at[1]-y)<.6)return near
    const here=(mesh:AbstractMesh)=>{
      const {minimumWorld:a,maximumWorld:b}=mesh.getBoundingInfo().boundingBox
      return a.x<x+AROUND&&b.x>x-AROUND&&a.z<z+AROUND&&b.z>z-AROUND&&a.y<y+AROUND&&b.y>y-AROUND
    }
    return this.near={at:[x,y,z],until:now+350,
      floors:this.floorList.filter(mesh=>mesh.isEnabled()&&here(mesh)),
      solids:this.scene.meshes.filter(mesh=>mesh.checkCollisions&&!this.floors.has(mesh)&&mesh.isEnabled()&&here(mesh))}
  }
  private hit(ray:Ray,mesh:AbstractMesh,first:boolean) {
    // Copies drawn by the graphics card are only known to the scene's own picking.
    if((mesh as {hasThinInstances?:boolean}).hasThinInstances)return this.scene.pickWithRay(ray,m=>m===mesh,first)
    return ray.intersectsMesh(mesh,first)
  }

  fits(from:V3,to:V3,height=this.height) {
    const near=this.around(to)
    return familiarPathFits(from,to,height,(a,b)=>{
      const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],length=Math.hypot(dx,dy,dz)
      if(length<1e-6)return true
      this.wall.origin.copyFromFloats(...a)
      this.wall.direction.copyFromFloats(dx/length,dy/length,dz/length)
      this.wall.length=length
      const blocked=(mesh:AbstractMesh)=>!!this.hit(this.wall,mesh,true)?.hit
      return !near.solids.some(blocked)&&!(dy>0&&near.floors.some(blocked))
    })&&(!this.frame||this.pathClear(this.frame.place,from,to,height))
  }

  readonly surface:Surface=(x,z,from)=>{
    const base=from??this.frame?.position
    if(!base)return null
    // Two familiars do not share a spot, but one that stands too close may step away.
    const {step,radius}=familiarBody(this.height), off=(a:V3,x:number,z:number)=>Math.hypot(a[0]-x,a[2]-z)
    for(const {at,reach} of this.others()) {
      const there=off(at,x,z)
      if(there<reach+radius&&there<=off(at,base[0],base[2]))return null
    }
    this.down.origin.copyFromFloats(x,base[1]+step+.005,z)
    this.down.length=step*2+.01
    let y=-Infinity
    for(const floor of this.around([x,base[1],z]).floors) {
      const hit=this.hit(this.down,floor,false)
      if(hit?.hit&&hit.pickedPoint)y=Math.max(y,hit.pickedPoint.y)
    }
    if(y===-Infinity)return null
    const target:V3=[x,y,z]
    return this.fits(base,target)?target:null
  }
}

/** A hand on the body, or a pointer pressed on it. */
export function touches(at:V3,height:number,hands:readonly {x:number;y:number;z:number}[]) {
  const reach=Math.max(.11,height*.42)
  return hands.some(hand=>Math.hypot(hand.x-at[0],hand.z-at[2])<reach+.06&&hand.y>at[1]+height*.1&&hand.y<at[1]+height+.14)
}
export function pressed(at:V3,height:number,ray:{origin:Vector3;direction:Vector3},wall=Infinity) {
  const mid=new Vector3(at[0],at[1]+height*.55,at[2]), to=mid.subtract(ray.origin), along=Vector3.Dot(to,ray.direction)
  return along>0&&along<Math.min(9,wall+.35)&&to.subtract(ray.direction.scale(along)).length()<height*.5
}
