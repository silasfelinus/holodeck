// A cat from the owner's own 3D library, alive in this viewer's room and nowhere else.
// The owner picks it on the tablet. Nothing about it is shared, uploaded or built in.
import type { AbstractMesh, Ray, Scene, Vector3 } from '@babylonjs/core'
import { FamiliarMind } from '../../../packages/hidden-worlds/familiar-mind.ts'
import { CAT_TEMPER } from '../../../packages/hidden-worlds/familiar-clips.ts'
import { FamiliarMotion, type FamiliarDirection, type FamiliarPlayer } from '../../../packages/hidden-worlds/familiar-motion.ts'
import { HERO_HEIGHT, type V3 } from '../../../packages/hidden-worlds/plumber-motion.ts'
import { AR_LAYER } from './arControl.ts'
import { AnimalBody } from './animalBody.ts'
import { cats, type LibraryCat } from './catShelf.ts'
import { FamiliarGround, pressed, touches } from './familiarGround.ts'
import type { FamiliarControls, FamiliarView } from './familiarTablet.ts'
import { readModelBytes, type ModelAccess } from './modelFormat.ts'
import { MAX_FAMILIAR_BYTES, PrivateFamiliarRuntime, familiarDigest, verifiedFamiliarBytes, type FamiliarGrant, type FamiliarPoint } from './privateFamiliar.ts'

const KEY='holodeck.familiar.cat.v1'
/** From kitten to panther, in metres with the ears. */
export const CAT_HEIGHTS=[.15,.21,.28,.36,.5,.7,1] as const
const PACE={walk:.52,trot:1.05,run:2}
const WORDS:Record<string,string>={trot:'trotting',stretch:'stretching',groom:'washing',stroke:'being stroked',meow:'a meow',pounce:'pouncing',turn:'turning',walk:'walking',run:'running',sit:'sitting',lie:'lying down',sleep:'sleeping',stand:'standing'}
type Chosen={library:string;item:string;sha256:string}

export class CatFamiliar implements FamiliarControls {
  hands:readonly Vector3[]=[]
  private readonly scene:Scene
  private readonly canvas:HTMLCanvasElement
  private readonly changed:()=>void
  private readonly access:()=>ModelAccess|undefined
  private readonly allows:(library:string)=>boolean
  private readonly store:Pick<Storage,'getItem'|'setItem'>|undefined
  private readonly ground:FamiliarGround
  private readonly runtime:PrivateFamiliarRuntime
  private shelf:LibraryCat[]=[]
  private owner=''
  private at=0
  private looking=false
  private animal?:AnimalBody
  private held?:{key:string;bytes:Uint8Array<ArrayBuffer>}
  private movement?:FamiliarMotion
  private place?:V3
  private frame?:FamiliarPlayer
  private ar=false
  private size=2
  private notice=''
  private heightNotice=''
  private shown=''
  private face?:ImageData
  private epoch=0
  private lost=0
  private session=''

  constructor(options:{scene:Scene;canvas:HTMLCanvasElement;floors:readonly AbstractMesh[];changed:()=>void
    pathClear:(place:string,from:V3,to:V3,height:number)=>boolean;access:()=>ModelAccess|undefined;allows:(library:string)=>boolean
    others?:()=>readonly {at:V3;reach:number}[];store?:Pick<Storage,'getItem'|'setItem'>}) {
    this.scene=options.scene;this.canvas=options.canvas;this.changed=options.changed;this.access=options.access;this.allows=options.allows;this.store=options.store
    this.ground=new FamiliarGround(options.scene,options.floors,options.pathClear,options.others)
    this.runtime=new PrivateFamiliarRuntime((_scope,_slot,signal)=>this.grant(signal),()=>({
      open:(grant,_at,_ar,signal)=>this.open(grant,signal),close:()=>this.put()}),()=>this.changed())
  }

  private get height(){return CAT_HEIGHTS[this.size]!}
  private get cat(){return this.shelf[this.at]}
  private get state(){return this.runtime.state('cat')}
  get position(){return this.place}
  view():FamiliarView {
    const out=this.state==='visible'||this.state==='loading'||this.looking, signed=!!this.access()
    const lacks=this.animal?.life.missing??[]
    return {name:this.cat?.label??'Your cat',out,available:signed&&!!this.frame,
      status:this.looking?'Looking for your cats':this.state==='loading'?'On the way':this.state==='visible'?(this.place?(this.movement?.mode==='manual'?'Steered':this.movement?.word??''):this.ar?'Waiting for the floor':'Waiting for you'):
        this.notice||(signed?'Tap to call':'Sign in first'),
      manual:this.movement?.mode==='manual',canControl:this.state==='visible'&&!!this.place&&!this.ar,
      height:this.height,heightNotice:this.heightNotice,smaller:this.size>0,larger:this.size<CAT_HEIGHTS.length-1,
      choose:this.shelf.length>1,
      note:this.state!=='visible'?'A cat from your own 3D library. Only you can see it.':
        lacks.length?'No clip of its own for '+list(lacks.map(({want})=>WORDS[want]??want))+'.':'It has a clip for everything.'}
  }
  portrait(){return this.face}

  toggle() {
    if(this.looking||this.state==='loading'||this.state==='visible'){this.home();return}
    if(!this.frame||!this.access())return
    void this.fetch()
  }
  private home(){this.epoch++;this.looking=false;this.notice='';this.runtime.clear();this.changed()}
  /** Gone, and nothing of it kept, when its owner signs out. */
  clear(){this.home();this.session='';this.shelf=[];this.owner='';this.at=0;this.held=undefined;this.face=undefined;this.size=2;this.ground.height=this.height}

  private async fetch(step:-1|0|1=0) {
    const epoch=++this.epoch
    this.notice='';this.looking=true;this.changed()
    try {
      if(!this.shelf.length) {
        const found=await cats(()=>this.access(),this.allows)
        if(epoch!==this.epoch)return
        this.shelf=found.cats;this.owner=found.owner
        const before=this.chosen()
        this.at=Math.max(0,this.shelf.findIndex(cat=>cat.library===before?.library&&cat.item===before.item))
      }
      const count=this.shelf.length
      if(!count){this.notice='No cats in your library';return}
      if(step)this.at=(this.at+step+count)%count
      // Anything without a skeleton is a statue; go on to the next one, a few times.
      for(let n=0;n<Math.min(6,count);n++) {
        this.face=undefined
        this.context()
        this.looking=false
        await this.runtime.toggle('cat')
        if(epoch!==this.epoch||this.state==='visible'||!this.frame)return
        if(this.notice)return
        if(!step&&this.chosen())break
        this.at=(this.at+(step||1)+count)%count
      }
      this.notice='That one cannot move'
    } catch { if(epoch===this.epoch)this.notice='Your library did not answer' }
    finally { if(epoch===this.epoch){this.looking=false;this.changed()} }
  }
  choose(step:-1|1) {
    if(this.looking||this.shelf.length<2||!this.frame)return
    this.runtime.clear()
    void this.fetch(step)
  }

  private chosen():Chosen|undefined {
    try {
      const kept=JSON.parse(this.store?.getItem(KEY)??'{}')[this.owner]
      return kept&&typeof kept.library==='string'&&typeof kept.item==='string'&&/^[a-f0-9]{64}$/.test(kept.sha256)?kept:undefined
    } catch { return }
  }
  private remember(chosen:Chosen|undefined) {
    try { const all=JSON.parse(this.store?.getItem(KEY)??'{}');this.store?.setItem(KEY,JSON.stringify({...all,[this.owner]:chosen})) } catch { /* only for this visit, then */ }
  }

  // The owner's own tap on this cat is the designation. Its bytes are pinned then, and
  // a file that is no longer the one they chose does not come out under its name.
  private async grant(signal:AbortSignal):Promise<FamiliarGrant|undefined> {
    const cat=this.cat, access=this.access()
    if(!cat||!access||!this.allows(cat.library)||cat.bytes>MAX_FAMILIAR_BYTES)return
    const source={library:cat.library,item:cat.item,name:cat.name,bytes:cat.bytes}, key=cat.library+'/'+cat.item
    if(this.held?.key!==key) {
      const bytes=await readModelBytes(access,source,fetch,signal)
      if(!bytes||signal.aborted)return
      this.held={key,bytes}
    }
    const sha256=await familiarDigest(this.held.bytes), before=this.chosen()
    if(before?.library===cat.library&&before.item===cat.item&&before.sha256!==sha256) {
      this.notice='That file has changed. Tap to take it anyway'
      this.remember(undefined)
      return
    }
    return {owner:this.owner,session:access.origin,slot:'cat',destination:'familiar',audience:'owner-only',access,source,sha256}
  }
  private async open(grant:FamiliarGrant,signal:AbortSignal) {
    const bytes=this.held?.bytes
    this.held=undefined
    if(!bytes||!await verifiedFamiliarBytes(bytes,grant.sha256))return false
    const animal=await AnimalBody.load(bytes,this.scene,()=>!signal.aborted&&!this.scene.isDisposed)
    if(!animal)return false
    if(signal.aborted){animal.dispose();return false}
    animal.includeLayer(AR_LAYER)
    this.animal=animal
    const natural=animal.natural>.1&&animal.natural<1.3?animal.natural:.28
    this.size=CAT_HEIGHTS.reduce<number>((best,height,i)=>Math.abs(height-natural)<Math.abs(CAT_HEIGHTS[best]!-natural)?i:best,2)
    this.movement=new FamiliarMotion(new FamiliarMind(CAT_TEMPER,animal.life.moves),PACE)
    this.movement.size=this.height/HERO_HEIGHT;this.ground.height=this.height
    this.movement.setMode('free')
    this.remember({library:grant.source.library,item:grant.source.item,sha256:grant.sha256})
    void animal.portrait().then(face=>{if(face&&this.animal===animal){this.face=face;this.changed()}}).catch(()=>{})
    this.canvas.dataset.familiarCatMissing=animal.life.missing.map(({want,uses})=>want+'>'+uses).join(' ')||'none'
    return true
  }
  private put() {
    this.animal?.dispose()
    this.animal=this.movement=this.place=undefined
    this.heightNotice=''
    delete this.canvas.dataset.familiarCat;delete this.canvas.dataset.familiarCatMissing
  }

  call(){if(this.ar&&this.frame)this.stand(this.frame);this.movement?.call();this.changed()}
  control(){const m=this.movement;if(!m||!this.place||this.ar)return;m.setMode(m.mode==='manual'?'free':'manual');this.changed()}
  step(direction:FamiliarDirection){if(this.frame&&!this.ar)this.movement?.command(direction,this.frame,this.ground.surface)}
  changeHeight(step:-1|1) {
    const next=CAT_HEIGHTS[this.size+step]
    if(next===undefined)return
    if(step>0&&this.place&&!this.ar&&!this.ground.fits(this.place,this.place,next))this.heightNotice='No room to grow here'
    else {
      this.size+=step;this.heightNotice='';this.ground.height=next
      if(this.movement)this.movement.size=next/HERO_HEIGHT
    }
    this.changed()
  }
  /** True when a pointer on the page was pressed on it. */
  touch(ray:Ray,wall=Infinity) {
    if(!this.place||!pressed(this.place,this.height,ray,wall))return false
    this.movement?.stroke()
    return true
  }
  private stand(frame:FamiliarPlayer) {
    const [x,y,z]=frame.position, sin=Math.sin(frame.yaw), cos=Math.cos(frame.yaw)
    this.movement?.set([x+.95*sin-.42*cos,y,z+.95*cos+.42*sin],frame.yaw+Math.PI,frame.place)
  }
  private context() {
    const access=this.access(), at=this.frame?.position as FamiliarPoint|undefined, now=performance.now()
    if(access)this.lost=now
    // A connection that drops for a moment is not the owner leaving. Signing out is, at once.
    else if(now-this.lost<12000&&this.session)return
    this.session=access?.origin??''
    // It belongs to the player, not to a room: only signing out or losing access ends it.
    this.runtime.context(access&&this.owner?{owner:this.owner,session:access.origin,place:'with-player',presentation:'vr',spots:{avatar:undefined,cat:at??[0,0,0]}}:undefined)
  }

  update(frame:FamiliarPlayer|undefined,ar:boolean,delta:number) {
    const was=this.frame
    this.frame=this.ground.frame=frame
    if(!!was!==!!frame)this.changed()
    if(ar!==this.ar){this.ar=ar;this.movement?.reset()}
    if(this.state==='off'||this.state==='unavailable')return
    this.context()
    const animal=this.animal, movement=this.movement
    if(this.state!=='visible'||!animal||!movement)return
    let word='away'
    if(!frame){movement.setMode('free');movement.reset();animal.hide();this.place=undefined}
    else {
      if(ar&&!movement.position)this.stand(frame)
      if(this.place&&touches(this.place,this.height,this.hands))movement.stroke()
      const dt=Math.min(.05,Math.max(0,delta/1000)), state=movement.advance(frame,ar?null:this.ground.surface,dt)
      if(state){this.place=[...state.position];word=animal.draw(state,dt,this.height).split(':')[0]!}
      else {animal.hide();this.place=undefined}
    }
    if(this.canvas.dataset.familiarCat!==word)this.canvas.dataset.familiarCat=word
    const shown=this.view().status
    if(shown!==this.shown){this.shown=shown;this.changed()}
  }
}
const list=(words:string[])=>words.length>1?words.slice(0,-1).join(', ')+' or '+words[words.length-1]:words[0]??''
