import {
  ArcRotateCamera, Color3, Color4, DynamicTexture, Engine, HemisphericLight,
  MeshBuilder, Scene, StandardMaterial, Vector3,
} from '@babylonjs/core'
import { buildTarotRoom, createTarotFixture } from '../../../packages/scene-protocol/tarot-room.ts'
import type { TarotFocus, TarotInput } from '../../../packages/scene-protocol/tarot-room.ts'
import './tarotPreview.css'

type Card = ReturnType<ReturnType<typeof createTarotFixture>['snapshot']>['cards'][number]

function paint(ctx: CanvasRenderingContext2D, card: Card, selected: boolean) {
  const front = card.face === 'front'
  const ink = front ? '#49254d' : '#e3b994'
  ctx.save()
  ctx.translate(192, 288)
  // The seated camera looks toward +Z in the right-handed room.
  ctx.scale(-1, 1)
  if (front && card.reversed) ctx.rotate(Math.PI)
  ctx.fillStyle = front ? '#fff0ce' : '#251841'
  ctx.fillRect(-192, -288, 384, 576)
  ctx.strokeStyle = selected ? '#ffce6a' : '#9d739e'
  ctx.lineWidth = selected ? 16 : 7
  ctx.strokeRect(-183, -279, 366, 558)
  ctx.strokeStyle = ink
  ctx.lineWidth = 3
  ctx.strokeRect(-161, -257, 322, 514)
  ctx.fillStyle = ink
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '42px Georgia, serif'
  for (const x of [-130, 130]) for (const y of [-218, 218]) ctx.fillText('✦', x, y)
  ctx.save()
  for (let i = 0; i < 32; i++) {
    ctx.rotate(Math.PI / 16)
    ctx.fillRect(-2, 95, 4, i % 2 ? 24 : 42)
  }
  ctx.restore()
  ctx.beginPath()
  ctx.arc(0, 0, 84, 0, Math.PI * 2)
  ctx.stroke()
  ctx.font = '110px serif'
  ctx.fillText(front ? { moon: '☾', sun: '☀', star: '★' }[card.glyph] : '✦', 0, 4)
  if (front) {
    ctx.font = 'bold 44px Georgia, serif'
    ctx.fillText(card.glyph.toUpperCase(), 0, 187)
  }
  ctx.restore()
}

export function startTarotPreview() {
  const root = document.querySelector('main')!
  root.className = 'reading-room'
  root.innerHTML = `
    <header><div><small>PRIVATE · SAMPLE CARDS</small><h1>Kind Tarot</h1></div><a href="./">← Holodeck</a></header>
    <div class="table"><canvas id="tarot-world" tabindex="0" aria-label="Private card table. Arrows select, Enter reveals, I inspects, Escape conceals."></canvas></div>
    <p id="tarot-status" role="status">Setting the table…</p>
    <div><div class="actions">
      <button id="tarot-prev">← Previous</button><button id="tarot-reveal">Reveal</button>
      <button id="tarot-next">Next →</button><button id="tarot-inspect">Inspect</button>
      <button id="tarot-back">Conceal all</button>
    </div><div class="options">
      <span class="hint-keys">← → Select · Enter reveal · I inspect · Esc conceal</span>
      <label><input id="tarot-motion" type="checkbox"> Reduce motion</label>
      <label><input id="tarot-available" type="checkbox" checked> Sample available</label>
    </div></div>`
  const canvas = root.querySelector<HTMLCanvasElement>('#tarot-world')!
  const status = root.querySelector<HTMLElement>('#tarot-status')!
  const motion = root.querySelector<HTMLInputElement>('#tarot-motion')!
  const available = root.querySelector<HTMLInputElement>('#tarot-available')!
  const inspect = root.querySelector<HTMLButtonElement>('#tarot-inspect')!
  motion.checked = matchMedia('(prefers-reduced-motion: reduce)').matches
  const layout = buildTarotRoom('00000000-0000-4000-8000-000000000080')
  const fixture = createTarotFixture(motion.checked)
  let engine: Engine
  try { engine = new Engine(canvas, true) } catch { status.textContent = 'WebGL unavailable'; return }
  const scene = new Scene(engine)
  scene.useRightHandedSystem = true
  scene.clearColor = new Color4(.1,.06,.15,1)
  const light = new HemisphericLight('reading-light', Vector3.Up(), scene)
  light.intensity = 1
  function mat(id: string, hex: string) {
    const m = new StandardMaterial(id, scene)
    m.diffuseColor = Color3.FromHexString(hex)
    m.specularColor = new Color3(.08,.05,.08)
    return m
  }
  function block(id: string, size: [number,number,number], center: [number,number,number], m: StandardMaterial) {
    const b = MeshBuilder.CreateBox(id, {size:1}, scene)
    b.scaling.set(...size); b.position.set(...center); b.material = m; b.isPickable = false
  }
  block('floor',[8,.12,7],[0,-.06,0],mat('floor-mat','#241933'))
  block('table',[2.2,.83,1.1],[0,.415,0],mat('table-mat','#542b43'))
  block('velvet',[2.16,.025,1.06],[0,.842,0],mat('velvet-mat','#49215e'))
  block('bookshelf',[1.5,2.2,.45],[-3,1.1,2.6],mat('shelf-mat','#6d483f'))
  block('mirror',[1,2,.2],[3,1,2.6],mat('mirror-mat','#9d8aaf'))
  block('bench',[1.4,.6,.65],[-3,.3,-2.6],mat('bench-mat','#79426d'))
  const night = mat('night','#1f1634')
  block('alcove',[5.2,3.8,.08],[0,1.9,2.2],night)
  const glint = mat('starlight','#fbc979')
  glint.emissiveColor = new Color3(.7,.5,.2)
  for (let i = 0; i < 48; i++) {
    const star = MeshBuilder.CreateSphere('star'+i,{diameter:.012+.006*(i%4),segments:4},scene)
    star.position.set(2.4*Math.sin(13.2*i),1.7+1.5*Math.cos(4.7*i),2.14)
    star.material = glint
  }
  const brass = mat('brass','#c38340')
  for (const z of [-.46,.46]) block('inlay'+z,[1.94,.002,.009],[0,.855,z],brass)
  const glow = mat('glow','#ffac48')
  glow.emissiveColor = glow.diffuseColor
  const wax = mat('wax','#ffe3af')
  const flames = [-.63,.63].map(x => {
    for (const [name,y,diameter,height,material] of [
      ['holder',.874,.15,.038,brass], ['wax',.97,.085,.18,wax],
    ] as const) {
      const cylinder = MeshBuilder.CreateCylinder(name+x,{diameter,height},scene)
      cylinder.position.set(x,y,.27); cylinder.material = material
    }
    const flame = MeshBuilder.CreateSphere('flame'+x,{diameter:.048},scene)
    flame.position.set(x,1.1,.27); flame.material = glow
    return flame
  })
  const cards = layout.cards.map(c => {
    const surface = document.createElement('canvas')
    surface.width = 384; surface.height = 576
    const texture = new DynamicTexture(c.id+'-texture',surface,scene,false)
    const material = mat(c.id+'-mat','#ffffff')
    material.emissiveTexture = texture
    material.disableLighting = true
    const mesh = MeshBuilder.CreateGround(c.id,{width:.275,height:.415},scene)
    mesh.position.set(...c.position); mesh.position.y = .861; mesh.material = material
    return {id:c.id, mesh, texture, ctx:surface.getContext('2d')!}
  })
  const camera = new ArcRotateCamera('tarot-seat',-Math.PI/2,1.1,1.5,new Vector3(...layout.inspectTarget),scene)
  camera.minZ = .025
  let animate = false
  function update() {
    const state = fixture.snapshot()
    animate = state.animate
    const index = state.cards.findIndex(c => c.id === state.selected)
    const current = state.cards[index]!
    cards.forEach((card,i) => {
      paint(card.ctx,state.cards[i]!,i === index)
      card.texture.update()
    })
    status.textContent = !state.available ? 'Sample unavailable · cards concealed' :
      'Card '+(index+1)+' of 3 · '+(current.face === 'front'
        ? current.glyph+(current.reversed ? ' · reversed' : ' · upright') : 'concealed')
    canvas.dataset.tarotFace = current.face
    canvas.dataset.tarotSelected = state.selected
    canvas.dataset.tarotInspect = String(state.inspecting)
    canvas.dataset.tarotMotion = String(animate)
    inspect.disabled = current.face !== 'front'
    inspect.textContent = state.inspecting ? 'Spread' : 'Inspect'
    root.querySelector<HTMLButtonElement>('#tarot-reveal')!.disabled = !state.available || current.face === 'front'
    const eye = new Vector3(...(state.inspecting ? layout.inspectionEye : layout.seatedEye))
    const target = new Vector3(...layout.inspectTarget)
    if (state.inspecting) eye.x = target.x = cards[index]!.mesh.position.x
    camera.setTarget(target)
    camera.setPosition(eye)
    const aspect = engine.getAspectRatio(camera)
    const halfHeight = state.inspecting ? Math.max(.26,.19/aspect) : Math.max(.45,.79/aspect)
    camera.fov = 2 * Math.atan(halfHeight / Vector3.Distance(eye,target))
  }
  function act(owner: TarotFocus, action: TarotInput) {
    if (action === 'back') fixture.release()
    else {
      const focus = fixture.snapshot().focus
      // Explicit switching between local inputs keeps the current spread.
      // A connected controller still has to release before a takeover.
      if (focus && focus !== owner && focus !== 'controller' && owner !== 'controller')
        fixture.switchLocalInput(owner)
      if (fixture.acquire(owner)) fixture.input(owner,action)
    }
    update()
  }
  for (const [id,action] of [['prev','previous'],['next','next'],['reveal','reveal'],['inspect','inspect'],['back','back']] as const)
    root.querySelector('#tarot-'+id)!.addEventListener('click',() => act('touch',action))
  canvas.addEventListener('click',e => {
    const hit = scene.pick(e.offsetX,e.offsetY,mesh => cards.some(c => c.mesh === mesh))
    const index = cards.findIndex(c => c.mesh === hit.pickedMesh)
    if (index === -1) return
    const state = fixture.snapshot()
    const selected = cards.findIndex(c => c.id === state.selected)
    if (index !== selected) act('touch',index === (selected+1)%cards.length ? 'next' : 'previous')
    else act('touch',state.cards[index]!.face === 'front' ? 'inspect' : 'reveal')
  })
  root.addEventListener('keydown',e => {
    const action = e.key === 'ArrowLeft' ? 'previous' : e.key === 'ArrowRight' ? 'next' :
      e.key === 'Enter' && e.target === canvas ? 'reveal' : e.key.toLowerCase() === 'i' ? 'inspect' : e.key === 'Escape' ? 'back' : null
    if (action) { e.preventDefault(); act('keyboard',action) }
  })
  const conceal = () => { fixture.release(); update() }
  root.addEventListener('focusout',e => {
    if (!root.contains(e.relatedTarget as Node|null) && (e.target === canvas || e.relatedTarget)) conceal()
  })
  window.addEventListener('blur',conceal)
  const visibility = () => { if (document.hidden) conceal() }
  document.addEventListener('visibilitychange',visibility)
  available.addEventListener('change',() => { fixture.setAvailable(available.checked); update() })
  motion.addEventListener('change',() => { fixture.setReducedMotion(motion.checked); update() })
  const resize = new ResizeObserver(() => { engine.resize(); update() })
  resize.observe(canvas)
  let last = [false,false,false,false,false]
  update()
  engine.runRenderLoop(() => {
    const pad = navigator.getGamepads?.().find(p => p?.connected)
    const buttons = [14,15,0,2,1].map(i => pad?.buttons[i]?.pressed === true)
    if (pad && document.hasFocus() && !document.hidden) {
      const actions: TarotInput[] = ['previous','next','reveal','inspect','back']
      buttons.forEach((b,i) => { if (b && !last[i]) act('controller',actions[i]!) })
    } else if (fixture.snapshot().focus === 'controller') conceal()
    last = buttons
    for (const flame of flames) flame.scaling.y = animate ? 1.8+.2*Math.sin(performance.now()*.005+flame.position.x) : 1.8
    scene.render()
    canvas.dataset.tarotRendered = 'true'
  })
  window.addEventListener('pagehide',() => {
    conceal(); resize.disconnect()
    window.removeEventListener('blur',conceal)
    document.removeEventListener('visibilitychange',visibility)
    engine.stopRenderLoop(); scene.dispose(); engine.dispose()
  },{once:true})
}
