// The magic top hat and the stage puffer. Whatever comes out of the hat is its own
// business from then on (toySurprises.ts); the hat knows where its opening is, in a hand or
// standing about, and who is reaching into it.
import { Matrix, Vector3 } from '@babylonjs/core'
import { HAT_OPENING, PUFF_TIP, reachesHat, type MagicToy } from '../../../packages/toys/magicProps.ts'
import type { Gift } from '../../../packages/toys/hatLives.ts'
import type { Side } from '../../../packages/toys/items.ts'
import { add, sub, unit, type Vec3 } from '../../../packages/toys/world.ts'
import { out, type Grip, type Play, type Stage } from './toyStage'

type Cloud = { side: Side; origin: Vec3; way: Vec3; at: number }
type Mouth = { source: object; frame: Matrix; at: Vec3; up: Vec3; standing: boolean }
const inv = new Matrix(), a = Vector3.Zero()

export class ToyMagic implements Play {
  private clouds: Cloud[] = []
  private last = -Infinity
  private drawn: Mouth[] = []
  /** Every hat there is to reach into, as it was last drawn. */
  mouths: readonly Mouth[] = []
  private readonly reaching = new Map<Side, object>()
  puffs = 0
  /** `next` is whatever comes out now, and `show` lets go of it, with this speed. */
  constructor(private stage: Stage, private id: MagicToy, private motion: () => number, private next?: () => Gift, private show?: (gift: Gift, at: Vec3, v: Vec3) => void) {}
  get busy() { return this.clouds.length > 0 }
  /** The hat that this hand is in, if it is in one. */
  reached(at: Vector3): Mouth | null {
    return this.mouths.find(({ frame }) => { frame.invertToRef(inv); Vector3.TransformCoordinatesToRef(at, inv, a); return reachesHat([a.x, a.y, a.z]) }) ?? null
  }
  /** Close on a hidden surprise. Nothing is revealed until the closed hand clears the rim. */
  grasp(side: Side, at: Vector3): boolean {
    const mouth = this.reached(at)
    if (!mouth) return false
    this.reaching.set(side, mouth.source)
    return true
  }
  cancelGrasp(side: Side) { this.reaching.delete(side) }
  withdraw(side: Side, at: Vector3): Gift | null {
    const source = this.reaching.get(side)
    if (!source) return null
    const mouth = this.mouths.find(mouth => mouth.source === source)
    if (!mouth) { this.cancelGrasp(side); return null }
    const x = at.x - mouth.at[0], y = at.y - mouth.at[1], z = at.z - mouth.at[2]
    const rise = x * mouth.up[0] + y * mouth.up[1] + z * mouth.up[2]
    // A sideways sweep leaves the hat through the side instead of its opening.
    if (x * x + y * y + z * z - rise * rise > .22 ** 2) { this.cancelGrasp(side); return null }
    if (rise < .08) return null
    this.cancelGrasp(side)
    if (this.stage.now - this.last < .32) return null
    this.last = this.stage.now
    this.stage.sound.plop(mouth.at)
    return this.next!()
  }
  fire(grip: Grip) {
    if (this.id === 'magic-hat') {
      if (this.stage.now - this.last < .32) return
      this.last = this.stage.now
      const at = out(HAT_OPENING, grip.frame), up = unit(sub(out([HAT_OPENING[0], HAT_OPENING[1] + 1, HAT_OPENING[2]], grip.frame), at)), gift = this.next!()
      // Up out of it, ahead and toward the middle, never twice to the same place.
      const { m } = grip.frame, wide = Math.hypot(m[0]!, m[2]!) || 1, aside = (grip.side === 'right' ? -1 : 1) * (.1 + Math.random() * 1) / wide, far = .9 + Math.random() * .8
      this.show!(gift, add(at, up, .09), [up[0] * 2.3 + grip.way[0] * far + m[0]! * aside, up[1] * 2.3, up[2] * 2.3 + grip.way[2] * far + m[2]! * aside])
      this.stage.sound.plop(at); this.stage.haptic(grip.side, .28)
      return
    }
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
  rest(side: Side){ this.clouds=this.clouds.filter(item=>item.side!==side) }
  clear(){ this.clouds.length=0; this.last=-Infinity; this.reaching.clear(); this.drawn=[]; this.mouths=[] }
  step(){
    this.mouths=this.drawn; this.drawn=[]
    this.clouds=this.clouds.filter(cloud=>this.stage.now-cloud.at<.64)
  }
  draw(frame: Matrix,_kick:number,_warm:number,_ready:boolean,tone:number,loose?:object|null){
    this.stage.crowd(this.id).add(frame,1,1,1,tone)
    if(this.id!=='magic-hat') return
    const at=out(HAT_OPENING,frame), up=unit(sub(out([HAT_OPENING[0],HAT_OPENING[1]+1,HAT_OPENING[2]],frame),at))
    // One that lies on its side, or is still in the air, is no use to anybody.
    if(loose==null || up[1]>.9) this.drawn.push({source:loose??frame,frame:frame.clone(),at,up,standing:loose!=null})
  }
  drawAll(){
    const motion=this.motion(), air=this.stage.fx.air
    for(const cloud of this.clouds){
      const age=(this.stage.now-cloud.at)/.64, fade=Math.sin(age*Math.PI)
      const at=this.stage.fx.local(add(cloud.origin,cloud.way,.035+.16*age*motion))
      air.draw('smoke',at,.07+.13*age,[1,.52,.23],fade*.58,null,false,0,age)
      air.draw('glow',at,.08+.07*age,[1,.71,.38],fade*.42,null,false,0,age)
    }
  }
  state(){return {puffs:this.puffs,clouds:this.clouds.length}}
}
