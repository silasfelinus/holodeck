// Shared, headset-independent lifecycle and comfort policy for room effects.
// Renderers register their resources and consume the frame policy; no raw
// tracking imagery, devices, household geometry or persistence is involved.
export type EffectKind = 'effect' | 'toy' | 'creature' | 'screen'
export type Horror = 'off' | 'eerie' | 'frightening'
export type Point = readonly [number, number, number]
export type ComfortSettings = {
  reducedMotion: boolean
  creatureDensity: number // 0..1, fraction of registered creatures shown
  horror: Horror
  flashes: boolean
}
export type FramePolicy = { opacity: number; motionScale: number; horror: Horror; flashAllowed: boolean }
export type Effect = {
  id: string; kind: EffectKind; cost: number; horror?: Exclude<Horror, 'off'>
  position?: () => Point | undefined
  // Only flash when flashAllowed is true. Request a flash with wantsFlash;
  // the registry grants no more than three across the entire room per second.
  wantsFlash?: () => boolean
  apply: (policy: FramePolicy) => void
  remove: () => void
}
export type Frame = { seconds: number; tracked: boolean; feet?: Point }
const defaults: ComfortSettings = { reducedMotion: false, creatureDensity: 1, horror: 'off', flashes: true }
const rank: Record<Horror, number> = { off: 0, eerie: 1, frightening: 2 }
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const validPoint = (p?: Point): p is Point => !!p && p.length === 3 && p.every(Number.isFinite)
const kinds = new Set<EffectKind>(['effect','toy','creature','screen'])
export class EffectRegistry {
  private entries = new Map<string, Effect>()
  private comfort = { ...defaults }
  private clock = 0
  private flashes: number[] = []
  private trackingOpacity = 1
  private clearing = false
  private _cost = 0
  private readonly budget: number
  constructor(budget = 100) {
    if (!Number.isFinite(budget) || budget < 0) throw new RangeError('effect budget must be finite and nonnegative')
    this.budget = budget
  }
  get size() { return this.entries.size }
  get cost() { return this._cost }
  get settings(): ComfortSettings { return { ...this.comfort } }
  setSettings(value: Partial<ComfortSettings>) {
    if (typeof value.reducedMotion === 'boolean') this.comfort.reducedMotion = value.reducedMotion
    if (typeof value.creatureDensity === 'number' && Number.isFinite(value.creatureDensity)) this.comfort.creatureDensity = clamp(value.creatureDensity,0,1)
    if (value.horror && Object.hasOwn(rank,value.horror)) this.comfort.horror = value.horror
    if (typeof value.flashes === 'boolean') this.comfort.flashes = value.flashes
  }
  // Ownership transfers only when accepted. Rejected candidates stay with
  // the caller, which must dispose any resources it allocated beforehand.
  register(effect: Effect): boolean {
    if(this.clearing || this.entries.size>=512 || !effect.id || this.entries.has(effect.id) || !kinds.has(effect.kind) ||
      !Number.isFinite(effect.cost) || effect.cost < 0 || this._cost+effect.cost>this.budget ||
      typeof effect.apply!=='function' || typeof effect.remove!=='function' ||
      (effect.horror!==undefined && !['eerie','frightening'].includes(effect.horror)))return false
    const owned={...effect}
    this.entries.set(owned.id,owned);this._cost+=owned.cost
    return true
  }
  remove(id: string): boolean {
    const e=this.entries.get(id)
    if(!e)return false
    // Detach before calling arbitrary renderer code: re-entry cannot remove
    // the same object twice, and the budget is returned even if dispose fails.
    this.entries.delete(id);this._cost=Math.max(0,this._cost-e.cost)
    const errors:unknown[]=[]
    try{e.apply({opacity:0,motionScale:0,horror:'off',flashAllowed:false})}catch(error){errors.push(error)}
    try{e.remove()}catch(error){errors.push(error)}
    if(errors.length)throw new AggregateError(errors,'Effect cleanup failed: '+id)
    return true
  }
  clear(): unknown[] {
    if(this.clearing)return []
    this.clearing=true
    const errors:unknown[]=[]
    try{
      for(const id of [...this.entries.keys()])try{this.remove(id)}catch(error){errors.push(error)}
    }finally{this.clearing=false}
    return errors
  }
  tick(frame: Frame): unknown[] {
    const elapsed=Number.isFinite(frame.seconds)?Math.max(0,frame.seconds):0
    this.clock+=elapsed
    this.flashes=this.flashes.filter(t=>this.clock-t<1)
    // Lost tracking fades instead of leaving moving effects detached from the
    // real room. Restoring tracking ramps back in rather than flashing on.
    const dt=clamp(elapsed,0,.25)
    this.trackingOpacity=clamp(this.trackingOpacity+(frame.tracked?1:-1)*dt*4,0,1)
    const errors:unknown[]=[]
    const snapshot=[...this.entries.values()]
    const creatures=snapshot.filter(e=>e.kind==='creature').sort((a,b)=>a.id.localeCompare(b.id))
    const visible=new Set(creatures.slice(0,Math.floor(creatures.length*this.comfort.creatureDensity)).map(e=>e.id))
    for(const e of snapshot){
      if(this.entries.get(e.id)!==e)continue
      try{
        let opacity=this.trackingOpacity
        if(e.kind==='creature'&&!visible.has(e.id))opacity=0
        if(e.horror&&rank[e.horror]>rank[this.comfort.horror])opacity=0
        const p=e.position?.()
        // Local soft exclusion volume around the feet. Applies even to toys
        // and screens; their logical state is unaffected by presentation.
        if(validPoint(p)&&validPoint(frame.feet)){
          const distance=Math.hypot(p[0]-frame.feet[0],p[1]-frame.feet[1],p[2]-frame.feet[2])
          opacity*=clamp((distance-.25)/.55,0,1)
        }
        // No flash while tracking is lost, invisible, or reduced-motion is on.
        const flashAllowed=frame.tracked&&opacity>.99&&this.comfort.flashes&&!this.comfort.reducedMotion&&this.flashes.length<3&&!!e.wantsFlash?.()
        if(this.entries.get(e.id)!==e)continue
        if(flashAllowed)this.flashes.push(this.clock)
        e.apply({opacity,motionScale:frame.tracked?(this.comfort.reducedMotion ? .2 : 1):0,horror:this.comfort.horror,flashAllowed})
      }catch(error){
        errors.push(error)
        // Fail closed if a renderer callback cannot enforce comfort policy.
        try{this.remove(e.id)}catch(disposeError){errors.push(disposeError)}
      }
    }
    return errors
  }
}
