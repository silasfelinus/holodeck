// Whose cat it is, and whether it may be out. One signed-in account is captured when its
// library is opened, every later step is checked against that account, and nothing outlives
// it: no list, no file, no picture, no cat. Free of Babylon, so that this can be tested.
import { cats, ownShelves, type LibraryCat } from './catShelf.ts'
import { MIDNIGHT } from './midnight.ts'
import { readModelBytes, type ModelAccess } from './modelFormat.ts'
import { MAX_FAMILIAR_BYTES, PrivateFamiliarRuntime, familiarDigest, type FamiliarGrant, type FamiliarPoint } from './privateFamiliar.ts'

const KEY='holodeck.familiar.cat.v1'
/** How often a cat that is out is asked about again. */
const ASK_EVERY=60_000
type Chosen={library:string;item:string;sha256:string}
/** One visit of one account: its number on the server and the sign-in that said so. */
type Visit={id:string;owner:string;access:ModelAccess}
export type CatBody={
  /** Bring this file to life. live() is asked again after every wait: false means throw it away. */
  open(bytes:Uint8Array<ArrayBuffer>,sha256:string,live:()=>boolean):Promise<boolean>
  close():void
}
const sameAccess=(a:ModelAccess|undefined,b:ModelAccess|undefined)=>!!a&&!!b&&a.origin===b.origin&&a.bearer===b.bearer

export class CatKeeper {
  looking=false
  notice=''
  private shelf:LibraryCat[]=[]
  private at=0
  private visit?:Visit
  private visits=0
  private held?:{key:string;bytes:Uint8Array<ArrayBuffer>}
  private epoch=0
  private asked=0
  private spot?:FamiliarPoint
  private readonly access:()=>ModelAccess|undefined
  private readonly allows:(library:string)=>boolean
  private readonly store:Pick<Storage,'getItem'|'setItem'>|undefined
  private readonly changed:()=>void
  private readonly fetcher:typeof fetch
  private readonly now:()=>number
  private readonly runtime:PrivateFamiliarRuntime

  constructor(options:{access:()=>ModelAccess|undefined;allows:(library:string)=>boolean;store?:Pick<Storage,'getItem'|'setItem'>
    body:CatBody;changed:()=>void;fetcher?:typeof fetch;now?:()=>number}) {
    this.access=options.access;this.allows=options.allows;this.store=options.store;this.changed=options.changed
    this.fetcher=options.fetcher??((...args)=>fetch(...args));this.now=options.now??(()=>performance.now())
    const {body}=options
    this.runtime=new PrivateFamiliarRuntime((_scope,_slot,signal)=>this.grant(signal),()=>({
      open:async(grant,_at,_ar,signal)=>{
        const bytes=this.held?.bytes, visit=this.visit
        this.held=undefined
        if(!bytes||!visit||grant.session!==visit.id)return false
        const live=()=>!signal.aborted&&this.mine(visit)
        if(!await body.open(bytes,grant.sha256,live))return false
        if(!live()){body.close();return false}
        this.asked=this.now()
        this.remember({library:grant.source.library,item:grant.source.item,sha256:grant.sha256})
        return true
      },close:()=>body.close()}),()=>this.changed())
  }

  get state(){return this.runtime.state('cat')}
  get signed(){return !!this.access()}
  /** Only ever this account's: an old list is not shown for a moment to the next one. */
  get cat():LibraryCat|undefined{return this.mine()?this.shelf[this.at]:undefined}
  get several(){return this.mine()&&this.shelf.length>1}
  private mine(visit=this.visit){return !!visit&&visit===this.visit&&sameAccess(this.access(),visit.access)}

  toggle() {
    if(this.looking||this.state==='loading'||this.state==='visible'){this.home();return}
    if(this.spot&&this.access())void this.bring()
  }
  choose(step:-1|1) {
    if(this.looking||!this.several||!this.spot)return
    this.runtime.clear()
    void this.bring(step)
  }
  /** In from outside the shelf: the first of them going forward, the last going back. */
  enter(step:-1|1) {
    if(this.looking||this.state==='loading'||!this.spot||!this.access())return
    this.runtime.clear()
    void this.bring(step,true)
  }
  /** One step further is off the shelf. */
  atEnd(step:-1|1){return !this.mine()||(step>0?this.at>=this.shelf.length-1:this.at<=0)}
  home(){this.epoch++;this.looking=false;this.notice='';this.runtime.clear();this.changed()}
  /** Gone at once, and nothing of it kept. */
  clear(){this.visit=undefined;this.shelf=[];this.at=0;this.held=undefined;this.home()}

  /** Every frame, whether a cat is out or not. Without a spot there is no player here. */
  tick(spot:FamiliarPoint|undefined) {
    this.spot=spot
    const now=this.now()
    if(this.visit&&!this.mine()) {
      // A dropped connection and another account are the same here: it goes at once, and only
      // a new tap, through every check from the start, brings one out again.
      const out=this.state==='visible'||this.state==='loading'
      this.clear()
      if(out&&!this.access()){this.notice='Connection lost. Tap to call';this.changed()}
    }
    this.place()
    if(this.state==='visible'&&now-this.asked>ASK_EVERY){this.asked=now;void this.askAgain()}
  }
  // It belongs to the player, not to a room, so a doorway does not send it home.
  private place() {
    const visit=this.visit
    this.runtime.context(visit&&this.mine(visit)?{owner:visit.owner,session:visit.id,place:'with-player',presentation:'vr',
      spots:{avatar:undefined,cat:this.spot??[0,0,0]}}:undefined)
  }

  private async bring(step:-1|0|1=0,enter=false) {
    const epoch=++this.epoch, now=this.access()
    if(!now)return
    const access={origin:now.origin,bearer:now.bearer}, live=()=>epoch===this.epoch&&sameAccess(this.access(),access)
    this.notice='';this.looking=true;this.changed()
    try {
      if(!this.mine()) {
        this.clear()
        // clear() counts as a new turn of its own: carry on as the one that asked.
        this.epoch=epoch;this.looking=true
        const found=await cats(access,live,this.allows,this.fetcher)
        if(!live())return
        this.visit={id:'visit-'+ ++this.visits,owner:found.owner,access}
        // Midnight has a place of his own on the card, ahead of these.
        this.shelf=found.cats.filter(cat=>cat.name!==MIDNIGHT.file||cat.bytes!==MIDNIGHT.bytes)
        const before=this.chosen()
        this.at=Math.max(0,this.shelf.findIndex(cat=>cat.library===before?.library&&cat.item===before.item))
      }
      const count=this.shelf.length
      if(!count){this.notice='No cats in your private library';return}
      if(enter)this.at=step>0?0:count-1
      else if(step)this.at=(this.at+step+count)%count
      // Anything without a skeleton is a statue; go on to the next one, a few times.
      for(let n=0;n<Math.min(6,count);n++) {
        this.place()
        this.looking=false
        await this.runtime.toggle('cat')
        if(!live()||this.state==='visible'||this.notice)return
        if(!step&&this.chosen())break
        this.at=(this.at+(step||1)+count)%count
      }
      this.notice='That one cannot move'
    } catch { if(live())this.notice='Your library did not answer' }
    finally { if(epoch===this.epoch){this.looking=false;this.changed()} }
  }

  /** Is this library still this account's own? Throws when nobody answers. */
  private async entitled(visit:Visit,library:string) {
    const own=await ownShelves(visit.access,()=>this.mine(visit),this.allows,this.fetcher)
    return own.owner===visit.owner&&own.shelves.includes(library)
  }
  private async askAgain() {
    const visit=this.visit, cat=this.cat
    if(!visit||!cat)return
    let still=true
    try { still=await this.entitled(visit,cat.library) } catch { return /* no answer says nothing either way */ }
    if(!still&&this.visit===visit){this.clear();this.notice='That cat is no longer in your library';this.changed()}
  }

  // The owner's own tap on this cat is the designation. Its bytes are pinned then, and
  // a file that is no longer the one they chose does not come out under its name.
  private async grant(signal:AbortSignal):Promise<FamiliarGrant|undefined> {
    const visit=this.visit, cat=this.cat
    if(!visit||!cat||!this.allows(cat.library)||cat.bytes>MAX_FAMILIAR_BYTES)return
    const live=()=>!signal.aborted&&this.mine(visit)
    const source={library:cat.library,item:cat.item,name:cat.name,bytes:cat.bytes}, key=visit.id+'/'+cat.library+'/'+cat.item
    try {
      if(this.held?.key!==key) {
        this.held=undefined
        const bytes=await readModelBytes(visit.access,source,this.fetcher,signal)
        if(!bytes||!live())return
        this.held={key,bytes}
      }
      const sha256=await familiarDigest(this.held.bytes)
      if(!live())return
      const before=this.chosen()
      if(before?.library===cat.library&&before.item===cat.item&&before.sha256!==sha256) {
        this.notice='That file has changed. Tap to take it anyway'
        this.remember(undefined)
        return
      }
      // Reading was allowed when it began. It has to be theirs still, now that it is here.
      if(!await this.entitled(visit,cat.library)) {
        if(live()){this.held=undefined;this.notice='That cat is no longer in your library'}
        return
      }
      if(!live())return
      return {owner:visit.owner,session:visit.id,slot:'cat',destination:'familiar',audience:'owner-only',access:visit.access,source,sha256}
    } catch { if(live())this.notice='Your library did not answer' }
  }

  private chosen():Chosen|undefined {
    try {
      const kept=JSON.parse(this.store?.getItem(KEY)??'{}')[this.visit!.owner]
      return kept&&typeof kept.library==='string'&&typeof kept.item==='string'&&/^[a-f0-9]{64}$/.test(kept.sha256)?kept:undefined
    } catch { return }
  }
  private remember(chosen:Chosen|undefined) {
    try { const all=JSON.parse(this.store?.getItem(KEY)??'{}');this.store?.setItem(KEY,JSON.stringify({...all,[this.visit!.owner]:chosen})) } catch { /* only for this visit, then */ }
  }
}
