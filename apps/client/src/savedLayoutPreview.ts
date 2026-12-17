import { ArcRotateCamera, Color3, Color4, Engine, HemisphericLight, MeshBuilder,
  PointLight, Quaternion, Scene, StandardMaterial, UniversalCamera, Vector3 } from '@babylonjs/core'
import type { Bounds, Manifestation } from '../../../packages/scene-protocol/manifestation'
import type { Pose, Vec3 } from '../../../packages/scene-protocol/index'
import { createPrivateNavigation } from '../../../packages/scene-protocol/private-navigation'

// Render the authenticated saved geometry metadata, not a synthetic fixture.
// No asset fetching, gameplay, native scene mutations or shared locomotion authority.
export function createSavedLayoutPreview(canvas: HTMLCanvasElement, m: Manifestation) {
  const engine = new Engine(canvas, true, { stencil: true })
  const scene = new Scene(engine)
  try {
    scene.useRightHandedSystem = true
    const background = Color3.FromHexString(m.scene.environment.background)
    scene.clearColor = new Color4(background.r, background.g, background.b, 1)
    const ambient = new HemisphericLight('preview-ambient', Vector3.Up(), scene)
    ambient.intensity = Math.max(0.35, m.scene.environment.ambient)
    for (const light of m.scene.lights) {
      const lamp = new PointLight(light.id, new Vector3(...light.position), scene)
      lamp.diffuse = Color3.FromHexString(light.color)
      lamp.intensity = light.intensity
      lamp.range = 20
    }
    function material(name: string, hex: string, alpha = 1) {
      const result = new StandardMaterial(name, scene)
      result.diffuseColor = Color3.FromHexString(hex)
      result.specularColor = Color3.Black()
      result.alpha = alpha
      return result
    }
    const floor = material('navigation-floor', '#486b83', 0.55)
    const obstacle = material('obstacle-envelope', '#bb8953', 0.8)
    const prop = material('prop-placeholder', '#859ba8')
    const character = material('character-placeholder', '#bc8ed0')
    const marker = material('semantic-marker', '#ffe1a0')
    marker.emissiveColor = Color3.FromHexString('#c29d43')
    const selected = material('selected-station', '#69f2bb')
    selected.emissiveColor = Color3.FromHexString('#44b58d')
    function box(name: string, bounds: Bounds, mat: StandardMaterial, floorOnly = false) {
      const [x,y,z] = bounds.min
      const [X,Y,Z] = bounds.max
      const mesh = MeshBuilder.CreateBox(name, { width: X-x, height: floorOnly ? 0.04 : Y-y, depth: Z-z }, scene)
      mesh.position.set((x+X)/2, floorOnly ? y-0.02 : (y+Y)/2, (z+Z)/2)
      mesh.material = mat
      mesh.isPickable = false
    }
    m.navigation.forEach((b,n) => box('navigation-'+n,b,floor,true))
    m.obstacles.forEach((b,n) => box('obstacle-'+n,b,obstacle))
    for (const item of m.scene.objects) {
      const mesh = MeshBuilder.CreateBox('placeholder-'+item.id, { size: 1 }, scene)
      mesh.position.set(...item.transform.position)
      mesh.scaling.set(...item.transform.scale)
      mesh.rotationQuaternion = new Quaternion(...item.transform.rotation)
      mesh.material = item.kind === 'character' ? character : prop
      mesh.isPickable = false
    }
    for (const anchor of m.anchors) {
      const dot = MeshBuilder.CreateCylinder('anchor-'+anchor.capability, { diameter: 0.25, height: 0.045, tessellation: 12 }, scene)
      dot.position.set(...anchor.pose.position)
      dot.position.y += 0.025
      dot.material = marker
      dot.isPickable = false
    }
    const cursor = MeshBuilder.CreateCylinder('selected-anchor', { diameter: 0.43, height: 0.07, tessellation: 16 }, scene)
    cursor.material = selected
    cursor.isPickable = false
    const min = [0,1,2].map(i => Math.min(...m.navigation.map(b => b.min[i]!)))
    const max = [0,1,2].map(i => Math.max(...m.navigation.map(b => b.max[i]!)))
    const target = new Vector3((min[0]!+max[0]!)/2, (min[1]!+max[1]!)/2, (min[2]!+max[2]!)/2)
    const extent = Math.max(...max.map((v,i) => v-min[i]!),1)
    const camera = new ArcRotateCamera('saved-layout-camera', -Math.PI/2.7, 0.85, extent*1.5, target, scene)
    camera.minZ = 0.03
    camera.maxZ = Math.max(100, extent*5)
    camera.lowerRadiusLimit = 0.2
    camera.upperRadiusLimit = extent*4
    camera.attachControl(canvas, true)
    const walker = new UniversalCamera('private-walk-camera', Vector3.Zero(), scene)
    walker.minZ = 0.03
    walker.maxZ = camera.maxZ
    const navigation = createPrivateNavigation(m)
    let walking = false
    let feet: Vec3 = [...m.scene.spawn.position]
    let arrival: Pose = structuredClone(m.scene.spawn)
    const keys = new Set<string>()
    const bindings = new Set(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'])
    const down = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase()
      if (!walking || !bindings.has(key) || event.altKey || event.ctrlKey || event.metaKey) return
      event.preventDefault()
      event.stopPropagation()
      keys.add(key)
    }
    const up = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase()
      if (!walking || !bindings.has(key)) return
      event.preventDefault()
      event.stopPropagation()
      keys.delete(key)
    }
    const clearKeys = () => keys.clear()
    canvas.addEventListener('keydown',down)
    canvas.addEventListener('keyup',up)
    canvas.addEventListener('blur',clearKeys)
    window.addEventListener('blur',clearKeys)
    function positionWalker() {
      walker.position.set(feet[0],feet[1]+1.6,feet[2])
      canvas.dataset.previewWalkPosition = feet.map(v=>v.toFixed(3)).join(',')
    }
    function enterWalk() {
      if (walking) return
      walking = true
      camera.detachControl()
      scene.activeCamera = walker
      feet = [...arrival.position]
      const q = new Quaternion(...arrival.rotation)
      walker.rotation = q.toEulerAngles()
      positionWalker()
      canvas.dataset.previewMode = 'walk'
      canvas.focus({preventScroll:true})
    }
    function leaveWalk() {
      if (!walking) return
      walking = false
      clearKeys()
      scene.activeCamera = camera
      camera.attachControl(canvas,true)
      canvas.dataset.previewMode = 'orbit'
      delete canvas.dataset.previewWalkPosition
    }
    function turn(amount: number) {
      if (walking) walker.rotation.y += amount
    }
    function step(forward: number, right: number, distance = 0.15) {
      if (!walking || (!forward && !right)) return false
      const yaw = walker.rotation.y
      const length = Math.hypot(forward,right)
      const dx = (-Math.sin(yaw)*forward+Math.cos(yaw)*right)/length*distance
      const dz = (-Math.cos(yaw)*forward-Math.sin(yaw)*right)/length*distance
      const next: Vec3 = [feet[0]+dx,feet[1],feet[2]+dz]
      if (!navigation.canStep(feet,next)) return false
      feet = next
      positionWalker()
      return true
    }
    function inspect(pose: Pose, station: string) {
      arrival = structuredClone(pose)
      if (walking) { leaveWalk(); enterWalk() }
      cursor.position.set(...pose.position)
      cursor.position.y += 0.06
      // Focus the orbit on the chosen station; not a teleport or eye pose.
      camera.setTarget(new Vector3(pose.position[0],pose.position[1]+0.65,pose.position[2]))
      canvas.dataset.previewStation = station
    }
    function overview() {
      leaveWalk()
      camera.setTarget(target)
      camera.alpha = -Math.PI/2.7
      camera.beta = 0.85
      camera.radius = extent*1.5
    }
    canvas.dataset.previewMode = 'orbit'
    canvas.dataset.previewLayout = m.id
    canvas.dataset.previewFrames = '0'
    canvas.dataset.previewAnchors = String(m.anchors.length)
    canvas.dataset.previewObstacles = String(m.obstacles.length)
    canvas.dataset.previewObjects = String(m.scene.objects.length)
    const resize = () => engine.resize()
    window.addEventListener('resize',resize)
    engine.runRenderLoop(() => {
      if (walking) {
        const dt = Math.min(engine.getDeltaTime()/1000,0.05)
        const has = (a:string,b:string) => Number(keys.has(a)||keys.has(b))
        const forward = has('w','arrowup')-has('s','arrowdown')
        const right = Number(keys.has('d'))-Number(keys.has('a'))
        turn((Number(keys.has('arrowleft'))-Number(keys.has('arrowright')))*dt*1.8)
        step(forward,right,dt*1.5)
      }
      scene.render()
      const n = Number(canvas.dataset.previewFrames)
      if (n < 10) canvas.dataset.previewFrames = String(n+1)
    })
    return { inspect, overview, enterWalk, leaveWalk, step, turn, dispose() {
      clearKeys()
      canvas.removeEventListener('keydown',down)
      canvas.removeEventListener('keyup',up)
      canvas.removeEventListener('blur',clearKeys)
      window.removeEventListener('blur',clearKeys)
      window.removeEventListener('resize',resize)
      engine.stopRenderLoop()
      scene.dispose()
      engine.dispose()
      for (const key of ['previewLayout','previewFrames','previewAnchors','previewObstacles','previewObjects','previewStation','previewMode','previewWalkPosition']) delete canvas.dataset[key]
    } }
  } catch (error) {
    scene.dispose()
    engine.dispose()
    throw error
  }
}
