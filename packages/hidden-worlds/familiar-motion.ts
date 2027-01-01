import type { V3, Motion } from './plumber-motion.ts'
export type FamiliarDirection = 'left'|'right'|'forward'|'back'
export type FamiliarMode = 'off'|'follow'|'manual'
export type FamiliarPlayer = { position: V3; yaw: number; place: string }
type Surface = (x:number,z:number,from?:V3)=>V3|null
const distance=(a:V3,b:V3)=>Math.hypot(a[0]-b[0],a[2]-b[2])
const beside:readonly [number,number][]=[[.9,1.35],[-.9,1.35],[.8,.9],[-.8,.9],[0,1.55],[.8,-.8]]
function relative(p:FamiliarPlayer,side:number,ahead:number):V3 {
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
  return [p.position[0]+side*c+ahead*s,p.position[1],p.position[2]+ahead*c-side*s]
}

export class FamiliarMotion {
  mode:FamiliarMode='off'
  position:V3|null=null
  private target:V3|null=null
  private place=''
  private yaw=0

  setMode(mode:FamiliarMode) {
    if(mode===this.mode)return
    this.mode=mode; this.target=null
    if(mode==='off')this.reset()
  }
  reset() { this.place='';this.position=this.target=null }
  command(direction:FamiliarDirection,player:FamiliarPlayer,surface:Surface) {
    if(this.mode!=='manual'||this.place!==player.place||!this.position)return false
    const shift={left:[-.68,0],right:[.68,0],forward:[0,.68],back:[0,-.68]}[direction]!
    const [x,,z]=relative({...player,position:this.position},shift[0]!,shift[1]!)
    const target=surface(x,z,this.position)
    if(!target||distance(target,player.position)>4.2)return false
    this.target=target
    return true
  }
  advance(player:FamiliarPlayer,surface:Surface,dt:number):{position:V3; yaw:number; motion:Motion}|null {
    if(this.mode==='off')return null
    if(this.place!==player.place || !this.position || distance(this.position,player.position)>8) {
      this.reset();this.place=player.place
      if(this.mode==='manual') this.setMode('follow')
      for(const [side,ahead] of beside) {
        const [x,,z]=relative(player,side,ahead)
        const p=surface(x,z,player.position)
        if(p){this.position=p;break}
      }
    }
    const p=this.position
    if(!p)return null
    let target = this.target
    const d=distance(p,player.position)
    // Do not orbit or chase head turns; only close distance when the player moves away.
    if(this.mode==='follow'&&d>2.2) {
      for(const [side,ahead] of beside) {
        const [x,,z]=relative(player,side,ahead)
        const at=surface(x,z,player.position)
        if(at){target=at;break}
      }
    }
    const travel=target?distance(p,target):0
    if(target&&travel>.045) {
      const dx=target[0]-p[0],dz=target[2]-p[2]
      const advance=Math.min(travel,Math.max(0,Math.min(.08,dt))*(d>3?.95:.48))
      const next=surface(p[0]+dx/travel*advance,p[2]+dz/travel*advance,p)
      if(next&&advance>.0001){
        this.position=next
        this.yaw=Math.atan2(dx,dz)
        return {position:next,yaw:this.yaw,motion:'run'}
      }
    } else if(this.mode==='manual') this.target=null
    return {position:p,yaw:this.yaw,motion:'idle'}
  }
}
