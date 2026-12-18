import { parseManifestation } from './manifestation.ts'
import type { Bounds, HubCapability } from './manifestation.ts'
import type { Pose, Vec3 } from './index.ts'

const pose = (x: number, z: number, yaw = 0): Pose => ({
  position: [x,0,z], rotation: [0,Math.sin(yaw/2),0,Math.cos(yaw/2)],
})
const anchor = (capability: HubCapability,x: number,z: number,yaw = 0) =>
  ({ capability, pose: pose(x,z,yaw) })
const box = (x: number,z: number,w: number,d: number,h: number): Bounds =>
  ({min:[x-w/2,0,z-d/2],max:[x+w/2,h,z+d/2]})
export function buildTarotRoom(roomId: string) {
  const table = box(0,0,2.2,1.1,.83)
  const shelf = box(-3,2.6,1.5,.45,2.2)
  const mirror = box(3,2.6,1,.2,2)
  const bench = box(-3,-2.6,1.4,.65,.6)
  const manifestation = parseManifestation({
    schemaVersion:1,roomId,id:'tarot-authoring',revision:1,
    styleKit:{id:'tarot-authoring',revision:1},
    scene:{spawn:pose(0,-2),environment:{background:'#21152d',ambient:.7},
      lights:[{id:'table-light',position:[0,2.8,0],color:'#ffdcac',intensity:1.3}],objects:[]},
    navigation:[{min:[-4,0,-3.5],max:[4,3,3.5]}],
    obstacles:[table,shelf,mirror,bench],fallback:pose(0,-2.8),
    anchors:[anchor('travel',0,-2.8),anchor('workstation',0,-1.1),
      anchor('social-seat',-3,-1.6),anchor('exhibit',-3,1.6),
      anchor('settings-exit',1.5,-2.6),anchor('large-screen',0,1.2,Math.PI),
      anchor('avatar-mirror',3,1.6),anchor('tablet',1.5,-.8)],
  })
  const cards = [.415,0,-.415].map((x,i)=>({id:'fixture-'+(i+1),position:[x,.85,-.16] as Vec3}))
  return {manifestation,table,shelf,mirror,bench,cards,
    seatedEye:[0,1.51,-.98] as Vec3,inspectionEye:[0,1.65,-.41] as Vec3,
    inspectTarget:[0,.85,-.16] as Vec3}
}
export type TarotFocus = 'keyboard'|'touch'|'controller'
export type TarotInput = 'previous'|'next'|'reveal'|'inspect'|'back'
type Card = {id:string;glyph:'moon'|'sun'|'star';reversed:boolean}
const descriptors:readonly Card[] = [
  {id:'fixture-1',glyph:'moon',reversed:false},
  {id:'fixture-2',glyph:'sun',reversed:true},
  {id:'fixture-3',glyph:'star',reversed:false},
]
export function createTarotFixture(reducedMotion = false) {
  let selected=0,focus:TarotFocus|null=null,visible=new Set<string>(),inspecting=false
  let available=true,reduce=reducedMotion
  function conceal() {visible.clear();inspecting=false;focus=null}
  return {
    snapshot() {
      // Never expose hidden glyphs/orientation in the presentation snapshot.
      return {selected:descriptors[selected]!.id,focus,inspecting,available,
        animate:!reduce,cameraMotion:false,
        cards:descriptors.map(c=>visible.has(c.id)&&available
          ?{id:c.id,face:'front' as const,glyph:c.glyph,reversed:c.reversed}
          :{id:c.id,face:'back' as const})}
    },
    acquire(owner:TarotFocus) {
      if (!available||!['keyboard','touch','controller'].includes(owner)||(focus&&focus!==owner)) return false
      focus=owner;return true
    },
    switchLocalInput(owner: Exclude<TarotFocus,'controller'>) {
      if (focus === 'keyboard' || focus === 'touch') focus = owner
    },
    input(owner:TarotFocus,action:TarotInput) {
      if (!available||focus!==owner) return false
      if (action==='back') {conceal();return true}
      if (action==='previous'||action==='next') {
        selected=(selected+(action==='next'?1:-1)+descriptors.length)%descriptors.length
        inspecting=false;return true
      }
      if (action==='reveal') {visible.add(descriptors[selected]!.id);return true}
      if (action==='inspect'&&visible.has(descriptors[selected]!.id)) {inspecting=!inspecting;return true}
      return false
    },
    setReducedMotion(value:boolean) {reduce=value===true},
    setAvailable(value:boolean) {available=value===true;if(!available) conceal()},
    reset() {conceal();selected=0},
    release:conceal,
  }
}
