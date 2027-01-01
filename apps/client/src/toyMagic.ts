import { Matrix, Vector3 } from '@babylonjs/core'
import { HAT_OPENING, MagicDeck, PUFF_TIP, reachesHat, type Gift, type MagicToy } from '../../../packages/toys/magicProps.ts'
import type { Side } from '../../../packages/toys/items.ts'
import { add, type Vec3 } from '../../../packages/toys/world.ts'
import { out, type Grip, type Play, type Stage } from './toyStage'

type Reward = { id: Gift; owner: Side; born: number; origin: Vec3; up: Vec3; pull?: Side; at: Vec3 }
type Cloud = { side: Side; origin: Vec3; way: Vec3; at: number }
export type MagicPalm = { side: Side; at: Vector3; closed: boolean; tablet: boolean }
const inv = new Matrix(), mat = new Matrix(), a = Vector3.Zero()
const LIMIT = 3

export class ToyMagic implements Play {
  private deck = new MagicDeck()
  private rewards: Reward[] = []
  private clouds: Cloud[] = []
  private last = -Infinity
  pulls = 0
  puffs = 0
  constructor(private stage: Stage, private id: MagicToy, private palm: (side: Side) => MagicPalm | undefined, private motion: () => number) {}
  get busy() { return this.rewards.length + this.clouds.length > 0 }
  canReach(frame: Matrix, at: Vector3) {
    frame.invertToRef(inv)
    Vector3.TransformCoordinatesToRef(at,inv,a)
    return reachesHat([a.x,a.y,a.z])
  }
  pull(grip: Grip, hand: MagicPalm) {
    if (grip.side === hand.side || hand.tablet || !this.canReach(grip.frame, hand.at)) return false
    this.reveal(grip, hand.side)
    return true
  }
  private reveal(grip: Grip, pull?: Side) {
    if (this.stage.now-this.last < .32) return
    this.last=this.stage.now
    const origin=out(HAT_OPENING,grip.frame), raised=out([HAT_OPENING[0],HAT_OPENING[1]+.24,HAT_OPENING[2]],grip.frame)
    this.rewards.push({id:this.deck.draw(),owner:grip.side,born:this.stage.now,origin,up:[raised[0]-origin[0],raised[1]-origin[1],raised[2]-origin[2]],pull,at:origin})
    if(this.rewards.length>LIMIT) this.rewards.shift()
    this.pulls++
    this.stage.sound.plop(origin)
    this.stage.haptic(pull ?? grip.side,.28)
  }
  fire(grip: Grip) {
    if(this.id==='magic-hat') { this.reveal(grip);return }
    const origin=out(PUFF_TIP,grip.frame), way=grip.way, end=add(origin,way,.26)
    // Only a transient cartoon cloud, with no force, target hit, ignition, or room change.
    const hit=this.stage.world.trace(origin,end,.025)
    if(hit && hit.at<.15) return
    this.clouds.push({side:grip.side,origin,way:[way[0]*(hit?.at??1),way[1]*(hit?.at??1),way[2]*(hit?.at??1)],at:this.stage.now})
    if(this.clouds.length>2) this.clouds.shift()
    this.puffs++
    this.stage.sound.plop(origin)
  }
  special(){return false}
  rest(side: Side){
    this.rewards=this.rewards.filter(item=>item.owner!==side && item.pull!==side)
    this.clouds=this.clouds.filter(item=>item.side!==side)
  }
  clear(){this.rewards.length=this.clouds.length=0;this.last=-Infinity}
  step(){
    this.rewards=this.rewards.filter(reward=>this.stage.now-reward.born<4)
    this.clouds=this.clouds.filter(cloud=>this.stage.now-cloud.at<.64)
  }
  draw(frame: Matrix,_kick:number,_warm:number,_ready:boolean,tone:number){this.stage.crowd(this.id).add(frame,1,1,1,tone)}
  drawAll(){
    const motion=this.motion()
    for(const item of this.rewards){
      const t=this.stage.now-item.born, q=Math.min(1,t/.24)
      const palm=item.pull && this.palm(item.pull)
      let goal:Vec3=add(item.origin,item.up,1)
      if(palm && palm.closed && !palm.tablet) goal=[palm.at.x,palm.at.y+.043,palm.at.z]
      else if(item.pull){item.pull=undefined; item.origin=item.at; item.up=[0,.03,0];goal=add(item.origin,item.up,1)}
      item.at=[item.origin[0]+(goal[0]-item.origin[0])*q,item.origin[1]+(goal[1]-item.origin[1])*q,item.origin[2]+(goal[2]-item.origin[2])*q]
      const scale=Math.max(.02,Math.min(1,t/.15,(4-t)/.24))
      Matrix.ScalingToRef(scale,scale,scale,mat)
      mat.setTranslationFromFloats(...item.at)
      this.stage.crowd(item.id).add(mat)
    }
    const air=this.stage.fx.air
    for(const cloud of this.clouds){
      const age=(this.stage.now-cloud.at)/.64, fade=Math.sin(age*Math.PI)
      const at=this.stage.fx.local(add(cloud.origin,cloud.way,.035+.16*age*motion))
      air.draw('smoke',at,.07+.13*age,[1,.52,.23],fade*.58,null,false,0,age)
      air.draw('glow',at,.08+.07*age,[1,.71,.38],fade*.42,null,false,0,age)
    }
  }
  state(){return {reveals:this.pulls,live:this.rewards.map(item=>item.id),puffs:this.puffs,clouds:this.clouds.length}}
}
