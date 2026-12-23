import { Color3, Color4, DynamicTexture, Engine, HemisphericLight, Matrix, MeshBuilder, PointerEventTypes,
  Ray, Scene, StandardMaterial, TransformNode, UniversalCamera, Vector3, WebXRSessionManager, WebXRState } from '@babylonjs/core'
import type { Mesh, WebXRDefaultExperience } from '@babylonjs/core'
import { TapHold } from './buttonPresses'
import { newPractice, practiceShot, tickPractice, togglePractice } from '../../../packages/cube-world/practice'
import type { PracticeState, Stance } from '../../../packages/cube-world/practice'
import { aimStep, targetPlacement } from '../../../packages/cube-world/comfort'
import type { Reach, TargetHeight, Aim } from '../../../packages/cube-world/comfort'
import { newCarnage, toggleCarnage, stepCarnage, shootCarnage, enemyPose, MAX_ENEMIES, STEP_MS } from '../../../packages/cube-world/carnage'
import type { Carnage, Difficulty, Pattern } from '../../../packages/cube-world/carnage'
import { burst, stepFragments, MAX_FRAGMENTS } from '../../../packages/cube-world/voxelEffects'
import type { Fragment } from '../../../packages/cube-world/voxelEffects'
import { newRanged, stepRanged, boltPose, shootBolt, MAX_BOLTS } from '../../../packages/cube-world/ranged'
import { CubeBossVisual } from './cubeBossVisual'
import { CubeBlasterVisual } from './cubeBlasterVisual'
import { movementCue, movementReached, cueText } from '../../../packages/cube-world/movement'
import type { Cue } from '../../../packages/cube-world/movement'
import { newSprint, toggleSprint, stepSprint, shootSprint, sprintTicks, SPRINT_TICK_MS } from '../../../packages/cube-world/sprint'
import type { SprintDuration } from '../../../packages/cube-world/sprint'
import { SprintReceipt, parseSprintIssue, verifySprintResult, parsePersonalBest, parseLeaderboard } from '../../../packages/cube-world/sprintReceipt'
import type { SprintRequest, SprintTransport } from '../../../packages/cube-world/sprintReceipt'
import { rayHitsCube } from '../../../packages/cube-world/sprintReplay'
import type { SprintShot } from '../../../packages/cube-world/sprintReplay'

function el<T extends HTMLElement>(id: string) { return document.getElementById(id) as T }

export class CubeArena {
  private scene: Scene | undefined
  private target: Mesh | undefined
  private camera: UniversalCamera | undefined
  private anchor: TransformNode | undefined
  private board: DynamicTexture | undefined
  private xr: WebXRDefaultExperience | undefined
  private xrBusy = false
  private revoked = false
  private calibrated = false
  private disposed = false
  private vr = el<HTMLButtonElement>('cube-vr')
  private reach = el<HTMLSelectElement>('cube-reach')
  private height = el<HTMLSelectElement>('cube-height')
  private reduced = el<HTMLInputElement>('cube-reduced')
  private restart = el<HTMLButtonElement>('cube-restart')
  private glow: StandardMaterial[] = []
  private reticle: Mesh[] = []
  private aim: Aim = { x: 0, y: 0 }
  private hand = el<HTMLSelectElement>('cube-hand')
  private lastBoard = ''
  private state: PracticeState = newPractice(20261214, 'standing')
  private carnage: Carnage = newCarnage(20261214, 'relaxed')
  private mode = el<HTMLSelectElement>('cube-mode')
  private difficulty = el<HTMLSelectElement>('cube-difficulty')
  private enemies: Mesh[] = []
  private enemyIds = new Map<Mesh, number>()
  private enemyMaterials = new Map<Pattern, StandardMaterial>()
  private accumulator = 0
  private ranged = newRanged()
  private boltMeshes: Mesh[] = []
  private boltIds = new Map<Mesh, number>()
  private fragments: Fragment[] = []
  private fragmentMeshes: Mesh[] = []
  private fragmentMaterials: StandardMaterial[] = []
  private bossVisual: CubeBossVisual | undefined
  private blasterVisual: CubeBlasterVisual | undefined
  private movement = el<HTMLInputElement>('cube-movement')
  private cue: Cue | null = null
  private cueOrigin: Vector3 | undefined
  private cueCompleted = 0
  private movementCount = 0
  private sprint = newSprint({ seed: 20261214, seconds: 60, difficulty: 'relaxed', stance: 'standing' })
  private duration = el<HTMLSelectElement>('cube-duration')
  private serverCheck = el<HTMLInputElement>('cube-server-check')
  private rankedCheck = el<HTMLInputElement>('cube-ranked-check')
  private rankList = el<HTMLButtonElement>('cube-rank-list')
  private rankWithdraw = el<HTMLButtonElement>('cube-rank-withdraw')
  private rankStatus = el<HTMLElement>('cube-rank-status')
  private rankBusy = false
  private serverStatus = el<HTMLElement>('cube-server-status')
  private receipt: SprintReceipt | undefined
  private receiptEpoch = 0
  private issuing = false
  private submitting = false
  private receiptMessage = ''
  private inverse = Matrix.Identity()
  private get sprinting() { return this.mode.value === 'sprint' }
  private get combat() { return this.mode.value === 'carnage' }
  private get phase() { return this.combat ? this.carnage.phase : this.sprinting ? this.sprint.phase : this.state.phase }
  private panel = el<HTMLElement>('cube-panel')
  private enterButton = el<HTMLButtonElement>('cube-enter')
  private toggle = el<HTMLButtonElement>('cube-toggle')
  private stance = el<HTMLSelectElement>('cube-stance')
  private result = el<HTMLElement>('cube-result')
  private announcer = el<HTMLElement>('cube-announcer')
  private lastHit = 0
  private lastShotAt = -Infinity
  private hidden = () => { if (document.hidden) this.pause() }
  private blur = () => this.pause()
  private keyboard = (event: KeyboardEvent) => {
    if (!this.active || this.immersive || event.target !== this.engine.getRenderingCanvas()) return
    if (event.key === 'Escape') { event.preventDefault(); this.pause(); return }
    if (event.key === 'Enter' && !event.repeat) { event.preventDefault(); this.toggleRun(); return }
    if (this.phase !== 'running') return
    const steps: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1],
    }
    const step = steps[event.key]
    if (step) {
      event.preventDefault()
      this.aim = aimStep(this.aim, step[0], step[1])
      this.showAim()
    } else if (event.code === 'Space') {
      event.preventDefault()
      if (event.repeat || !this.camera || !this.scene) return
      this.showAim()
      const point = new Vector3(this.aim.x, this.camera.position.y + this.aim.y, 5)
      const ray = new Ray(this.camera.position, point.subtract(this.camera.position).normalize(), 20)
      this.shoot(this.scene.pickWithRay(ray, mesh => this.isTarget(mesh))?.pickedMesh, ray)
    }
  }
  constructor(private engine: Engine, private canEnter: () => boolean, private changed: (active: boolean) => void, private transport: SprintTransport) {
    this.enterButton.addEventListener('click', () => {
      if (this.active) void this.exitWhenSafe()
      else if (this.canEnter()) this.open()
    })
    this.toggle.addEventListener('click', () => {
      if (this.active) this.toggleRun()
    })
    this.stance.addEventListener('change', () => {
      if (!this.active) return
      this.reset()
    })
    this.mode.addEventListener('change', () => { if (this.active && !this.immersive) this.reset() })
    this.difficulty.addEventListener('change', () => { if (this.active && !this.immersive) this.reset() })
    this.duration.addEventListener('change', () => { if (this.active && !this.immersive) this.reset() })
    this.serverCheck.addEventListener('change', () => { if(!this.serverCheck.checked)this.rankedCheck.checked=false; this.refresh() })
    this.rankList.addEventListener('click',()=>{void this.showRankings(false)})
    this.rankWithdraw.addEventListener('click',()=>{void this.showRankings(true)})
    this.reach.addEventListener('change', () => this.refresh())
    this.height.addEventListener('change', () => this.refresh())
    this.reduced.checked = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    this.reduced.addEventListener('change', () => this.refresh())
    this.movement.addEventListener('change', () => this.refresh())
    this.restart.addEventListener('click', () => {
      if (this.active && !this.immersive && this.phase !== 'running') this.reset()
    })
    window.addEventListener('keydown', this.keyboard)
    this.vr.addEventListener('click', () => { void this.toggleVR() })
    window.addEventListener('blur', this.blur)
    document.addEventListener('visibilitychange', this.hidden)
  }
  get active() { return !!this.scene }
  updateAvailability() {
    if (this.active && !this.canEnter()) {
      this.revoked = true
      this.pause()
      void this.exitWhenSafe()
    }
    this.enterButton.disabled = !this.active && !this.canEnter()
  }
  private open() {
    if (this.scene) return
    this.revoked = false
    const scene = new Scene(this.engine)
    this.scene = scene
    this.anchor = new TransformNode('cube-arena-origin', scene)
    this.bossVisual = new CubeBossVisual(scene, this.anchor)
    this.blasterVisual = new CubeBlasterVisual(scene)
    this.calibrated = false
    this.lastBoard = ''
    scene.clearColor = new Color4(0.04, 0.025, 0.12, 1)
    this.camera = new UniversalCamera('cube-fixed-camera', new Vector3(0, 1.65, 0), scene)
    this.camera.setTarget(new Vector3(0, 1.65, 5))
    scene.activeCamera = this.camera
    const light = new HemisphericLight('cube-studio', new Vector3(0.25, 1, -0.4), scene)
    light.intensity = 1
    const material = (name: string, hex: string, emissive = false) => {
      const mat = new StandardMaterial(name, scene)
      mat.diffuseColor = Color3.FromHexString(hex)
      mat.specularColor = Color3.Black()
      if (emissive) this.glow.push(mat)
      return mat
    }
    const dark = material('stage-violet', '#352b65')
    const neon = material('stage-cyan', '#31d9d2', true)
    const gold = material('stage-gold', '#ffc357', true)
    const crowd = material('audience-purple', '#8266bb')
    const box = (name: string, x: number, y: number, z: number, w: number, h: number, d: number, mat: StandardMaterial) => {
      const mesh = MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene)
      mesh.parent = this.anchor!
      mesh.position.set(x, y, z); mesh.material = mat; mesh.isPickable = false
      return mesh
    }
    box('studio-floor', 0, -0.15, 6, 12, 0.3, 14, dark)
    box('studio-wall', 0, 3, 10, 12, 6, 0.4, dark)
    box('scoreboard', 0, 4.2, 9.7, 5.6, 0.9, 0.4, gold)
    for (const side of [-1, 1]) {
      box('neon-column', side * 4.6, 2, 8.5, 0.35, 4, 0.35, neon)
      for (let i = 0; i < 7; i++) {
        box('audience-cube', side * (3.7 + (i % 2) * 0.5), 0.65 + (i % 3) * 0.25,
          5.5 + i * 0.52, 0.42, 0.42, 0.42, crowd)
      }
      box('camera-drone', side * 2.7, 3.4, 7.5, 0.42, 0.42, 0.42, gold)
    }
    this.target = MeshBuilder.CreateBox('practice-target', { size: 1 }, scene)
    this.target.parent = this.anchor
    this.target.material = material('target-hot-pink', '#ff467f', true)
    const palette: Record<Pattern, string> = {
      swarm: '#ff467f', zigzag: '#fc9a47', orbit: '#ad86ff', armored: '#8aa9bf',
      splitter: '#6ee797', rush: '#ffcf50', ranged: '#30d9d2', boss: '#ec52e8',
    }
    for (const key of Object.keys(palette) as Pattern[]) {
      this.enemyMaterials.set(key, material('enemy-' + key, palette[key], true))
    }
    for (let i = 0; i < MAX_ENEMIES; i++) {
      const enemy = box('carnage-enemy-' + i, 0, 0, 0, 1, 1, 1, this.enemyMaterials.get('swarm')!)
      enemy.setEnabled(false)
      this.enemies.push(enemy)
    }
    const boltMaterial = material('incoming-cube-amber', '#ffb23e', true)
    for (let i = 0; i < MAX_BOLTS; i++) {
      const bolt = box('incoming-cube-' + i, 0, 0, 0, 1, 1, 1, boltMaterial)
      bolt.rotation.set(Math.PI / 4, Math.PI / 4, 0)
      bolt.setEnabled(false)
      this.boltMeshes.push(bolt)
    }
    this.fragmentMaterials = ['#ff467f', '#ffc357', '#31d9d2', '#ad86ff'].map((color, i) =>
      material('voxel-color-' + i, color))
    for (let i = 0; i < MAX_FRAGMENTS; i++) {
      const fragment = box('voxel-fragment-' + i, 0, 0, 0, 1, 1, 1, this.fragmentMaterials[0]!)
      fragment.setEnabled(false)
      this.fragmentMeshes.push(fragment)
    }
    const ink = material('keyboard-aim', '#ffffff', true)
    this.reticle = [box('aim-horizontal', 0, 1.65, 5, 0.2, 0.025, 0.025, ink),
      box('aim-vertical', 0, 1.65, 5, 0.025, 0.2, 0.025, ink)]
    this.reticle.forEach(mesh => mesh.setEnabled(false))
    // An actual in-world scoreboard, not an inaccessible DOM overlay.
    const sign = MeshBuilder.CreatePlane('practice-scoreboard', { width: 2.6, height: 0.65 }, scene)
    sign.parent = this.anchor
    sign.position.set(0, 2.75, 4)
    sign.isPickable = false
    const boardMaterial = new StandardMaterial('practice-scoreboard-ink', scene)
    this.board = new DynamicTexture('practice-scoreboard-text', { width: 1024, height: 256 }, scene, false)
    boardMaterial.diffuseTexture = this.board
    boardMaterial.emissiveTexture = this.board
    boardMaterial.disableLighting = true
    sign.material = boardMaterial
    scene.onPointerObservable.add(info => {
      if (!this.immersive && !this.sprinting) {
        this.reticle.forEach(mesh => mesh.setEnabled(false))
        this.shoot(info.pickInfo?.pickedMesh)
      }
    }, PointerEventTypes.POINTERPICK)
    // Sprint accuracy must include clicks that hit empty space, not only picks.
    scene.onPointerObservable.add(info => {
      if (!this.immersive && this.sprinting && this.camera) {
        this.reticle.forEach(mesh => mesh.setEnabled(false))
        const pickRay = scene.createPickingRay(scene.pointerX, scene.pointerY, Matrix.Identity(), this.camera)
        const ray = new Ray(this.camera.position.clone(), pickRay.direction.normalize(), 20)
        this.shoot(scene.pickWithRay(ray, mesh => this.isTarget(mesh))?.pickedMesh, ray)
      }
    }, PointerEventTypes.POINTERDOWN)
    this.panel.hidden = false
    this.enterButton.textContent = 'Exit Cube World'
    this.changed(true)
    this.reset()
    void this.prepareXR(scene)
  }
  private showAim() {
    if (!this.camera) return
    for (const mesh of this.reticle) {
      mesh.position.set(this.aim.x, this.camera.position.y + this.aim.y, 5)
      mesh.setEnabled(true)
    }
  }
  private get immersive() { return this.xr?.baseExperience.state === WebXRState.IN_XR }
  private toggleRun() {
    if (this.revoked || this.issuing || this.submitting) return
    if (this.phase === 'finished') this.reset()
    if (this.sprinting && this.phase === 'ready' && this.serverCheck.checked && this.transport.available()) {
      void this.issueSprint(); return
    }
    if (this.sprinting && this.phase === 'running') this.discardReceipt('Paused; this run is local only.')
    if (this.combat) this.carnage = toggleCarnage(this.carnage)
    else if (this.sprinting) this.sprint = toggleSprint(this.sprint)
    else this.state = togglePractice(this.state)
    this.refresh()
  }
  private discardReceipt(message = '') {
    this.receiptEpoch++
    if(this.receipt && !this.submitting)void this.transport.cancel(this.receipt.issue.runId).catch(()=>{})
    this.rankedCheck.checked=false
    this.rankStatus.textContent=''
    this.receipt = undefined
    this.issuing = false
    this.submitting = false
    this.receiptMessage = message
  }
  private sprintRequest():SprintRequest {
    return { seconds: this.sprint.config.seconds, difficulty: this.sprint.config.difficulty,
      stance: this.state.stance, partition: { device: this.immersive ? 'xr' : 'desktop',
        reach: this.reach.value as Reach, height: this.height.value as TargetHeight,
        hand: this.hand.value as SprintRequest['partition']['hand'] } }
  }
  private async showRankings(withdraw:boolean) {
    if(this.rankBusy||!this.transport.available()||!this.sprinting||this.phase==='running')return
    this.rankBusy=true
    const epoch=this.receiptEpoch,request=this.sprintRequest()
    this.rankStatus.textContent=withdraw?'Withdrawing this challenge entry…':'Loading private room standings…'
    this.refresh()
    try {
      if(withdraw)await this.transport.withdraw(request)
      const rows=parseLeaderboard(await this.transport.leaderboard(request))
      if(epoch!==this.receiptEpoch||!this.active)return
      this.rankStatus.textContent=(withdraw?'Entry withdrawn. ':'')+(rows.length?rows.slice(0,20).map(row=>row.rank+'. '+(row.self?'You':'Player')+' · '+row.score+' pts · '+row.accuracy+'%').join(' | '):'No opted-in runs for this challenge.')
    }catch{if(epoch===this.receiptEpoch)this.rankStatus.textContent='Private standings unavailable.'}
    finally{this.rankBusy=false;if(this.active)this.refresh()}
  }
  private async issueSprint() {
    const epoch=++this.receiptEpoch
    const request=this.sprintRequest()
    if(this.rankedCheck.checked)request.ranked=true
    this.issuing = true
    this.receiptMessage = 'Requesting private server run…'
    this.refresh()
    try {
      const issue = parseSprintIssue(await this.transport.start(request), request)
      if (epoch !== this.receiptEpoch || !this.active || this.revoked || !this.sprinting || this.phase !== 'ready' ||
          request.partition.device !== (this.immersive ? 'xr' : 'desktop') || document.hidden) {
        // An interrupted issuance can still allocate a server run. Release it.
        void this.transport.cancel(issue.runId).catch(() => {})
        return
      }
      this.receipt = new SprintReceipt(issue)
      this.sprint = toggleSprint(newSprint(issue.config))
      this.accumulator = 0
      this.receiptMessage = issue.ranked ? 'Opted-in room challenge; pausing makes it local only.' : 'Private server run; pausing makes it local only.'
    } catch {
      if (epoch === this.receiptEpoch) this.receiptMessage = 'Server run unavailable. Uncheck server replay to practice locally.'
    } finally {
      if (epoch === this.receiptEpoch) { this.issuing = false; this.refresh() }
    }
  }
  private async submitSprint() {
    const receipt = this.receipt
    if (!receipt || this.submitting) return
    const epoch = this.receiptEpoch
    const submission = receipt.submission()
    this.submitting = true
    this.receiptMessage = 'Checking private replay…'
    this.refresh()
    try {
      const response = await this.transport.submit(submission)
      const result = verifySprintResult(response, receipt.issue, submission.shots)
      const best = parsePersonalBest(response, receipt.issue)
      if (epoch !== this.receiptEpoch) return
      this.receiptMessage = result.score === this.sprint.score && result.hits === this.sprint.hits && result.shots === this.sprint.shots
        ? 'Server replay matched: ' + result.score + ' points · Private best: ' + best.score + ((response as {ranked?:boolean}).ranked ? ' · Ranked in this room.' : ' (unranked).')
        : 'Replay differs from local score; unranked.'
      this.receipt = undefined
    } catch {
      if (epoch === this.receiptEpoch) {
        this.receipt = undefined
        this.receiptMessage = 'Replay unavailable; local score only.'
      }
    } finally {
      if (epoch === this.receiptEpoch) { this.submitting = false; this.refresh() }
    }
  }
  private isTarget(mesh: import('@babylonjs/core').AbstractMesh) {
    return this.combat ? this.enemyIds.has(mesh as Mesh) || this.boltIds.has(mesh as Mesh) : mesh === this.target
  }
  private shoot(mesh?: import('@babylonjs/core').AbstractMesh | null, ray?: Ray) {
    if (this.revoked || this.phase !== 'running') return
    if (this.combat) {
      const before = this.carnage
      const bolt = this.boltIds.get(mesh as Mesh)
      if (bolt !== undefined) {
        const result = shootBolt(before, this.ranged, bolt)
        this.carnage = result.game
        this.ranged = result.state
      } else this.carnage = shootCarnage(before, this.enemyIds.get(mesh as Mesh) ?? null)
      if (mesh && this.carnage.kills > before.kills) {
        this.fragments = burst(this.fragments, mesh.position, this.carnage.seed ^ this.carnage.kills, this.reduced.checked)
      }
    } else if (this.sprinting) {
      let hit = mesh === this.target
      const before = this.sprint
      const receipt = this.receipt
      if (receipt && before.tick - before.lastShot >= 5) {
        try {
          if (!ray || !this.anchor) throw Error('Missing ray')
          this.anchor.computeWorldMatrix(true).invertToRef(this.inverse)
          const origin = Vector3.TransformCoordinates(ray.origin, this.inverse)
          const direction = Vector3.TransformNormal(ray.direction, this.inverse).normalize()
          const shot: SprintShot = { tick: before.tick, origin: [origin.x, origin.y, origin.z],
            direction: [direction.x, direction.y, direction.z] }
          receipt.append(shot)
          const target = targetPlacement(before.target, before.config.stance, receipt.issue.partition.reach, receipt.issue.partition.height)
          hit = rayHitsCube(shot, [target.x, target.y, target.z], before.target.size)
        } catch { this.discardReceipt('Tracking outside replay bounds; local score only.') }
      }
      this.sprint = shootSprint(before, hit ? before.target.id : null)
    } else {
      const now = performance.now()
      if (now - this.lastShotAt < 90) return
      this.lastShotAt = now
      this.state = practiceShot(this.state, mesh === this.target ? this.state.target.id : null)
    }
    this.refresh()
  }
  private renderFragments() {
    if (this.reduced.checked || !this.combat || this.phase !== 'running') this.fragments = []
    for (let i = 0; i < this.fragmentMeshes.length; i++) {
      const mesh = this.fragmentMeshes[i]!
      const fragment = this.fragments[i]
      mesh.setEnabled(!!fragment)
      if (!fragment) continue
      mesh.position.set(fragment.position.x, fragment.position.y, fragment.position.z)
      mesh.scaling.setAll(fragment.size)
      mesh.material = this.fragmentMaterials[fragment.color]!
      mesh.rotation.set(fragment.age * 0.07, fragment.age * 0.09, 0)
    }
    this.panel.dataset.fragments = String(this.fragments.length)
  }
  private renderBolts() {
    this.boltIds.clear()
    const center = this.state.stance === 'seated' ? 1.25 : 1.65
    for (let i = 0; i < this.boltMeshes.length; i++) {
      const mesh = this.boltMeshes[i]!
      const bolt = this.combat ? this.ranged.bolts[i] : undefined
      mesh.setEnabled(!!bolt)
      mesh.isPickable = !!bolt
      if (!bolt) continue
      const pose = boltPose(bolt, this.ranged.tick)
      const placement = targetPlacement({ ...pose, id: bolt.id, y: center + pose.y },
        this.state.stance, this.reach.value as Reach, this.height.value as TargetHeight)
      mesh.position.set(placement.x, placement.y, placement.z)
      mesh.scaling.setAll(pose.size)
      this.boltIds.set(mesh, bolt.id)
    }
    this.panel.dataset.bolts = String(this.boltIds.size)
  }
  private renderEnemies() {
    this.enemyIds.clear()
    this.bossVisual?.hide()
    delete this.panel.dataset.bossHp
    const center = this.state.stance === 'seated' ? 1.25 : 1.65
    for (let i = 0; i < this.enemies.length; i++) {
      const mesh = this.enemies[i]!
      const enemy = this.combat ? this.carnage.enemies[i] : undefined
      mesh.setEnabled(!!enemy)
      mesh.isPickable = !!enemy
      if (!enemy) continue
      const pose = enemyPose(enemy, this.carnage)
      const placement = targetPlacement({ id: enemy.id, x: pose.x, y: center + pose.y, z: pose.z, size: pose.size },
        this.state.stance, this.reach.value as Reach, this.height.value as TargetHeight)
      mesh.position.set(placement.x, placement.y, placement.z)
      mesh.scaling.setAll(pose.size)
      mesh.material = this.enemyMaterials.get(enemy.pattern)!
      // A static tilt communicates the ranged telegraph without flashing lights.
      mesh.rotation.z = pose.telegraph ? Math.PI / 4 : 0
      this.enemyIds.set(mesh, enemy.id)
      if (enemy.pattern === 'boss') {
        this.bossVisual?.show(mesh, enemy.hp, enemy.maxHp, this.reduced.checked)
        this.panel.dataset.bossHp = String(enemy.hp)
      }
    }
  }
  private async prepareXR(scene: Scene) {
    this.vr.disabled = true
    try {
      if (!window.isSecureContext || !await WebXRSessionManager.IsSessionSupportedAsync('immersive-vr') ||
          this.scene !== scene || this.disposed) return
      const xr = await scene.createDefaultXRExperienceAsync({ disableDefaultUI: true,
        disableTeleportation: true, disablePointerSelection: true, disableHandTracking: true,
        inputOptions: { disableOnlineControllerRepository: true, doNotLoadControllerMeshes: true } })
      if (this.scene !== scene || this.disposed) { xr.dispose(); return }
      this.xr = xr
      xr.baseExperience.sessionManager.onXRSessionInit.add(session => {
        const shoot = (event: XRInputSourceEvent) => {
          if (!this.immersive || !this.calibrated || !this.target ||
              event.inputSource.targetRayMode !== 'tracked-pointer' ||
              (this.hand.value !== 'both' && event.inputSource.handedness !== this.hand.value)) return
          const controller = xr.input.controllers.find(input => input.inputSource === event.inputSource)
          if (!controller) return
          const ray = new Ray(Vector3.Zero(), Vector3.Forward(), 20)
          controller.getWorldPointerRayToRef(ray)
          ray.length = 20
          this.shoot(scene.pickWithRay(ray, mesh => this.isTarget(mesh))?.pickedMesh, ray)
        }
        // A or X starts and pauses: a grip is for holding things, and B and Y are the tablet's everywhere else.
        const lower = { left: new TapHold(), right: new TapHold() }
        const buttons = xr.baseExperience.sessionManager.onXRFrameObservable.add(() => {
          for (const side of ['left', 'right'] as const) {
            const pad = Array.from(session.inputSources).find(input => input.handedness === side && input.targetRayMode === 'tracked-pointer')?.gamepad
            const pressed = this.immersive && this.calibrated && pad?.mapping === 'xr-standard' ? pad.buttons[4]?.pressed ?? null : null
            if (lower[side].step(pressed, 0, false).tap) this.toggleRun()
          }
        })
        const visibility = () => { if (session.visibilityState !== 'visible') this.pause() }
        session.addEventListener('select', shoot)
        session.addEventListener('visibilitychange', visibility)
        session.addEventListener('end', () => {
          session.removeEventListener('select', shoot)
          xr.baseExperience.sessionManager.onXRFrameObservable.remove(buttons)
          session.removeEventListener('visibilitychange', visibility)
        }, { once: true })
      })
      xr.baseExperience.onStateChangedObservable.add(state => {
        if (this.xr !== xr) return
        if (state === WebXRState.ENTERING_XR) {
          this.pause(); this.calibrated = false
          this.reticle.forEach(mesh => mesh.setEnabled(false))
        } else if (state === WebXRState.IN_XR) {
          this.panel.dataset.xr = 'active'
          this.vr.textContent = 'Exit VR practice'
        } else if (state === WebXRState.NOT_IN_XR) {
          this.pause(); this.calibrated = false
          this.anchor?.position.setAll(0)
          this.anchor?.rotation.setAll(0)
          this.vr.textContent = 'Enter VR practice'
          delete this.panel.dataset.xr
          this.refresh()
        }
        this.vr.disabled = state === WebXRState.ENTERING_XR || state === WebXRState.EXITING_XR
      })
      this.vr.disabled = false
    } catch { if (this.scene === scene) this.vr.disabled = true }
  }
  private async toggleVR() {
    const xr = this.xr
    if (!xr || this.xrBusy || this.issuing || this.submitting || (this.revoked && !this.immersive)) return
    this.xrBusy = true; this.vr.disabled = true
    try {
      if (this.immersive) await xr.baseExperience.exitXRAsync()
      else if (xr.baseExperience.state === WebXRState.NOT_IN_XR) {
        this.pause()
        await xr.baseExperience.enterXRAsync('immersive-vr', 'local-floor', xr.renderTarget)
      }
    } catch { this.announcer.textContent = 'VR unavailable; desktop practice remains ready.' }
    finally {
      this.xrBusy = false
      if (this.xr === xr) this.vr.disabled = false
      if (this.revoked && this.active && !this.immersive) this.exit()
    }
  }
  private async exitWhenSafe() {
    if (this.xrBusy) return
    if (this.immersive) await this.toggleVR()
    if (!this.immersive && !this.xrBusy) this.exit()
  }
  private calibrate() {
    const head = this.xr?.baseExperience.camera
    if (!head || !this.anchor) return
    const forward = head.getDirection(Vector3.Forward())
    forward.y = 0
    if (forward.lengthSquared() < 0.01) return
    const y = this.state.stance === 'seated' ? 1.25 : 1.65
    this.anchor.position.set(head.position.x, head.position.y - y, head.position.z)
    this.anchor.rotation.y = Math.atan2(forward.x, forward.z)
    this.calibrated = true
    this.refresh()
  }
  private reset() {
    this.discardReceipt()
    const stance: Stance = this.stance.value === 'seated' ? 'seated' : 'standing'
    this.state = newPractice(20261214, stance)
    this.carnage = newCarnage(20261214, this.difficulty.value as Difficulty)
    this.sprint = newSprint({ seed: 20261214, seconds: Number(this.duration.value) as SprintDuration,
      difficulty: this.difficulty.value as Difficulty, stance })
    this.accumulator = 0
    this.fragments = []
    this.ranged = newRanged()
    this.cue = null; this.cueOrigin = undefined; this.cueCompleted = 0; this.movementCount = 0
    this.lastHit = 0; this.lastShotAt = -Infinity
    this.aim = { x: 0, y: 0 }
    this.reticle.forEach(mesh => mesh.setEnabled(false))
    const y = stance === 'seated' ? 1.25 : 1.65
    this.camera?.position.set(0, y, 0)
    this.camera?.setTarget(new Vector3(0, y, 5))
    this.refresh()
  }
  private refresh() {
    const state = this.state
    const target = this.sprinting ? this.sprint.target : state.target
    const placement = targetPlacement(target, state.stance, this.reach.value as Reach, this.height.value as TargetHeight)
    this.target?.position.set(placement.x, placement.y, placement.z)
    for (const mat of this.glow) mat.emissiveColor = mat.diffuseColor.scale(this.reduced.checked ? 0.12 : 0.55)
    this.target?.scaling.setAll(target.size)
    this.target?.setEnabled(!this.combat && this.phase !== 'finished')
    this.renderEnemies()
    this.renderBolts()
    this.renderFragments()
    this.duration.disabled = !this.sprinting || !!this.immersive || this.phase !== 'ready' || this.issuing
    this.serverCheck.disabled = !this.sprinting || !this.transport.available() || this.phase !== 'ready' || this.issuing
    this.rankedCheck.disabled = this.serverCheck.disabled || !this.serverCheck.checked
    this.rankList.disabled = this.rankWithdraw.disabled = !this.sprinting || !this.transport.available() || this.phase==='running' || this.issuing || this.submitting || this.rankBusy
    this.rankStatus.hidden = !this.sprinting
    this.serverStatus.hidden = !this.sprinting
    this.serverStatus.textContent = this.receiptMessage || (this.transport.available() ? 'Optional private server replay; room ranking requires separate consent.' : 'Offline practice; server replay requires an authorized room.')
    this.panel.dataset.sprintReceipt = this.issuing ? 'issuing' : this.submitting ? 'submitting' : this.receipt ? 'active' : 'local'
    if (!this.sprinting) { delete this.panel.dataset.sprintScore; this.toggle.disabled = false }
    if (this.combat) { this.refreshCombat(); return }
    if (this.sprinting) { this.refreshSprint(); return }
    this.mode.disabled = this.immersive || state.phase === 'running'
    this.difficulty.disabled = true
    this.movement.disabled = true
    delete this.panel.dataset.movement
    delete this.panel.dataset.movementCount
    delete this.panel.dataset.wave
    delete this.panel.dataset.enemies
    this.toggle.textContent = state.phase === 'running' ? 'Pause' : state.phase === 'finished' ? 'Play again' :
      state.phase === 'paused' ? 'Resume' : 'Start practice'
    this.stance.disabled = this.immersive || state.phase === 'running'
    this.reach.disabled = state.phase === 'running'
    this.hand.disabled = state.phase === 'running'
    this.height.disabled = state.phase === 'running'
    this.restart.disabled = this.immersive || state.phase === 'running'
    this.panel.dataset.effects = this.reduced.checked ? 'reduced' : 'normal'
    const accuracy = state.shots ? Math.round(100 * state.hits / state.shots) : 0
    this.result.textContent = Math.ceil((state.durationMs - state.elapsedMs) / 1000) +
      's · ' + state.hits + ' hits · ' + accuracy + '% accuracy'
    this.panel.dataset.phase = state.phase
    this.panel.dataset.hits = String(state.hits)
    this.panel.dataset.shots = String(state.shots)
    const boardText = state.phase === 'running' ? 'TRIGGER: AIM / A OR X: PAUSE' : state.phase === 'finished' ? 'REST / A OR X: RESTART' : 'PRACTICE: A OR X TO START'
    const score = Math.ceil((state.durationMs - state.elapsedMs) / 1000) + 's  |  ' + state.hits + ' HITS  |  ' + accuracy + '%'
    if (this.board && this.lastBoard !== boardText + score) {
      this.lastBoard = boardText + score
      this.board.drawText(boardText, null, 80, 'bold 43px sans-serif', '#ffc357', '#211744', true, false)
      this.board.drawText(score, null, 190, 'bold 75px sans-serif', '#ffffff', null, true, true)
    }
    if (state.phase === 'finished') this.announcer.textContent = 'The cube citizens applaud! Take a breather.'
    else if (state.phase === 'ready') this.announcer.textContent = 'Clear your space. Stationary practice; no stepping required.'
    else if (state.phase === 'paused') this.announcer.textContent = 'Broadcast paused. Rest whenever you need.'
    else if (state.hits !== this.lastHit) this.announcer.textContent = state.hits % 5 === 0
      ? 'A historic moment in cube civilization!' : 'Direct hit! The crowd goes cubic.'
    else if (state.hits === 0) this.announcer.textContent = 'On air! Aim and select the pink cube.'
    this.lastHit = state.hits
  }
  private refreshSprint() {
    const s = this.sprint
    const locked = s.phase !== 'ready' || this.issuing || this.submitting
    this.mode.disabled = !!this.immersive || s.phase === 'running' || this.issuing || this.submitting
    this.toggle.disabled = this.issuing || this.submitting
    this.difficulty.disabled = !!this.immersive || locked
    this.stance.disabled = !!this.immersive || locked
    this.reach.disabled = this.hand.disabled = this.height.disabled = locked
    this.movement.disabled = true
    this.restart.disabled = !!this.immersive || s.phase === 'running' || this.issuing || this.submitting
    delete this.panel.dataset.wave
    delete this.panel.dataset.enemies
    delete this.panel.dataset.movement
    delete this.panel.dataset.movementCount
    this.toggle.textContent = s.phase === 'running' ? 'Pause' : s.phase === 'finished' ? 'Play again' : s.phase === 'paused' ? 'Resume' : 'Start Sprint'
    const seconds = Math.ceil((sprintTicks(s) - s.tick) * SPRINT_TICK_MS / 1000)
    const accuracy = s.shots ? Math.round(s.hits * 100 / s.shots) : 0
    const score = seconds + 's | ' + s.score + ' PTS | ' + accuracy + '%'
    this.result.textContent = score + ' · ' + s.hits + ' hits · Streak ' + s.combo
    this.panel.dataset.phase = s.phase
    this.panel.dataset.hits = String(s.hits)
    this.panel.dataset.shots = String(s.shots)
    this.panel.dataset.sprintScore = String(s.score)
    this.panel.dataset.effects = this.reduced.checked ? 'reduced' : 'normal'
    const headline = s.phase === 'finished' ? 'SPRINT COMPLETE / REST' : s.phase === 'running' ? 'SPLATTER SPRINT / UNRANKED' : 'A OR X TO START / RESUME'
    if (this.board && this.lastBoard !== headline + score) {
      this.lastBoard = headline + score
      this.board.drawText(headline, null, 80, 'bold 43px sans-serif', '#ffc357', '#211744', true, false)
      this.board.drawText(score, null, 190, 'bold 55px sans-serif', '#ffffff', null, true, true)
    }
    this.announcer.textContent = s.phase === 'finished' ? 'Sprint complete! Best streak: ' + s.bestCombo :
      s.phase === 'paused' ? 'Paused. Take your time.' : 'Unranked timed practice. No stepping required.'
  }
  private updateMovement() {
    const head = this.xr?.baseExperience.camera
    const eligible = this.movement.checked && this.carnage.difficulty !== 'competitive' && this.state.stance === 'standing' &&
      this.immersive && this.calibrated && this.combat && this.phase === 'running' && !this.revoked
    const cue = eligible ? movementCue(this.carnage.tick) : null
    if (!cue || !head || !this.anchor) {
      this.cue = null; this.cueOrigin = undefined
      return
    }
    if (this.cue?.id !== cue.id || !this.cueOrigin) {
      this.cue = cue
      this.cueOrigin = head.position.clone()
    }
    if (this.cueCompleted === cue.id) return
    const delta = head.position.subtract(this.cueOrigin)
    const yaw = this.anchor.rotation.y
    const local = { x: delta.x * Math.cos(yaw) - delta.z * Math.sin(yaw), y: delta.y,
      z: delta.x * Math.sin(yaw) + delta.z * Math.cos(yaw) }
    if (movementReached(cue.kind, local)) {
      this.cueCompleted = cue.id
      this.movementCount++
    }
  }
  private refreshCombat() {
    const s = this.carnage
    const locked = s.phase === 'running'
    this.mode.disabled = this.immersive || locked
    this.difficulty.disabled = this.immersive || locked
    this.movement.disabled = !!this.immersive || locked || this.state.stance === 'seated' || s.difficulty === 'competitive'
    this.stance.disabled = this.immersive || locked
    this.reach.disabled = this.hand.disabled = this.height.disabled = locked
    this.restart.disabled = this.immersive || locked
    this.toggle.textContent = locked ? 'Pause' : s.phase === 'finished' ? 'Play again' : s.phase === 'paused' ? 'Resume' : 'Start Carnage'
    const accuracy = s.shots ? Math.round(100 * s.hits / s.shots) : 0
    this.result.textContent = 'Wave ' + s.wave + '/5 · ' + s.score + ' points · ' + accuracy + '% · Streak ' + s.combo + ' · Intercepts ' + this.ranged.intercepted + ' / missed ' + this.ranged.missed
    this.panel.dataset.phase = s.phase
    this.panel.dataset.hits = String(s.hits)
    this.panel.dataset.shots = String(s.shots)
    this.panel.dataset.wave = String(s.wave)
    this.panel.dataset.enemies = String(s.enemies.length)
    this.panel.dataset.intercepts = String(this.ranged.intercepted)
    this.panel.dataset.effects = this.reduced.checked ? 'reduced' : 'normal'
    const activeCue = locked && this.cue && this.movement.checked && this.immersive && this.state.stance === 'standing' ? this.cue : null
    const prompt = activeCue ? (this.cueCompleted === activeCue.id ? 'OPTIONAL MOVE COMPLETE / REST' : cueText(activeCue.kind)) : null
    this.panel.dataset.movement = activeCue?.kind ?? 'off'
    this.panel.dataset.movementCount = String(this.movementCount)
    const headline = prompt ?? (s.phase === 'running' ? 'CARNAGE / WAVE ' + s.wave : s.phase === 'finished' ? 'SHOW OVER / REST' : 'A OR X TO START / RESUME')
    const score = s.score + ' PTS  |  ' + s.kills + ' CUBES  |  ' + accuracy + '%'
    if (this.board && this.lastBoard !== headline + score) {
      this.lastBoard = headline + score
      this.board.drawText(headline, null, 80, 'bold 43px sans-serif', '#ffc357', '#211744', true, false)
      this.board.drawText(score, null, 190, 'bold 55px sans-serif', '#ffffff', null, true, true)
    }
    this.announcer.textContent = s.phase === 'finished' ? 'Broadcast complete. Rest! Best streak: ' + s.bestCombo + '. Optional moves: ' + this.movementCount :
      s.phase === 'paused' ? 'Broadcast paused. Take your time.' :
      s.phase === 'ready' ? 'Clear your space. No stepping required.' :
      prompt ? prompt + '. Skip freely; no score penalty.' :
      this.ranged.bolts.length ? 'Incoming amber cubes! Shoot to intercept, or stay still and let them expire.' :
      s.wave === 5 ? 'The grand finale! The boss approaches.' : 'Wave ' + s.wave + ': a cube-tastrophe in progress!'
  }
  private pause() {
    if (this.issuing || this.receipt || this.submitting) this.discardReceipt('Interrupted; local score only.')
    if (this.phase !== 'running') { if (this.active) this.refresh(); return }
    this.cue = null; this.cueOrigin = undefined
    if (this.combat) this.carnage = toggleCarnage(this.carnage)
    else if (this.sprinting) this.sprint = toggleSprint(this.sprint)
    else this.state = togglePractice(this.state)
    this.refresh()
  }
  render(deltaMs: number) {
    if (!this.scene) return
    if (this.revoked && !this.xrBusy) {
      void this.exitWhenSafe()
      if (!this.scene) return
    }
    if (this.combat) {
      if (this.phase === 'running' && Number.isFinite(deltaMs) && deltaMs >= 0) {
        this.accumulator += Math.min(deltaMs, 250)
        const before = this.carnage
        while (this.accumulator >= STEP_MS && this.phase === 'running') {
          this.accumulator -= STEP_MS
          this.carnage = stepCarnage(this.carnage)
          this.ranged = stepRanged(this.ranged, this.carnage)
          this.fragments = stepFragments(this.fragments, this.reduced.checked)
        }
        this.updateMovement()
        if (this.carnage !== before) this.refresh()
      }
    } else if (this.sprinting) {
      if (this.phase === 'running' && Number.isFinite(deltaMs) && deltaMs >= 0) {
        this.accumulator += Math.min(deltaMs, 250)
        const ticks = Math.floor(this.accumulator / SPRINT_TICK_MS)
        if (ticks > 0) {
          this.accumulator -= ticks * SPRINT_TICK_MS
          this.sprint = stepSprint(this.sprint, ticks)
          this.refresh()
          if (this.sprint.phase === 'finished' && this.receipt) void this.submitSprint()
        }
      }
    } else {
      const before = Math.ceil((this.state.durationMs - this.state.elapsedMs) / 1000)
      this.state = tickPractice(this.state, deltaMs)
      if (before !== Math.ceil((this.state.durationMs - this.state.elapsedMs) / 1000) ||
          this.panel.dataset.phase !== this.state.phase) this.refresh()
    }
    const visibleBlasters = this.blasterVisual?.update(this.xr,
      !!this.immersive && this.calibrated && (this.combat || this.sprinting) && !this.revoked,
      this.hand.value, this.reduced.checked) ?? 0
    this.panel.dataset.blasters = String(visibleBlasters)
    this.scene.render()
    if (this.immersive) {
      if (!this.calibrated) this.calibrate()
      if (this.calibrated) {
        const head = this.xr!.baseExperience.camera.position
        const mesh = this.combat ? this.enemies.find(m => this.enemyIds.has(m)) : this.target
        this.panel.dataset.head = [head.x, head.y, head.z].join(',')
        if (mesh) {
          const target = mesh.getAbsolutePosition()
          this.panel.dataset.target = [target.x, target.y, target.z].join(',')
        } else delete this.panel.dataset.target
      }
    }
  }
  exit() {
    if (!this.scene) return
    this.discardReceipt()
    this.serverCheck.checked = false
    this.rankedCheck.checked = false
    delete this.panel.dataset.sprintReceipt
    const scene = this.scene
    this.scene = undefined
    const xr = this.xr
    this.xr = undefined
    this.blasterVisual?.dispose()
    this.bossVisual?.dispose()
    this.blasterVisual = undefined; this.bossVisual = undefined
    delete this.panel.dataset.blasters
    delete this.panel.dataset.bossHp
    delete this.panel.dataset.movement
    delete this.panel.dataset.movementCount
    delete this.panel.dataset.sprintScore
    this.cue = null; this.cueOrigin = undefined
    xr?.dispose()
    scene.dispose()
    this.target = undefined; this.camera = undefined; this.anchor = undefined; this.board = undefined
    this.glow = []; this.reticle = []
    this.enemies = []; this.enemyIds.clear(); this.enemyMaterials.clear()
    this.fragments = []; this.fragmentMeshes = []; this.fragmentMaterials = []
    this.ranged = newRanged(); this.boltMeshes = []; this.boltIds.clear()
    delete this.panel.dataset.bolts
    delete this.panel.dataset.intercepts
    delete this.panel.dataset.fragments
    this.calibrated = false
    this.revoked = false
    this.vr.disabled = true
    this.vr.textContent = 'Enter VR practice'
    delete this.panel.dataset.xr
    delete this.panel.dataset.head
    delete this.panel.dataset.target
    this.panel.hidden = true
    this.enterButton.textContent = 'Cube World'
    this.changed(false)
    this.updateAvailability()
  }
  dispose() {
    this.disposed = true
    this.exit()
    window.removeEventListener('blur', this.blur)
    window.removeEventListener('keydown', this.keyboard)
    document.removeEventListener('visibilitychange', this.hidden)
  }
}
