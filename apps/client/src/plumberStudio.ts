import type { DiveRotation } from '../../../packages/hidden-worlds/high-dive.ts'
import { HighDive, nearHighBoard } from '../../../packages/hidden-worlds/high-dive.ts'
import { CAT_APPARATUS } from '../../../packages/hidden-worlds/cat-playground.ts'
import { CAT_APPARATUS_LABELS, CatPlaygroundEquipment, nearCatApparatus } from '../../../packages/hidden-worlds/cat-playground-equipment.ts'
import type { CatApparatus } from '../../../packages/hidden-worlds/cat-playground-equipment.ts'
import { catPlaygroundScenery } from './catPlaygroundScenery.ts'
import { clockworkRehearsal } from './clockworkRehearsal.ts'
import { bowlRehearsal } from './bowlRehearsal.ts'
import { stageWallFeed } from './stageWallFeed.ts'
import { breakALegReturn } from './flatGame'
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
import { courseSurface, emptyLevel, isHighBoard } from '../../../packages/hidden-worlds/stunt-layout.ts'
import { DebbieAvatar } from './debbieAvatar.ts'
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
  const engine = new Engine(canvas, true)
  const sce…4338 tokens truncated…dataset.move!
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
      avatarStatus.textContent = 'Debbie is ready on Floor. Other stations use the stand-in.'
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
  const designer = buildStuntEditor(scene, floor, level => { authoredLevel = level; resetFloor() }, next => {
    editingLayout = next
    clearInput()
    resetFloor()
    updateMode('free')
    if (next) $('mode').textContent = 'Edit layout'
    else canvas.focus({ preventScroll:true })
  })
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
  const diveReduce=window.matchMedia('(prefers-reduced-motion: reduce)')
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
  let catActionHeld=false
  engine.runRenderLoop(() => {
    if (bowl.render(engine.getDeltaTime() / 1000)) return
    clockwork.update(mode==='free' && !document.hidden,engine.getDeltaTime()/1000)
    const cat=mode==='free' && designer.isCatPlayground()
    showCat(cat,cat && authoredLevel.pieces.some(p=>p.kind==='ceilingBoard'))
    refreshCat()
    refreshDive()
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
      const pad = navigator.getGamepads?.().find(p => p?.connected)
      const dead = (v = 0) => Math.abs(v) > .15 ? v : 0
      const x = Number(pressed('right','KeyD','ArrowRight')) - Number(pressed('left','KeyA','ArrowLeft')) + dead(pad?.axes[0])
      const z = Number(pressed('up','KeyW','ArrowUp')) - Number(pressed('down','KeyS','ArrowDown')) - dead(pad?.axes[1])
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
      const input = { x, z, stunt, wallRun, airTurn, glide, jump: pressed('jump','Space') || !!pad?.buttons[0]?.pressed, slide: pressed('slide','ShiftLeft','ShiftRight') || !!pad?.buttons[1]?.pressed, crouch: pressed('crouch','KeyC') || !!pad?.buttons[2]?.pressed }
      const catPressed = keys.has('KeyF') || !!pad?.buttons[10]?.pressed
      if (catPressed && !catActionHeld && !climbDive()) activateCat()
      catActionHeld=catPressed
      const diveFrame=catScenery ? highDive.step(dt) : undefined
      designer.flexHighBoard(highDive.piece?.id,highDive.flex)
      if(diveFrame?.water){
        const {position,outcome,elapsed}=diveFrame.water
        lastDive=outcome==='clean'?'Clean dive. Move to swim or climb out.':'Belly flop! Swim it off or climb out.'
        canvas.dataset.diveOutcome=outcome
        splash.setEnabled(true)
        splash.position.set(position[0],position[1]+.01,position[2])
        const extent=outcome==='clean'?.16:.31
        splash.scaling.setAll(extent*(diveReduce.matches?1:1+elapsed*3))
        splashMaterial.alpha=Math.max(.17,.88-elapsed)
      }
      if(diveFrame?.entry){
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
      const floorActor: Actor | undefined = mode === 'free' && !catFrame && !diveFrame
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
      const actor: EquipmentActor = diveFrame?.actor ?? catFrame?.actor ?? floorActor ?? (mode==='portal'
        ? portalFrame?.actor ?? portalController.step(visible ? input : {x:0,z:0,jump:false,slide:false},dt)
        : (mode === 'rope' ? rope : mode === 'trapeze' ? trapeze : mode === 'pole' ? pole : pool).step(input,dt))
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
      if (mode === 'free') designer.aimCannon(activeCannon?.id,activeCannon ? activeCannon.turn*Math.PI/2 + cannonAim.valueAsNumber*Math.PI/180 : undefined)
      const turn = floorActor?.airTurn
      const renderPose = staged && turn ? airTurnPose(staged.pose,turn) : staged?.pose ?? actor.pose
      const renderPosition = staged?.position ?? actor.position
      const waitsOnTallBoard=diveFrame && highDive.piece?.kind==='ceilingBoard' && highDive.phase==='board' && actor.motion==='idle'
      const clip = waitsOnTallBoard ? debbie?.draw('idle',actor.pose,actor.position,actor.yaw,dt)
        : catFrame || diveFrame ? debbie?.drawApparatus(actor.motion,actor.pose,actor.position,actor.yaw,actor.grip)
        : visible && (mode==='free' || mode==='portal')
          ? debbie?.draw(actor.motion,renderPose,renderPosition,actor.yaw,dt,turn ? undefined : staged) : undefined
      const crop = !clip && staged?.crop ? Plane.FromPositionAndNormal(Vector3.FromArray(staged.crop.point),Vector3.FromArray(staged.crop.normal)) : null
      for (const material of body.materials) material.clipPlane=crop
      if (!clip) {
        if (canvas.dataset.avatar === 'debbie') debbie?.hide()
        applyPose(body, renderPose, renderPosition, actor.yaw)
        if(actor.grip)applyGrip(body,actor.grip)
      }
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
      feed.update(feedOn&&!document.hidden&&visible ? renderPosition : undefined,dt)
      report(actor.motion)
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
  window.addEventListener('pagehide', event => { if (!event.persisted) { soundInputs.abort(); stuntSound.dispose(); resize.disconnect(); ++avatarEpoch; assetRequest?.abort(); feed.dispose(); clockwork.dispose(); bowl.dispose(); debbie?.dispose(); body.dispose(); scene.dispose(); engine.dispose() } })
}
try { start() } catch (error) {
  const message = $('error')
  message.hidden = false
  message.textContent = '3D renderer unavailable on this device. Try a browser with WebGL enabled.'
  console.error(error)
}
