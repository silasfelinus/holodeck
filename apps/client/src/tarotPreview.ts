import { ArcRotateCamera, Color3, Color4, DynamicTexture, Engine, HemisphericLight,
  MeshBuilder, Scene, StandardMaterial, Vector3 } from '@babylonjs/core'
import { buildTarotRoom, createTarotFixture } from '../../../packages/scene-protocol/tarot-room.ts'
import type { TarotFocus, TarotInput } from '../../../packages/scene-protocol/tarot-room.ts'
import './nexusPreview.css'

export function startTarotPreview() {
  const root=document.querySelector('main')!
  root.className='nexus-authoring'
  root.innerHTML='<header><div><p class="nexus-kicker">HOLODECK / AUTHORING LAB</p><h1>Kind Tarot</h1></div><a href="./">Return to Holodeck</a></header>'+
    '<p class="nexus-note">Private synthetic card table. No actual draw, account or reading connected.</p>'+
    '<div class="nexus-controls"><button id="tarot-prev">Previous</button><button id="tarot-next">Next</button><button id="tarot-reveal">Reveal fixture</button><button id="tarot-inspect">Inspect</button><button id="tarot-back">Conceal / release</button>'+
    '<label><input id="tarot-motion" type="checkbox"> Reduce motion</label><label><input id="tarot-available" type="checkbox" checked> Fixture available</label></div>'+
    '<div class="nexus-stage"><canvas id="tarot-world" tabindex="0" aria-label="Private Tarot reading room preview"></canvas></div>'+
    '<section class="nexus-info" aria-live="polite"><p id="tarot-status">Starting renderer</p><p>Arrow keys select · Enter reveals · I inspects · Escape conceals.</p></section>'
  const canvas=document.querySelector<HTMLCanvasElement>('#tarot-world')!
  const status=document.querySelector<HTMLElement>('#tarot-status')!
  const motion=document.querySelector<HTMLInputElement>('#tarot-motion')!
  const available=document.querySelector<HTMLInputElement>('#tarot-available')!
  motion.checked=window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const layout=buildTarotRoom('00000000-0000-4000-8000-000000000080')
  const fixture=createTarotFixture(motion.checked)
  let engine:Engine
  try {engine=new Engine(canvas,true)} catch {status.textContent='WebGL unavailable';return}
  const scene=new Scene(engine)
  scene.useRightHandedSystem=true
  scene.clearColor=new Color4(.1,.06,.15,1)
  const light=new HemisphericLight('reading-light',Vector3.Up(),scene)
  light.intensity=1.1
  function mat(id:string,hex:string) {
    const m=new StandardMaterial(id,scene);m.diffuseColor=Color3.FromHexString(hex);return m
  }
  function block(id:string,size:[number,number,number],center:[number,number,number],m:StandardMaterial) {
    const b=MeshBuilder.CreateBox(id,{size:1},scene)
    b.scaling.set(...size);b.position.set(...center);b.material=m;b.isPickable=false;return b
  }
  block('floor',[8,.12,7],[0,-.06,0],mat('floor-mat','#44314e'))
  block('table',[2.2,.83,1.1],[0,.415,0],mat('table-mat','#542b43'))
  block('velvet',[2.16,.025,1.06],[0,.842,0],mat('velvet-mat','#49215e'))
  block('bookshelf',[1.5,2.2,.45],[-3,1.1,2.6],mat('shelf-mat','#6d483f'))
  block('mirror',[1,2,.2],[3,1,2.6],mat('mirror-mat','#9d8aaf'))
  block('bench',[1.4,.6,.65],[-3,.3,-2.6],mat('bench-mat','#79426d'))
  for(const x of [-.95,.95]) {
    block('candle-'+x,[.08,.16,.08],[x,.93,.35],mat('wax-'+x,'#ffe7ad'))
    const flame=MeshBuilder.CreateSphere('flame-'+x,{diameter:.07},scene)
    flame.position.set(x,1.04,.35)
    const glow=mat('glow-'+x,'#ffab45');glow.emissiveColor=glow.diffuseColor;flame.material=glow
  }
  const cards=layout.cards.map(c=>{
    const texture=new DynamicTexture(c.id+'-texture',{width:256,height:384},scene,false)
    const material=new StandardMaterial(c.id+'-mat',scene)
    material.diffuseTexture=texture;material.emissiveColor=new Color3(.35,.35,.35)
    material.backFaceCulling=false
    const mesh=MeshBuilder.CreateGround(c.id,{width:.24,height:.36},scene)
    mesh.position.set(...c.position);mesh.position.y=.861;mesh.material=material;mesh.isPickable=false
    return {id:c.id,mesh,texture}
  })
  const camera=new ArcRotateCamera('tarot-seat',-Math.PI/2,1.1,1.5,new Vector3(...layout.inspectTarget),scene)
  camera.minZ=.025
  function update(){
    const state=fixture.snapshot()
    for(const card of cards){
      const data=state.cards.find(c=>c.id===card.id)!
      const ctx=card.texture.getContext()
      ctx.fillStyle=data.face==='front'?'#f6dfb8':'#302048';ctx.fillRect(0,0,256,384)
      ctx.strokeStyle=state.selected===card.id?'#ffd166':'#a783b7';ctx.lineWidth=12;ctx.strokeRect(10,10,236,364)
      ctx.save()
      ctx.translate(128,192)
      if(data.face==='front'&&data.reversed)ctx.rotate(Math.PI)
      ctx.fillStyle=data.face==='front'?'#372143':'#ddc1ed'
      ctx.font='bold 40px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle'
      ctx.fillText(data.face==='front'?data.glyph.toUpperCase():'✦',0,0)
      ctx.restore();card.texture.update()
      card.mesh.scaling.setAll(state.inspecting&&state.selected===card.id?1.35:1)
    }
    const current=state.cards.find(c=>c.id===state.selected)!
    status.textContent=!state.available?'Source unavailable · cards concealed':
      'Card '+(state.cards.indexOf(current)+1)+' · '+(current.face==='front'?current.glyph+(current.reversed?' · reversed':' · upright'):'concealed')+(state.inspecting?' · inspecting':'')+' · fixture only'
    canvas.dataset.tarotFace=current.face
    canvas.dataset.tarotSelected=state.selected
    canvas.dataset.tarotInspect=String(state.inspecting)
    camera.setTarget(new Vector3(...layout.inspectTarget))
    camera.setPosition(new Vector3(...(state.inspecting?layout.inspectionEye:layout.seatedEye)))
  }
  function act(owner:TarotFocus,action:TarotInput){
    if(action==='back')fixture.release()
    else if(fixture.acquire(owner))fixture.input(owner,action)
    update()
  }
  for(const [id,action] of [['tarot-prev','previous'],['tarot-next','next'],['tarot-reveal','reveal'],['tarot-inspect','inspect'],['tarot-back','back']] as const)
    document.querySelector('#'+id)!.addEventListener('click',()=>act('touch',action))
  canvas.addEventListener('keydown',e=>{
    const action=e.key==='ArrowLeft'?'previous':e.key==='ArrowRight'?'next':e.key==='Enter'?'reveal':e.key.toLowerCase()==='i'?'inspect':e.key==='Escape'?'back':null
    if(action){e.preventDefault();act('keyboard',action)}
  })
  const conceal=()=>{fixture.release();update()}
  canvas.addEventListener('blur',conceal)
  window.addEventListener('blur',conceal)
  available.addEventListener('change',()=>{fixture.setAvailable(available.checked);update()})
  motion.addEventListener('change',()=>{fixture.setReducedMotion(motion.checked);update()})
  let last=[false,false,false,false,false]
  update()
  engine.runRenderLoop(()=>{
    const pad=navigator.getGamepads?.().find(p=>p?.connected)
    const buttons=[14,15,0,2,1].map(i=>pad?.buttons[i]?.pressed===true)
    if(pad&&document.hasFocus()){
      const actions:TarotInput[]=['previous','next','reveal','inspect','back']
      buttons.forEach((b,i)=>{if(b&&!last[i])act('controller',actions[i]!)})
    }else if(fixture.snapshot().focus==='controller')conceal()
    last=buttons
    scene.render();canvas.dataset.tarotRendered='true'
  })
  const resize=()=>engine.resize()
  window.addEventListener('resize',resize)
  window.addEventListener('pagehide',()=>{
    fixture.release();window.removeEventListener('resize',resize);window.removeEventListener('blur',conceal)
    engine.stopRenderLoop();scene.dispose();engine.dispose()
  },{once:true})
}
