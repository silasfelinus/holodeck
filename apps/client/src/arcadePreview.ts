import { ArcRotateCamera, Color3, Color4, DynamicTexture, Engine, HemisphericLight, MeshBuilder,
  Scene, StandardMaterial, Vector3 } from '@babylonjs/core'
import { buildArcadeHall, createArcadeFixture } from '../../../packages/scene-protocol/arcade-hall.ts'
import type { ArcadeInput, ArcadeFocus } from '../../../packages/scene-protocol/arcade-hall.ts'
import './arcadePreview.css'

export function startArcadePreview() {
  const root = document.querySelector('main')!
  root.className='arcade-authoring'
  root.innerHTML=`
    <header><div><small>PRIVATE · SAMPLE CABINETS</small><h1>Kind Arcade</h1></div><a href="./">← Holodeck</a></header>
    <div class="arcade-stage"><canvas id="arcade-world" tabindex="0" aria-label="Arcade preview; V toggles walk, WASD walks, Q and E turn, arrows select, Enter inspects, Escape releases"></canvas></div>
    <p id="arcade-status" role="status">Starting renderer</p>
    <div>
      <div class="arcade-controls">
        <button id="arcade-walk" aria-pressed="false">Walk hall</button><button id="arcade-back">Overview</button>
        <button id="arcade-inspect">Inspect</button><button id="arcade-prev">← Cabinet</button><button id="arcade-next">Cabinet →</button>
      </div>
      <div class="walk-controls" hidden>
        <button data-walk="left">← Step</button><button data-walk="forward">↑ Step</button><button data-walk="right">Step →</button>
        <button data-walk="turn-left">↶ Turn</button><button data-walk="back">↓ Step</button><button data-walk="turn-right">Turn ↷</button>
      </div>
      <div class="arcade-options">
        <label><input type="checkbox" id="arcade-seated" checked> Seated view</label>
        <label><input type="checkbox" id="arcade-online" checked> Sample available</label>
      </div>
    </div>`
  const room = '00000000-0000-4000-8000-000000000079'
  const layout = buildArcadeHall(room), fixture = createArcadeFixture(room)
  const canvas = document.querySelector<HTMLCanvasElement>('#arcade-world')!
  const status = document.querySelector<HTMLElement>('#arcade-status')!
  const seated = document.querySelector<HTMLInputElement>('#arcade-seated')!
  const online = document.querySelector<HTMLInputElement>('#arcade-online')!
  let engine: Engine
  try { engine = new Engine(canvas, true) }
  catch { status.textContent = 'WebGL unavailable'; return }
  const scene = new Scene(engine)
  scene.useRightHandedSystem = true
  scene.clearColor = new Color4(.045,.025,.12,1)
  const lamp = new HemisphericLight('arcade-light', Vector3.Up(), scene)
  lamp.intensity = 1.2
  function mat(id: string, hex: string, glow = false) {
    const m = new StandardMaterial(id, scene)
    m.diffuseColor = Color3.FromHexString(hex)
    if (glow) m.emissiveColor = m.diffuseColor.scale(.5)
    return m
  }
  function block(id: string, size: [number,number,number], center: [number,number,number], m: StandardMaterial) {
    const b = MeshBuilder.CreateBox(id,{size:1},scene)
    b.scaling.set(...size); b.position.set(...center); b.material = m; b.isPickable = false
    return b
  }
  const floorA = mat('floor-a','#24203a'), floorB = mat('floor-b','#35304d')
  for (let x=-5;x<5;x++) for (let z=-4;z<4;z++) {
    block('floor-'+x+'-'+z,[1,.1,1],[x+.5,-.05,z+.5],(x+z)%2===0?floorA:floorB)
  }
  const dark = mat('cabinet-shell','#16182e')
  const displays = new Map<string,StandardMaterial>()
  for (const s of layout.stations) {
    const accent = mat(s.id+'-accent',s.color,true)
    block(s.id+'-base',[1.2,1.1,.9],[s.x,.55,2.9],dark)
    block(s.id+'-upper',[1.2,1.15,.9],[s.x,1.675,2.9],dark)
    const marqueeSurface=document.createElement('canvas')
    marqueeSurface.width=512;marqueeSurface.height=128
    const ctx=marqueeSurface.getContext('2d')!
    ctx.fillStyle='#201833';ctx.fillRect(0,0,512,128)
    ctx.translate(512,0);ctx.scale(-1,1)
    ctx.fillStyle=s.color;ctx.font='bold 68px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.fillText(s.label.toUpperCase(),256,64)
    const texture=new DynamicTexture(s.id+'-marquee-text',marqueeSurface,scene,false)
    texture.update()
    const marquee=mat(s.id+'-sign','#ffffff')
    marquee.emissiveTexture=texture;marquee.disableLighting=true
    block(s.id+'-marquee',[1.1,.25,.04],[s.x,2.07,2.43],marquee)
    const screen = mat(s.id+'-screen',s.available?s.color:'#565567')
    block(s.id+'-screen',[.94,.64,.04],s.screen,screen)
    block(s.id+'-controls',[1.1,.12,.25],[s.x,1.05,2.45],accent)
    displays.set(s.id,screen)
  }
  block('bench',[2,.65,.8],[-3.5,.325,-2.8],mat('bench-mat','#9f4c99'))
  block('mirror',[1.2,2.1,.2],[4,1.05,-2.9],mat('mirror-mat','#719fbd'))
  const camera = new ArcRotateCamera('arcade-preview',-1.4,.85,14,new Vector3(0,.7,0),scene)
  camera.minZ=.03
  let walking=false, yaw=0
  let blocked=false
  const walkControls=root.querySelector<HTMLElement>('.walk-controls')!
  function update(){
    const state=fixture.snapshot(), s=layout.stations.find(x=>x.id===state.selected)!
    canvas.dataset.arcadeSelected=s.id
    canvas.dataset.arcadeStatus=state.status
    canvas.dataset.arcadeView=state.inspecting?'inspect':walking?'walk':'overview'
    canvas.dataset.arcadePosition=state.position.join(',')
    canvas.dataset.arcadeBlocked=String(blocked)
    status.textContent=walking&&!state.inspecting
      ? 'Walk hall · '+(blocked?'Path blocked':'WASD step · Q/E turn · arrows select')
      : s.label+' · '+state.status+' · '+(state.inspecting?'Inspecting sample':'Select to inspect')
    walkControls.hidden=!walking||state.inspecting
    root.querySelector('#arcade-walk')!.setAttribute('aria-pressed',String(walking&&!state.inspecting))
    root.querySelector<HTMLButtonElement>('#arcade-inspect')!.disabled=state.status!=='fixture-only'
    for(const [id,m] of displays)m.emissiveColor=id===s.id?m.diffuseColor.scale(.5):Color3.Black()
    const aspect=engine.getAspectRatio(camera)
    if(state.inspecting){
      camera.setTarget(new Vector3(...s.screen))
      camera.setPosition(new Vector3(...(seated.checked?s.seatedEye:s.standingEye)))
      camera.fov=2*Math.atan(Math.max(.4,.54/aspect)/Vector3.Distance(camera.position,camera.target))
    }else if(walking){
      const [x,,z]=state.position
      const eye=new Vector3(x,seated.checked?1.15:1.65,z)
      camera.setTarget(eye.add(new Vector3(Math.sin(yaw),0,Math.cos(yaw))))
      camera.setPosition(eye);camera.fov=.95
    }else{
      camera.setTarget(new Vector3(0,.7,0));camera.alpha=-1.4;camera.beta=.85;camera.radius=14
      camera.fov=2*Math.atan(Math.max(4.6,5.8/aspect)/14)
    }
  }
  function act(owner:ArcadeFocus,action:ArcadeInput){
    blocked=false
    if(action==='back'){fixture.release();walking=false}
    else {
      const state=fixture.snapshot()
      if(state.focus && state.focus!==owner && state.focus!=='controller' && owner!=='controller')fixture.release()
      if(fixture.acquire(owner))fixture.input(owner,action)
      // Selection doesn't monopolize the movement input.
      if(!fixture.snapshot().inspecting)fixture.release()
    }
    update()
  }
  function walk(action:string){
    if(!walking||fixture.snapshot().inspecting)return
    fixture.release()
    const [x,y,z]=fixture.snapshot().position
    if(action==='turn-left'||action==='turn-right'){
      yaw+=(action==='turn-left'?1:-1)*Math.PI/6;blocked=false
    }else{
      const forward=action==='forward'?1:action==='back'?-1:0
      const right=action==='right'?1:action==='left'?-1:0
      blocked=!fixture.step([x+.2*(forward*Math.sin(yaw)-right*Math.cos(yaw)),y,z+.2*(forward*Math.cos(yaw)+right*Math.sin(yaw))])
    }
    update()
  }
  root.querySelector('#arcade-walk')!.addEventListener('click',()=>{fixture.release();walking=true;blocked=false;update()})
  for(const button of root.querySelectorAll<HTMLButtonElement>('[data-walk]'))button.addEventListener('click',()=>walk(button.dataset.walk!))
  for(const [id,action] of [['arcade-prev','previous'],['arcade-next','next'],['arcade-inspect','select'],['arcade-back','back']] as const)
    root.querySelector('#'+id)!.addEventListener('click',()=>act('touch',action))
  canvas.addEventListener('keydown',e=>{
    if(e.key.toLowerCase()==='v'&&!e.repeat){fixture.release();walking=!walking;blocked=false;update();e.preventDefault();return}
    const movement:Record<string,string>={w:'forward',s:'back',a:'left',d:'right',q:'turn-left',e:'turn-right'}
    if(movement[e.key.toLowerCase()]&&walking){e.preventDefault();if(!e.repeat)walk(movement[e.key.toLowerCase()]!);return}
    const action=e.key==='ArrowLeft'?'previous':e.key==='ArrowRight'?'next':e.key==='Enter'?'select':e.key==='Escape'?'back':null
    if(action){e.preventDefault();act('keyboard',action)}
  })
  seated.addEventListener('change',update)
  online.addEventListener('change',()=>{fixture.sourceAvailable(online.checked);update()})
  let previousButtons = [false,false,false,false,false,false,false,false,false,false,false]
  update()
  engine.runRenderLoop(()=>{
    const gamepad = navigator.getGamepads?.().find(p=>p?.connected)
    const buttons = [14,15,0,1].map(i=>gamepad?.buttons[i]?.pressed===true)
    const axes=gamepad?.axes??[]
    buttons.push((axes[1]??0)<-.7,(axes[1]??0)>.7,(axes[0]??0)<-.7,(axes[0]??0)>.7,(axes[2]??0)<-.7,(axes[2]??0)>.7,gamepad?.buttons[3]?.pressed===true)
    if (gamepad && document.hasFocus()) {
      const actions: ArcadeInput[]=['previous','next','select','back']
      buttons.forEach((pressed,i)=>{
        if(!pressed||previousButtons[i])return
        if(i<4)act('controller',actions[i]!)
        else if(i===10){fixture.release();walking=!walking;blocked=false;update()}
        else walk(['forward','back','left','right','turn-left','turn-right'][i-4]!)
      })
    } else if (fixture.snapshot().focus==='controller') {fixture.release();update()}
    previousButtons=buttons
    scene.render()
    canvas.dataset.arcadeRendered='true'
  })
  const resize=new ResizeObserver(()=>{engine.resize();update()})
  resize.observe(canvas)
  const blur=()=>{fixture.release();walking=false;update()}
  window.addEventListener('blur',blur)
  const visibility=()=>{if(document.hidden)blur()}
  document.addEventListener('visibilitychange',visibility)
  window.addEventListener('pagehide',()=>{
    resize.disconnect();window.removeEventListener('blur',blur);document.removeEventListener('visibilitychange',visibility);engine.stopRenderLoop();scene.dispose();engine.dispose()
  },{once:true})
}
