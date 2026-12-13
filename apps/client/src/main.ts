import {
  Color3,
  Color4,
  Engine,
  HemisphericLight,
  MeshBuilder,
  PointLight,
  Scene,
  StandardMaterial,
  UniversalCamera,
  Vector3,
  WebXRSessionManager,
  WebXRState,
} from '@babylonjs/core'
import './style.css'

function element<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id)
  if (!node) throw new Error('Missing interface element: ' + id)
  return node as T
}

const canvas = element<HTMLCanvasElement>('world')
const status = element('status')
const xrStatus = element('xr-status')
const enter = element<HTMLButtonElement>('enter')
const reset = element<HTMLButtonElement>('reset')
const fps = element('fps')

async function start() {
  const engine = new Engine(canvas, true, {
    preserveDrawingBuffer: false,
    stencil: true,
  })
  const scene = new Scene(engine)
  scene.clearColor = new Color4(0.045, 0.075, 0.13, 1)
  scene.collisionsEnabled = true

  const camera = new UniversalCamera(
    'desktop',
    new Vector3(0, 1.65, -6),
    scene,
  )
  camera.setTarget(new Vector3(0, 1.65, 2))
  camera.speed = 0.22
  camera.minZ = 0.05
  camera.checkCollisions = true
  camera.ellipsoid = new Vector3(0.32, 0.8, 0.32)
  camera.keysUp.push(87)
  camera.keysDown.push(83)
  camera.keysLeft.push(65)
  camera.keysRight.push(68)
  camera.attachControl(canvas, true)
  scene.activeCamera = camera

  const ambient = new HemisphericLight('ambient', new Vector3(0, 1, 0), scene)
  ambient.intensity = 0.8
  const lamp = new PointLight('portal-light', new Vector3(0, 3, 4), scene)
  lamp.diffuse = new Color3(0.2, 0.8, 0.75)
  lamp.intensity = 0.8

  function material(name: string, hex: string, glow = false) {
    const result = new StandardMaterial(name, scene)
    result.diffuseColor = Color3.FromHexString(hex)
    result.specularColor = new Color3(0.1, 0.1, 0.1)
    if (glow) result.emissiveColor = Color3.FromHexString(hex)
    return result
  }

  const floorMaterial = material('floor', '#26354b')
  const stone = material('wall', '#33485f')
  const brass = material('trim', '#a57b50')
  const glow = material('portal', '#46bfbd', true)
  const floor = MeshBuilder.CreateGround(
    'walkable-floor',
    { width: 14, height: 16 },
    scene,
  )
  floor.material = floorMaterial
  floor.checkCollisions = true

  function box(
    name: string,
    width: number,
    height: number,
    depth: number,
    position: Vector3,
    surface: StandardMaterial,
    collision = true,
  ) {
    const mesh = MeshBuilder.CreateBox(name, { width, height, depth }, scene)
    mesh.position = position
    mesh.material = surface
    mesh.checkCollisions = collision
    return mesh
  }

  box('back-wall', 14, 4, 0.3, new Vector3(0, 2, 8), stone)
  box('front-wall', 14, 4, 0.3, new Vector3(0, 2, -8), stone)
  box('left-wall', 0.3, 4, 16, new Vector3(-7, 2, 0), stone)
  box('right-wall', 0.3, 4, 16, new Vector3(7, 2, 0), stone)
  for (const side of [-1, 1]) {
    for (const z of [-5, 0, 5]) {
      box('column-' + side + '-' + z, 0.65, 3.8, 0.65,
        new Vector3(side * 5.5, 1.9, z), brass)
    }
    box('portal-upright-' + side, 0.25, 3, 0.4,
      new Vector3(side * 1.65, 1.5, 6), glow)
  }
  box('portal-lintel', 3.55, 0.25, 0.4, new Vector3(0, 3, 6), glow)
  const pedestal = MeshBuilder.CreateCylinder(
    'central-tableau',
    { diameter: 2, height: 0.6, tessellation: 24 },
    scene,
  )
  pedestal.position.set(0, 0.3, 1)
  pedestal.material = brass
  pedestal.checkCollisions = true
  const orb = MeshBuilder.CreateSphere(
    'scene-seed',
    { diameter: 0.65, segments: 12 },
    scene,
  )
  orb.position.set(0, 1.1, 1)
  orb.material = glow

  reset.disabled = false
  reset.addEventListener('click', () => {
    camera.position.set(0, 1.65, -6)
    camera.setTarget(new Vector3(0, 1.65, 2))
    canvas.focus()
  })
  canvas.addEventListener('pointerdown', () => canvas.focus())
  let renderedFrames = 0
  engine.runRenderLoop(() => {
    scene.render()
    if (renderedFrames < 10) {
      canvas.dataset.renderedFrames = String(++renderedFrames)
    }
  })
  const resize = () => engine.resize()
  window.addEventListener('resize', resize)
  const counter = window.setInterval(() => {
    fps.textContent = Math.round(engine.getFps()) + ' fps'
    canvas.dataset.cameraZ = camera.position.z.toFixed(3)
  }, 1000)
  status.textContent = 'Local scene · not connected'
  window.addEventListener('pagehide', () => {
    window.clearInterval(counter)
    window.removeEventListener('resize', resize)
    engine.dispose()
  }, { once: true })

  if (!window.isSecureContext) {
    xrStatus.textContent = 'VR requires a trusted HTTPS origin; desktop is available.'
    return
  }
  try {
    const supported = await WebXRSessionManager.IsSessionSupportedAsync(
      'immersive-vr',
    )
    if (!supported) {
      xrStatus.textContent = 'Immersive VR unavailable; desktop is available.'
      return
    }
    const xr = await scene.createDefaultXRExperienceAsync({
      floorMeshes: [floor],
      disableDefaultUI: true,
      disableHandTracking: true,
      inputOptions: {
        disableOnlineControllerRepository: true,
        doNotLoadControllerMeshes: true,
      },
    })
    xrStatus.textContent = 'Immersive VR available · controller teleport'
    enter.disabled = false
    let xrFrames = 0
    scene.onAfterRenderObservable.add(() => {
      if (xr.baseExperience.state !== WebXRState.IN_XR) return
      if (xrFrames < 10) canvas.dataset.xrFrames = String(++xrFrames)
      canvas.dataset.xrPoseX = xr.baseExperience.camera.position.x.toFixed(3)
    })
    xr.baseExperience.onStateChangedObservable.add((state) => {
      if (state === WebXRState.ENTERING_XR) {
        xrFrames = 0
        canvas.dataset.xrFrames = '0'
      }
      enter.disabled =
        state === WebXRState.ENTERING_XR || state === WebXRState.EXITING_XR
      reset.disabled = state !== WebXRState.NOT_IN_XR
      enter.textContent = state === WebXRState.IN_XR ? 'Exit VR' : 'Enter VR'
      if (state === WebXRState.NOT_IN_XR) {
        xrStatus.textContent = 'Immersive VR available · controller teleport'
      }
    })
    enter.addEventListener('click', async () => {
      enter.disabled = true
      try {
        if (xr.baseExperience.state === WebXRState.IN_XR) {
          await xr.baseExperience.exitXRAsync()
        } else {
          await xr.baseExperience.enterXRAsync(
            'immersive-vr',
            'local-floor',
            xr.renderTarget,
          )
        }
      } catch {
        xrStatus.textContent = 'VR session failed; desktop remains available.'
      } finally {
        enter.disabled = false
      }
    })
  } catch {
    xrStatus.textContent = 'VR initialization failed; desktop remains available.'
  }
}

void start().catch(() => {
  status.textContent = 'Renderer unavailable'
  xrStatus.textContent = 'WebGL initialization failed. Try a WebGL-capable browser.'
})
