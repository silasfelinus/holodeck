import { ArcRotateCamera, Color3, Color4, DynamicTexture, Engine, HemisphericLight, MeshBuilder,
  Scene, StandardMaterial, Vector3 } from '@babylonjs/core'
import { buildSpaceCouch, presentVoyageFixture } from '../../../packages/scene-protocol/space-couch.ts'
import './spaceCouchPreview.css'

// Isolated synthetic authoring preview; no account, source game or room connection.
export function startSpaceCouchPreview() {
  const root = document.querySelector('main')!
  root.className = 'couch-authoring'
  root.innerHTML = `
    <header><div><small>PRIVATE · SAMPLE VOYAGE</small><h1>Space Couch</h1></div><a href="./">← Holodeck</a></header>
    <div class="flight-deck"><canvas id="couch-world" tabindex="0" aria-label="Space Couch spacecraft preview"></canvas></div>
    <p id="couch-status" role="status">Starting renderer</p>
    <div class="flight-controls">
      <button id="couch-overview" aria-pressed="true">Overview</button><button id="couch-seat" aria-pressed="false">Captain seat</button>
      <label>Mode <select id="couch-mode"><option value="classic">Classic Solo</option><option value="expedition">Expedition</option></select></label>
      <label>Sample <select id="couch-cue"><option value="idle">Idle</option><option value="encounter">Encounter</option><option value="outfit">Outfit</option></select></label>
      <label><input type="checkbox" id="couch-motion"> Reduce motion</label>
    </div>`
  const canvas = document.querySelector<HTMLCanvasElement>('#couch-world')!
  const mode = document.querySelector<HTMLSelectElement>('#couch-mode')!
  const cue = document.querySelector<HTMLSelectElement>('#couch-cue')!
  const motion = document.querySelector<HTMLInputElement>('#couch-motion')!
  const status = document.querySelector<HTMLElement>('#couch-status')!
  const layout = buildSpaceCouch('00000000-0000-4000-8000-000000000078')
  let engine: Engine
  try { engine = new Engine(canvas, true) }
  catch { status.textContent = 'WebGL unavailable'; return }
  const scene = new Scene(engine)
  scene.useRightHandedSystem = true
  scene.clearColor = new Color4(.025, .04, .11, 1)
  const light = new HemisphericLight('cabin-light', Vector3.Up(), scene)
  light.intensity = 1.1
  function material(id: string, color: string) {
    const m = new StandardMaterial(id, scene)
    m.diffuseColor = Color3.FromHexString(color)
    m.specularColor = new Color3(.12, .12, .12)
    return m
  }
  const deck = MeshBuilder.CreateBox('deck', { width: 10, height: .12, depth: 8 }, scene)
  deck.position.y = -.06
  deck.material = material('deck-mat', '#252b47')
  const stations = new Map<string, StandardMaterial>()
  for (const p of layout.parts) {
    const mesh = p.shape === 'sphere'
      ? MeshBuilder.CreateSphere(p.id, { diameter: 1, segments: 24 }, scene)
      : MeshBuilder.CreateBox(p.id, { size: 1 }, scene)
    mesh.position.set(...p.center)
    mesh.scaling.set(...p.size)
    mesh.isPickable = false
    const mat = material(p.id + '-mat', p.color)
    if (p.id === 'force-bubble') {
      mat.alpha = .08; mat.backFaceCulling = false
    }
    if (p.id === 'console-display') mat.emissiveColor = mat.diffuseColor.scale(.7)
    mesh.material = mat
    stations.set(p.id, mat)
  }
  const screenSurface = document.createElement('canvas')
  screenSurface.width=1024; screenSurface.height=320
  const screenTexture=new DynamicTexture('captain-console-receipt',screenSurface,scene,false)
  const screenContext=screenSurface.getContext('2d')!
  const display=stations.get('console-display')!
  display.emissiveTexture=screenTexture
  display.emissiveColor=Color3.Black()
  display.disableLighting=true
  const stars = Array.from({ length: 100 }, (_, i) => {
    const angle = i * 2.3999632297
    const radius = 14 + i % 7
    const star = MeshBuilder.CreateSphere('star-' + i, { diameter: .075, segments: 4 }, scene)
    star.position.set(Math.cos(angle) * radius, (i % 19) - 4, Math.sin(angle) * radius)
    star.isPickable = false
    return star
  })
  const starMat = material('star-mat', '#e5eeff')
  starMat.emissiveColor = new Color3(.8, .85, 1)
  stars.forEach(s => { s.material = starMat })
  const camera = new ArcRotateCamera('fixed-authoring-camera', -.85, .8, 15, new Vector3(0, .7, 0), scene)
  camera.minZ = .03
  // Fixed viewpoints; resizing adjusts framing without locomotion.
  let view: 'overview'|'seat' = 'overview'
  function frame() {
    const aspect = engine.getAspectRatio(camera)
    if (view === 'seat') {
      camera.setTarget(new Vector3(...layout.lookAt))
      camera.setPosition(new Vector3(...layout.seatedEye))
      camera.fov=2*Math.atan(Math.max(.38,.86/aspect)/Vector3.Distance(camera.position,camera.target))
    } else {
      camera.setTarget(new Vector3(0,.7,0)); camera.alpha=-.85; camera.beta=.8; camera.radius=17
      camera.fov=2*Math.atan(Math.max(5.2,6.4/aspect)/17)
    }
    canvas.dataset.couchView=view
    root.querySelector('#couch-overview')!.setAttribute('aria-pressed',String(view==='overview'))
    root.querySelector('#couch-seat')!.setAttribute('aria-pressed',String(view==='seat'))
  }
  root.querySelector('#couch-overview')!.addEventListener('click',()=>{ view='overview'; frame() })
  root.querySelector('#couch-seat')!.addEventListener('click',()=>{ view='seat'; frame() })
  canvas.addEventListener('keydown',e=>{
    if(e.key==='Enter'||e.key==='Escape') {
      view=e.key==='Enter'?'seat':'overview';frame();e.preventDefault()
    }
  })
  motion.checked = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  let presentation = presentVoyageFixture({ mode: 'classic', revision: 0, cue: 'idle', occupiedSeats: 1 }, motion.checked)
  function update() {
    presentation = presentVoyageFixture({ mode: mode.value, revision: 0,
      cue: cue.value, occupiedSeats: mode.value === 'classic' ? 1 : 4 }, motion.checked)
    status.textContent = presentation.modeLabel + ' · synthetic ' + presentation.cue +
      ' · ' + presentation.occupiedSeats + ' fixture seats · no game connected'
    const ctx=screenContext
    ctx.fillStyle='#122036';ctx.fillRect(0,0,1024,320)
    ctx.save()
    ctx.translate(1024,0);ctx.scale(-1,1)
    ctx.fillStyle='#7ce6ed';ctx.font='bold 32px sans-serif';ctx.fillText('SPACE COUCH   /   SAMPLE VOYAGE',40,54)
    ctx.fillStyle='#ecf5f8';ctx.font='bold 66px sans-serif';ctx.fillText(presentation.modeLabel,40,134)
    ctx.fillStyle='#f4c27b';ctx.font='bold 34px sans-serif';ctx.fillText(presentation.cue.toUpperCase(),40,200)
    for(let i=0;i<4;i++){
      ctx.fillStyle=i<presentation.occupiedSeats?'#7ce6ed':'#314b63'
      ctx.fillRect(40+i*125,243,106,38)
    }
    ctx.restore();screenTexture.update()
    canvas.dataset.couchMode=mode.value
    canvas.dataset.couchCue=presentation.cue
    canvas.dataset.couchSeats=String(presentation.occupiedSeats)
    canvas.dataset.couchMotion=String(presentation.animateStars)
    for (const [id, mat] of stations) {
      if (id.startsWith('crew-cushion-')) {
        mat.emissiveColor = Number(id.split('-').at(-1)) < presentation.occupiedSeats
          ? mat.diffuseColor.scale(.25) : Color3.Black()
      } else if (id === 'encounter-station' || id === 'outfit-station') {
        mat.emissiveColor = id === presentation.cue + '-station' ? mat.diffuseColor.scale(.6) : Color3.Black()
      }
    }
  }
  for (const control of [mode, cue, motion]) control.addEventListener('change', update)
  update(); frame()
  engine.runRenderLoop(() => {
    if (presentation.animateStars) {
      const angle = Math.min(engine.getDeltaTime(), 50) * .000012
      const sin = Math.sin(angle), cos = Math.cos(angle)
      for (const star of stars) {
        const { x, z } = star.position
        star.position.x = x * cos - z * sin
        star.position.z = x * sin + z * cos
      }
    }
    if(presentation.animateCue) {
      const active=stations.get(presentation.cue+'-station')
      if(active)active.emissiveColor=active.diffuseColor.scale(.45+.15*Math.sin(performance.now()*.003))
    }
    scene.render()
    canvas.dataset.couchRendered='true'
  })
  const resize=new ResizeObserver(()=>{engine.resize();frame()})
  resize.observe(canvas)
  window.addEventListener('pagehide', () => {
    resize.disconnect()
    engine.stopRenderLoop(); scene.dispose(); engine.dispose()
  }, { once: true })
}
