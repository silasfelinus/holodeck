// Pure gallery timeline: opaque authorized references only. This state is not
// a playback capability. Callers must reauthorize selection and every grant.
export type GalleryImage = { libraryId: string; itemId: string; gif?: true }
export type GalleryFrame = { image: GalleryImage | null; due: number | null; pinned: boolean }
export type GallerySettings = { minSeconds: number; maxSeconds: number; staticMode: boolean }
export const MAX_GALLERY_IMAGES = 4000
// Was 12 (t-032 first slice); the Infinite Gallery screen engine drives up to 200 screens.
export const MAX_GALLERY_FRAMES = 256
const slug = /^[a-z][a-z0-9-]{0,63}$/
const opaque = /^[0-9a-f]{64}$/
const key = (image: GalleryImage) => image.libraryId + ':' + image.itemId
export function galleryImages(input: readonly GalleryImage[]): GalleryImage[] {
  if (!Array.isArray(input) || input.length > MAX_GALLERY_IMAGES) throw Error('Gallery image limit')
  const unique = new Map<string, GalleryImage>()
  for (const row of input) {
    if (!row || typeof row.libraryId !== 'string' || typeof row.itemId !== 'string' ||
        !slug.test(row.libraryId) || !opaque.test(row.itemId)) throw Error('Invalid image reference')
    unique.set(key(row), { libraryId: row.libraryId, itemId: row.itemId, ...(row.gif === true && { gif: true }) })
  }
  return [...unique.values()].sort((a,b) => key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0)
}
function settings(value: GallerySettings): GallerySettings {
  if (!Number.isInteger(value.minSeconds) || !Number.isInteger(value.maxSeconds) ||
      value.minSeconds < 3 || value.maxSeconds > 3600 || value.minSeconds > value.maxSeconds ||
      typeof value.staticMode !== 'boolean') throw Error('Invalid gallery dwell')
  return { ...value }
}
function timestamp(value: number) {
  if (!Number.isSafeInteger(value) || value < 0 || value > Number.MAX_SAFE_INTEGER - 3600000) throw Error('Invalid gallery clock')
  return value
}
export class GalleryTimeline {
  private pool: GalleryImage[]
  private bag: GalleryImage[] = []
  private randomState: number
  private frames: GalleryFrame[]
  private config: GallerySettings
  private clock: number
  private pausedAt: number | null = null
  constructor(images: readonly GalleryImage[], seed: number, frameCount: number, now: number,
    config: GallerySettings = { minSeconds: 30, maxSeconds: 120, staticMode: false }) {
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff ||
        !Number.isInteger(frameCount) || frameCount < 1 || frameCount > MAX_GALLERY_FRAMES) throw Error('Invalid gallery seed or frame count')
    this.clock = timestamp(now); this.config = settings(config); this.pool = galleryImages(images)
    this.randomState = seed || 0x9e3779b9
    this.frames = Array.from({length: frameCount}, () => ({image: null, due: null, pinned: false}))
    for (let i=0; i<this.frames.length; i++) this.replace(i, now)
  }
  private random() {
    let x=this.randomState
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5
    this.randomState=x>>>0
    return this.randomState/0x100000000
  }
  private time(now: number) {
    timestamp(now)
    if (now < this.clock) throw Error('Gallery clock moved backwards')
    this.clock=now
    return now
  }
  private refill() {
    this.bag=[...this.pool]
    for(let i=this.bag.length-1;i>0;i--) {
      const j=Math.floor(this.random()*(i+1))
      ;[this.bag[i],this.bag[j]]=[this.bag[j]!,this.bag[i]!]
    }
  }
  private deadline(now:number) {
    if(this.config.staticMode || !this.pool.length) return null
    return now+1000*(this.config.minSeconds+Math.floor(this.random()*(this.config.maxSeconds-this.config.minSeconds+1)))
  }
  private replace(index:number,now:number) {
    const frame=this.frames[index]!
    if(!this.bag.length) this.refill()
    // Keep currently visible images distinct where possible, but do not
    // refill a nonempty bag just to avoid an occupied reference.
    const occupied=new Set(this.frames.flatMap((f,i)=>i!==index&&f.image?[key(f.image)]:[]))
    const previous=frame.image && key(frame.image)
    let choice=this.bag.findIndex(row=>!occupied.has(key(row))&&key(row)!==previous)
    if(choice<0) choice=this.bag.findIndex(row=>!occupied.has(key(row)))
    if(choice<0 && this.bag.length && this.pool.length>=this.frames.length) {
      // All remaining entries are visible on other frames. Hold until
      // one becomes free rather than duplicate or silently skip the bag.
      frame.due=this.deadline(now); return
    }
    if(choice<0) choice=this.bag.length?0:-1
    frame.image=choice<0?null:this.bag.splice(choice,1)[0]!
    frame.due=frame.pinned?null:this.deadline(now)
  }
  private frame(index:number) {
    if(!Number.isInteger(index)||index<0||index>=this.frames.length)throw Error('Invalid gallery frame')
    return this.frames[index]!
  }
  snapshot() {
    return { paused:this.pausedAt!==null, settings:{...this.config}, frames:this.frames.map(f=>({...f,image:f.image?{...f.image}:null})) }
  }
  tick(now:number) {
    this.time(now)
    if(this.pausedAt!==null)return this.snapshot()
    // At most one replacement per frame per tick; sleeping clients never
    // trigger an unbounded catch-up loop.
    this.frames.forEach((f,i)=>{if(!f.pinned&&f.due!==null&&f.due<=now)this.replace(i,now)})
    return this.snapshot()
  }
  next(index:number,now:number) {
    this.time(now);const frame=this.frame(index)
    if(!frame.pinned)this.replace(index,this.pausedAt??now)
    return this.snapshot()
  }
  pin(index:number,value:boolean,now:number) {
    this.time(now);const frame=this.frame(index)
    if(typeof value!=='boolean')throw Error('Invalid pin')
    frame.pinned=value;frame.due=value?null:this.deadline(this.pausedAt??now)
    return this.snapshot()
  }
  pause(value:boolean,now:number) {
    this.time(now)
    if(typeof value!=='boolean')throw Error('Invalid pause')
    if(value&&this.pausedAt===null)this.pausedAt=now
    if(!value&&this.pausedAt!==null){
      const delta=now-this.pausedAt
      for(const f of this.frames)if(f.due!==null)f.due=timestamp(f.due+delta)
      this.pausedAt=null
    }
    return this.snapshot()
  }
  reshuffle(now:number) {
    this.time(now);this.refill()
    for(let i=0;i<this.frames.length;i++)if(!this.frames[i]!.pinned)this.replace(i,this.pausedAt??now)
    return this.snapshot()
  }
  /**
   * The same show for a different set of screens: each new frame continues an
   * old one, or starts fresh where it has none (null). Nobody else's picture changes.
   */
  rearrange(from:readonly (number|null)[],now:number) {
    this.time(now)
    if(!from.length||from.length>MAX_GALLERY_FRAMES)throw Error('Invalid gallery seed or frame count')
    this.frames=from.map(i=>i===null?{image:null,due:null,pinned:false}:{...this.frame(i)})
    from.forEach((i,index)=>{if(i===null)this.replace(index,this.pausedAt??now)})
    return this.snapshot()
  }
  /** Some of these frames as a show of their own, carrying on with what each one shows now. */
  split(from:readonly number[],seed:number,now:number) {
    this.time(now)
    const part=new GalleryTimeline([],seed,from.length,now,this.config)
    part.pool=[...this.pool];part.frames=from.map(i=>({...this.frame(i)}));part.pausedAt=this.pausedAt
    return part
  }
  // Replace with a freshly authorized catalog selection. Revoked references
  // disappear even if pinned, paused or in static mode.
  refresh(images:readonly GalleryImage[],now:number) {
    this.time(now);this.pool=galleryImages(images);this.bag=[]
    const allowed=new Set(this.pool.map(key))
    this.frames.forEach(f=>{if(f.image&&!allowed.has(key(f.image))){f.image=null;f.pinned=false;f.due=null}})
    this.frames.forEach((f,i)=>{if(!f.image)this.replace(i,this.pausedAt??now)})
    return this.snapshot()
  }
}
