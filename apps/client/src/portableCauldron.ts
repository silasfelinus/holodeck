import { Color3, DynamicTexture, MeshBuilder, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core'
import type { Camera, Mesh, Ray, Scene } from '@babylonjs/core'
import type { Keeper } from '../../../packages/alchemy-lab/keep.ts'
import { PortableAlchemist, portablePlacement, PORTABLE_WINDOW } from '../../../packages/alchemy-lab/portable.ts'
import { answerWords } from '../../../packages/alchemy-lab/pages.ts'
import type { Cauldron } from '../../../packages/alchemy-lab/brew.ts'
import { elementOf } from '../../../packages/alchemy-lab/rules/engine.ts'
import { lookOf } from '../../../packages/alchemy-lab/rules/looks.ts'
import type { LabSounds } from '../../../packages/alchemy-lab/rules/sound.ts'
import { AR_LAYER } from './arControl.ts'
import './portableCauldron.css'

export const PORTABLE_LAB_ENTRY = {x:214, y:456, width:174, height:46} as const
export const portableLabEntryAt = (x:number,y:number) => {
  const r=PORTABLE_LAB_ENTRY
  return x>=r.x&&x<r.x+r.width&&y>=r.y&&y<r.y+r.height
}
const W=768, H=624, TOP=128, ROW=80
const make = <K extends keyof HTMLElementTagNameMap>(tag:K, text=''):HTMLElementTagNameMap[K] => {
  const element=document.createElement(tag)
  element.textContent=text
  return element
}
const name = (id:string) => elementOf(id)?.name ?? id
type Mode = 'desktop' | 'vr' | 'ar'
/** The laboratory that stands round the box in somebody's own room (homeLab.ts). The box is then only its box: the cauldron, the hands and what happens are the laboratory's. */
export type Around = {
  readonly pot: Cauldron
  open(camera: Camera): boolean
  close(): void
  update(seconds: number, awake: boolean): void
  add(id: string): boolean
  takeBack(): void
}
const KEYS = ['Previous', 'Next', 'Take back', 'Mute', 'Dismiss'] as const

/** The virtual prop owns only a pose and transient UI. It never owns an account. */
export class PortableCauldron {
  private readonly model: PortableAlchemist
  private root: TransformNode | undefined
  private face: Mesh | undefined
  private paint: DynamicTexture | undefined
  private glow: StandardMaterial | undefined
  private location = ''
  private mode: Mode = 'desktop'
  private previous = ''
  private readonly panel = make('section')
  private readonly status = make('p')
  private readonly entries = make('div')
  private readonly before = make('button','Previous')
  private readonly after = make('button','Next')
  private readonly quiet = make('button','Mute')
  private readonly vessel: Mesh[] = []
  /** Set once there is one: in passthrough the box belongs to it. */
  around: Around | null = null
  private opened = false

  constructor(private readonly scene: Scene, private readonly canvas: HTMLCanvasElement, private readonly keeper: Keeper, private readonly sounds: LabSounds | null = null) {
    this.model = new PortableAlchemist(keeper)
    this.panel.className='portable-alchemy'
    this.panel.hidden=true
    this.panel.setAttribute('aria-label','Portable Alchemy Lab')
    this.status.setAttribute('role','status')
    const headline=make('h2','Endless Ingredient Box'), close=make('button','Dismiss cauldron'), undo=make('button','Take first ingredient back')
    this.before.type=this.after.type=this.quiet.type=close.type=undo.type='button'
    this.before.onclick=()=>this.move(-1)
    this.after.onclick=()=>this.move(1)
    close.onclick=()=>this.close()
    undo.onclick=()=>this.takeBack()
    this.quiet.onclick=()=>this.mute()
    this.panel.append(headline,this.status,this.entries,this.before,this.after,undo,this.quiet,close)
    this.panel.addEventListener('wheel', e => { if (e.deltaY && this.model.scroll(Math.sign(e.deltaY))) { e.preventDefault(); this.draw() } }, {passive:false})
    this.panel.addEventListener('keydown', e => { if (e.key==='Escape') { e.preventDefault(); this.close() } e.stopPropagation() })
    canvas.parentElement?.append(this.panel)
  }

  get active() { return this.opened }
  private get home() { return this.mode === 'ar' ? this.around : null }
  private get pot() { return this.home?.pot ?? this.model.pot }
  toggle(camera: Camera, location: string, mode: Mode) {
    if (this.active) { this.close(); return false }
    if (mode==='ar' && this.around) {
      // Where it goes is read from the room; until then there is nothing to see.
      if (!this.around.open(camera)) return false
      this.build(); this.opened=true; this.location=location; this.mode=mode; this.previous=''; this.panel.hidden=true
      this.canvas.dataset.portableAlchemy=mode
      return true
    }
    const p=camera.globalPosition, f=camera.getDirection(Vector3.Forward())
    const at=portablePlacement([p.x,p.y,p.z],[f.x,f.y,f.z])
    if(!at) return false
    const root=this.build()
    for (const part of this.vessel) part.setEnabled(true)
    root.position.set(...at.position)
    root.rotation.y=at.yaw
    root.setEnabled(true)
    this.opened=true
    this.location=location
    this.mode=mode
    this.previous=''
    this.canvas.dataset.portableAlchemy=mode
    this.panel.hidden=mode!=='desktop'
    this.draw()
    if (mode==='desktop') this.entries.querySelector('button')?.focus({preventScroll:true})
    this.voice('set')
    return true
  }
  /** Beside the cauldron at home: the middle of its face, in the scene's own places, and the way somebody looks at it. */
  place(at: readonly [number, number, number], yaw: number) {
    const root=this.build(), s=Math.sin(yaw), c=Math.cos(yaw)
    for (const part of this.vessel) part.setEnabled(false)
    root.position.set(at[0]-c*.25, at[1]+.05, at[2]+s*.25)
    root.rotation.y=yaw
  }
  /** Shown or not, without putting anything away. */
  show(on: boolean) { if (this.opened) this.root?.setEnabled(on) }
  /** Effects only: whatever place this is has music of its own. Somebody just pressed something, so sound is allowed. */
  private voice(sound: Parameters<LabSounds['play']>[0]) {
    const {sounds}=this, {settings}=this.keeper
    if (!sounds || this.home) return
    sounds.level(0, settings.muted ? 0 : settings.effects); sounds.wake(); sounds.play(sound)
  }
  private mute() { this.keeper.set({ muted: !this.keeper.settings.muted }); this.voice('page'); this.draw() }
  private takeBack() { if (this.home) this.home.takeBack(); else if (this.model.pot.takeBack()) this.voice('set'); this.draw() }
  close(focus = true) {
    if(!this.active) return
    const home=this.home
    this.opened=false
    this.root?.setEnabled(false)
    if (home) home.close(); else this.sounds?.hush()
    if(focus && this.panel.contains(document.activeElement)) this.canvas.focus({preventScroll:true})
    this.panel.hidden=true
    delete this.canvas.dataset.portableAlchemy
    delete this.canvas.dataset.portableAlchemyPhase
    this.model.dismiss()
  }
  update(seconds:number, location:string, mode:Mode, tracked:boolean) {
    if(!this.active) return
    if(this.location!==location || this.mode!==mode || (!tracked && !this.home)) { this.close(false); return }
    if (this.home) this.home.update(seconds, tracked)
    else if (this.model.pot.update(Math.max(0,Math.min(.1,seconds)))==='answer' && this.model.pot.now.stage==='showing') {
      const {kind}=this.model.pot.now.result
      this.voice(kind==='discovery' ? 'discovery' : kind==='recipe' ? 'recipe' : kind==='repeat' ? 'again' : 'nothing')
    }
    this.draw()
  }
  pick(ray: Ray) {
    // At home the laboratory's own hands press it.
    if(!this.active||!this.face||this.home) return false
    const hit=this.scene.pickWithRay(ray,mesh=>mesh===this.face)
    if(!hit?.hit||hit.distance>4) return false
    const uv=hit.getTextureCoordinates()
    if(!uv) return true
    this.press(uv.x, 1-uv.y)
    return true
  }
  /** The face pressed somewhere, from its upper left corner, 0 to 1 each way. */
  press(u: number, v: number) {
    const y=v*H
    if(y>=TOP&&y<TOP+ROW*PORTABLE_WINDOW) {
      const slot=this.model.window()[Math.floor((y-TOP)/ROW)]
      if(slot) this.add(slot)
    } else if(y>=H-75) [()=>this.move(-1), ()=>this.move(1), ()=>this.takeBack(), ()=>this.mute(), ()=>this.close()][Math.min(KEYS.length-1, Math.floor(u*KEYS.length))]!()
  }
  dispose() {
    this.close(false)
    this.root?.dispose(false,true)
    this.panel.remove()
  }

  private move(by:number) { if(this.model.scroll(by)) { this.voice('page'); this.draw() } }
  private add(id:string) { if(this.home ? this.home.add(id) : this.model.add(id)) { this.voice('plop'); this.draw() } }
  private build() {
    if (this.root) return this.root
    const scene=this.scene, root=this.root=new TransformNode('portable-alchemy-station',scene)
    const use = (mesh:Mesh, material:StandardMaterial, x:number,y:number,z:number) => {
      mesh.parent=root;mesh.material=material;mesh.position.set(x,y,z)
      mesh.isPickable=false;mesh.layerMask|=AR_LAYER
      return mesh
    }
    const color = (id:string, value:string, light:number) => {
      const m=new StandardMaterial(id,scene), c=Color3.FromHexString(value)
      m.emissiveColor=c.scale(light);m.diffuseColor=c;return m
    }
    const iron=color('portable-cauldron-iron','#685040',.35), brass=color('portable-cauldron-rim','#ad7251',.53)
    this.vessel.push(use(MeshBuilder.CreateSphere('portable-cauldron-vessel',{diameterX:.43,diameterY:.33,diameterZ:.43,segments:20},scene),iron,-.31,-.12,0))
    this.vessel.push(use(MeshBuilder.CreateTorus('portable-cauldron-rim',{diameter:.40,thickness:.035,tessellation:32},scene),brass,-.31,.035,0))
    const brew=this.glow=color('portable-cauldron-glow','#80c695',1)
    this.vessel.push(use(MeshBuilder.CreateCylinder('portable-cauldron-brew',{diameter:.39,height:.012,tessellation:28},scene),brew,-.31,.04,0))
    const wood=color('portable-box-rim','#654032',.42)
    use(MeshBuilder.CreateBox('portable-ingredient-box',{width:.64,height:.53,depth:.17},scene),wood,.25,-.05,.06)
    const material = new StandardMaterial('portable-box-panel-ink',scene)
    const paint=this.paint=new DynamicTexture('portable-box-panel-paint',{width:W,height:H},scene,false)
    material.emissiveTexture=paint;material.diffuseColor=Color3.Black();material.specularColor=Color3.Black();material.backFaceCulling=false
    const face=this.face=use(MeshBuilder.CreatePlane('portable-box-panel',{width:.605,height:.49},scene),material,.25,-.05,-.028)
    face.isPickable=true
    root.setEnabled(false)
    return root
  }

  private draw() {
    const {pot}=this, {now}=pot, {muted}=this.keeper.settings
    const status=now.stage==='showing' ? answerWords(now.result).line : now.stage==='brewing' ? 'Brewing '+name(now.first)+' + '+name(now.second)+'…' : now.stage==='one' ? name(now.first)+' + …' : 'Choose two ingredients.'
    const visible=this.model.window(), count=this.model.count
    this.glow?.emissiveColor.copyFrom(now.stage==='brewing'?Color3.FromHexString('#c5f7ac').scale(.6+.4*pot.heat):Color3.FromHexString('#79bd9b'))
    const stamp=[this.model.index,count,...visible,status,pot.open,now.stage,muted].join('|')
    if(this.previous===stamp) return
    this.previous=stamp
    this.canvas.dataset.portableAlchemyPhase=now.stage
    const p=this.paint
    if(p) {
      const c=p.getContext() as CanvasRenderingContext2D
      c.fillStyle='#191817'; c.fillRect(0,0,W,H)
      c.strokeStyle='#d09565'; c.lineWidth=12; c.strokeRect(6,6,W-12,H-12)
      c.fillStyle='#ffe5ad'; c.font='bold 40px Georgia'; c.fillText('Endless Ingredient Box',26,53,W-52)
      c.fillStyle='#f6f0db'; c.font='28px system-ui'; c.fillText(status,26,96,W-52)
      visible.forEach((id,i)=>{
        const y=TOP+i*ROW, ink=lookOf(id)
        c.fillStyle=pot.open ? '#33281f' : '#282622';c.fillRect(22,y+3,W-44,ROW-6)
        const shade=c.createRadialGradient(45,y+29,3,52,y+40,24);shade.addColorStop(0,ink.bright);shade.addColorStop(1,ink.deep)
        c.beginPath();c.arc(53,y+40,23,0,Math.PI*2);c.fillStyle=shade;c.fill()
        c.fillStyle='#fff5dc';c.font='bold 32px system-ui';c.fillText(name(id),93,y+51,W-155)
      })
      c.fillStyle='#e0b584';c.font='21px system-ui';c.fillText(count+' discovered',550,112,W-570)
      KEYS.forEach((label,i)=>{
        const wide=(W-32)/KEYS.length, x=16+i*wide, on=label==='Mute'&&muted
        c.fillStyle=on ? '#c89872' : '#5c4030';c.fillRect(x,H-72,wide-8,52)
        c.fillStyle=on ? '#22150d' : '#fff5dc';c.font='bold 25px system-ui';c.textAlign='center';c.fillText(label,x+(wide-8)/2,H-37,wide-18)
      })
      c.textAlign='left';p.update()
    }
    if(this.mode!=='desktop') return
    const focused=(document.activeElement as HTMLElement | null)?.dataset.ingredient
    this.status.textContent=status
    this.quiet.setAttribute('aria-pressed',String(muted))
    this.before.disabled=this.after.disabled=count<=PORTABLE_WINDOW
    this.entries.replaceChildren(...visible.map(id=>{
      const b=make('button',name(id));b.type='button';b.disabled=!pot.open;b.dataset.ingredient=id
      b.setAttribute('aria-label','Add '+name(id));b.onclick=()=>this.add(id);return b
    }))
    if(focused) ([...this.entries.querySelectorAll('button')].find(b=>b.dataset.ingredient===focused&&!b.disabled)??this.before).focus({preventScroll:true})
  }
}
