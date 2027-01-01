// Authored Debbie clips in the pinned game rig. These stay on the existing
// Familiar's support point; play does not apply baked root travel or move the viewer.
export const ANIMATE_CLIPS = ['Idle','Walk'] as const
export type AnimateClip = typeof ANIMATE_CLIPS[number]
export type AnimateAction = 'actor' | AnimateClip | 'preview' | 'play' | 'stop' | 'pose'
const animateRects = [
  ['actor','Debbie Danger',32,200,704,50],['Idle','Idle',32,282,345,50],['Walk','Walk in place',391,282,345,50],
  ['preview','Preview once',32,357,220,54],['play','Play loop',274,357,220,54],['stop','Stop',516,357,220,54],
  ['pose','Open Pose Studio',32,445,338,52],
] as const

export class TabletAnimation {
  actor = false
  clip: AnimateClip = 'Idle'
  private time = 0
  private duration = 0
  mode: 'preview' | 'loop' | undefined
  reset() { this.actor=false; this.clip='Idle'; return this.stop() }
  stop() {
    const active=!!this.mode
    this.mode=undefined;this.time=0;this.duration=0
    return active
  }
  start(mode: 'preview'|'loop', seconds: number) {
    if(!this.actor||!Number.isFinite(seconds)||seconds<=0||seconds>60)return false
    this.mode=mode;this.time=0;this.duration=seconds
    return true
  }
  sample(delta: number) {
    if(!this.mode)return
    const time=this.time
    this.time+=Number.isFinite(delta)?Math.min(.05,Math.max(0,delta)):0
    if(this.mode==='loop')this.time%=this.duration
    if(this.mode==='preview'&&time>=this.duration){this.stop();return}
    return {clip:this.clip,phase:time/this.duration}
  }
  select(action: 'actor' | AnimateClip) {
    const stopped=this.stop()
    if(action==='actor')this.actor=true
    else if(this.actor)this.clip=action
    return stopped
  }
  buttons(available: boolean) {
    const approved=this.actor&&available
    return animateRects.map(([id,label,x,y,w,h])=>({id,label,x,y,w,h,
      on:id==='actor'?this.actor:id==='preview'?this.mode==='preview':id==='play'?this.mode==='loop':this.actor&&id===this.clip,
      disabled:id==='actor'?!available:id==='stop'?!this.mode:!approved}))
  }
  hit(x:number,y:number,available:boolean) {
    return this.buttons(available).find(b=>!b.disabled&&x>=b.x&&x<b.x+b.w&&y>=b.y&&y<b.y+b.h)?.id
  }
}
