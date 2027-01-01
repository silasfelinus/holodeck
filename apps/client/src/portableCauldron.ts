import { Color3, DynamicTexture, MeshBuilder, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core'
import type { Camera, Mesh, Ray, Scene } from '@babylonjs/core'
import type { Keeper } from '../../../packages/alchemy-lab/keep.ts'
import { PortableAlchemist, portablePlacement, PORTABLE_WINDOW } from '../../../packages/alchemy-lab/portable.ts'
import { answerWords } from '../../../packages/alchemy-lab/pages.ts'
import { elementOf } from '../../../packages/alchemy-lab/rules/engine.ts'
import { lookOf } from '../../../packages/alchemy-lab/rules/looks.ts'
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

  constructor(private readonly scene: Scene, private readonly canvas: HTMLCanvasElement, keeper: Keeper) {
    this.model = new PortableAlchemist(keeper)
    this.panel.className='portable-alchemy'
    this.panel.hidden=true
    this.panel.setAttribute('aria-label','Portable Alchemy Lab')
    this.status.setAttribute('role','status')
    const headline=make('h2','Endless Ingredient Box'), close=make('button','Dismiss cauldron'), undo=make('button','Take first ingredient back')
    this.before.type=this.after.type=close.type=undo.type='button'
    this.before.onclick=()=>this.move(-1)
    this.after.onclick=()=>this.move(1)
    close.onclick=()=>this.close()
    undo.onclick=()=>{ this.model.pot.takeBack(); this.draw() }
    this.panel.append(headline,this.status,this.entries,this.before,this.after,undo,close)
    this.panel.addEventListener('wheel', e => { if (e.deltaY && this.model.scroll(Math.sign(e.deltaY))) { e.preventDefault(); this.draw() } }, {passive:false})
    this.panel.addEventListener('keydown', e => { if (e.key==='Escape') { e.preventDefault(); this.close() } e.stopPropagation() })
    canvas.parentElement?.append(this.panel)
  }

  get active() { return this.root?.isEnabled(false) === true }
  toggle(camera: Camera, location: string, mode: Mode) {
    if (this.active) { this.close(); return false }
    const p=camera.globalPosition, f=camera.getDirection(Vector3.Forward())
    const at=portablePlacement([p.x,p.y,p.z],[f.x,f.y,f.z])
    if(!at) return false
    const root=this.root ?? this.build()
    root.position.set(...at.position)
    root.rotation.y=at.yaw
    root.setEnabled(true)
    this.location=location
    this.mode=mode
    this.previous=''
    this.canvas.dataset.portableAlchemy=mode
    this.panel.hidden=mode!=='desktop'
    this.draw()
    if (mode==='desktop') this.entries.querySelector('button')?.focus({preventScroll:true})
    return true
  }
  close(focus = true) {
    if(!this.active) return
    this.root?.setEnabled(false)
    if(focus && this.panel.contains(document.activeElement)) this.canvas.focus({preventScroll:true})
    this.panel.hidden=true
    delete this.canvas.dataset.portableAlchemy
    delete this.canvas.dataset.portableAlchemyPhase
    this.model.dismiss()
  }
  update(seconds:number, location:string, mode:Mode, tracked:boolean) {
    if(!this.active) return
    if(this.location!==location || this.mode!==mode || !tracked) { this.close(false); return }
    this.model.pot.update(Math.max(0,Math.min(.1,seconds)))
    this.draw()
  }
  pick(ray: Ray) {
    if(!this.active||!this.face) return false
    const hit=this.scene.pickWithRay(ray,mesh=>mesh===this.face)
    if(!hit?.hit||hit.distance>4) return false
    const uv=hit.getTextureCoordinates()
    if(!uv) return true
    const x=uv.x*W, y=(1-uv.y)*H
    if(y>=TOP&&y<TOP+ROW*PORTABLE_WINDOW) {
      const slot=this.model.window()[Math.floor((y-TOP)/ROW)]
      if(slot) this.add(slot)
    } else if(y>=H-75) {
      if(x<W*.24) this.move(-1)
      else if(x<W*.48) this.move(1)
      else if(x<W*.73) { this.model.pot.takeBack(); this.draw() }
      else this.close()
    }
    return true
  }
  dispose() {
    this.close(false)
    this.root?.dispose(false,true)
    this.panel.remove()
  }

  private move(by:number) { if(this.model.scroll(by)) this.draw() }
  private add(id:string) { if(this.model.add(id)) this.draw() }
  private build() {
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
    use(MeshBuilder.CreateSphere('portable-cauldron-vessel',{diameterX:.43,diameterY:.33,diameterZ:.43,segments:20},scene),iron,-.31,-.12,0)
    use(MeshBuilder.CreateTorus('portable-cauldron-rim',{diameter:.40,thickness:.035,tessellation:32},scene),brass,-.31,.035,0)
    const brew=this.glow=color('portable-cauldron-glow','#80c695',1)
    use(MeshBuilder.CreateCylinder('portable-cauldron-brew',{diameter:.39,height:.012,tessellation:28},scene),brew,-.31,.04,0)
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
    const {pot}=this.model, {now}=pot
    const status=now.stage==='showing' ? answerWords(now.result).line : now.stage==='brewing' ? 'Brewing '+name(now.first)+' + '+name(now.second)+'…' : now.stage==='one' ? name(now.first)+' + …' : 'Choose two ingredients.'
    const visible=this.model.window(), count=this.model.count
    this.glow?.emissiveColor.copyFrom(now.stage==='brewing'?Color3.FromHexString('#c5f7ac').scale(.6+.4*pot.heat):Color3.FromHexString('#79bd9b'))
    const stamp=[this.model.index,count,...visible,status,pot.open,now.stage].join('|')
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
      const labels=['Previous','Next','Take back','Dismiss']
      labels.forEach((label,i)=>{
        const x=16+i*187
        c.fillStyle='#5c4030';c.fillRect(x,H-72,176,52)
        c.fillStyle='#fff5dc';c.font='bold 26px system-ui';c.textAlign='center';c.fillText(label,x+88,H-36,165)
      })
      c.textAlign='left';p.update()
    }
    if(this.mode!=='desktop') return
    const focused=(document.activeElement as HTMLElement | null)?.dataset.ingredient
    this.status.textContent=status
    this.before.disabled=this.after.disabled=count<=PORTABLE_WINDOW
    this.entries.replaceChildren(...visible.map(id=>{
      const b=make('button',name(id));b.type='button';b.disabled=!pot.open;b.dataset.ingredient=id
      b.setAttribute('aria-label','Add '+name(id));b.onclick=()=>this.add(id);return b
    }))
    if(focused) ([...this.entries.querySelectorAll('button')].find(b=>b.dataset.ingredient===focused&&!b.disabled)??this.before).focus({preventScroll:true})
  }
}
