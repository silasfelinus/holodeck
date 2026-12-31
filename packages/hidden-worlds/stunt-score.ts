import { STUNT_MOVES, type StuntEvent, type StuntMove } from './stunt-events.ts'

export const CHAIN_TICKS = 120
export const REPEAT_COOLDOWN_TICKS = 18
const LIMIT = 1_000_000_000
const MAX_ACTIVE = 8
const isId = (value:number) => Number.isSafeInteger(value) && value>=0
const needsLanding = (move:StuntMove) => {
  const family=STUNT_MOVES[move]
  return family==='air'||family==='wall'||family==='pad'||family==='cannon'||
    move==='rope-transfer-flip'||move==='trapeze-release'
}
const base = (move:StuntMove) => needsLanding(move) ? 100 : 60

export type StuntScoreSnapshot = {
  run: number; score: number; pending: number; chain: number; bestChain: number; variety: number
}

/** Integer simulation ticks (60/s). Accept authoritative journal events, never render poses. */
export class StuntScore {
  private run=0
  private tick=-1
  private attempt=-1
  private contact=-1
  private landingTick=-1
  private points=0
  private pending=0
  private count=0
  private longest=0
  private lastAward=-Infinity
  private active=new Map<number,StuntMove>()
  private repeats=new Map<StuntMove,number>()
  private cooldown=new Map<StuntMove,number>()
  private families=new Set<(typeof STUNT_MOVES)[StuntMove]>()

  snapshot():StuntScoreSnapshot {
    return {run:this.run,score:this.points,pending:this.pending,chain:this.count,bestChain:this.longest,variety:this.families.size}
  }

  reset(run:number):boolean {
    if (!isId(run)||run<=this.run) return false
    this.run=run
    this.tick=this.attempt=this.contact=this.landingTick=-1
    this.points=this.longest=0
    this.cooldown.clear()
    this.active.clear()
    this.breakChain()
    return true
  }

  private breakChain() {
    this.pending=this.count=0
    this.lastAward=-Infinity
    this.repeats.clear()
    this.families.clear()
  }

  private order(run:number,tick:number) {
    return run===this.run&&isId(tick)&&tick>=this.tick
  }

  private advance(tick:number) {
    this.tick=tick
    if (this.count&&tick-this.lastAward>CHAIN_TICKS) this.breakChain()
  }

  /** Authoritative wipeout when no move attempt remains to invalidate. */
  wipeout(run:number,tick:number):boolean {
    if (!this.order(run,tick)) return false
    this.advance(tick)
    this.active.clear()
    this.breakChain()
    return true
  }

  record(event:StuntEvent):boolean {
    const { run,tick }=event
    if (!this.order(run,tick)) return false
    if (event.type==='landing') {
      if (!isId(event.contact)||event.contact<=this.contact||tick===this.landingTick) return false
      this.advance(tick)
      this.contact=event.contact
      this.landingTick=tick
      this.points=Math.min(LIMIT,this.points+this.pending)
      this.pending=0
      this.longest=Math.max(this.longest,this.count)
      return true
    }
    const { attempt,move }=event
    if (!isId(attempt)||!Object.hasOwn(STUNT_MOVES,move)) return false
    if (event.type==='start') {
      if (attempt<=this.attempt||this.active.size>=MAX_ACTIVE) return false
      this.advance(tick)
      this.attempt=attempt
      this.active.set(attempt,move)
      return true
    }
    if (event.type==='invalid'&&event.reason==='rejected') return false
    if (this.active.get(attempt)!==move) return false
    this.advance(tick)
    this.active.delete(attempt)
    if (event.type==='invalid') {
      if (event.reason==='wipeout') this.active.clear()
      this.breakChain()
      return true
    }
    if (tick-(this.cooldown.get(move)??-Infinity)<REPEAT_COOLDOWN_TICKS) return true
    this.cooldown.set(move,tick)
    const repeated=(this.repeats.get(move)??0)+1
    this.repeats.set(move,repeated)
    const family=STUNT_MOVES[move]
    const fresh=!this.families.has(family)
    this.families.add(family)
    this.count=Math.min(1000,this.count+1)
    this.lastAward=tick
    const multiplier=4+Math.min(8,this.count-1)
    const earned=Math.max(1,Math.floor((base(move)+(fresh?25:0))*multiplier/(4*repeated)))
    if (needsLanding(move)||this.pending) this.pending=Math.min(LIMIT,this.pending+earned)
    else {
      this.points=Math.min(LIMIT,this.points+earned)
      this.longest=Math.max(this.longest,this.count)
    }
    return true
  }
}

