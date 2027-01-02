import { previewRoomGym, type GymPreview } from '../../../packages/hidden-worlds/room-gym-preview.ts'
import type { RoomBox, RoomPlane } from '../../../packages/hidden-worlds/room-model.ts'
import { PIECES } from '../../../packages/hidden-worlds/stunt-layout.ts'
import { add, dot, sub, type Vec3 } from '../../../packages/toys/world.ts'

type Rect = { x: number; y: number; width: number; height: number }
export const GYM_ENTRY: Rect = { x: 392, y: 332, width: 344, height: 50 }
const MAP: Rect = { x: 404, y: 156, width: 320, height: 256 }
export type GymInventory = { floor: RoomPlane; obstacles: readonly RoomPlane[] }
type Choice = 'floor' | 'virtual'
type Action = 'floor' | 'virtual' | 'mark' | 'preview' | 'reset' | 'back' | 'find'
export const inGymRect = (r: Rect, x: number, y: number) => x >= r.x && x < r.x+r.width && y >= r.y && y < r.y+r.height
const LIVE = 'Choose a confirmed floor or a virtual mat.'
type Basis = { center: Vec3; width: number; depth: number; yaw: number; rx: Vec3; rz: Vec3 }
const basis = (center: Vec3, width: number, depth: number, yaw: number): Basis =>
  ({ center, width, depth, yaw, rx: [Math.cos(yaw),0,-Math.sin(yaw)], rz: [Math.sin(yaw),0,Math.cos(yaw)] })
const virtual = () => basis([0,0,0],3.1,3.1,0)
const floorBasis = (floor: RoomPlane) => {
  // Matches room-model's horizontal basis, including its default negative X axis.
  const u = floor.u, yaw = u && Math.hypot(u[0],u[2]) > 1e-7 ? Math.atan2(-u[2],u[0]) : Math.PI
  return basis(floor.center,floor.width,floor.height,yaw)
}
function plot(stage: Basis): Rect {
  const scale = Math.min((MAP.width-16)/stage.width,(MAP.height-16)/stage.depth)
  const width=stage.width*scale, height=stage.depth*scale
  return { x:MAP.x+(MAP.width-width)/2, y:MAP.y+(MAP.height-height)/2, width, height }
}
const row = (y: number, label: string, action: Action, on = false, disabled = false) =>
  ({ x: 32, y, width: 344, height: 44, label, action, on, disabled })

export class ArGymSetup {
  private active = false
  private selection?: Choice
  private inventory?: GymInventory
  private marks = new Set<number>()
  private marking = false
  private result: GymPreview | null = null
  private line = LIVE

  private readonly observed: () => GymInventory | null
  private readonly report: (line: string | null) => void
  constructor(observed: () => GymInventory | null, report: (line: string | null) => void) {
    this.observed = observed
    this.report = report
  }

  open(active: boolean) {
    if (this.active === active) return
    this.active = active
    this.selection = undefined; this.inventory = undefined
    this.marks.clear(); this.marking = false; this.result = null; this.line = LIVE
    if (!active) this.report(null)
  }

  private current() {
    const inventory = this.observed()
    // Part toggles or tracking/space loss kill a floor plan; never quietly
    // restore old marks or pretend a previously read floor is still present.
    if (this.selection === 'floor' && inventory !== this.inventory) {
      this.selection = undefined; this.inventory = undefined; this.marks.clear(); this.marking = false
      this.result = null; this.line = 'Room changed. Choose a floor or mat again.'
    }
    return inventory
  }

  invalidateChanged() {
    if (!this.active || this.selection !== 'floor') return false
    this.current()
    return this.selection === undefined
  }

  view() {
    const room = this.current()
    const buttons = [
      row(158,'Confirm this floor','floor',this.selection==='floor',!room),
      row(210,'Use virtual mat','virtual',this.selection==='virtual'),
      row(262,this.marking?'Tap a square on the map':'Mark a big blocker','mark',this.marking,!this.selection),
      row(314,'Preview gym','preview',this.result?.status==='preview',!this.selection),
      row(366,'Clear blocker marks','reset',false,!this.marks.size),
      row(450,'← Room comfort','back'),
      ...(!room ? [{ ...row(450,'Find a room floor','find'), x:404,width:320 }] : []),
    ]
    const stage = this.selection === 'floor' && room ? floorBasis(room.floor) : virtual()
    const dots = this.result?.status === 'preview' ? this.result : null
    const subtitle = this.result?.status === 'unavailable' ? 'No clear patch here. Move a mark or try a virtual mat.' :
      dots ? (dots.pieces.length ? 'Platform route fits.' : 'Floor route only.') + (dots.alternate ? ' Alternate shown.' : '') :
      this.selection === 'floor' && room ? (room.obstacles.length + ' confirmed surfaces. Marks are optional.') :
      this.selection === 'virtual' ? 'Virtual practice only. Nothing is placed.' : this.line
    if (this.active) this.report(JSON.stringify({ source: this.selection ?? 'none', marks: this.marks.size, phase: this.result?.status ?? 'setup', pieces: dots?.pieces.length ?? 0 }))
    return { buttons, map: MAP, chart: plot(stage), stage, marks: [...this.marks], dots, subtitle,
      hint: room ? 'Choose the floor from your room reading.' : '' }
  }

  press(x: number, y: number): boolean | 'back' | 'find' {
    if (!this.active) return false
    const view = this.view()
    const hit = view.buttons.find(b => inGymRect(b,x,y))
    if (hit?.disabled) return false
    if (hit?.action === 'back' || hit?.action === 'find') return hit.action
    if (hit?.action === 'floor' || hit?.action === 'virtual') {
      this.selection=hit.action; this.inventory=hit.action==='floor'?this.observed() ?? undefined:undefined
      this.marks.clear(); this.result=null; this.marking=false; return true
    }
    if (hit?.action === 'reset') { this.marks.clear(); this.result=null; this.marking=false; return true }
    if (hit?.action === 'mark') { this.marking=!this.marking; return true }
    if (this.marking && this.selection && inGymRect(view.chart,x,y)) {
      const chart = view.chart
      const cell = Math.floor((y-chart.y)*3/chart.height)*3 + Math.floor((x-chart.x)*3/chart.width)
      if (!this.marks.delete(cell)) this.marks.add(cell)
      this.result=null; return true
    }
    if (hit?.action !== 'preview' || !this.selection) return false
    this.marking=false
    const stage = view.stage, room = this.current()
    const boxes: RoomBox[] = [...this.marks].map(cell => {
      const x = (cell%3-1)*stage.width/3, z = (Math.floor(cell/3)-1)*stage.depth/3
      const center = add(add(add(stage.center,stage.rx,x),stage.rz,z),[0,.67,0])
      return { id: 'gym-mark-'+cell, label: 'marked blocker', center, size: [stage.width*.28,1.34,stage.depth*.28], yaw: stage.yaw }
    })
    if (this.selection==='floor' && room) {
      this.result=previewRoomGym({ seed: 7, source: { kind:'confirmed-surface',surfaceId:room.floor.id,
        confirmed:{planes:[room.floor,...room.obstacles],boxes} } })
    } else if(this.selection==='virtual') {
      this.result=previewRoomGym({ seed:7, source:boxes.length ? {kind:'manual-rectangle',bounds:stage,confirmed:{boxes}} :
        {kind:'virtual-mat',width:stage.width,depth:stage.depth} })
    }
    return true
  }
}

export function drawGymMap(context: CanvasRenderingContext2D, view: ReturnType<ArGymSetup['view']>) {
  const { map, chart, stage, marks, dots } = view
  const scale = chart.width/stage.width
  const point = (x: number, z: number) => [map.x+map.width/2+x*scale,map.y+map.height/2+z*scale] as const
  context.save()
  context.fillStyle='#0b1723'; context.fillRect(map.x,map.y,map.width,map.height)
  context.strokeStyle='#a6c5d8'; context.lineWidth=2; context.strokeRect(map.x,map.y,map.width,map.height)
  if (dots) {
    const delta=sub(dots.mat.center,stage.center), x=dot(delta,stage.rx), z=dot(delta,stage.rz)
    context.fillStyle='#164f54'; context.strokeStyle='#a1fff0'; context.beginPath()
    context.arc(...point(x,z),dots.mat.radius*scale,0,Math.PI*2);context.fill();context.stroke()
    for(const route of [dots.alternate,dots.route]){
      if(!route)continue
      context.beginPath();context.strokeStyle=route===dots.route?'#fff1a0':'#8ce2ff';context.lineWidth=3
      context.setLineDash(route===dots.route?[]:[5,4])
      context.moveTo(...point(x+dots.start[0],z+dots.start[2]))
      for(const leg of route)for(const feet of leg.feet)context.lineTo(...point(x+feet[0],z+feet[2]))
      context.stroke()
    }
    for(const piece of dots.pieces) {
      const [w,,d]=PIECES[piece.kind].size, at=point(x+piece.x-w/2,z+piece.z-d/2)
      context.strokeStyle='#f4fbff';context.setLineDash([]);context.strokeRect(...at,w*scale,d*scale)
    }
    for(const [name,foot] of [['START',dots.start],['FINISH',dots.goal]] as const) {
      const [a,b]=point(x+foot[0],z+foot[2])
      context.fillStyle='#f4fbff'; context.font='bold 12px system-ui';context.textAlign='center'
      context.fillText(name,a,b-9)
    }
  }
  context.setLineDash([])
  context.strokeStyle='#547784';context.lineWidth=1
  // Cell picks cover the whole diagram. A marked cell is an intentional
  // coarse blocker, not a claim that the app measured a particular object.
  for(let i=0;i<9;i++){
    const w=chart.width/3,h=chart.height/3,x=chart.x+(i%3)*w,y=chart.y+Math.floor(i/3)*h
    if(marks.includes(i)){context.fillStyle='#853f48aa';context.fillRect(x+.08*w,y+.08*h,w*.84,h*.84)}
    context.strokeRect(x,y,w,h)
  }
  context.restore()
}
