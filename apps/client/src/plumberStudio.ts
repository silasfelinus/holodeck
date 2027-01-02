import type { DiveRotation } from '../../../packages/hidden-worlds/high-dive.ts'
import { midnightLadder } from './midnightLadder.ts'
import { HighDive, nearHighBoard } from '../../../packages/hidden-worlds/high-dive.ts'
import { CAT_APPARATUS, CAT_STAGE_CEILING } from '../../../packages/hidden-worlds/cat-playground.ts'
import { CAT_APPARATUS_LABELS, CatPlaygroundEquipment, nearCatApparatus } from '../../../packages/hidden-worlds/cat-playground-equipment.ts'
import type { CatApparatus } from '../../../packages/hidden-worlds/cat-playground-equipment.ts'
import { catPlaygroundScenery } from './catPlaygroundScenery.ts'
import { clockworkRehearsal } from './clockworkRehearsal.ts'
import { bowlRehearsal } from './bowlRehearsal.ts'
import { stageWallFeed } from './stageWallFeed.ts'
import { breakALegReturn } from './flatGame'
import { DebbieMess } from '../../../packages/hidden-worlds/debbie-mess.ts'
import { MessLook, MessSpray } from './messLook.ts'
import { MachineStage } from './machineStage.ts'
import { StuntSound } from './stuntSound.ts'
import { ArcRotateCamera, Color3, Color4, Engine, HemisphericLight, MeshBuilder, Plane, Scene, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core'
import type { Mesh } from '@babylonjs/core'
import { CLIPS, GALLERY, airTurnPose, HERO_HEIGHT, STUNTS, orientOffset, sampleMotion } from '../../../packages/hidden-worlds/plumber-motion.ts'
import type { GroundStunt, Joint, Motion, Pose, V3 } from '../../../packages/hidden-worlds/plumber-motion.ts'
import { galleryAt } from '../../../packages/hidden-worlds/plumber-rig.ts'
import { PlumberController, ROPE_DEPTHS, ROPE_HEIGHT, ROPE_HALF_LENGTH, RopePracticeController } from '../../../packages/hidden-worlds/plumber-controller.ts'
import { TrapezePractice, PolePractice, PoolPractice, TRAPEZE_PIVOT, TRAPEZE_LENGTH, POLE_HEIGHT, POOL_SURFACE } from '../../../packages/hidden-worlds/plumber-equipment.ts'
import { createRoomModel } from '../../../packages/hidden-worlds/room-model.ts'
import { stuntRoomWalls } from '../../../packages/hidden-worlds/stunt-presets.ts'
import type { EquipmentActor, Grip } from '../../../packages/hidden-worlds/plumber-equipment.ts'
import { DEFAULT_HEAD_FEATURES } from '../../../packages/scene-protocol/head-features.ts'
import { buildRigBody } from './rigBody.ts'
import type { RigBody } from './rigBody.ts'
import { buildStuntEditor } from './stuntEditor.ts'
import { CANNON_REVEAL_SECONDS, cannonPresentation } from '../../../packages/hidden-worlds/stunt-cannon-presentation.ts'
import type { Piece } from '../../../packages/hidden-worlds/stunt-layout.ts'
import { machineOf } from '../../../packages/hidden-worlds/machine-piece.ts'
import { PIECES, courseSurface, emptyLevel, isHighBoard, machinesIn } from '../../../packages/hidden-worlds/stunt-layout.ts'
import { DebbieAvatar } from './debbieAvatar.ts'
import { studioXR } from './studioXR.ts'
import { STUDIO_DEFAULTS, STUDIO_WALL_DEFAULT, STUDIO_WALL_SWATCHES, loadStudioPreferences, saveStudioPreferences, studioLevel, studioPreferencesFrom, studioReduced } from '../../../packages/hidden-worlds/studio-preferences.ts'
import type { StudioPreferences } from '../../../packages/hidden-worlds/studio-preferences.ts'
import { buildStudioPortals } from './studioPortals.ts'
import { buildStudioGliders } from './studioGliders.ts'
import { GLIDE_MODES } from '../../../packages/hidden-worlds/debbie-glide.ts'
import type { Actor } from '../../../packages/hidden-worlds/plumber-controller.ts'
import type { GlideMode } from '../../../packages/hidden-worlds/debbie-glide.ts'
import { portalPlatformTop } from '../../../packages/hidden-worlds/stunt-portals.ts'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const labels = (id: string) => id.startsWith('wallRun') ? 'Wall run' : id.replace(/([A-Z])/g, ' $1').replace(/^./, s => s.toUpperCase())
const scale = HERO_HEIGHT / 1.84
const stuntControls: Record<GroundStunt, [string, number]> = {
  somersault:['KeyZ',12], cartwheel:['KeyX',15],
  frontHandspring:['KeyV',14], backHandspring:['KeyB',13],
}
const map: Record<Joint, number> = {
  hips: 0, chest: 2, head: 4, leftArm: 5, leftForearm: 6,
  rightArm: 11, rightForearm: 12, leftLeg: 8, leftShin: 9, rightLeg: 14, rightShin: 15,
}
// Retarget the authored joint channels to the existing 17-bone skinned body.
// Pose offsets remain cosmetic; controller coordinates stay separate.
function applyPose(body: RigBody, pose: Pose, origin: V3, yaw: number) {
  const offset = orientOffset(pose.offset, yaw)
  body.root.position.set(origin[0] + offset[0], origin[1] + offset[1], origin[2] + offset[2])
  body.root.rotation.y = yaw
  for (const id of Object.keys(map) as Joint[]) {
    const [x, y, z] = pose.angles[id]
    body.bones[map[id]]!.setRotation(new Vector3(x * Math.PI / 180, y * Math.PI / 180, z * Math.PI / 180))
  }
}
// Hand contact is a visual root correction against the actual rendered bones;
// the controller's position and pendulum/collision state never change.
function applyGrip(body: RigBody, grip: Grip) {
  body.root.computeWorldMatrix(true)
  body.skeleton.computeAbsoluteMatrices(true)
  const left = body.bones[7]!.getAbsolutePosition(body.root)
  const target = grip.hand === 'both'
    ? left.add(body.bones[13]!.getAbsolutePosition(body.root)).scale(.5) : left
  body.root.position.addInPlace(Vector3.FromArray(grip.point).subtract(target).scale(grip.weight))
}
function start() {
  $<HTMLAnchorElement>('return-to-holodeck').href = breakALegReturn(location.href).href
  const canvas = $<HTMLCanvasElement>('stage')
  const reducedQuery=matchMedia('(prefers-reduced-motion: reduce)')
  let store: Storage | undefined
  try { store=window.localStorage } catch { /* this session remains usable */ }
  let preferences=loadStudioPreferences(store)
  const reduced=()=>studioReduced(preferences,reducedQuery.matches)
  const engine = new Engine(canvas, true)
  const scene = new Scene(engine)
  scene.clearColor = new Color4(.09, .16, .24, 1)
  const camera = new ArcRotateCamera('seated-view', -Math.PI / 2, 1.11, 3.65, new Vector3(0, .32, 0), scene)
  camera.lowerRadiusLimit = 2.2
  camera.upperRadiusLimit = 9
  // No automatic camera tracking; the player is the spectator.
  const light = new HemisphericLight('softbox', new Vector3(.3, 1, -.3), scene)
  light.intensity = 1.3
  light.groundColor = Color3.FromHexString('#7E8E9F')
  const floor = MeshBuilder.CreateGround('practice-floor', { width: 3.1, height: 3.1 }, scene)
  const floorMat = new StandardMaterial('floor', scene)
  floorMat.diffuseColor = Color3.FromHexString('#38576B')
  floor.material = floorMat
  const markMat = new StandardMaterial('floor-markers', scene)
  markMat.diffuseColor = Color3.FromHexString('#68869A')
  markMat.specularColor = Color3.Black()
  const floorMarks: Mesh[] = []
  for (let i = -3; i <= 3; i++) {
    for (const cross of [false, true]) {
      const line = MeshBuilder.CreateBox('floor-line', { width: cross ? 3.05 : .008, height: .003, depth: cross ? .008 : 3.05 }, scene)
      line.position.set(cross ? 0 : i * .5, .003, cross ? i * .5 : 0)
      line.material = markMat
      floorMarks.push(line)
    }
  }
  const body = buildRigBody(scene, 'plumber-stand-in', 'player', {
    body: 'default', skin: '#B87959', hair: '#35223B', outfit: '#D95B59', gloves: '#F2CA76', head: { ...DEFAULT_HEAD_FEATURES, hairstyle: 'pigtails' },
  })
  body.root.scaling.setAll(scale)
  // What she is wearing besides her costume. Nothing that moves or scores her reads it.
  const mess = new DebbieMess(), spray = new MessSpray(scene)
  const standInMess = new MessLook(scene, { materials: body.materials, height: 1.84, hair: '#35223B' })
  const ropeMaterial = new StandardMaterial('rope-material', scene)
  ropeMaterial.diffuseColor = Color3.FromHexString('#D9B46C')
  const ropeMeshes: Mesh[] = []
  for (const z of ROPE_DEPTHS) {
    const cord = MeshBuilder.CreateCylinder('balance-rope', { height: 2 * ROPE_HALF_LENGTH, diameter: .024, tessellation: 12 }, scene)
    cord.rotation.z = Math.PI / 2
    cord.position.set(0, ROPE_HEIGHT - .012, z)
    cord.material = ropeMaterial
    ropeMeshes.push(cord)
    for (const x of [-ROPE_HALF_LENGTH, ROPE_HALF_LENGTH]) {
      const post = MeshBuilder.CreateCylinder('rope-post', { height: ROPE_HEIGHT, diameter: .075, tessellation: 12 }, scene)
      post.position.set(x, ROPE_HEIGHT / 2, z)
      post.material = ropeMaterial
      ropeMeshes.push(post)
    }
  }
  const trapezeMeshes: Mesh[] = [], poleMeshes: Mesh[] = [], poolMeshes: Mesh[] = []
  const equipmentMaterial = new StandardMaterial('equipment', scene)
  equipmentMaterial.diffuseColor = Color3.FromHexString('#E7AA64')
  const tube = (name: string, height: number, diameter: number, x: number, y: number, z: number, meshes: Mesh[]) => {
    const m = MeshBuilder.CreateCylinder(name,{height,diameter,tessellation:12},scene)
    m.position.set(x,y,z);m.material=equipmentMaterial;meshes.push(m);return m
  }
  for(const x of [-.62,.62]) tube('trapeze-support',TRAPEZE_PIVOT[1],.06,x,TRAPEZE_PIVOT[1]/2,0,trapezeMeshes)
  const beam=tube('trapeze-beam',1.24,.06,0,TRAPEZE_PIVOT[1],0,trapezeMeshes)
  beam.rotation.z=Math.PI/2
  const bar=tube('trapeze-bar',.30,.034,0,TRAPEZE_PIVOT[1]-TRAPEZE_LENGTH,0,trapezeMeshes)
  bar.rotation.z=Math.PI/2
  const lines=[-.13,.13].map(x=>tube('trapeze-line',TRAPEZE_LENGTH,.013,x,TRAPEZE_PIVOT[1]-TRAPEZE_LENGTH/2,0,trapezeMeshes))
  const updateBar=(at:V3)=>{
    bar.position.set(...at)
    for(const [i,line] of lines.entries()){
      line.position.set(i===0?-.13:.13,(TRAPEZE_PIVOT[1]+at[1])/2,at[2]/2)
      line.rotation.x=Math.atan2(-at[2],TRAPEZE_PIVOT[1]-at[1])
    }
  }
  tube('climbing-pole',POLE_HEIGHT,.07,0,POLE_HEIGHT/2,0,poleMeshes)
  const base=MeshBuilder.CreateCylinder('pole-base',{height:.05,diameter:.42,tessellation:24},scene)
  base.position.y=.025;base.material=equipmentMaterial;poleMeshes.push(base)
  const waterMat=new StandardMaterial('pool-water',scene)
  waterMat.diffuseColor=Color3.FromHexString('#318FB2');waterMat.alpha=.32;waterMat.backFaceCulling=false
  const water=MeshBuilder.CreateBox('pool-volume',{width:2.08,depth:1.78,height:POOL_SURFACE},scene)
  water.position.y=POOL_SURFACE/2;water.material=waterMat;poolMeshes.push(water)
  const poolBottomMat=new StandardMaterial('pool-bottom',scene)
  poolBottomMat.diffuseColor=Color3.FromHexString('#267A86')
  const bottom=MeshBuilder.CreateBox('pool-bottom',{width:2.15,depth:1.85,height:.025},scene)
  bottom.position.y=.018;bottom.material=poolBottomMat;poolMeshes.push(bottom)
  const dressing = catPlaygroundScenery(scene)
  const apparatusMeshes = {trapeze:trapezeMeshes,pole:poleMeshes,pool:poolMeshes}
  const apparatusParents = {
    trapeze:new TransformNode('playground trapeze origin',scene),
    pole:new TransformNode('playground pole origin',scene),
    pool:new TransformNode('playground pool origin',scene),
  }
  const apparatusIds = Object.keys(apparatusParents) as CatApparatus[]
  for(const id of apparatusIds) for (const mesh of apparatusMeshes[id]) mesh.parent=apparatusParents[id]
  let catScenery = false, catLoft=false
  const showCat = (on:boolean,loft=false) => {
    if(catLoft!==loft){
      catLoft=loft
      dressing.setLoft(loft)
      camera.target.y=loft?1.10:.32
    }
    if (catScenery===on) return
    catScenery=on
    dressing.setEnabled(on)
    wallMat.alpha=on ? .19 : .75
    updateBar([0,TRAPEZE_PIVOT[1]-TRAPEZE_LENGTH,0])
    for (const id of apparatusIds) {
      const parent=apparatusParents[id]
      parent.position.copyFromFloats(...(on ? CAT_APPARATUS[id].origin : [0,0,0] as V3))
      parent.scaling.setAll(on ? CAT_APPARATUS[id].scale : 1)
      const visible=on || mode===id
      for (const mesh of apparatusMeshes[id]) mesh.setEnabled(visible)
    }
  }
  const wallPlanes = stuntRoomWalls()
  const wallMat = new StandardMaterial('rebound-wall',scene)
  wallMat.diffuseColor = Color3.FromHexString('#56778C'); wallMat.alpha=.75
  const wallMeshes = wallPlanes.map(p=>{
    const m=MeshBuilder.CreateBox(p.id+'-wall',{width:p.normal[0]===0?3:.04,height:1,depth:p.normal[0]===0?.04:3},scene)
    m.position.set(p.center[0]-p.normal[0]*.02,p.center[1],p.center[2]-p.normal[2]*.02);m.material=wallMat;return m
  })
  const feed = stageWallFeed(scene,canvas,wallPlanes[0]!.center[2],wallMeshes)
  const noPieces:readonly Piece[]=[]
  // Top of the tallest obstacle-machine piece, so a tall machine is framed whole.
  let machineTop=0
  let mountedPieces:readonly Piece[]|undefined, mountedCat=false
  const mountFeed=(pieces:readonly Piece[],cat:boolean)=>{
    if(pieces===mountedPieces&&cat===mountedCat)return
    mountedPieces=pieces;mountedCat=cat
    const boards=pieces.filter(p=>isHighBoard(p.kind))
    const highest=boards.reduce<Piece|undefined>((top,p)=>!top || p.y+PIECES[p.kind].size[1] > top.y+PIECES[top.kind].size[1] ? p : top,undefined)
    machineTop=machinesIn(pieces).reduce((top,p)=>Math.max(top,p.y+machineOf(p).size[1]),0)
    fitCamera()
    if(!highest){feed.mountDisplay(machineTop>1.2?{equipmentTop:machineTop,ceiling:CAT_STAGE_CEILING,boardX:0,beside:true}:undefined);camera.target.y=stageHeight();return}
    const equipmentTop=pieces.reduce((top,p)=>Math.max(top,p.y+PIECES[p.kind].size[1]),cat
      ?Math.max(CAT_APPARATUS.trapeze.scale*(TRAPEZE_PIVOT[1]+.04),CAT_APPARATUS.pole.scale*POLE_HEIGHT)
      :0)
    feed.mountDisplay({equipmentTop,ceiling:CAT_STAGE_CEILING,boardX:highest.x})
    // Use the existing Cat loft composition for custom high-board layouts
    // too. The live-feed toggle never changes the spectator.
    camera.target.y=1.10
  }
  const feedButton = $<HTMLButtonElement>('stage-feed-toggle')
  let feedOn = !reduced()
  const refreshFeedButton = () => {
    feedButton.setAttribute('aria-pressed',String(feedOn))
    feedButton.textContent=feedOn?'Stage Cam: on':'Stage Cam: off'
  }
  feedButton.onclick=()=>{
    feedOn=!feedOn
    if(!feedOn)feed.update(undefined,0)
    refreshFeedButton()
  }
  refreshFeedButton()
  let authoredLevel = emptyLevel()
  const support = (x: number,z: number,y: number) => courseSurface(authoredLevel.pieces,x,z,y)
  const catEquipment = new CatPlaygroundEquipment()
  const highDive=new HighDive()
  const diveDemo=new URLSearchParams(location.search).get('rehearsal')==='high-dive'
  let absorbCatJump = false
  const controller = new PlumberController(createRoomModel({planes:wallPlanes}), support)
  const machines = new MachineStage(scene, mess, cues => { if (!document.hidden) stuntSound.play(cues) })
  let previousFloorHeight = 0, launched = false, lastDive:string|undefined
  let glideReady=false, absorbGlideJump=false
  let activeCannon: Piece | undefined, cannonTime = 0
  const resetFloor = () => {
    bowl.reset()
    machines.reset()
    mess.reset()
    controller.reset()
    catEquipment.reset(); highDive.reset(); midnight.reset(); absorbCatJump=false
    lastDive=undefined; delete canvas.dataset.diveOutcome
    launched = false
    activeCannon = undefined
    cannonTime = 0
    previousFloorHeight = 0
    glideReady=absorbGlideJump=false
    const [x,z] = authoredLevel.start ?? [0,0]
    controller.position = [x,0,z]
    if(diveDemo && !editingLayout && authoredLevel.theme==='cat-playground') {
      for(const piece of authoredLevel.pieces)if(highDive.rehearseMount(piece))break
    }
  }
  for (const coat of ['mud','slime','soap','water'] as const) $('mess-'+coat).onclick = () => mess.add(coat,coat==='water' ? .6 : .35)
  $('mess-dry').onclick = () => mess.dry(.5)
  $('mess-reset').onclick = () => mess.reset()
  const wearMess = (at: V3 | undefined, dt: number, rig: boolean) => {
    mess.step(dt)
    if (rig) debbie?.wear(mess.state,dt,reduced())
    else standInMess.draw(mess.state,dt,reduced())
    spray.draw(mess,at,dt,reduced())
    const words = mess.words.join(', ') || 'clean'
    if (canvas.dataset.mess !== words) { canvas.dataset.mess = words; $('mess-status').textContent = 'Debbie is '+words.replace('enormous hair','sporting enormous hair')+'.' }
  }
  const trapeze = new TrapezePractice(), pole = new PolePractice(), pool = new PoolPractice()
  const rope = new RopePracticeController()
  const selected = $<HTMLSelectElement>('clip'), facing = $<HTMLSelectElement>('facing')
  for (const id of GALLERY) selected.add(new Option(labels(id), id))
  const clockwork = clockworkRehearsal(scene,canvas)
  const stuntSound = new StuntSound(), soundInputs = new AbortController()
  const midnight=midnightLadder(scene,canvas,$<HTMLInputElement>('midnight-files'),$('midnight-status'),stuntSound)
  const mute = $<HTMLButtonElement>('stunt-mute'), volume = $<HTMLInputElement>('stunt-volume')
  const mix = () => {
    stuntSound.mix(preferences.volume / 100, preferences.muted)
    clockwork.setPreferences(studioLevel(preferences),reduced())
  }
  const unlockAudio = (e:Event) => { if (e.isTrusted) stuntSound.unlock() }
  const gesture = { capture:true, signal:soundInputs.signal }
  window.addEventListener('keydown', unlockAudio, gesture)
  window.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') unlockAudio(e) },gesture)
  window.addEventListener('pointerup', unlockAudio, gesture)
  let mode: 'free' | 'portal' | 'rope' | 'trapeze' | 'pole' | 'pool' | 'clip' | 'gallery' = 'free', time = 0, paused = false
  const keys = new Set<string>(), held = new Set<string>()
  let queuedStunt: GroundStunt | undefined
  let queuedTurn: -1 | 1 | undefined
  let queuedGlide: GlideMode | undefined
  let queuedUse = false
  const glideKeys = {squirrel:'KeyG',umbrella:'KeyH',parachute:'KeyJ'} as const
  const gliders = buildStudioGliders(scene)
  for (const gear of GLIDE_MODES) $('glide-'+gear).onclick = () => {
    if (mode==='free' && !editingLayout) queuedGlide=gear
    canvas.focus({preventScroll:true})
  }
  $('glide-drop').onclick = () => {
    if (editingLayout) return
    resetFloor()
    const [x,,z]=controller.position
    controller.position=[x,Math.max(.9,support(x,z,1.1).height+.4),z]
    updateMode('free')
    glideReady=true
    canvas.focus({preventScroll:true})
  }
  const clearInput = () => { keys.clear(); held.clear(); queuedStunt = undefined; queuedTurn = undefined; queuedGlide = undefined; queuedUse = false }
  const bowl = bowlRehearsal(engine, canvas, {
    clearInput: () => { clearInput(); stuntSound.silence() },
    quietStage: () => { clockwork.update(false, 0); feed.update(undefined, 0) },
    soundLevel: () => studioLevel(preferences),
    reduced,
  })
  let editingLayout = false
  const playing = () => mode !== 'clip' && mode !== 'gallery'
  // Fit the full wall-practice area, including the near corners, without
  // following the heroine or requiring the seated spectator to move.
  const stageHeight = () => catLoft ? 1.10 : machineTop > 1.2 ? .86 : .32
  const fitRadius = () => {
    const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight)
    return (mode === 'free' || mode === 'portal') ? Math.min(9, 5.3 * Math.max(1, 1.1 / Math.max(.4, aspect))) : playing() ? 3.65 : 1.65
  }
  const fitCamera = () => { camera.radius = fitRadius() }
  const portalController = new PlumberController(createRoomModel({planes:wallPlanes}),
    (x,z,maxHeight) => ({height:portalPlatformTop(portals.route.anchor,x,z,maxHeight),contact:'solid'}))
  const portals = buildStudioPortals(scene, () => { updateMode('portal'); portals.action.focus({preventScroll:true}) }, clearInput)
  portals.action.onclick = () => {
    // This private rehearsal has a clear, fixed-size stage, separate from the editor's layout.
    if (portals.route.start(portalController.position, ([x,y,z]) =>
      Math.hypot(x,z)<1.20 && Math.abs(portalPlatformTop(portals.route.anchor,x,z,y+.002)-y)<.002)) {
      clearInput(); canvas.focus({preventScroll:true})
    }
  }
  const updateMode = (next: typeof mode) => {
    clockwork.update(false,0)
    mode = next; time = 0; paused = false; clearInput(); stuntSound.silence()
    if (mode !== 'free') { bowl.reset(); glideReady=absorbGlideJump=false; catEquipment.reset(); highDive.reset(); midnight.reset(); showCat(false) }
    fitCamera()
    camera.alpha = mode === 'pole' ? -.65 : -Math.PI / 2
    camera.target.set(0, playing() ? (mode==='free'?stageHeight():.32) : .65, 0)
    wallMeshes.forEach((mesh,i) => mesh.setEnabled(mode === 'free' ||
      (mode === 'portal' && (i!==0 || portals.route.anchor.kind==='floor'))))
    const trapRehearsal = mode==='portal' && portals.route.anchor.kind==='floor'
    floor.setEnabled(!trapRehearsal)
    for (const mesh of floorMarks) mesh.setEnabled(mode!=='portal')
    portals.setActive(mode==='portal')
    if (mode==='portal') portals.refresh(portalController.position,0)
    for (const id of ['portal-wall','portal-floor']) $<HTMLButtonElement>(id).disabled = editingLayout
    $('glide-practice').hidden = editingLayout || mode!=='free'
    gliders.update()
    delete canvas.dataset.glide
    for (const mesh of ropeMeshes) mesh.setEnabled(mode === 'rope')
    for(const [id,meshes] of [['trapeze',trapezeMeshes],['pole',poleMeshes],['pool',poolMeshes]] as const){
      for(const mesh of meshes)mesh.setEnabled(mode===id)
      $(id).setAttribute('aria-pressed',String(mode===id))
    }
    $('rope').setAttribute('aria-pressed', String(mode === 'rope'))
    const disabled = mode === 'rope' ? ['up','down','slide','crouch']
      : mode === 'trapeze' ? ['left','right','slide','crouch']
      : mode === 'pole' ? ['left','right','crouch']
      : mode === 'pool' ? ['slide','crouch'] : []
    for (const button of document.querySelectorAll<HTMLButtonElement>('[data-move]'))
      button.disabled = disabled.includes(button.dataset.move!) || (mode !== 'free' && (button.dataset.move === 'wallRun' || button.dataset.move?.startsWith('airTurn') || STUNTS.some(s=>s===button.dataset.move)))
    document.querySelector<HTMLButtonElement>('[data-move="jump"]')!.textContent =
      mode === 'rope' ? 'Flip to other rope' : mode === 'trapeze' || mode === 'pole' ? 'Grab / release' : mode === 'pool' ? 'Dive / surface' : 'Jump / double jump'
    $('controls-hint').textContent = mode === 'rope' ? 'Left/right or stick to balance along the rope. Jump to flip to the opposite rope.' : mode === 'trapeze' ? 'Jump to grab the bar, up/down to pump the swing, jump again to release.' : mode === 'pole' ? 'Jump to grab the pole, up to climb, down or slide to descend, jump again to dismount.' : mode === 'pool' ? 'Move to swim. Jump toggles diving below the surface and returning to it.' : 'WASD/arrows · Space jump · Shift slide · C crouch. Gamepad: stick, A, B, X. Jump into a wall to rebound, then jump again to flip. Chain three running jumps after landing; crouch + jump for backflip. Z/X/V/B: roll, cartwheel, front/back handspring. Gamepad: D-pad up/right/left/down. Hold R (Y on gamepad) with along-wall movement, and jump into the wall to run. In the air: Q/E or LB/RB to turn.'
    $('free').setAttribute('aria-pressed', String(mode === 'free'))
    $('pause').setAttribute('aria-pressed', 'false')
    $<HTMLButtonElement>('pause').disabled = playing()
    $('pause').textContent = 'Pause preview'
    $('mode').textContent = mode === 'free' ? 'Free play' : mode === 'portal' ? 'Entrances rehearsal' : mode === 'rope' ? 'Rope practice' : mode === 'trapeze' ? 'Trapeze practice' : mode === 'pole' ? 'Pole practice' : mode === 'pool' ? 'Pool practice' : mode === 'gallery' ? 'Transition gallery' : 'Clip preview'
  }
  $('free').onclick = () => { resetFloor(); updateMode('free'); canvas.focus({ preventScroll: true }) }
  $('rope').onclick = () => { rope.reset(); updateMode('rope'); canvas.focus({ preventScroll: true }) }
  $('trapeze').onclick = () => { trapeze.reset(); updateMode('trapeze'); canvas.focus({preventScroll:true}) }
  $('pole').onclick = () => { pole.reset(); updateMode('pole'); canvas.focus({preventScroll:true}) }
  $('pool').onclick = () => { pool.reset(); updateMode('pool'); canvas.focus({preventScroll:true}) }
  $('play').onclick = () => updateMode('clip')
  $('gallery').onclick = () => updateMode('gallery')
  selected.onchange = () => updateMode('clip')
  $('pause').onclick = () => {
    paused = !paused
    $('pause').textContent = paused ? 'Resume preview' : 'Pause preview'
    $('pause').setAttribute('aria-pressed', String(paused))
  }
  $('reset').onclick = () => { resetFloor(); rope.reset(); trapeze.reset(); pole.reset(); pool.reset(); updateMode(playing() ? mode : 'free'); canvas.focus({ preventScroll: true }) }
  const movementKeys = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','ShiftLeft','ShiftRight','KeyC','KeyR','KeyF','KeyQ','KeyE',...Object.values(glideKeys),...Object.values(stuntControls).map(([key])=>key)])
  window.addEventListener('keydown', e => {
    if (editingLayout || !playing() || !movementKeys.has(e.code) || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || (e.target instanceof HTMLButtonElement && e.code === 'Space')) return
    e.preventDefault(); keys.add(e.code)
    // A quick tap can start and end between two frames on a slow device.
    if (e.code==='KeyF' && !e.repeat) queuedUse=true
    if (mode==='free' && !e.repeat) queuedGlide=GLIDE_MODES.find(gear=>glideKeys[gear]===e.code) ?? queuedGlide
  })
  window.addEventListener('keyup', e => keys.delete(e.code))
  window.addEventListener('blur', clearInput)
  document.addEventListener('visibilitychange', () => { clearInput(); if (document.hidden) stuntSound.silence() })
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-move]')) {
    const action = button.dataset.move!
    const stunt = STUNTS.find(name=>name===action)
    const turn = action === 'airTurnLeft' ? -1 : action === 'airTurnRight' ? 1 : undefined
    button.addEventListener('pointerdown', e => {
      if (editingLayout) return
      e.preventDefault()
      if (!playing()) { resetFloor(); updateMode('free') }
      button.setPointerCapture(e.pointerId); held.add(action)
      queuedStunt = stunt ?? queuedStunt
      queuedTurn = turn ?? queuedTurn
    })
    const release = () => held.delete(action)
    button.addEventListener('pointerup', release)
    button.addEventListener('pointercancel', release)
    button.addEventListener('lostpointercapture', release)
    button.addEventListener('keydown', e => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault(); if (!playing()) { resetFloor(); updateMode('free') }
        held.add(action)
        if (!e.repeat) { queuedStunt = stunt ?? queuedStunt; queuedTurn = turn ?? queuedTurn }
      }
    })
    button.addEventListener('keyup', e => { if (e.code === 'Space' || e.code === 'Enter') release() })
    button.addEventListener('blur', release)
  }
  const pressed = (action: string, ...codes: string[]) => held.has(action) || codes.some(code => keys.has(code))
  const report = (motion: Motion) => {
    const text = labels(motion)
    if ($('motion').textContent !== text) $('motion').textContent = text
  }
  let debbie: DebbieAvatar | undefined
  let avatarEpoch = 0
  let assetRequest: AbortController | undefined
  const avatarFile = $<HTMLInputElement>('debbie-file')
  const useBundled = $<HTMLButtonElement>('debbie-bundled')
  const removeAvatar = $<HTMLButtonElement>('debbie-remove')
  const avatarStatus = $('debbie-status')
  const standIn = (resetPicker = true) => {
    ++avatarEpoch
    assetRequest?.abort()
    assetRequest = undefined
    debbie?.dispose()
    debbie = undefined
    body.root.setEnabled(true)
    canvas.dataset.avatar = 'stand-in'
    delete canvas.dataset.avatarClip
    if (resetPicker) avatarFile.value = ''
    removeAvatar.disabled = true
    useBundled.disabled = false
    avatarStatus.textContent = 'The stand-in is active.'
  }
  removeAvatar.onclick = () => standIn()
  const loadAvatar = async (file?: File) => {
    standIn(!file)
    const epoch = avatarEpoch
    const request = assetRequest = new AbortController()
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(15_000)])
    avatarStatus.textContent = file ? 'Loading Debbie on this device…' : 'Loading Debbie from this build…'
    removeAvatar.disabled = false
    useBundled.disabled = true
    try {
      const next = await DebbieAvatar.load(file, scene, () => epoch === avatarEpoch && !scene.isDisposed && !request.signal.aborted, signal)
      if (!next) return
      debbie = next
      avatarStatus.textContent = 'Debbie is ready. Practice stations use poses on her rig; the transition gallery uses the stand-in.'
      if (file) {
        resetFloor()
        updateMode('free')
        canvas.focus({ preventScroll: true })
      }
    } catch (error) {
      if (epoch !== avatarEpoch) return
      standIn()
      avatarStatus.textContent = error instanceof Error && error.message.startsWith('Use ')
        ? error.message : 'Debbie is unavailable in this build. Use the stand-in or choose the rig file.'
    } finally {
      if (assetRequest === request) assetRequest = undefined
    }
  }
  useBundled.onclick = () => { void loadAvatar() }
  avatarFile.onchange = () => {
    const file = avatarFile.files?.[0]
    if (file) void loadAvatar(file)
  }
  updateMode('free')
  void loadAvatar()
  const apparatusAction = $<HTMLButtonElement>('cat-apparatus-action')
  const apparatusStatus = $('cat-apparatus-status')
  const apparatusControls = $('cat-apparatus-controls')
  const returnToCatFloor = (next:{position:V3;yaw:number}) => {
    controller.reset()
    controller.position=[Math.max(-1.35,Math.min(1.35,next.position[0])),next.position[1],
      Math.max(-1.35,Math.min(1.35,next.position[2]))]
    controller.yaw=next.yaw
    previousFloorHeight=next.position[1]
    absorbCatJump=true
  }
  const activateCat = () => {
    if (mode !== 'free' || !catScenery || editingLayout || controller.cannonPhase || highDive.phase) return
    if (catEquipment.active) {
      catEquipment.leave()
    } else { catEquipment.enter(controller.position) }
  }
  apparatusAction.onclick = () => { activateCat(); canvas.focus({preventScroll:true}) }
  const refreshCat = () => {
    apparatusControls.hidden=!catScenery || editingLayout
    if (apparatusControls.hidden) return
    const active=catEquipment.active, near=!active && !controller.cannonPhase ? nearCatApparatus(controller.position) : undefined
    const label=catEquipment.readyToLeave ? 'Climb out' : near ? 'Use '+CAT_APPARATUS_LABELS[near] : 'Use equipment'
    if (apparatusAction.textContent!==label) apparatusAction.textContent=label
    const message = active==='pool' ? 'Move to swim. Jump dives or surfaces; F climbs out.'
      : active==='pole' ? 'Up climbs, down slides. Jump to dismount.'
      : active==='trapeze' ? 'Up/down pumps the swing. Jump to let go.'
      : near ? CAT_APPARATUS_LABELS[near]+' is ready.' : 'Walk to a gold ring to use equipment.'
    if (apparatusStatus.textContent!==message) apparatusStatus.textContent=message
    apparatusAction.disabled=!!active ? !catEquipment.readyToLeave : !near
    if (active) canvas.dataset.apparatus=active
    else delete canvas.dataset.apparatus
  }
  const cannonControls = $('cannon-controls'), cannonStatus = $('cannon-status')
  const cannonEnter = $<HTMLButtonElement>('cannon-enter'), cannonAim = $<HTMLInputElement>('cannon-aim')
  const cannonLaunch = $<HTMLButtonElement>('cannon-launch'), cannonExit = $<HTMLButtonElement>('cannon-exit')
  const nearbyCannon = () => authoredLevel.pieces.filter(p=>p.kind==='cannon')
    .map(p=>({p,distance:Math.hypot(controller.position[0]-p.x,controller.position[2]-p.z)}))
    .filter(({p,distance})=>distance<=.38 && Math.abs(controller.position[1]-(p.y+.14))<=.4)
    .sort((a,b)=>a.distance-b.distance)[0]?.p
  const refreshCannon = () => {
    cannonControls.hidden = mode !== 'free' || editingLayout || !authoredLevel.pieces.some(p=>p.kind==='cannon')
    if (cannonControls.hidden) return
    const phase = controller.cannonPhase
    const near = !!nearbyCannon()
    cannonEnter.disabled = !!phase || !near || paused || !!catEquipment.active || !!highDive.phase
    cannonAim.disabled = cannonLaunch.disabled = phase !== 'ready' || paused
    cannonExit.disabled = !phase && !launched
    const message = phase === 'ready' ? 'Debbie is in. Aim, then launch.' : phase === 'flight'
      ? 'Debbie is airborne!' : launched ? 'Back to floor controls. Reset to rehearse again.'
      : near ? 'Debbie is beside the cannon. Enter when ready.' : 'Walk Debbie up to the cannon.'
    if(cannonStatus.textContent!==message) cannonStatus.textContent=message
  }
  cannonEnter.onclick = () => {
    const p=nearbyCannon()
    if(p && controller.enterCannon([p.x,p.y+.14,p.z],p.turn*Math.PI/2)) {
      clearInput()
      activeCannon=p
      cannonTime=0
      cannonAim.value='0'
      cannonAim.setAttribute('aria-valuetext','Straight ahead')
      refreshCannon()
      cannonAim.focus({preventScroll:true})
    }
  }
  cannonAim.oninput=()=>{
    const offset=cannonAim.valueAsNumber
    controller.aimCannon(offset)
    cannonAim.setAttribute('aria-valuetext',offset===0 ? 'Straight ahead' : Math.abs(offset)+' degrees '+(offset<0?'left':'right'))
  }
  cannonLaunch.onclick=()=>{
    if(controller.launchCannon()) {
      launched=true
      clearInput()
      if(!document.hidden)stuntSound.play(['jump'])
      refreshCannon()
      canvas.focus({preventScroll:true})
    }
  }
  cannonExit.onclick=()=>{
    clearInput();resetFloor();refreshCannon()
    if(!cannonEnter.disabled)cannonEnter.focus({preventScroll:true})
    else canvas.focus({preventScroll:true})
  }
  const designer = buildStuntEditor(scene, floor, level => { authoredLevel = level; machines.mount(level.pieces); resetFloor() }, next => {
    editingLayout = next
    clearInput()
    resetFloor()
    updateMode('free')
    if (next) $('mode').textContent = 'Edit layout'
    else canvas.focus({ preventScroll:true })
  })
  // Obstacle machines: one button to get in and out of the clear ball, and a
  // camera for the flat screen that rides along. A headset view is never moved.
  const machineControls=$('machine-controls'), machineStatus=$('machine-status'), machineScore=$('machine-score')
  const machineClimb=$<HTMLButtonElement>('machine-climb'), machineFollow=$<HTMLButtonElement>('machine-follow')
  let follow=!reduced(), following=0
  const showFollow=()=>{machineFollow.setAttribute('aria-pressed',String(follow));machineFollow.textContent=follow?'Ride-along camera: on':'Ride-along camera: off'}
  machineFollow.onclick=()=>{follow=!follow;showFollow();canvas.focus({preventScroll:true})}
  showFollow()
  const climbMachine=()=>mode==='free' && !editingLayout && !!machines.offer(controller) && machines.climb(controller)
  machineClimb.onclick=()=>{climbMachine();canvas.focus({preventScroll:true})}
  const inWash=([x,y,z]:V3)=>y<.5 && authoredLevel.pieces.some(p=>(p.kind==='brush'||p.kind==='soaper'||p.kind==='rinse'||p.kind==='dryer') && Math.hypot(p.x-x,p.z-z)<.3)
  /** The same news for a headset, where the buttons are in her hands. */
  const machineHint=()=>{
    const {run}=machines, offer=machines.offer(controller), body=run.body
    return body && inWash(body.p)?'Scrub, suds, rinse, blow dry'
      : run.finished && !body?'Ta-da!    •   X: go again'
      : offer==='in'?'Left trigger: climb into the clear ball'
      : offer==='out'?'Left trigger: climb out    •   Right stick: keep rolling'
      : body?.held?'Hold on!'
      : body && body.p[1]>.5 && !body.inside && run.parts.some(p=>p.kind==='flipper')
        ? run.cleared?'Target lit! Let her drop through':'Left and right triggers: flippers'
      : body?'Right stick: steer, and pick a side at the fork'
      : run.idle.length?'Right stick: walk her into the clear ball':'Right stick: walk into a machine'
  }
  const refreshMachines=()=>{
    machineControls.hidden=mode!=='free' || editingLayout || !machines.active
    if(machineControls.hidden)return
    const offer=machines.offer(controller), body=machines.run.body
    machineClimb.disabled=!offer
    const label=offer==='out'?'Climb out of the ball':'Climb in the ball'
    if(machineClimb.textContent!==label)machineClimb.textContent=label
    const {score}=machines.tally.snapshot(), flippers=machines.run.parts.some(p=>p.kind==='flipper')
    machineScore.hidden=!score
    const points='Score '+score.toLocaleString()
    if(score && machineScore.textContent!==points)machineScore.textContent=points
    const message=body && inWash(body.p)?'Scrub, suds, rinse, blow dry. Keep rolling.'
      : machines.run.finished && !body?'Ta-da! Retry the course, or climb back in the ball for another go.'
      : offer==='in'?'The clear ball is right here. Climb in.'
      : offer==='out'?'The ball has nearly stopped. Climb out, or keep rolling.'
      : body?.held?'Hold on.'
      : body && flippers && body.p[1]>.5 && !body.inside?machines.run.cleared?'Target lit! Let her drop through.':'Flip: Space for both, Q left, E right.'
      : body?'Steer with your movement controls. At a fork, hold left or right.'
      : machines.run.idle.length?'Walk to the clear ball, or straight into a machine.':'Walk into a machine to start it.'
    if(machineStatus.textContent!==message)machineStatus.textContent=message
  }
  const lastRide:V3=[0,0,0]
  let dip=0
  const rideAlong=(dt:number)=>{
    const watching=mode==='free' && follow && !xr.active && !editingLayout, body=watching ? machines.run.body : undefined
    // After the last pop, stay on her until she walks off. She has earned the close-up.
    const [x,,z]=controller.position, bow=watching && !body && machines.run.finished && Math.hypot(x-lastRide[0],z-lastRide[2])<.3
    if(!body && !bow && following===0 && dip===0)return
    if(body)for(const i of [0,1,2] as const)lastRide[i]=body.p[i]
    following=Math.max(0,Math.min(1,following+(body||bow?1.6:-1.6)*dt))
    // Look in under the awning rather than down on it. Only the difference is applied, so dragging the view still works.
    const close=bow || !!body && inWash(body.p), sink=dip+Math.max(-dt*.5,Math.min(dt*.5,(close?.26:0)-dip))
    camera.beta+=sink-dip; dip=sink
    // On a pinball table the whole table matters, not just her.
    const wide=!!body && body.p[1]>.5 && !body.inside && !body.held && machines.run.parts.some(p=>p.kind==='deck')
    const t=following*following*(3-2*following)*(wide?.55:1), near=following===0?1:Math.min(1,dt*6), rest=stageHeight(), far=fitRadius()
    camera.target.x+=(lastRide[0]*t-camera.target.x)*near
    camera.target.y+=(rest+(lastRide[1]+.1-rest)*t-camera.target.y)*near
    camera.target.z+=(lastRide[2]*t-camera.target.z)*near
    camera.radius+=(far+(Math.min(far,close?1.75:2.5)-far)*t-camera.radius)*near
  }
  const diveControls=$('high-dive-controls'), diveStatus=$('high-dive-status')
  const diveClimb=$<HTMLButtonElement>('high-dive-climb')
  const diveSmall=$<HTMLButtonElement>('high-dive-small'), diveLarge=$<HTMLButtonElement>('high-dive-large')
  const diveClean=$<HTMLButtonElement>('high-dive-clean'), diveFlop=$<HTMLButtonElement>('high-dive-flop')
  const diveTuck=$<HTMLButtonElement>('high-dive-tuck'), divePike=$<HTMLButtonElement>('high-dive-pike')
  const diveBoardFlip=$<HTMLButtonElement>('high-dive-board-flip'), diveRotation=$<HTMLSelectElement>('high-dive-rotation')
  const selectedDiveRotation=():DiveRotation=>{
    const value=diveRotation.value
    return value==='forward'||value==='backward'?value:'none'
  }
  const resetDiveDisplay=()=>{lastDive=undefined;delete canvas.dataset.diveOutcome}
  const climbDive=()=>{
    if(diveControls.hidden||diveClimb.disabled)return false
    const board=nearHighBoard(authoredLevel.pieces,controller.position)
    if(!board||!highDive.enter(board,controller.position))return false
    resetDiveDisplay()
    bowl.reset()
    clearInput()
    return true
  }
  diveClimb.onclick=climbDive
  diveSmall.onclick=()=>highDive.bounce(false)
  diveLarge.onclick=()=>highDive.bounce(true)
  diveClean.onclick=()=>highDive.launch('straight',selectedDiveRotation())
  diveTuck.onclick=()=>highDive.launch('tuck',selectedDiveRotation())
  divePike.onclick=()=>highDive.launch('pike',selectedDiveRotation())
  diveBoardFlip.onclick=()=>highDive.bounce(true,selectedDiveRotation()==='backward'?'backward':'forward')
  diveFlop.onclick=()=>highDive.launch('flop')
  const splashMaterial=new StandardMaterial('diving-splash-light',scene)
  splashMaterial.diffuseColor=Color3.FromHexString('#a8eaff')
  splashMaterial.emissiveColor=Color3.FromHexString('#478ca7')
  const splash=MeshBuilder.CreateTorus('diving-splash',{diameter:1,thickness:.09,tessellation:24},scene)
  splash.material=splashMaterial
  splash.isPickable=false
  splash.setEnabled(false)
  const refreshDive=()=>{
    const present=mode==='free' && catScenery && !editingLayout && authoredLevel.pieces.some(p=>isHighBoard(p.kind))
    diveControls.hidden=!present
    if (!present){resetDiveDisplay();delete canvas.dataset.divePhase;return}
    const phase=highDive.phase
    if(phase)canvas.dataset.divePhase=phase
    else delete canvas.dataset.divePhase
    const near=!phase && !catEquipment.active && !controller.cannonPhase && !!nearHighBoard(authoredLevel.pieces,controller.position)
    diveClimb.disabled=paused || !near
    for(const b of [diveSmall,diveLarge,diveClean,diveTuck,divePike,diveFlop,diveBoardFlip,diveRotation]) b.disabled=paused || phase!=='board'
    const label=phase==='board'?'On the board. Choose a dive shape and optional flip, or rehearse a flip back onto the board.'
      : phase==='climb' || phase==='mount' ? 'Climbing onto the board.'
      : phase==='bounce' ? 'Bouncing back onto the board.'
      : phase==='flight' ? 'Debbie is airborne.'
      : near ? 'At the ladder. Climb up to rehearse.' : 'Walk to the ladder beside the splash pool.'
    const message=lastDive??label
    if(diveStatus.textContent!==message)diveStatus.textContent=message
  }
  let catActionHeld=false, xrAim=0, wasAiming=false
  const xr=studioXR(scene,canvas,$<HTMLButtonElement>('studio-xr'),$('studio-xr-status'),active=>{
    clearInput()
    if(active && !playing())updateMode('free')
  },()=>!designer.editing() && $('bowl-playback').hidden === true)
  const motionSetting=$<HTMLSelectElement>('studio-motion'), textSetting=$<HTMLInputElement>('studio-text')
  const contrastSetting=$<HTMLInputElement>('studio-contrast'), prefsStatus=$('studio-preferences-status')
  let lastReduced = reduced()
  const wallColor=$<HTMLInputElement>('studio-wall-color')
  const swatches=STUDIO_WALL_SWATCHES.map(([name,hex])=>{
    const button=document.createElement('button'), chip=document.createElement('span')
    button.type='button'
    chip.className='studio-wall-swatch'
    chip.style.backgroundColor=hex
    chip.setAttribute('aria-hidden','true')
    button.append(chip,name)
    button.onclick=()=>updatePreferences({wallColor:hex})
    $('studio-wall-swatches').append(button)
    return {button,hex}
  })
  const applyPreferences=()=>{
    dressing.setWallColor(preferences.wallColor)
    wallColor.value=preferences.wallColor.toLowerCase()
    $('studio-wall-value').textContent=preferences.wallColor
    for(const {button,hex} of swatches) button.setAttribute('aria-pressed',String(hex===preferences.wallColor))
    document.documentElement.dataset.studioText=preferences.largerText?'large':'standard'
    document.documentElement.dataset.studioContrast=preferences.highContrast?'high':'standard'
    document.documentElement.dataset.studioMotion=reduced()?'reduced':'standard'
    volume.value=String(preferences.volume)
    mute.setAttribute('aria-pressed',String(preferences.muted))
    motionSetting.value=preferences.motion
    textSetting.checked=preferences.largerText
    contrastSetting.checked=preferences.highContrast
    mix()
    xr.appearance(preferences.largerText,preferences.highContrast)
    if (reduced() !== lastReduced) {
      lastReduced=reduced()
      feedOn=!lastReduced
      if(!feedOn) feed.update(undefined,0)
      refreshFeedButton()
      bowl.motionChanged()
    }
  }
  const updatePreferences=(patch:Partial<StudioPreferences>)=>{
    preferences=studioPreferencesFrom({...preferences,...patch})
    applyPreferences()
    prefsStatus.textContent=saveStudioPreferences(store,preferences)
      ? 'Settings saved in this browser.' : 'Settings apply only while this page is open.'
  }
  wallColor.addEventListener('input',()=>updatePreferences({wallColor:wallColor.value}))
  wallColor.addEventListener('change',()=>updatePreferences({wallColor:wallColor.value}))
  $('studio-wall-reset').onclick=()=>updatePreferences({wallColor:STUDIO_WALL_DEFAULT})
  volume.addEventListener('input',()=>updatePreferences({volume:volume.valueAsNumber}))
  mute.onclick=()=>{ updatePreferences({muted:!preferences.muted}); if (!preferences.muted) stuntSound.unlock() }
  motionSetting.onchange=()=>updatePreferences({motion:motionSetting.value as StudioPreferences['motion']})
  textSetting.onchange=()=>updatePreferences({largerText:textSetting.checked})
  contrastSetting.onchange=()=>updatePreferences({highContrast:contrastSetting.checked})
  $('studio-preferences-reset').onclick=()=>updatePreferences(STUDIO_DEFAULTS)
  reducedQuery.addEventListener('change',applyPreferences,{signal:soundInputs.signal})
  applyPreferences()
  engine.runRenderLoop(() => {
    if (bowl.render(engine.getDeltaTime() / 1000)) return
    clockwork.update(mode==='free' && !document.hidden,engine.getDeltaTime()/1000)
    const cat=mode==='free' && designer.isCatPlayground()
    const visiblePieces=mode==='free'?authoredLevel.pieces:noPieces
    showCat(cat,cat && visiblePieces.some(p=>isHighBoard(p.kind)))
    mountFeed(visiblePieces,cat)
    refreshCat()
    refreshDive()
    refreshMachines()
    splash.setEnabled(false)
    if (designer.editing()) {
      gliders.update()
      feed.update(undefined,0)
      if (canvas.dataset.avatar === 'debbie') debbie?.hide()
      body.root.setEnabled(false)
      canvas.dataset.avatar = 'layout'
      delete canvas.dataset.avatarClip
      designer.show(true)
      designer.aimCannon()
      scene.render()
      return
    }
    designer.show(mode === 'free')
    refreshCannon()
    const dt = Math.min(.05, engine.getDeltaTime() / 1000)
    if (playing()) {
      const immersiveInput = xr.read()
      const pad = immersiveInput ? undefined : navigator.getGamepads?.().find(p => p?.connected)
      if (immersiveInput?.exit) xr.ending()
      if (immersiveInput?.reset) $('reset').click()
      // Use the same guarded interactions as the flat buttons. Equipment
      // takes precedence only when a device is actually within reach.
      if (immersiveInput?.use) {
        if (!cannonControls.hidden && !cannonLaunch.disabled) cannonLaunch.click()
        else if (!cannonControls.hidden && !cannonEnter.disabled) cannonEnter.click()
        else if (!climbMachine() && !climbDive()) activateCat()
      }
      const atBoard = highDive.phase==='board' && !diveControls.hidden
      if (atBoard && immersiveInput?.jumpEdge) diveClean.click()
      const aiming=!!immersiveInput && controller.cannonPhase==='ready'
      if (aiming && !wasAiming) xrAim=cannonAim.valueAsNumber
      if(aiming && immersiveInput) {
        xrAim=Math.max(-18,Math.min(18,xrAim+immersiveInput.x*24*dt))
        controller.aimCannon(xrAim)
        cannonAim.valueAsNumber=xrAim
      }
      wasAiming=aiming
      const dead = (v = 0) => Math.abs(v) > .15 ? v : 0
      const x = Number(pressed('right','KeyD','ArrowRight')) - Number(pressed('left','KeyA','ArrowLeft')) + (immersiveInput?.x ?? dead(pad?.axes[0]))
      const z = Number(pressed('up','KeyW','ArrowUp')) - Number(pressed('down','KeyS','ArrowDown')) + (immersiveInput?.z ?? -dead(pad?.axes[1]))
      const stunt = mode === 'free' ? queuedStunt ?? STUNTS.find(name => {
        const [key, button] = stuntControls[name]
        return pressed(name,key) || !!pad?.buttons[button]?.pressed
      }) : undefined
      queuedStunt = undefined
      const wallRun = mode === 'free' && (pressed('wallRun','KeyR') || !!pad?.buttons[3]?.pressed)
      const leftTurn = pressed('airTurnLeft','KeyQ') || !!pad?.buttons[4]?.pressed
      const rightTurn = pressed('airTurnRight','KeyE') || !!pad?.buttons[5]?.pressed
      const airTurn = mode === 'free' && (!controller.cannonPhase || cannonTime >= CANNON_REVEAL_SECONDS)
        ? queuedTurn ?? (leftTurn === rightTurn ? undefined : leftTurn ? -1 as const : 1 as const) : undefined
      queuedTurn = undefined
      const glide=mode==='free' ? queuedGlide : undefined
      queuedGlide=undefined
      const input = { x, z, stunt, wallRun, airTurn, glide, jump: pressed('jump','Space') || !!pad?.buttons[0]?.pressed || (!atBoard && !!immersiveInput?.jump), slide: pressed('slide','ShiftLeft','ShiftRight') || !!pad?.buttons[1]?.pressed || !!immersiveInput?.slide, crouch: pressed('crouch','KeyC') || !!pad?.buttons[2]?.pressed || !!immersiveInput?.crouch }
      const catPressed = queuedUse || keys.has('KeyF') || !!pad?.buttons[10]?.pressed
      if (catPressed && !catActionHeld && !climbMachine() && !climbDive()) activateCat()
      catActionHeld=catPressed
      queuedUse=false
      const beforeMount=highDive.phase==='mount'
      const diveFrame=catScenery ? highDive.step(dt) : undefined
      const catReactionAllowed=catScenery && feedOn && !reduced() && !document.hidden && highDive.phase==='board'
      if(beforeMount && catReactionAllowed)midnight.start(highDive.piece)
      const midnightShot=midnight.step(dt,catReactionAllowed)

      designer.flexHighBoard(highDive.piece?.id,highDive.flex)
      if(diveFrame?.water){
        const {position,outcome,elapsed}=diveFrame.water
        lastDive=outcome==='clean'?'Clean dive. Move to swim or climb out.':'Belly flop! Swim it off or climb out.'
        canvas.dataset.diveOutcome=outcome
        splash.setEnabled(true)
        splash.position.set(position[0],position[1]+.01,position[2])
        const extent=outcome==='clean'?.16:.31
        splash.scaling.setAll(extent*(reduced()?1:1+elapsed*3))
        splashMaterial.alpha=Math.max(.17,.88-elapsed)
      }
      if(diveFrame?.entry){
        mess.add('water',1)
        catEquipment.enterPoolFromDive(diveFrame.entry.position,diveFrame.entry.yaw)
        bowl.recordDive(diveFrame.entry.outcome)
        clearInput()
      }
      const catFrame = catScenery && !diveFrame ? catEquipment.step(input,dt) : undefined
      if (catFrame?.exit) returnToCatFloor(catFrame.exit)
      if (!input.jump) absorbCatJump=false
      if (!input.jump) absorbGlideJump=false
      if (glideReady && (input.glide || input.jump || catFrame || diveFrame)) {
        glideReady=false
        absorbGlideJump=input.jump
      }
      const ridden = mode === 'free' && !catFrame && !diveFrame && !controller.cannonPhase
        ? machines.step({x,z,use:!!input.jump,
          left:leftTurn || !!immersiveInput?.useHeld,right:rightTurn},dt,controller) : undefined
      if (machines.landed) { const [lx,ly,lz]=machines.landed; designer.landOnPad(lx,lz,ly); previousFloorHeight=ly }
      rideAlong(dt)
      if (mode === 'free') machines.draw(designer.looks(),dt,reduced())
      if (ridden) { canvas.dataset.machine = 'riding'; absorbCatJump = true } else delete canvas.dataset.machine
      const floorActor: Actor | undefined = mode === 'free' && !catFrame && !diveFrame && !ridden
        ? glideReady
          ? {position:[...controller.position],yaw:controller.yaw,motion:'idle',pose:sampleMotion('idle',0)}
          : controller.step(absorbCatJump || absorbGlideJump ? {...input,jump:false} : input,dt)
        : undefined
      if (floorActor?.cues?.length && !document.hidden) stuntSound.play(floorActor.cues)
      const portalFrame = mode==='portal' ? portals.route.step(dt) : undefined
      if (mode==='portal' && portalFrame?.finished && portals.route.phase==='stage') {
        portalController.reset()
        portalController.position = portalFrame.actor.position
        portalController.yaw = portalFrame.actor.yaw
        clearInput()
      }
      if (mode==='portal') portals.refresh(portalController.position,portalFrame?.opening ?? 0)
      const visible = mode!=='portal' || portals.route.phase!=='backstage'
      const actor: EquipmentActor = diveFrame?.actor ?? catFrame?.actor ?? (ridden && {...ridden,motion:'fall' as const}) ?? floorActor ?? (mode==='portal'
        ? portalFrame?.actor ?? portalController.step(visible ? input : {x:0,z:0,jump:false,slide:false},dt)
        : (mode === 'rope' ? rope : mode === 'trapeze' ? trapeze : mode === 'pole' ? pole : pool).step(input,dt))
      // Any pool water rinses her, a stroke at a time.
      if (mode==='pool' || (catFrame && catEquipment.active==='pool')) mess.add('water',dt*1.2)
      if (floorActor) {
        const [x,y,z] = actor.position
        const contact = support(x,z,y+.002)
        // Near the floor, a short frame can settle a descent without an
        // intermediate Land pose. Use the actual start of pad contact.
        if (previousFloorHeight > y + 1e-6 && contact.contact === 'crash' && Math.abs(contact.height-y) < 1e-6)
          designer.landOnPad(x,z,y)
        previousFloorHeight = y
      }
      gliders.update(floorActor,glideReady)
      designer.tick(dt)
      if (actor.glide) canvas.dataset.glide=actor.glide
      else delete canvas.dataset.glide
      const displayedHeight = actor.position[1].toFixed(3)
      if (canvas.dataset.actorHeight !== displayedHeight) canvas.dataset.actorHeight = displayedHeight
      if (catScenery) {
        canvas.dataset.actorX=actor.position[0].toFixed(3)
        canvas.dataset.actorZ=actor.position[2].toFixed(3)
      } else if (canvas.dataset.actorX !== undefined) {
        delete canvas.dataset.actorX; delete canvas.dataset.actorZ
      }
      const phase = mode === 'free' ? controller.cannonPhase : undefined
      const staged = activeCannon && phase ? cannonPresentation(activeCannon,actor.yaw,actor.position,phase === 'flight' ? cannonTime : undefined) : undefined
      if (phase === 'flight') cannonTime+=dt
      if (mode === 'free') designer.aimCannon(activeCannon?.id,activeCannon ? activeCannon.turn*Math.PI/2 + (aiming ? xrAim : cannonAim.valueAsNumber)*Math.PI/180 : undefined)
      const turn = floorActor?.airTurn
      const renderPose = staged && turn ? airTurnPose(staged.pose,turn) : staged?.pose ?? actor.pose
      const renderPosition = staged?.position ?? actor.position
      const waitsOnTallBoard=diveFrame && highDive.piece?.kind==='ceilingBoard' && highDive.phase==='board' && actor.motion==='idle'
      const clip = waitsOnTallBoard ? debbie?.draw('idle',actor.pose,actor.position,actor.yaw,dt)
        : catFrame || diveFrame || ridden || mode==='rope' || mode==='trapeze' || mode==='pole' || mode==='pool' ||
          (portalFrame && portals.route.anchor.kind==='floor' && visible)
          ? debbie?.drawApparatus(actor.motion,actor.pose,actor.position,actor.yaw,actor.grip)
        : visible && (mode==='free' || mode==='portal')
          ? debbie?.draw(actor.motion,renderPose,renderPosition,actor.yaw,dt,turn ? undefined : staged) : undefined
      const crop = !clip && staged?.crop ? Plane.FromPositionAndNormal(Vector3.FromArray(staged.crop.point),Vector3.FromArray(staged.crop.normal)) : null
      for (const material of body.materials) material.clipPlane=crop
      if (!clip) {
        if (canvas.dataset.avatar === 'debbie') debbie?.hide()
        applyPose(body, renderPose, renderPosition, actor.yaw)
        if(actor.grip)applyGrip(body,actor.grip)
      }
      wearMess(visible ? renderPosition : undefined,dt,!!clip)
      const avatar = clip ? 'debbie' : visible ? 'stand-in' : 'backstage'
      if (canvas.dataset.avatar !== avatar) {
        canvas.dataset.avatar = avatar
        body.root.setEnabled(visible && !clip)
      }
      if (canvas.dataset.avatarClip !== clip) {
        if (clip) canvas.dataset.avatarClip = clip
        else delete canvas.dataset.avatarClip
      }
      if (actor.bar) {
        const anchor=CAT_APPARATUS.trapeze
        updateBar(catFrame ? actor.bar.map((n,i)=>(n-anchor.origin[i])/anchor.scale) as V3 : actor.bar)
      }
      feed.update(feedOn&&!document.hidden&&visible ? renderPosition : undefined,dt,undefined,midnightShot)
      feed.summarize(camera)
      if (xr.active) xr.hint(controller.cannonPhase==='ready' ? 'Right stick: aim    •   Use equipment to launch'
        : highDive.phase==='board' ? 'Jump to dive from the high board'
        : catEquipment.active ? apparatusStatus.textContent ?? labels(actor.motion)
        : !apparatusControls.hidden && !apparatusAction.disabled ? apparatusAction.textContent ?? labels(actor.motion)
        : !diveControls.hidden && !diveClimb.disabled ? 'Use equipment to climb the ladder'
        : !cannonControls.hidden && !cannonEnter.disabled ? 'Use equipment to enter the cannon'
        : machines.active ? machineHint()
        : 'Walk to a gold ring or roam the gym.', machines.active ? authoredLevel.name : undefined)
      if (ridden) { const text=machines.run.body?.ball?'In the ball':'Tumbling'; if($('motion').textContent!==text)$('motion').textContent=text }
      else report(actor.motion)
    } else {
      feed.update(undefined,0)
      for (const material of body.materials) material.clipPlane=null
      if (canvas.dataset.avatar === 'debbie') {
        debbie?.hide()
        body.root.setEnabled(true)
        canvas.dataset.avatar = 'stand-in'
        delete canvas.dataset.avatarClip
      }
      body.root.setEnabled(true)
      canvas.dataset.avatar = 'stand-in'
      if (!paused) time += dt
      const id = selected.value as Motion
      const frame = mode === 'gallery' ? galleryAt(time) : { motion: id, pose: sampleMotion(id, CLIPS[id].loop ? time : time % (CLIPS[id].seconds + .55)) }
      // Raised only for preview so both sides of portal animations are visible.
      applyPose(body, frame.pose, [0, .42, 0], Math.PI + Number(facing.value) * Math.PI / 2)
      report(frame.motion)
    }
    scene.render()
  })
  const resize = new ResizeObserver(() => { engine.resize(); fitCamera() })
  resize.observe(canvas)
  window.addEventListener('pagehide', event => { if (!event.persisted) { soundInputs.abort(); stuntSound.dispose(); resize.disconnect(); ++avatarEpoch; assetRequest?.abort(); xr.dispose(); feed.dispose(); midnight.dispose(); clockwork.dispose(); bowl.dispose(); debbie?.dispose(); body.dispose(); scene.dispose(); engine.dispose() } })
}
try { start() } catch (error) {
  const message = $('error')
  message.hidden = false
  message.textContent = '3D renderer unavailable on this device. Try a browser with WebGL enabled.'
  console.error(error)
}
