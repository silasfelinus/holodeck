import { Color3, Color4, DynamicTexture, Engine, HemisphericLight, MeshBuilder, PointerEventTypes,
  Ray, Scene, StandardMaterial, TransformNode, UniversalCamera, Vector3, WebXRSessionManager, WebXRState } from '@babylonjs/core'
import type { Mesh, WebXRDefaultExperience } from '@babylonjs/core'
import { newPractice, practiceShot, tickPractice, togglePractice } from '../../../packages/cube-world/practice'
import type { PracticeState, Stance } from '../../../packages/cube-world/practice'
import { aimStep, targetPlacement } from '../../../packages/cube-world/comfort'
import type { Reach, TargetHeight, Aim } from '../../../packages/cube-world/comfort'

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
    if (this.state.phase !== 'running') return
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
      this.shoot(this.scene.pickWithRay(ray, mesh => mesh === this.target)?.hit === true)
    }
  }
  constructor(private engine: Engine, private canEnter: () => boolean, private changed: (active: boolean) => void) {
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
    this.reach.addEventListener('change', () => this.refresh())
    this.height.addEventListener('change', () => this.refresh())
    this.reduced.checked = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    this.reduced.addEventListener('change', () => this.refresh())
    this.restart.addEventListener('click', () => {
      if (this.active && !this.immersive && this.state.phase !== 'running') this.reset()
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
      if (!this.immersive) {
        this.reticle.forEach(mesh => mesh.setEnabled(false))
        this.shoot(info.pickInfo?.pickedMesh === this.target)
      }
    }, PointerEventTypes.POINTERPICK)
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
    if (this.revoked) return
    if (this.state.phase === 'finished') this.reset()
    this.state = togglePractice(this.state)
    this.refresh()
  }
  private shoot(hit: boolean) {
    if (this.revoked || this.state.phase !== 'running') return
    const now = performance.now()
    if (now - this.lastShotAt < 90) return
    this.lastShotAt = now
    this.state = practiceShot(this.state, hit ? this.state.target.id : null)
    this.refresh()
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
          this.shoot(scene.pickWithRay(ray, mesh => mesh === this.target)?.hit === true)
        }
        const squeeze = (event: XRInputSourceEvent) => {
          if (this.immersive && this.calibrated && event.inputSource.targetRayMode === 'tracked-pointer') this.toggleRun()
        }
        const visibility = () => { if (session.visibilityState !== 'visible') this.pause() }
        session.addEventListener('select', shoot)
        session.addEventListener('squeeze', squeeze)
        session.addEventListener('visibilitychange', visibility)
        session.addEventListener('end', () => {
          session.removeEventListener('select', shoot)
          session.removeEventListener('squeeze', squeeze)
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
    if (!xr || this.xrBusy || (this.revoked && !this.immersive)) return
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
    const stance: Stance = this.stance.value === 'seated' ? 'seated' : 'standing'
    this.state = newPractice(20261214, stance)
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
    const target = state.target
    const placement = targetPlacement(target, state.stance, this.reach.value as Reach, this.height.value as TargetHeight)
    this.target?.position.set(placement.x, placement.y, placement.z)
    for (const mat of this.glow) mat.emissiveColor = mat.diffuseColor.scale(this.reduced.checked ? 0.12 : 0.55)
    this.target?.scaling.setAll(target.size)
    this.target?.setEnabled(state.phase !== 'finished')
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
    const boardText = state.phase === 'running' ? 'TRIGGER: AIM / SQUEEZE: PAUSE' : state.phase === 'finished' ? 'REST / SQUEEZE: RESTART' : 'PRACTICE: SQUEEZE TO START'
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
  private pause() {
    if (this.state.phase === 'running') { this.state = togglePractice(this.state); this.refresh() }
  }
  render(deltaMs: number) {
    if (!this.scene) return
    if (this.revoked && !this.xrBusy) {
      void this.exitWhenSafe()
      if (!this.scene) return
    }
    const before = Math.ceil((this.state.durationMs - this.state.elapsedMs) / 1000)
    this.state = tickPractice(this.state, deltaMs)
    if (before !== Math.ceil((this.state.durationMs - this.state.elapsedMs) / 1000) ||
        this.panel.dataset.phase !== this.state.phase) this.refresh()
    this.scene.render()
    if (this.immersive) {
      if (!this.calibrated) this.calibrate()
      if (this.calibrated && this.target) {
        const head = this.xr!.baseExperience.camera.position
        const target = this.target.getAbsolutePosition()
        this.panel.dataset.head = [head.x, head.y, head.z].join(',')
        this.panel.dataset.target = [target.x, target.y, target.z].join(',')
      }
    }
  }
  exit() {
    if (!this.scene) return
    const scene = this.scene
    this.scene = undefined
    const xr = this.xr
    this.xr = undefined
    xr?.dispose()
    scene.dispose()
    this.target = undefined; this.camera = undefined; this.anchor = undefined; this.board = undefined
    this.glow = []; this.reticle = []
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
