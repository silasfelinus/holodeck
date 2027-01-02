// A cat, alive in this viewer's room and nowhere else: the one that lives here,
// or one from the owner's own 3D library, picked on the tablet. Nothing about a cat from a
// library is shared, uploaded or built in, and only the keeper ever lets one in.
import type { AbstractMesh, Ray, Scene, Vector3 } from '@babylonjs/core'
import { FamiliarMind } from '../../../packages/hidden-worlds/familiar-mind.ts'
import { CAT_TEMPER } from '../../../packages/hidden-worlds/familiar-clips.ts'
import { FamiliarMotion, type FamiliarDirection, type FamiliarPlayer } from '../../../packages/hidden-worlds/familiar-motion.ts'
import { HERO_HEIGHT, type V3 } from '../../../packages/hidden-worlds/plumber-motion.ts'
import { AR_LAYER } from './arControl.ts'
import { AnimalBody } from './animalBody.ts'
import { CatKeeper } from './catKeeper.ts'
import { FamiliarGround, pressed, touches } from './familiarGround.ts'
import type { FamiliarControls, FamiliarView } from './familiarTablet.ts'
import type { ModelAccess } from './modelFormat.ts'
import type { HouseCat } from './midnight.ts'
import { verifiedFamiliarBytes } from './privateFamiliar.ts'

/** From kitten to panther, in metres with the ears. */
export const CAT_HEIGHTS=[.15,.21,.28,.36,.5,.7,1] as const
const PACE={walk:.52,trot:1.05,run:2}
const WORDS:Record<string,string>={trot:'trotting',stretch:'stretching',groom:'washing',stroke:'being stroked',meow:'a meow',pounce:'pouncing',turn:'turning',walk:'walking',run:'running',sit:'sitting',lie:'lying down',sleep:'sleeping',stand:'standing'}

type From='house'|'library'
const FROM_KEY='holodeck.familiar.cat.from.v1'

export class CatFamiliar implements FamiliarControls {
  hands:readonly Vector3[]=[]
  private readonly scene:Scene
  private readonly canvas:HTMLCanvasElement
  private readonly changed:()=>void
  private readonly ground:FamiliarGround
  private readonly keeper:CatKeeper
  private animal?:AnimalBody
  private movement?:FamiliarMotion
  private place?:V3
  private frame?:FamiliarPlayer
  private ar=false
  private size=2
  private heightNotice=''
  private shown=''
  private face?:ImageData
  private readonly house?:HouseCat
  private readonly store?:Pick<Storage,'getItem'|'setItem'>
  /** Where the cat in the room came from. */
  private from?:From
  private wanted:From='house'
  private readonly access:()=>ModelAccess|undefined
  private coming?:AbortController
  private houseNotice=''

  constructor(options:{scene:Scene;canvas:HTMLCanvasElement;floors:readonly AbstractMesh[];changed:()=>void
    pathClear:(place:string,from:V3,to:V3,height:number)=>boolean;access:()=>ModelAccess|undefined;allows:(library:string)=>boolean
    others?:()=>readonly {at:V3;reach:number}[];store?:Pick<Storage,'getItem'|'setItem'>;fetcher?:typeof fetch;house?:HouseCat}) {
    this.scene=options.scene;this.canvas=options.canvas;this.changed=options.changed
    this.house=options.house;this.access=options.access;this.store=options.store
    try { if(options.store?.getItem(FROM_KEY)==='library')this.wanted='library' } catch { /* the one that lives here, then */ }
    this.ground=new FamiliarGround(options.scene,options.floors,options.pathClear,options.others)
    this.keeper=new CatKeeper({access:options.access,allows:options.allows,store:options.store,fetcher:options.fetcher,changed:options.changed,
      body:{open:(bytes,sha256,live)=>this.open('library',bytes,sha256,live),close:()=>{if(this.from==='library')this.put()}}})
  }

  private get height(){return CAT_HEIGHTS[this.size]!}
  /** Which of them the card is about. With nobody signed in, the one that lives here. */
  private get about():From{return this.from??(this.coming||this.house&&(this.wanted==='house'||!this.keeper.signed)?'house':'library')}
  private get fetching(){return !!this.coming||this.keeper.looking||this.keeper.state==='loading'}
  get position(){return this.place}
  view():FamiliarView {
    const {looking,signed,cat,notice}=this.keeper, here=!!this.animal, mine=this.about==='house'
    const lacks=this.animal?.life.missing??[]
    return {name:mine?this.house!.name:cat?.label??'Your cat',out:here||this.fetching,available:signed&&!!this.frame,
      status:looking?'Looking for your cats':this.fetching?'On the way':here?(this.place?(this.movement?.mode==='manual'?'Steered':this.movement?.word??''):this.ar?'Waiting for the floor':'Waiting for you'):
        (mine?this.houseNotice:notice)||(signed?'Tap to call':'Sign in first'),
      manual:this.movement?.mode==='manual',canControl:here&&!!this.place&&!this.ar,
      height:this.height,heightNotice:this.heightNotice,smaller:this.size>0,larger:this.size<CAT_HEIGHTS.length-1,
      choose:this.house?signed:this.keeper.several,
      note:mine?(here&&signed&&notice?notice+'.':signed?'He lives here. The arrows bring cats from your own library.':'He lives here.'):
        !here?'A cat from your private 3D library. Only you can see it.':
        lacks.length?'No clip of its own for '+list(lacks.map(({want})=>WORDS[want]??want))+'.':'It has a clip for everything.'}
  }
  portrait(){return this.face}

  toggle() {
    if(this.animal||this.fetching)this.home()
    else if(this.about==='house')void this.bringHouse()
    else this.keeper.toggle()
  }
  /** Around in a ring: the one that lives here, then those of the library. */
  choose(step:-1|1) {
    if(!this.house){this.keeper.choose(step);return}
    if(this.fetching||!this.frame||!this.keeper.signed)return
    if(this.about==='house')this.keeper.enter(step)
    else if(this.keeper.atEnd(step))void this.bringHouse()
    else this.keeper.choose(step)
  }
  private leave(){this.coming?.abort();this.coming=undefined;this.houseNotice='';if(this.from==='house')this.put()}
  private home(){this.leave();this.keeper.home()}
  /** Gone, and nothing of it kept, when its owner signs out. */
  clear(){this.leave();this.keeper.clear()}

  private async bringHouse() {
    const house=this.house, now=this.access()
    if(!house||!now||this.coming||!this.frame)return
    const access={origin:now.origin,bearer:now.bearer}
    const coming=this.coming=new AbortController(), live=()=>{const at=this.access();return this.coming===coming&&at?.origin===access.origin&&at.bearer===access.bearer}
    this.houseNotice='';this.changed()
    let notice=''
    try {
      const bytes=await house.bytes(access,live,coming.signal)
      if(!bytes)notice=house.name+' is not in your 3D assets'
      else if(live()&&!await this.open('house',bytes,house.sha256,live))notice='That is not '+house.name+'\'s own file'
    } catch { notice='Your library did not answer' }
    if(this.coming!==coming)return
    this.coming=undefined
    this.houseNotice=this.access()?notice:''
    this.changed()
  }

  private async open(from:From,bytes:Uint8Array<ArrayBuffer>,sha256:string,live:()=>boolean) {
    if(!await verifiedFamiliarBytes(bytes,sha256)||!live())return false
    const animal=await AnimalBody.load(bytes,this.scene,()=>live()&&!this.scene.isDisposed)
    if(!animal)return false
    if(!live()){animal.dispose();return false}
    // The one before it stays until this one is ready. Only then does it go back where it came from.
    if(from==='house')this.keeper.home()
    this.put()
    animal.includeLayer(AR_LAYER)
    this.animal=animal;this.from=this.wanted=from
    if(this.house)try { this.store?.setItem(FROM_KEY,from) } catch { /* only for this visit, then */ }
    const natural=animal.natural>.1&&animal.natural<1.3?animal.natural:.28
    this.size=CAT_HEIGHTS.reduce<number>((best,height,i)=>Math.abs(height-natural)<Math.abs(CAT_HEIGHTS[best]!-natural)?i:best,2)
    this.movement=new FamiliarMotion(new FamiliarMind(CAT_TEMPER,animal.life.moves),PACE)
    this.movement.size=this.height/HERO_HEIGHT;this.ground.height=this.height
    this.movement.setMode('free')
    void animal.portrait().then(face=>{if(face&&this.animal===animal){this.face=face;this.changed()}}).catch(()=>{})
    this.canvas.dataset.familiarCatMissing=animal.life.missing.map(({want,uses})=>want+'>'+uses).join(' ')||'none'
    return true
  }
  private put() {
    this.animal?.dispose()
    this.animal=this.movement=this.place=this.face=this.from=undefined
    this.heightNotice='';this.size=2;this.ground.height=this.height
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
  update(frame:FamiliarPlayer|undefined,ar:boolean,delta:number) {
    const was=this.frame
    this.frame=this.ground.frame=frame
    if(!!was!==!!frame)this.changed()
    if(ar!==this.ar){this.ar=ar;this.movement?.reset()}
    this.keeper.tick(frame?.position)
    const animal=this.animal, movement=this.movement
    if(!animal||!movement)return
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
