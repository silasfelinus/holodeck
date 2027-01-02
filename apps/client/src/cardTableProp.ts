import { Color3, MeshBuilder, StandardMaterial, TransformNode } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import { CARD_TABLE } from '../../../packages/toys/card-table.ts'
import type { CardTablePose } from '../../../packages/toys/card-table.ts'

export function drawCardTable(scene: Scene, pose: CardTablePose) {
  const root=new TransformNode('Local card table',scene)
  root.position.set(...pose.at); root.rotation.y=pose.yaw
  const paint=(name:string,hex:string)=>{
    const mat=new StandardMaterial(name,scene); mat.diffuseColor=Color3.FromHexString(hex); mat.specularColor=Color3.Black();return mat
  }
  const walnut=paint('Card table wine lacquer','#601A31'), felt=paint('Card table plum felt','#46213F'), gold=paint('Card table brass piping','#C59548')
  const box=(name:string,x:number,y:number,z:number,w:number,h:number,d:number,material:StandardMaterial)=>{
    const mesh=MeshBuilder.CreateBox(name,{width:w,height:h,depth:d},scene)
    mesh.parent=root; mesh.position.set(x,y,z);mesh.material=material;mesh.isPickable=false
  }
  const {height,width,depth}=CARD_TABLE
  box('Table apron',0,height-.034,0,width,.062,depth,walnut)
  box('Playing felt',0,height-.003,0,.94,.006,.64,felt)
  for(const x of [-.513,.513]) box('Brass side',x,height-.005,0,.018,.010,.741,gold)
  for(const z of [-.369,.369]) box('Brass end',0,height-.005,z,1.025,.010,.018,gold)
  for(const x of [-.46,.46]) for(const z of [-.31,.31]) box('Table leg',x,.338,z,.052,.676,.052,walnut)
  return {dispose(){root.dispose();walnut.dispose();felt.dispose();gold.dispose()}}
}
