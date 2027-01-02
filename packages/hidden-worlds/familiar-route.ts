import type { V3 } from './plumber-motion.ts'

/** The floor at x,z when the body can get there in one step from `from`, otherwise null. */
export type Surface = (x:number,z:number,from?:V3)=>V3|null
/** One step of a route. The body is swept along it, so nothing thin is stepped through. */
export const STRIDE = .42
const MAX_CHECKS = 220
const flat = (a:V3,b:V3) => Math.hypot(a[0]-b[0],a[2]-b[2])
const around = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]] as const
type Node = { at:V3; parent?:Node; cost:number }
type Open = { ix:number; iz:number; from:Node; cost:number; guess:number }

/**
 * A way over the floor, looked for a few checks at a time so that no frame waits
 * for it: straight there if possible, otherwise round whatever stands between.
 */
export class FamiliarRoute {
  state:'finding'|'ready'|'failed' = 'finding'
  /** From the first step to the last, without the place it starts from. */
  points:V3[] = []
  private from:V3
  readonly to:V3
  private reach:number
  private avoid:(x:number,z:number)=>boolean
  private line:V3[]
  private open?:Open[]
  private readonly seen = new Set<string>()
  private best?:Node
  private checks = 0

  /** `reach`: how near the end counts as there. `avoid`: floor it may stand on but should not cross. */
  constructor(from:V3,to:V3,reach=.3,avoid:(x:number,z:number)=>boolean=()=>false) {
    this.from=[...from];this.to=[...to];this.reach=reach;this.avoid=avoid
    this.line=[this.from]
  }

  step(surface:Surface,checks=2) {
    for(let n=0;n<checks&&this.state==='finding';n++) {
      if(++this.checks>MAX_CHECKS)this.settle()
      else if(this.open)this.search(surface)
      else this.straight(surface)
    }
    return this.state
  }

  private shy(at:V3,x:number,z:number) { return this.avoid(x,z)||this.avoid((at[0]+x)/2,(at[2]+z)/2) }

  private straight(surface:Surface) {
    const at=this.line[this.line.length-1]!, left=flat(at,this.to)
    if(left<=.02) { this.finish(this.line.slice(1)); return }
    const go=Math.min(1,STRIDE/left)
    const x=at[0]+(this.to[0]-at[0])*go, z=at[2]+(this.to[2]-at[2])*go
    const next=this.shy(at,x,z)?null:surface(x,z,at)
    if(next){this.line.push(next);return}
    if(left<=this.reach&&this.line.length>1){this.finish(this.line.slice(1));return}
    const start:Node={at:this.from,cost:0}
    this.best=start;this.open=[];this.seen.add('0,0')
    this.spread(start,0,0)
  }

  private spread(node:Node,ix:number,iz:number) {
    for(const [dx,dz] of around) {
      const key=(ix+dx)+','+(iz+dz)
      if(this.seen.has(key))continue
      const x=this.from[0]+(ix+dx)*STRIDE, z=this.from[2]+(iz+dz)*STRIDE
      if(this.shy(node.at,x,z))continue
      const cost=node.cost+(dx&&dz?1.414:1)*STRIDE
      this.open!.push({ix:ix+dx,iz:iz+dz,from:node,cost,guess:cost+Math.hypot(x-this.to[0],z-this.to[2])*1.15})
    }
  }

  private search(surface:Surface) {
    const open=this.open!
    let pick=-1
    for(let i=0;i<open.length;i++)if(!this.seen.has(open[i]!.ix+','+open[i]!.iz)&&(pick<0||open[i]!.guess<open[pick]!.guess))pick=i
    if(pick<0){this.settle();return}
    const [next]=open.splice(pick,1) as [Open]
    const at=surface(this.from[0]+next.ix*STRIDE,this.from[2]+next.iz*STRIDE,next.from.at)
    // Another neighbour may still get here, for instance from the top of a step.
    if(!at)return
    this.seen.add(next.ix+','+next.iz)
    const node:Node={at,parent:next.from,cost:next.cost}
    if(flat(at,this.to)<flat(this.best!.at,this.to))this.best=node
    if(flat(at,this.to)<=Math.max(this.reach,STRIDE*.75)){this.finish(this.trace(node));return}
    this.spread(node,next.ix,next.iz)
  }

  private trace(node:Node) {
    const points:V3[]=[]
    for(let n:Node|undefined=node;n?.parent;n=n.parent)points.unshift(n.at)
    return points
  }
  /** Nowhere left to look: a real gain is still worth walking, and says so by stopping short. */
  private settle() {
    const best=this.best, points=best?this.trace(best):this.line.slice(1)
    const end=points[points.length-1]
    if(end&&flat(end,this.to)<flat(this.from,this.to)-STRIDE*2)this.finish(points)
    else this.state='failed'
  }
  private finish(points:V3[]) {
    this.points=points
    this.state=points.length?'ready':'failed'
  }
}
