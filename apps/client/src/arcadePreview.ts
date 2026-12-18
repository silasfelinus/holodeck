import { ArcRotateCamera, Color3, Color4, Engine, HemisphericLight, MeshBuilder,
  Scene, StandardMaterial, Vector3 } from '@babylonjs/core'
import { buildArcadeHall, createArcadeFixture } from '../../../packages/scene-protocol/arcade-hall.ts'
import type { ArcadeInput, ArcadeFocus } from '../../../packages/scene-protocol/arcade-hall.ts'
import './nexusPreview.css'

export function startArcadePreview() {
  const root = document.querySelector('main')!
  root.className = 'nexus-authoring'
  root.innerHTML = '<header><div><p class="nexus-kicker">HOLODECK / AUTHORING LAB</p><h1>Kind Arcade</h1></div><a href="./">Return to Holodeck</a></header>' +
    '<p class="nexus-note">Synthetic cabinets only. No games or accounts connected.</p>' +
    '<div class="nexus-controls"><button id="arcade-prev">Previous</button><button id="arcade-next">Next</button><button id="arcade-inspect">Inspect</button><button id="arcade-back">Release / overview</button>' +
    '<label><input type="checkbox" id="arcade-seated" checked> Seated view</label><label><input type="checkbox" id="arcade-online" checked> Fixture available</label></div>' +
    '<div class="nexus-stage"><canvas id="arcade-world" tabindex="0" aria-label="Arcade hall preview"></canvas></div>' +
    '<section class="nexus-info" aria-live="polite"><p id="arcade-status">Starting renderer</p><p>Arrow keys select cabinets; Enter inspects; Escape releases focus. Controller D-pad and primary button use the same fixture actions.</p></section>'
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
    block(s.id+'-marquee',[1.1,.25,.04],[s.x,2.07,2.43],accent)
    const screen = mat(s.id+'-screen',s.available?s.color:'#565567')
    block(s.id+'-screen',[.94,.64,.04],s.screen,screen)
    block(s.id+'-controls',[1.1,.12,.25],[s.x,1.05,2.45],accent)
    displays.set(s.id,screen)
  }
  block('bench',[2,.65,.8],[-3.5,.325,-2.8],mat('bench-mat','#9f4c99'))
  block('mirror',[1.2,2.1,.2],[4,1.05,-2.9],mat('mirror-mat','#719fbd'))
  const camera = new ArcRotateCamera('arcade-preview',-1.4,.85,14,new Vector3(0,.7,0),scene)
  camera.minZ=.03
  function update() {
    const state = fixture.snapshot(), s = layout.stations.find(x=>x.id===state.selected)!
    status.textContent = s.label+' · '+state.status+' · '+(state.inspecting?'Inspecting fixture':'Select to inspect')+' · no game connected'
    canvas.dataset.arcadeSelected=s.id
    canvas.dataset.arcadeStatus=state.status
    for (const [id,m] of displays) m.emissiveColor=id===s.id?m.diffuseColor.scale(.5):Color3.Black()
    if (state.inspecting) {
      camera.setTarget(new Vector3(...s.screen))
      camera.setPosition(new Vector3(...(seated.checked?s.seatedEye:s.standingEye)))
    } else { camera.setTarget(new Vector3(0,.7,0)); camera.alpha=-1.4; camera.beta=.85; camera.radius=14 }
  }
  function act(owner: ArcadeFocus, action: ArcadeInput) {
    if (action==='back') fixture.release()
    else if (fixture.acquire(owner)) fixture.input(owner,action)
    update()
  }
  for (const [id,action] of [['arcade-prev','previous'],['arcade-next','next'],['arcade-inspect','select'],['arcade-back','back']] as const)
    document.querySelector('#'+id)!.addEventListener('click',()=>act('touch',action))
  canvas.addEventListener('keydown',e=>{
    const action = e.key==='ArrowLeft'?'previous':e.key==='ArrowRight'?'next':e.key==='Enter'?'select':e.key==='Escape'?'back':null
    if (action) { e.preventDefault(); act('keyboard',action) }
  })
  canvas.addEventListener('blur',()=>{ fixture.release(); update() })
  seated.addEventListener('change',update)
  online.addEventListener('change',()=>{fixture.sourceAvailable(online.checked);update()})
  let previousButtons = [false,false,false,false]
  update()
  engine.runRenderLoop(()=>{
    const gamepad = navigator.getGamepads?.().find(p=>p?.connected)
    const buttons = [14,15,0,1].map(i=>gamepad?.buttons[i]?.pressed===true)
    if (gamepad && document.hasFocus()) {
      const actions: ArcadeInput[]=['previous','next','select','back']
      buttons.forEach((pressed,i)=>{if(pressed&&!previousButtons[i]) act('controller',actions[i]!)})
    } else if (fixture.snapshot().focus==='controller') {fixture.release();update()}
    previousButtons=buttons
    scene.render()
    canvas.dataset.arcadeRendered='true'
  })
  const resize=()=>engine.resize()
  window.addEventListener('resize',resize)
  window.addEventListener('blur',()=>{fixture.release();update()})
  window.addEventListener('pagehide',()=>{
    window.removeEventListener('resize',resize);engine.stopRenderLoop();scene.dispose();engine.dispose()
  },{once:true})
}
