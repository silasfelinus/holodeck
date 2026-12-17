import { ArcRotateCamera, Color3, Color4, Engine, HemisphericLight, MeshBuilder,
  Scene, StandardMaterial, Vector3 } from '@babylonjs/core'
import { buildSpaceCouch, presentVoyageFixture } from '../../../packages/scene-protocol/space-couch.ts'
import './nexusPreview.css'

// Isolated synthetic authoring preview; no account, source game or room connection.
export function startSpaceCouchPreview() {
  const root = document.querySelector('main')!
  root.className = 'nexus-authoring'
  root.innerHTML = '<header><div><p class="nexus-kicker">HOLODECK / AUTHORING LAB</p><h1>Space Couch</h1></div><a href="./">Return to Holodeck</a></header>' +
    '<p class="nexus-note">Procedural spacecraft preview. Synthetic presentation only, not a playable voyage.</p>' +
    '<div class="nexus-controls"><button id="couch-overview">Overview</button><button id="couch-seat">Captain seat</button>' +
    '<label>Mode <select id="couch-mode"><option value="classic">Classic Solo</option><option value="expedition">Expedition</option></select></label>' +
    '<label>Fixture <select id="couch-cue"><option value="idle">Idle</option><option value="encounter">Encounter</option><option value="outfit">Outfit</option></select></label>' +
    '<label><input type="checkbox" id="couch-motion"> Reduce motion</label></div>' +
    '<div class="nexus-stage"><canvas id="couch-world" aria-label="Space Couch spacecraft preview"></canvas></div>' +
    '<section class="nexus-info" aria-live="polite"><p id="couch-status">Starting renderer</p></section>'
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
  // No camera controls or automatic movement. View changes are explicit.
  document.querySelector('#couch-overview')!.addEventListener('click', () => {
    camera.setTarget(new Vector3(0, .7, 0)); camera.alpha = -.85; camera.beta = .8; camera.radius = 15
  })
  document.querySelector('#couch-seat')!.addEventListener('click', () => {
    camera.setTarget(new Vector3(...layout.lookAt))
    camera.setPosition(new Vector3(...layout.seatedEye))
  })
  motion.checked = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  let presentation = presentVoyageFixture({ mode: 'classic', revision: 0, cue: 'idle', occupiedSeats: 1 }, motion.checked)
  function update() {
    presentation = presentVoyageFixture({ mode: mode.value, revision: 0,
      cue: cue.value, occupiedSeats: mode.value === 'classic' ? 1 : 4 }, motion.checked)
    status.textContent = presentation.modeLabel + ' · synthetic ' + presentation.cue +
      ' · ' + presentation.occupiedSeats + ' fixture seats · no game connected'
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
  update()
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
    scene.render()
  })
  const resize = () => engine.resize()
  window.addEventListener('resize', resize)
  window.addEventListener('pagehide', () => {
    window.removeEventListener('resize', resize)
    engine.stopRenderLoop(); scene.dispose(); engine.dispose()
  }, { once: true })
}
