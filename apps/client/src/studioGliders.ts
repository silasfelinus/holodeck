import { Color3, Mesh, MeshBuilder, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import type { Actor } from '../../../packages/hidden-worlds/plumber-controller.ts'
import { GLIDE, GLIDE_MODES } from '../../../packages/hidden-worlds/debbie-glide.ts'
import type { GlideMode } from '../../../packages/hidden-worlds/debbie-glide.ts'

/** Small, original placeholder meshes. No transform affects collision or steering. */
export function buildStudioGliders(scene: Scene) {
  const groups = Object.fromEntries(GLIDE_MODES.map(mode=>[mode,new TransformNode(mode+' rehearsal rig',scene)])) as Record<GlideMode,TransformNode>
  function material(name:string,color:string) {
    const m=new StandardMaterial(name,scene)
    m.diffuseColor=Color3.FromHexString(color)
    m.emissiveColor=m.diffuseColor.scale(.17)
    m.specularColor=Color3.Black()
    return m
  }
  const membrane=material('Coral flight membrane','#F58B73')
  const canopy=material('Saffron umbrella','#FAC36D')
  const chute=material('Mint parachute','#62D5BC')
  const pole=material('Dark umbrella shaft','#341E3C')
  const add=(mode: GlideMode,mesh:Mesh,m:StandardMaterial,x=0,y=0,z=0)=>{
    mesh.parent=groups[mode]; mesh.material=m; mesh.position.set(x,y,z); mesh.isPickable=false
    return mesh
  }
  const v=(x:number,y:number,z:number)=>new Vector3(x,y,z)
  for(const side of [-1,1]) {
    add('squirrel',MeshBuilder.CreateRibbon('Squirrel suit wing',{
      pathArray:[[v(.09*side,.245,.085),v(.35*side,.245,.115)],[v(.07*side,.22,-.17),v(.145*side,.21,-.14)]],
      sideOrientation:Mesh.DOUBLESIDE,
    },scene),membrane)
  }
  add('umbrella',MeshBuilder.CreateSphere('Umbrella canopy',{diameterX:.56,diameterY:.23,diameterZ:.56,slice:.5,segments:12,sideOrientation:Mesh.DOUBLESIDE},scene),canopy,.055,.585,0)
  add('umbrella',MeshBuilder.CreateCylinder('Umbrella handle',{height:.29,diameter:.012,tessellation:8},scene),pole,.055,.45,0)
  add('parachute',MeshBuilder.CreateSphere('Parachute canopy',{diameterX:.88,diameterY:.36,diameterZ:.67,slice:.56,segments:14,sideOrientation:Mesh.DOUBLESIDE},scene),chute,0,.70,0)
  for(const side of [-1,1]) for(const depth of [-1,1]) {
    const line=MeshBuilder.CreateLines('Parachute cord',{points:[v(side*.10,.42,0),v(side*.32,.72,depth*.17)]},scene)
    line.parent=groups.parachute; line.color=Color3.FromHexString('#E8F4EB'); line.isPickable=false
  }
  for (const gear of GLIDE_MODES) groups[gear].setEnabled(false)
  let lastMode: GlideMode | undefined, lastReady=false
  return {
    update(actor?: Actor,ready=false) {
      const mode=actor?.glide
      if (mode!==lastMode || ready!==lastReady) {
        for(const gear of GLIDE_MODES) {
          groups[gear].setEnabled(gear===mode)
          document.getElementById('glide-'+gear)?.setAttribute('aria-pressed',String(gear===mode))
        }
        const status=document.getElementById('glide-state')!
        status.textContent=mode ? GLIDE[mode].label+' deployed. Tap again to stow.' : ready ? 'Ready above the floor. Choose gear or press Jump to drop.' : 'Gear stowed.'
        lastMode=mode; lastReady=ready
      }
      if (actor && mode) {
        groups[mode].position.set(...actor.position); groups[mode].rotation.y=actor.yaw
      }
    },

  }
}
