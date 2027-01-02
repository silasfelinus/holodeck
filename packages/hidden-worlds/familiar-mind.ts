// What a familiar feels like doing. Small, seeded and free of any one body: a body
// says which moves it has, and the mind picks between them and wandering about.

export type Act = 'explore'|'look'|'rest'|'play'|'show'|'follow'|'come'|'greet'|'petted'|'aside'|'stay'
/** One word for the tablet. */
export const ACT_WORDS:Readonly<Record<Act,string>> = {
  explore:'Exploring', look:'Curious', rest:'Resting', play:'Playing', show:'Performing', follow:'Following',
  come:'Coming', greet:'Greeting', petted:'Happy', aside:'Dodging', stay:'Waiting',
}
export type Move = Readonly<{
  id:string
  act:'look'|'rest'|'play'|'show'|'greet'|'petted'
  /** Shortest and longest it lasts. */
  seconds:readonly [number,number]
  /** Only between these, from 0 (worn out) to 1 (wide awake). */
  energy?:readonly [number,number]
  /** Metres it carries the body forward, for a body half a metre tall. */
  travel?:number
  /** What usually comes after it: a stretch after a nap. */
  then?:string
  /** Strength it gives back each second. */
  restores?:number
  /** Where the eyes go meanwhile. */
  eyes?:'player'|'about'|'ahead'|'shut'
}>
/** 0 to 1 each. */
export type Temper = Readonly<{ bold:number; lively:number; fond:number }>
export type Sense = Readonly<{
  /** Floor distance to the player in metres. */
  near:number
  /** The player is looking this way. */
  watched:boolean
  canWalk:boolean
}>
export type Choice = { act:'explore' } | { act:Move['act']; move:Move; seconds:number }
type Busy = Act|'walk'|'run'

const clamp=(n:number)=>Math.max(0,Math.min(1,n))
/** Same numbers every time for the same seed, so a test can watch a whole afternoon. */
export function seeded(seed:number) {
  let n=seed>>>0
  return ()=>{ n=(n+0x6d2b79f5)>>>0; let t=Math.imul(n^n>>>15,1|n); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296 }
}

export class FamiliarMind {
  energy=.8; curiosity=.75; mood=.6; company=.3; fun=.35
  private readonly temper:Temper
  private readonly moves:readonly Move[]
  private readonly random:()=>number
  private last?:Act
  private lastMove?:string
  private next?:string
  private readonly when=new Map<string,number>()
  private count=0
  private ease=0

  constructor(temper:Temper,moves:readonly Move[],random:()=>number=Math.random) {
    this.temper=temper;this.moves=moves;this.random=random
  }
  roll(low=0,high=1) { return low+(high-low)*this.random() }

  /** Time passes, and what it is busy with tires or rests it. */
  live(busy:Busy,sense:Sense,dt:number) {
    const tire={run:.022,walk:.009,play:.03,show:.03,explore:.009,follow:.012,come:.012,aside:.01,look:0,greet:0,petted:-.006,stay:-.01,rest:-this.ease}[busy]
    this.energy=clamp(this.energy-tire*dt*(busy==='rest'?1:1.35-.7*this.temper.lively))
    this.curiosity=clamp(this.curiosity+(busy==='look'?.012:busy==='rest'?.02:.04)*dt)
    this.fun=clamp(this.fun+(busy==='rest'?.008:.02)*dt)
    this.company=clamp(this.company+(sense.near>2?.014:-.03)*dt)
    this.mood=clamp(this.mood+(.6-this.mood)*.01*dt)
  }
  arrived() { this.curiosity=clamp(this.curiosity-.4); if(this.roll()<.6)this.next='look' }
  called() { this.mood=clamp(this.mood+.15); this.company=0; this.energy=Math.max(.25,this.energy); this.next=undefined }
  petted(dt:number) { this.mood=clamp(this.mood+.12*dt); this.company=0 }

  /** What to do now that the last thing is over. `allowed` is the body's own word on a move here. */
  choose(sense:Sense,allowed:(move:Move)=>boolean=()=>true):Choice {
    const {bold,lively,fond}=this.temper
    const promised=this.next
    this.next=undefined
    if(promised) {
      const move=this.moves.find(m=>m.id===promised)
      const options=move?[move]:this.fit(promised as Move['act'],allowed)
      const pick=this.fresh(options.filter(m=>m.id!==this.lastMove&&allowed(m)))
      if(pick)return this.begin(pick)
    }
    const close=sense.near<3.2, crowd=sense.near<.85
    const wants:[Act,number][]=[
      ['explore',sense.canWalk?this.curiosity*(.55+.75*bold)*(.35+.65*this.energy):0],
      ['look',.22+(sense.canWalk?this.curiosity*.3:0)],
      ['rest',(sense.canWalk?.05+.2*(1-lively):.3)+(1-this.energy)*(1.3-.5*lively)],
      ['play',crowd?0:this.fun*this.energy*this.mood*(.5+1.1*lively)],
      ['show',crowd||!close?0:this.fun*this.energy*this.mood*(sense.watched?1:.4)*(.4+.8*fond)],
      ['greet',close?this.company*.5*fond:0],
    ]
    const ranked=wants.map(([act,want])=>({act,want:want*this.roll(.7,1.3)*(act===this.last?.45:1)})).sort((a,b)=>b.want-a.want)
    for(const {act,want} of ranked) {
      if(want<=0)break
      if(act==='explore'){this.last=act;return {act}}
      const pick=this.fresh(this.fit(act as Move['act'],allowed).filter(m=>m.id!==this.lastMove))
      if(pick)return this.begin(pick)
    }
    // A body with a single move still has to stand somehow.
    const able=this.moves.filter(m=>m.act!=='petted'&&allowed(m)), other=able.filter(m=>m.id!==this.lastMove)
    return this.begin(this.fresh(other.length?other:able)??this.moves[0]!)
  }
  /** One move of a kind, such as how it says hello. Never the same twice running when there is another. */
  one(act:Move['act'],allowed:(move:Move)=>boolean=()=>true) {
    const options=this.fit(act,allowed), other=options.filter(m=>m.id!==this.lastMove)
    const pick=this.fresh(other.length?other:options)
    return pick&&this.begin(pick)
  }
  private fit(act:Move['act'],allowed:(move:Move)=>boolean) {
    const all=this.moves.filter(m=>m.act===act&&allowed(m))
    const now=all.filter(m=>!m.energy||this.energy>=m.energy[0]&&this.energy<=m.energy[1])
    return now.length?now:all.filter(m=>!m.energy)
  }
  /** Whatever it has not done for longest, give or take a whim. */
  private fresh(moves:readonly Move[]) {
    let best:Move|undefined, least=Infinity
    for(const move of moves) {
      const score=(this.when.get(move.id)??-6)+this.roll(0,4)
      if(score<least){least=score;best=move}
    }
    return best
  }
  private begin(move:Move):Extract<Choice,{move:Move}> {
    this.when.set(move.id,++this.count)
    this.ease=move.restores??.004
    if(move.act==='play'||move.act==='show')this.fun=clamp(this.fun-.3)
    this.last=move.act;this.lastMove=move.id;this.next=move.then
    return {act:move.act,move,seconds:this.roll(...move.seconds)}
  }
}
