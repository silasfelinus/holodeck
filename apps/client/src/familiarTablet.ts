import { POSE_STUDIO_ENTRY } from './poseStudioTablet.ts'

// The Familiar page: a card for each familiar, what the chosen one is up to, and the
// few things you can ask of it. Pure layout, on the 768 x 512 face of the tablet.
export type FamiliarKey='debbie'|'cat'
export type FamiliarView={
  name:string
  /** One word for what it is doing, or why it is not here. */
  status:string
  out:boolean
  available:boolean
  manual:boolean
  canControl:boolean
  /** In metres. */
  height:number
  heightNotice:string
  smaller:boolean
  larger:boolean
  note:string
  /** It can be swapped for another one of its kind. */
  choose?:boolean
  pose?:boolean
}
export type FamiliarControls={
  view():FamiliarView
  toggle():void
  call():void
  control():void
  step(direction:'left'|'right'|'forward'|'back'):void
  changeHeight(step:-1|1):void
  choose?(step:-1|1):void
  portrait():ImageData|undefined
  preparePortrait?():void
}
export type FamiliarAction=`card-${FamiliarKey}`|'call'|'control'|'home'|'left'|'forward'|'back'|'right'|'previous'|'next'|'smaller'|'larger'|'pose'
export type FamiliarButton={id:FamiliarAction;label:string;x:number;y:number;w:number;h:number;on?:boolean;disabled?:boolean}
const card=(key:FamiliarKey,x:number):Pick<FamiliarButton,'id'|'x'|'y'|'w'|'h'>=>({id:`card-${key}`,x,y:160,w:344,h:82})
export const FAMILIAR_CARDS={debbie:card('debbie',32),cat:card('cat',392)} as const
/** Where each thing is, for the page's own tests. */
export const FAMILIAR_SPOTS={
  call:{x:32,y:254,w:224,h:58},control:{x:272,y:254,w:224,h:58},home:{x:512,y:254,w:224,h:58},
  left:{x:32,y:324,w:165,h:58},forward:{x:212,y:324,w:165,h:58},back:{x:392,y:324,w:165,h:58},right:{x:572,y:324,w:164,h:58},
  previous:{x:32,y:324,w:110,h:58},next:{x:626,y:324,w:110,h:58},
  smaller:{x:32,y:454,w:165,h:49},pose:POSE_STUDIO_ENTRY,larger:{x:572,y:454,w:164,h:49},
} as const

export class FamiliarPage {
  chosen:FamiliarKey='debbie'
  private familiars:Partial<Record<FamiliarKey,FamiliarControls>>={}
  connect(familiars:Partial<Record<FamiliarKey,FamiliarControls>>){this.familiars=familiars}
  get current(){return this.familiars[this.chosen]}
  cards() {
    return (['debbie','cat'] as const).flatMap(key=>{
      const familiar=this.familiars[key]
      return familiar?[{...FAMILIAR_CARDS[key],key,view:familiar.view(),portrait:familiar.portrait(),on:this.chosen===key}]:[]
    })
  }
  buttons():FamiliarButton[] {
    const v=this.current?.view()
    if(!v)return []
    const at=(id:keyof typeof FAMILIAR_SPOTS,label:string,more:Partial<FamiliarButton>={}):FamiliarButton=>({id,label,...FAMILIAR_SPOTS[id],...more})
    return [
      ...this.cards().map(({id,x,y,w,h,on,view}):FamiliarButton=>({id,label:'',x,y,w,h,on,disabled:!view.available&&!view.out&&this.chosen===id.slice(5)})),
      at('call','Come here',{disabled:!v.out||!v.available}),
      at('control',v.manual?'Let it roam':'Steer',{on:v.manual,disabled:!v.canControl}),
      at('home','Send home',{disabled:!v.out}),
      ...(v.manual?[at('left','Left'),at('forward','Forward'),at('back','Back'),at('right','Right')]:v.choose?[at('previous','◀'),at('next','▶')]:[]),
      at('smaller','Shorter',{disabled:!v.smaller}),at('larger','Taller',{disabled:!v.larger}),
      ...(v.pose===undefined?[]:[at('pose','Pose Studio',{disabled:!v.pose})]),
    ]
  }
  hit(x:number,y:number){return this.buttons().find(b=>!b.disabled&&x>=b.x&&x<b.x+b.w&&y>=b.y&&y<b.y+b.h)?.id}
  /** A card calls its familiar out, or picks the one the buttons speak to. */
  press(id:FamiliarAction) {
    if(id==='card-debbie'||id==='card-cat') {
      const key=id.slice(5) as FamiliarKey
      this.chosen=key
      if(!this.current?.view().out)this.current?.toggle()
      return
    }
    const familiar=this.current
    if(!familiar)return
    if(id==='call')familiar.call()
    else if(id==='control')familiar.control()
    else if(id==='home')familiar.toggle()
    else if(id==='previous'||id==='next')familiar.choose?.(id==='next'?1:-1)
    else if(id==='smaller'||id==='larger')familiar.changeHeight(id==='larger'?1:-1)
    else if(id!=='pose')familiar.step(id)
  }
}
