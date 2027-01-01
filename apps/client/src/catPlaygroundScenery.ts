import { Color3, MeshBuilder, StandardMaterial, TransformNode } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import { CAT_APPARATUS } from '../../../packages/hidden-worlds/cat-playground.ts'

/** Scenic dressing for the fictional rehearsal set. It never enters room or edit state. */
export function catPlaygroundScenery(scene:Scene) {
  const root = new TransformNode('Cat Room Playground scenery',scene)
  const paint = (id:string,color:string,glow=false) => {
    const m = new StandardMaterial(id,scene)
    m.diffuseColor = Color3.FromHexString(color)
    m.specularColor = Color3.Black()
    if (glow) m.emissiveColor = m.diffuseColor.scale(.43)
    return m
  }
  const plaster=paint('cat-stage plaster','#60517a'), stripe=paint('cat-stage velvet','#85365a')
  const gold=paint('cat-stage brass','#e4bd64',true), ink=paint('cat-stage ink','#21203a')
  const glass=paint('cat-stage window','#62a6c9',true), rug=paint('cat-stage carpet','#31465f')
  const box=(name:string,x:number,y:number,z:number,w:number,h:number,d:number,material:StandardMaterial)=>{
    const m=MeshBuilder.CreateBox(name,{width:w,height:h,depth:d},scene)
    m.parent=root; m.position.set(x,y,z); m.material=material; m.isPickable=false; return m
  }
  box('plaster rear',0,.70,1.535,3.07,1.40,.06,plaster)
  box('plaster left',-1.535,.70,0,.06,1.40,3.07,plaster)
  box('plaster right',1.535,.70,0,.06,1.40,3.07,plaster)
  box('velvet lower wall',0,.17,1.496,2.98,.34,.018,stripe)
  box('gold wall rail',0,.35,1.484,2.98,.026,.035,gold)
  for (const x of [-.94,.94]) {
    box('window backing',x,.99,1.496,.65,.52,.018,ink)
    for (const u of [-.139,.139]) for (const y of [.872,1.099])
      box('window pane',x+u,y,1.480,.259,.208,.012,glass)
    box('window sill',x,.715,1.46,.68,.032,.10,gold)
  }
  for (const x of [-1.38,1.38]) box('side gold lighting',x,1.38,1.485,.14,.064,.045,gold)
  const rugDisc=MeshBuilder.CreateDisc('round rehearsal rug',{radius:.61,tessellation:36},scene)
  rugDisc.parent=root; rugDisc.position.set(0,.006,.056); rugDisc.rotation.x=Math.PI/2
  rugDisc.material=rug; rugDisc.isPickable=false
  for (const {entry} of Object.values(CAT_APPARATUS)) {
    const ring=MeshBuilder.CreateTorus('gold equipment arrival ring',{diameter:.26,thickness:.018,tessellation:32},scene)
    ring.parent=root; ring.position.set(entry[0],.015,entry[2]); ring.material=gold; ring.isPickable=false
  }
  root.setEnabled(false)
  return root
}
