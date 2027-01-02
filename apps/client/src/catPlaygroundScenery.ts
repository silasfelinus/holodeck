import { Color3, MeshBuilder, StandardMaterial, TransformNode } from '@babylonjs/core'
import { STUDIO_WALL_DEFAULT } from '../../../packages/hidden-worlds/studio-preferences.ts'
import type { Scene } from '@babylonjs/core'
import { TRAPEZE_PIVOT } from '../../../packages/hidden-worlds/plumber-equipment.ts'
import { CAT_APPARATUS, CAT_FLOOR_BRANCHES, CAT_STAGE_CEILING } from '../../../packages/hidden-worlds/cat-playground.ts'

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
  const plaster=paint('cat-stage plaster',STUDIO_WALL_DEFAULT), stripe=paint('cat-stage velvet','#85365a')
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
  // Read the same proxy house cues, not measurements or room-scan data.
  // These shallow flats don't occupy any of the traversable floor.
  const hearth=paint('cat-stage brick','#ac655d'), sofa=paint('cat-stage couch','#6d9d9d')
  box('fireplace lintel',.02,.86,1.462,.58,.084,.048,hearth)
  box('fireplace mouth',.02,.56,1.462,.38,.42,.038,ink)
  for(const x of [-.226,.266]) box('fireplace jamb',x,.56,1.468,.082,.51,.054,hearth)
  box('fireplace ledge',.02,.31,1.458,.66,.052,.066,gold)
  box('alcove curtain left',-1.487,.75,.58,.033,.96,.21,stripe)
  box('alcove recess',-1.490,.72,.92,.026,1.04,.49,ink)
  box('alcove curtain right',-1.487,.75,1.21,.033,.96,.17,stripe)
  box('alcove head',-1.488,1.27,.91,.037,.059,.73,gold)
  box('couch back silhouette',-1.46,.29,-.79,.081,.40,.85,sofa)
  box('couch cushion silhouette',-1.435,.16,-.79,.10,.09,.78,sofa)
  for(const lane of CAT_FLOOR_BRANCHES) {
    const material=paint('branch-'+lane.id,lane.color,true)
    for(let i=0;i<lane.points.length-1;i++){
      const [x,z]=lane.points[i]!,[nx,nz]=lane.points[i+1]!
      const length=Math.hypot(nx-x,nz-z), count=Math.floor(length/.14)
      for(let n=0;n<count;n++) {
        const t=(n+.5)/count
        const dash=box('floor route '+lane.id,x+(nx-x)*t,.009,z+(nz-z)*t,.035,.004,.063,material)
        dash.rotation.y=Math.atan2(nx-x,nz-z)
      }
    }
  }
  const rugDisc=MeshBuilder.CreateDisc('round rehearsal rug',{radius:.61,tessellation:36},scene)
  rugDisc.parent=root; rugDisc.position.set(0,.006,.056); rugDisc.rotation.x=Math.PI/2
  rugDisc.material=rug; rugDisc.isPickable=false
  for (const {entry} of Object.values(CAT_APPARATUS)) {
    const ring=MeshBuilder.CreateTorus('gold equipment arrival ring',{diameter:.26,thickness:.018,tessellation:32},scene)
    ring.parent=root; ring.position.set(entry[0],.015,entry[2]); ring.material=gold; ring.isPickable=false
  }
  // Upper proscenium is scenic only and omitted from old short-board layouts.
  const loft=new TransformNode('ceiling high dive scenery',scene)
  loft.parent=root
  const upper=(...args:Parameters<typeof box>)=>{box(...args).parent=loft}
  const top=CAT_STAGE_CEILING, oldWall=1.40, middle=(oldWall+top)/2
  upper('upper rear wall',0,middle,1.535,3.07,top-oldWall,.06,plaster)
  upper('upper left wall',-1.535,middle,.46,.06,top-oldWall,2.15,plaster)
  upper('upper right wall',1.535,middle,.46,.06,top-oldWall,2.15,plaster)
  upper('ceiling beam',0,top,1.47,3.08,.10,.20,ink)
  upper('ceiling gold lip',0,top-.06,1.35,3.04,.045,.06,gold)
  for(const x of [-1.44,1.44]) {
    upper('ceiling return',x,top,.55,.12,.10,1.87,ink)
    upper('ceiling support',x,(oldWall+top)/2,1.44,.08,top-oldWall,.11,stripe)
  }
  const [trapX,,trapZ]=CAT_APPARATUS.trapeze.origin
  upper('trapeze ceiling beam',trapX,top-.03,trapZ,1.12,.085,.10,ink)
  // The short paths between the beam and the live pulley read as supports,
  // not as extra climbable ropes. Existing trapeze lines still swing below.
  const pulley=CAT_APPARATUS.trapeze.scale*TRAPEZE_PIVOT[1]
  for(const x of [-.09,.09]) upper('trapeze support',trapX+x,(top+pulley)/2,trapZ,.025,top-pulley,.025,gold)
  loft.setEnabled(false)
  root.setEnabled(false)
  return {setWallColor:(hex:string)=>{plaster.diffuseColor=Color3.FromHexString(hex)},setEnabled:(visible:boolean)=>root.setEnabled(visible),setLoft:(visible:boolean)=>loft.setEnabled(visible)}
}
