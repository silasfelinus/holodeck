import type { V3 } from './plumber-motion.ts'
import { ACT_WORDS, FamiliarMind, type Act, type Move } from './familiar-mind.ts'
import { FamiliarRoute, type Surface } from './familiar-route.ts'
export type { Surface } from './familiar-route.ts'
export type FamiliarDirection = 'left'|'right'|'forward'|'back'
/** free: it does as it likes. manual: the tablet steers it. */
export type FamiliarMode = 'off'|'free'|'manual'
export type FamiliarPlayer = { position: V3; yaw: number; place: string }
export type Gait = 'still'|'walk'|'trot'|'run'
export type Pace = Readonly<{walk:number;trot:number;run:number}>
export type FamiliarState = {
  position:V3; yaw:number; gait:Gait; act:Act
  /** What the body is doing on the spot, and for how long now. */
  move?:Move; seconds:number
  /** Turning on the spot: to its left below zero, to its right above. */
  turning?:number
  /** Where its eyes go, if anywhere. */
  look?:V3
}
const flat=(a:V3,b:V3)=>Math.hypot(a[0]-b[0],a[2]-b[2])
const turnTo=(from:number,to:number)=>Math.atan2(Math.sin(to-from),Math.cos(to-from))
const beside:readonly [number,number][]=[[.9,1.35],[-.9,1.35],[.8,.9],[-.8,.9],[0,1.55],[.8,-.8]]
// Within reach of a hand, in front but never between the eyes.
const called:readonly [number,number][]=[[.38,.72],[-.38,.72],[.7,.4],[-.7,.4],[0,1.1],[.8,-.3],[-.8,-.3],[.9,1.35],[-.9,1.35]]
/** Nobody stands in the player's shoes, or right before their face. */
const PERSONAL=.62, ROOM=.95, LEASH=3.8, FAR=8, ROAM=3
export const WALK_PACE:Pace={walk:.42,trot:.68,run:.95}
const REPEAT_SPOT=1.1

function relative(p:FamiliarPlayer,side:number,ahead:number):V3 {
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
  return [p.position[0]+side*c+ahead*s,p.position[1],p.position[2]+ahead*c-side*s]
}
type Doing={act:Act;move?:Move;left:number;for:number;from?:V3;way?:V3}

/** One familiar's feet: where it is, where it is going, and whose wish that is. */
export class FamiliarMotion {
  mode:FamiliarMode='off'
  position:V3|null=null
  readonly mind:FamiliarMind
  private readonly pace:Pace
  /** The body's own say on a move: is there headroom, is the clip there. */
  allowed:(move:Move,at:V3)=>boolean=()=>true
  /** Its height against the usual 18 inches: longer legs go further. */
  size=1
  private place=''
  private yaw=0
  private target:V3|null=null
  private doing?:Doing
  private path:V3[]=[]
  private plan?:FamiliarRoute
  private stuck=0
  private gaze?:V3
  private wanted=false
  private stroked=0
  private seen?:V3
  private drift:V3=[0,0,0]
  private visited:V3[]=[]

  constructor(mind:FamiliarMind,pace:Pace=WALK_PACE){this.mind=mind;this.pace=pace}

  get act():Act{return this.doing?.act??'look'}
  get word(){return ACT_WORDS[this.mode==='manual'?'stay':this.act]}
  setMode(mode:FamiliarMode) {
    if(mode===this.mode)return
    this.mode=mode;this.target=null;this.drop()
    if(mode==='off')this.reset()
  }
  reset() { this.place='';this.position=this.target=null;this.seen=undefined;this.drift=[0,0,0];this.visited=[];this.wanted=false;this.stroked=0;this.drop() }
  private speed(gait:Exclude<Gait,'still'>){return this.pace[gait]*Math.sqrt(this.size)}
  private get personal(){return Math.max(PERSONAL,.3+.16*this.size)}
  private drop(){this.doing=undefined;this.path=[];this.plan=undefined;this.stuck=0;this.gaze=undefined}
  /** Stand it here, where there is a floor but no map of it. */
  set(at:V3,yaw:number,place:string){this.reset();this.place=place;this.position=[...at];this.yaw=yaw}
  /** It comes, whatever it was doing. */
  call(){if(this.mode==='off')return;if(this.mode==='manual')this.setMode('free');this.wanted=true}
  /** A hand is on it. */
  stroke(){if(this.mode==='free')this.stroked=.7}

  command(direction:FamiliarDirection,player:FamiliarPlayer,surface:Surface) {
    if(this.mode!=='manual'||this.place!==player.place||!this.position)return false
    const shift={left:[-.68,0],right:[.68,0],forward:[0,.68],back:[0,-.68]}[direction]!
    const [x,,z]=relative({...player,position:this.position},shift[0]!,shift[1]!)
    const target=surface(x,z,this.position)
    if(!target||flat(target,player.position)>4.2)return false
    this.target=target
    return true
  }

  /** Without a surface it stays where it was set and does what it can there. */
  advance(player:FamiliarPlayer,surface:Surface|null,delta:number):FamiliarState|null {
    if(this.mode==='off')return null
    const dt=Number.isFinite(delta)?Math.max(0,Math.min(.08,delta)):0
    if(this.place!==player.place||!this.position||surface&&flat(this.position,player.position)>FAR) {
      if(!surface)return null
      const wanted=this.wanted
      if(this.mode==='manual')this.mode='free'
      this.reset();this.place=player.place;this.wanted=wanted
      this.appear(player,surface,beside)
    }
    if(!this.position)return null
    this.watchPlayer(player,dt)
    return this.mode==='manual'?this.steered(surface,dt):this.freely(player,surface,dt)
  }

  private appear(player:FamiliarPlayer,surface:Surface,spots:readonly (readonly [number,number])[]) {
    for(const [side,ahead] of spots) {
      const [x,,z]=relative(player,side,ahead), at=surface(x,z,player.position)
      if(!at)continue
      this.position=at
      this.yaw=Math.atan2(player.position[0]-x,player.position[2]-z)
      return true
    }
    return false
  }
  private watchPlayer(player:FamiliarPlayer,dt:number) {
    const was=this.seen
    this.seen=[...player.position]
    if(!was||dt<=0)return
    const ease=Math.min(1,dt*6)
    for(const i of [0,2] as const) {
      const speed=(player.position[i]-was[i])/dt
      // A teleport is not a stride.
      this.drift[i]+=((Math.abs(speed)>6?0:speed)-this.drift[i])*ease
    }
  }

  private steered(surface:Surface|null,dt:number):FamiliarState {
    const p=this.position!, target=this.target, left=target?flat(p,target):0
    if(target&&left>.045&&surface) {
      const go=Math.min(left,dt*this.speed('walk')*1.15), dx=target[0]-p[0], dz=target[2]-p[2]
      const next=surface(p[0]+dx/left*go,p[2]+dz/left*go,p)
      if(next&&go>.0001) {
        this.position=next;this.yaw=Math.atan2(dx,dz)
        return {position:next,yaw:this.yaw,gait:'walk',act:'stay',seconds:0}
      }
    } else this.target=null
    return {position:p,yaw:this.yaw,gait:'still',act:'stay',seconds:0}
  }

  private freely(player:FamiliarPlayer,surface:Surface|null,dt:number):FamiliarState {
    const at=this.position!, near=flat(at,player.position)
    const toMe=Math.atan2(at[0]-player.position[0],at[2]-player.position[2])
    const sense={near,watched:near<4.5&&Math.abs(turnTo(player.yaw,toMe))<.45,canWalk:!!surface}
    this.interrupt(player,surface,near,dt)
    const doing=this.doing??this.decide(player,surface,sense)
    doing.for+=dt
    const walking=doing.act==='explore'||doing.act==='follow'||doing.act==='come'||doing.act==='aside'
    let gait:Gait='still'
    this.turning=0
    if(walking&&surface)gait=this.travel(doing,player,surface,near,dt)
    else {
      doing.left-=dt
      this.carry(doing)
      if(doing.act==='greet'||doing.act==='petted'||doing.act==='show')this.face(player.position,dt)
      if(doing.left<=0)this.finish()
    }
    this.mind.live(gait==='run'||gait==='trot'&&doing.act!=='aside'?'run':gait==='walk'?'walk':doing.act,sense,dt)
    const now=this.doing??doing, eyes=now.move?.eyes
    const look=eyes==='shut'||eyes==='ahead'?undefined:eyes==='about'?this.gaze:
      eyes==='player'||now.act==='come'||now.act==='follow'||now.act==='greet'||now.act==='petted'||near<1.6?player.position:undefined
    return {position:this.position!,yaw:this.yaw,gait,act:now.act,move:now.move,seconds:now.for,turning:this.turning,look}
  }

  // What may not wait: a hand, a call, and somebody about to walk into it.
  private interrupt(player:FamiliarPlayer,surface:Surface|null,near:number,dt:number) {
    const at=this.position!, act=this.doing?.act
    if(this.stroked>0) {
      this.stroked-=dt;this.mind.petted(dt);this.wanted=false
      if(act!=='petted') {
        const choice=this.mind.one('petted',m=>this.allowed(m,at))??this.mind.one('greet',m=>this.allowed(m,at))
        this.drop()
        this.doing={act:'petted',move:choice?.move,left:choice?.seconds??2,for:0}
      } else this.doing!.left=Math.max(this.doing!.left,.9)
      return
    }
    if(this.wanted) {
      this.wanted=false;this.mind.called();this.drop()
      if(surface)this.doing={act:'come',left:0,for:0}
      else this.hello()
      return
    }
    if(!surface||act==='come'||act==='aside')return
    const pace=Math.hypot(this.drift[0],this.drift[2])
    if(pace>.28&&near<1.9&&act!=='petted') {
      const ux=this.drift[0]/pace,uz=this.drift[2]/pace, dx=at[0]-player.position[0],dz=at[2]-player.position[2]
      const ahead=dx*ux+dz*uz, off=dx*uz-dz*ux
      if(ahead>-.1&&ahead<Math.max(.7,pace*1.4)&&Math.abs(off)<.5) {
        this.drop();this.doing={act:'aside',left:0,for:0,way:[Math.sign(off||1)*uz,0,-Math.sign(off||1)*ux]}
        return
      }
    }
    if(near>LEASH&&act!=='follow'){this.drop();this.doing={act:'follow',left:0,for:0}}
  }

  private hello() {
    const choice=this.mind.one('greet',m=>this.allowed(m,this.position!))
    this.doing={act:'greet',move:choice?.move,left:choice?.seconds??2,for:0}
  }

  private decide(player:FamiliarPlayer,surface:Surface|null,sense:{near:number;watched:boolean;canWalk:boolean}):Doing {
    const at=this.position!
    const choice=this.mind.choose(sense,move=>(!move.travel||!!surface&&this.runUp(move,player,surface))&&this.allowed(move,at))
    if(choice.act==='explore')return this.doing={act:'explore',left:0,for:0}
    const doing:Doing={act:choice.act,move:choice.move,left:choice.seconds,for:0}
    if(choice.move.travel)doing.from=[...at]
    if(choice.move.eyes==='about') {
      const turn=this.yaw+this.mind.roll(-1.2,1.2)
      this.gaze=[at[0]+Math.sin(turn)*2,at[1]+this.mind.roll(.05,1.5),at[2]+Math.cos(turn)*2]
    }
    return this.doing=doing
  }
  private landing(move:Move):V3{const at=this.position!,d=(move.travel??0)*this.size;return [at[0]+Math.sin(this.yaw)*d,at[1],at[2]+Math.cos(this.yaw)*d]}
  private runUp(move:Move,player:FamiliarPlayer,surface:Surface) {
    const end=this.landing(move)
    return flat(end,player.position)>ROOM&&!!surface(end[0],end[2],this.position!)
  }
  /** A cartwheel carries the body along with it. */
  private carry(doing:Doing) {
    const move=doing.move,from=doing.from
    if(!move?.travel||!from)return
    const all=doing.for+Math.max(0,doing.left), part=all>0?Math.min(1,doing.for/all):1
    const go=move.travel*this.size*part
    this.position=[from[0]+Math.sin(this.yaw)*go,from[1],from[2]+Math.cos(this.yaw)*go]
  }
  private finish(){this.doing=undefined;this.path=[];this.plan=undefined;this.stuck=0}

  private face(to:V3,dt:number) {
    const at=this.position!, turn=turnTo(this.yaw,Math.atan2(to[0]-at[0],to[2]-at[2]))
    this.yaw+=Math.max(-dt*3.4,Math.min(dt*3.4,turn))
  }

  private goal(doing:Doing,player:FamiliarPlayer,surface:Surface):V3|null {
    const at=this.position!
    if(doing.act==='aside') {
      const side=doing.way!
      for(const [out,back] of [[.95,0],[.95,-.4],[-1.1,0],[.4,.9]] as const) {
        const p=surface(at[0]+side[0]*out+side[2]*back,at[2]+side[2]*out-side[0]*back,at)
        if(p)return p
      }
      return null
    }
    if(doing.act==='come'||doing.act==='follow') {
      for(const [side,ahead] of doing.act==='come'?called:beside) {
        const [x,,z]=relative(player,side,ahead), p=surface(x,z,player.position)
        if(p)return p
      }
      return null
    }
    // Somewhere it has not just been, near its player but out of their way.
    let best:V3|null=null, most=-Infinity
    for(let n=0;n<7;n++) {
      const turn=this.mind.roll(0,Math.PI*2), out=this.mind.roll(1.1,ROAM)
      const p:V3=[player.position[0]+Math.sin(turn)*out,at[1],player.position[2]+Math.cos(turn)*out]
      const off=Math.abs(turnTo(player.yaw,turn)), way=flat(p,at)
      if(off<.6&&out<1.7||way<.9)continue
      const fresh=this.visited.reduce((m,v)=>Math.min(m,flat(v,p)),3)
      const score=fresh-way*.25+this.mind.roll(0,1)
      if(score>most){most=score;best=p}
    }
    return best
  }

  private travel(doing:Doing,player:FamiliarPlayer,surface:Surface,near:number,dt:number):Gait {
    const moved=doing.from&&flat(doing.from,player.position)
    const chasing=doing.act==='come'||doing.act==='follow'
    if(!this.plan&&(!this.path.length||chasing&&moved!==undefined&&moved>.9)) {
      const goal=this.goal(doing,player,surface)
      if(goal) {
        const me=player.position, room=this.personal, inside=near<room
        this.plan=new FamiliarRoute(this.position!,goal,doing.act==='explore'?.5:.3,
          (x,z)=>!inside&&Math.hypot(x-me[0],z-me[2])<room)
        doing.from=[...me]
        if(!this.path.length)this.gaze=[goal[0],goal[1]+.1,goal[2]]
      } else if(!this.path.length)return this.giveUp(doing,player,surface)
    }
    if(this.plan) {
      const state=this.plan.step(surface,doing.act==='explore'?1:3)
      if(state==='ready') {
        // It kept walking while it thought, so the first steps of the plan may be behind it.
        const points=this.plan.points, here=this.position!
        while(points.length>1&&flat(here,points[1]!)<=flat(points[0]!,points[1]!))points.shift()
        this.path=points;this.plan=undefined
      } else if(state==='failed') {
        this.plan=undefined
        if(!this.path.length)return this.giveUp(doing,player,surface)
      }
    }
    if(!this.path.length)return 'still'
    return this.walk(doing,player,surface,near,dt)
  }

  private stepping?:V3
  private turning=0
  private walk(doing:Doing,player:FamiliarPlayer,surface:Surface,near:number,dt:number):Gait {
    const next=this.path[0]!, at=this.position!
    // Each stretch of floor is looked at again as it is reached: doors close and chairs move.
    if(this.stepping!==next) {
      if(!surface(next[0],next[2],at)) {
        this.path=[]
        return ++this.stuck>2?this.giveUp(doing,player,surface):'still'
      }
      this.stepping=next
    }
    const turn=turnTo(this.yaw,Math.atan2(next[0]-at[0],next[2]-at[2]))
    this.yaw+=Math.max(-dt*5,Math.min(dt*5,turn))
    const total=this.path.reduce((sum,p,i)=>sum+flat(p,i?this.path[i-1]!:at),0)
    const gait:Gait=doing.act==='come'?(total>1.5?'run':'trot'):doing.act==='aside'?'trot':
      doing.act==='follow'?(near>4.6?'run':near>2.6?'trot':'walk'):'walk'
    if(Math.abs(turn)>1.25){this.turning=Math.sign(turn);return 'walk'}
    let go=this.speed(gait)*dt*(Math.abs(turn)>.6?.55:1)
    while(go>0&&this.path.length) {
      const p=this.path[0]!, here=this.position!, left=flat(here,p)
      if(left<=go+.004) {
        this.position=[...p];this.path.shift();go-=left
        if(this.path.length&&!surface(this.path[0]![0],this.path[0]![2],p)){this.path=[];this.stuck++;return gait}
        this.stepping=this.path[0]
      } else {
        const part=go/left
        this.position=[here[0]+(p[0]-here[0])*part,here[1]+(p[1]-here[1])*part,here[2]+(p[2]-here[2])*part]
        go=0
      }
    }
    if(!this.path.length)this.there(doing)
    return gait
  }

  private there(doing:Doing) {
    const at=this.position!
    this.finish()
    if(doing.act==='come')this.hello()
    else if(doing.act==='explore') {
      if(!this.visited.some(v=>flat(v,at)<REPEAT_SPOT))this.mind.arrived()
      this.visited=[...this.visited.slice(-4),[...at]]
    }
  }

  /** No way there. A call is still answered: it turns up at the player's side. */
  private giveUp(doing:Doing,player:FamiliarPlayer,surface:Surface):Gait {
    this.finish()
    if(doing.act==='come'||doing.act==='follow'&&flat(this.position!,player.position)>LEASH) {
      this.appear(player,surface,doing.act==='come'?called:beside)
      if(doing.act==='come')this.hello()
    } else if(doing.act==='explore') {
      const look=this.mind.one('look',m=>this.allowed(m,this.position!))
      if(look)this.doing={act:'look',move:look.move,left:look.seconds,for:0}
    }
    return 'still'
  }
}
