import { Color3, MeshBuilder, SpotLight, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import { nearPortalMark, PortalRehearsal, portalAnchor, portalMark, FLOOR_HATCH, WALL_PLATFORM } from '../../../packages/hidden-worlds/stunt-portals.ts'
import type { PortalKind } from '../../../packages/hidden-worlds/stunt-portals.ts'
import type { V3 } from '../../../packages/hidden-worlds/plumber-motion.ts'

/* Scenic parts are not colliders. Ordinary movement keeps the room limits and
 * closed floor; only the authored traversal may take Debbie backstage. */
export function buildStudioPortals(scene: Scene, showMode: () => void, clearInput: () => void) {
  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
  const wall = new TransformNode('Wall door scenery',scene), trap = new TransformNode('Trapdoor scenery',scene)
  const material = (name: string, color: string) => {
    const m = new StandardMaterial(name,scene)
    m.diffuseColor = Color3.FromHexString(color)
    m.specularColor = Color3.Black()
    return m
  }
  const dark=material('Blackout wings','#161727'), frame=material('Portal frame','#C28952')
  const curtain=material('Red curtain','#842549'), wood=material('Stage floor','#38576B')
  const mark=material('Exit mark','#E7B976')
  const box = (name: string, size: V3, position: V3, m: StandardMaterial, parent: TransformNode) => {
    const mesh=MeshBuilder.CreateBox(name,{width:size[0],height:size[1],depth:size[2]},scene)
    mesh.position.set(...position); mesh.parent=parent; mesh.material=m
    return mesh
  }
  for (const sign of [-1,1]) {
    box('Blackout wall panel',[1.15,1,.06],[sign*.925,.5,1.515],dark,wall)
    box('Door jamb',[.055,.66,.10],[sign*.38,.33,1.47],frame,wall)
  }
  box('Header black panel',[.73,.37,.06],[0,.815,1.52],dark,wall)
  box('Curtain rail',[.80,.045,.095],[0,.645,1.465],frame,wall)
  const curtains = [-1,1].map(sign => box('Curtain',[.36,.63,.05],[sign*.18,.315,1.48],curtain,wall))
  const lamp = new SpotLight('Curtain spotlight',new Vector3(0,1.65,.35),new Vector3(0,-1.32,1.13),Math.PI/4,8,scene)
  lamp.diffuse=Color3.FromHexString('#FFE2BC'); lamp.intensity=3.4
  const portalFloor = (width:number,depth:number,x:number,z:number) =>
    box('Stage deck',[width,.045,depth],[x,-.0225,z],wood,trap)
  // Four rectangles surround a real opening in the visible deck.
  const {halfWidth,gripHalfWidth,gripDepth,halfDepth,shaftDepth}=FLOOR_HATCH, centre=portalAnchor('floor').position[2]
  const sideWidth=1.55-halfWidth
  for(const side of [-1,1]) {
    portalFloor(sideWidth,3.1,side*(halfWidth+sideWidth/2),0)
    // Short inward grip tabs leave the rest of the aperture open for Debbie’s shoulders.
    const lip=halfWidth-gripHalfWidth+.018
    box('Hatch side grip',[lip,.025,.074],[side*(gripHalfWidth+lip/2),-.0125,centre+gripDepth],frame,trap)
  }
  const backEdge=centre-halfDepth, frontEdge=centre+halfDepth
  portalFloor(halfWidth*2,backEdge+1.55,0,(backEdge-1.55)/2)
  portalFloor(halfWidth*2,1.55-frontEdge,0,(frontEdge+1.55)/2)
  const lid=box('Trapdoor lid',[halfWidth*2,.055,halfDepth*2],[0,-.0275,centre],frame,trap)
  box('Trapdoor shaft floor',[halfWidth*2,.045,halfDepth*2],[0,-shaftDepth-.03,centre],dark,trap)
  const wallMark = portalMark(portalAnchor('wall')), floorMark = portalMark(portalAnchor('floor'))
  box('Entrance platform',[WALL_PLATFORM.halfWidth*2,WALL_PLATFORM.height,WALL_PLATFORM.depth],
    [0,WALL_PLATFORM.height/2,portalAnchor('wall').position[2]-WALL_PLATFORM.depth/2],wood,wall)
  box('Door mark',[.56,.006,.28],[wallMark[0],wallMark[1]+.003,wallMark[2]],mark,wall)
  box('Trapdoor mark',[.56,.006,.28],[floorMark[0],.003,floorMark[2]],mark,trap)

  const controls=$('portal-controls'), action=$<HTMLButtonElement>('portal-action'), status=$('portal-status')
  let route = new PortalRehearsal(portalAnchor('wall'))
  for (const kind of ['wall','floor'] as const) $('portal-'+kind).onclick=()=>{
    route=new PortalRehearsal(portalAnchor(kind)); showMode()
  }
  $('portal-retry').onclick=()=>{ route.reset(); clearInput(); action.focus({preventScroll:true}) }

  return {
    get route() { return route },
    setActive(active: boolean) {
      controls.hidden=!active
      const wallOpen=active && route.anchor.kind==='wall'
      wall.setEnabled(wallOpen); trap.setEnabled(active && !wallOpen); lamp.setEnabled(wallOpen)
      for (const kind of ['wall','floor'] as const)
        $('portal-'+kind).setAttribute('aria-pressed',String(active && route.anchor.kind===kind))
    },
    refresh(position: V3, opening: number) {
      const name=route.anchor.kind==='wall' ? 'wall curtain' : 'trapdoor'
      const phase=route.phase
      const label=route.anchor.kind==='floor' ? (phase==='backstage'||phase==='entering' ? 'Climb out of trapdoor' : 'Geronimo into trapdoor')
        : phase==='backstage' ? 'Enter through '+name : 'Exit through '+name
      const nearby=nearPortalMark(route.anchor,position)
      const message=phase==='backstage' ? 'Debbie is waiting backstage.'
        : phase==='stage' ? nearby ? 'On stage. Move around, or exit from this mark.' : 'Walk back onto the gold mark to exit.'
        : phase==='entering' ? 'Debbie is coming on stage…' : 'Debbie is heading backstage…'
      if (status.textContent!==message) status.textContent=message
      if (action.textContent!==label) action.textContent=label
      action.disabled=phase!=='backstage' && (phase!=='stage' || !nearby)
      for (const [i,panel] of curtains.entries()) {
        const side=i===0 ? -1 : 1
        panel.position.x=side*(.18+.24*opening)
        panel.scaling.x=1-.55*opening
      }
      lid.position.x=(halfWidth*2+.05)*opening
    },
    action,
  }
}
