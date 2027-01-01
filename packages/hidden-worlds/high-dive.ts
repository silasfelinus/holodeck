import { POOL_SURFACE } from './plumber-equipment.ts'
import type { EquipmentActor } from './plumber-equipment.ts'
import { blendMotion, sampleMotion } from './plumber-motion.ts'
import type { Motion, V3 } from './plumber-motion.ts'
import { CAT_APPARATUS } from './cat-playground.ts'
import type { Piece } from './stunt-layout.ts'

export const HIGH_BOARD_HEIGHT=.57
export const HIGH_BOARD_WIDTH=.28
export const HIGH_BOARD_LENGTH=.53
const lip=HIGH_BOARD_LENGTH/2
const surface=CAT_APPARATUS.pool.origin[1]+POOL_SURFACE*CAT_APPARATUS.pool.scale
const mix=(a:V3,b:V3,t:number):V3=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
const clamp=(n:number,a:number,b:number)=>Math.min(b,Math.max(a,n))
export type DiveStyle='straight'|'flop'
type Phase='climb'|'mount'|'board'|'bounce'|'flight'|'splash'
export function boardWorld(piece:Piece,local:V3):V3 {
  const a=piece.turn*Math.PI/2, c=Math.cos(a),s=Math.sin(a)
  return [piece.x+local[0]*c+local[2]*s,piece.y+local[1],piece.z-local[0]*s+local[2]*c]
}

/** Keep the top, underside and climb entry on the same serialized board transform. */
export function boardContacts(piece:Piece,flex=0) {
  const top=(z:number)=>HIGH_BOARD_HEIGHT-flex*clamp((z+lip)/HIGH_BOARD_LENGTH,0,1)
  return {
    ladder:boardWorld(piece,[0,0,-.36]),
    mount:boardWorld(piece,[0,HIGH_BOARD_HEIGHT,-lip+.025]),
    tip:boardWorld(piece,[0,top(lip-.035),lip-.035]),
    top,
    underside:{zMin:-lip+.04,zMax:lip-.025,handX:HIGH_BOARD_WIDTH/2,heightAt:(z:number)=>top(z)-.035},
  }
}
const inWater=(p:V3)=>{
  const a=CAT_APPARATUS.pool
  return Math.abs(p[0]-a.origin[0])<=.91*a.scale && Math.abs(p[2]-a.origin[2])<=.75*a.scale
}
function landing(point:V3,a:number,speed:number,up:number) {
  const t=(up+Math.sqrt(up*up+12*(point[1]-surface)))/6
  return {position:[point[0]+speed*t*Math.sin(a),surface,point[2]+speed*t*Math.cos(a)] as V3,time:t}
}
const direction=(p:Piece)=>p.turn*Math.PI/2
export function nearHighBoard(pieces:readonly Piece[],at:V3):Piece|undefined {
  return pieces.filter(p=>{
    if (p.kind!=='highBoard' || Math.abs(p.y-at[1])>.125 || p.y>.30)return false
    const c=boardContacts(p)
    return Math.hypot(c.ladder[0]-at[0],c.ladder[2]-at[2])<.23 &&
      inWater(landing(c.tip,direction(p),1.13,1.38).position)
  }).sort((a,b)=>{
    const dist=(p:Piece)=>{const q=boardContacts(p).ladder;return Math.hypot(q[0]-at[0],q[2]-at[2])}
    return dist(a)-dist(b)
  })[0]
}
type State={piece:Piece; from:V3; phase:Phase; elapsed:number; flex:number; large:boolean; style:DiveStyle; outcome?:'clean'|'flop'}
export class HighDive {
  private state?:State
  get piece() {return this.state?.piece}
  get phase() {return this.state?.phase}
  get flex() {return this.state?.flex??0}
  reset(){this.state=undefined}
  enter(piece:Piece,position:V3){
    if(this.state || !nearHighBoard([piece],position))return false
    this.state={piece,from:[...position],phase:'climb',elapsed:0,flex:0,large:false,style:'straight'}
    return true
  }
  bounce(large:boolean){
    const s=this.state
    if(!s || s.phase!=='board')return false
    s.phase='bounce';s.elapsed=0;s.large=large;return true
  }
  launch(style:DiveStyle) {
    const s=this.state
    if(!s || s.phase!=='board')return false
    s.phase='flight';s.elapsed=0;s.style=style;return true
  }
  step(seconds:number):{actor:EquipmentActor;entry?:{position:V3;yaw:number;outcome:'clean'|'flop'};water?:{position:V3;outcome:'clean'|'flop';elapsed:number}}|undefined{
    const s=this.state;if(!s)return
    s.elapsed+=Number.isFinite(seconds)?clamp(seconds,0,.05):0
    const yaw=direction(s.piece), c=boardContacts(s.piece)
    const actor=(position:V3,motion:Motion,t=s.elapsed):EquipmentActor=>({position,yaw,motion,pose:sampleMotion(motion,t)})
    if(s.phase==='climb'){
      const t=clamp(s.elapsed/.95,0,1)
      const next=actor(mix(s.from,c.ladder,Math.min(1,t*5)),'poleClimb')
      next.position[1]=s.from[1]+(s.piece.y+HIGH_BOARD_HEIGHT-s.from[1])*t
      if(t>.13 && t<.87){
        const rung=Math.round(clamp((next.position[1]-s.piece.y+.20)/.095,1,5))
        next.grip={point:boardWorld(s.piece,[0,rung*.095,-.29]),hand:'both',weight:.28}
      }
      if(t===1){s.phase='mount';s.elapsed=0}
      return {actor:next}
    }
    if(s.phase==='mount'){
      const t=clamp(s.elapsed/.48,0,1)
      const from:[number,number,number]=[c.ladder[0],c.mount[1],c.ladder[2]]
      const next=actor(t<.5?mix(from,c.mount,t*2):mix(c.mount,c.tip,(t-.5)*2),'run')
      next.pose=blendMotion(next.pose,sampleMotion('idle',0),Math.max(0,(t-.68)/.32))
      if(t===1){s.phase='board';s.elapsed=0}
      return {actor:next}
    }
    if(s.phase==='bounce'){
      const amplitude=s.large?.095:.040, time=s.large?.65:.43
      const t=clamp(s.elapsed/time,0,1)
      s.flex=t<.25 ? amplitude*Math.sin(Math.PI*t/.25) : -amplitude*.31*Math.sin(Math.PI*(t-.25)/.75)
      const p=boardContacts(s.piece,s.flex).tip
      p[1]+=(s.large?.27:.095)*Math.sin(Math.PI*clamp((t-.25)/.75,0,1))
      const next=actor(p,t<.23?'crouch':'jump')
      if(t===1){s.phase='board';s.elapsed=0;s.flex=0}
      return {actor:next}
    }
    if(s.phase==='flight' || s.phase==='splash'){
      const speed=1.13, up=1.38, hit=landing(c.tip,yaw,speed,up)
      if(s.phase==='flight' && s.elapsed<hit.time){
        const t=s.elapsed/hit.time,p=mix(c.tip,hit.position,t)
        p[1]=c.tip[1]+up*s.elapsed-3*s.elapsed*s.elapsed
        s.flex=.055*Math.exp(-s.elapsed*11)*Math.sin(s.elapsed*26)
        const next=actor(p,s.style==='straight'?'dive':'fall',t*.53)
        next.pose.angles.hips[0]=s.style==='straight'?t*147:Math.min(90,t*110)
        return {actor:next}
      }
      if(s.phase==='flight'){
        const downward=6*hit.time-up
        s.outcome=s.style==='straight' && downward>speed*1.20 && inWater(hit.position)?'clean':'flop'
        s.phase='splash';s.elapsed=0;s.flex=0
      }
      const outcome=s.outcome!, t=clamp(s.elapsed/(outcome==='clean'?.33:.56),0,1)
      const p:[number,number,number]=[hit.position[0],surface-(outcome==='clean'?.121:.098)*Math.sin(t*Math.PI/2),hit.position[2]]
      const next=actor(p,'swim')
      const splash=sampleMotion(outcome==='clean'?'dive':'fall',outcome==='clean'?.53:.21)
      splash.angles.hips[0]=outcome==='clean'?148:88
      next.pose=blendMotion(splash,next.pose,t)
      const result={actor:next,water:{position:hit.position,outcome,elapsed:s.elapsed}}
      if(t===1){this.reset();return {...result,entry:{position:p,yaw,outcome}}}
      return result
    }
    return {actor:actor(c.tip,'idle')}
  }
}
