import { Color3, Color4, Engine, HemisphericLight, MeshBuilder, PointerEventTypes,
  Scene, StandardMaterial, UniversalCamera, Vector3 } from '@babylonjs/core'
import type { Mesh } from '@babylonjs/core'
import { newPractice, practiceShot, tickPractice, togglePractice } from '../../../packages/cube-world/practice'
import type { PracticeState, Stance } from '../../../packages/cube-world/practice'

function el<T extends HTMLElement>(id: string) { return document.getElementById(id) as T }

export class CubeArena {
  private scene: Scene | undefined
  private target: Mesh | undefined
  private camera: UniversalCamera | undefined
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
  constructor(private engine: Engine, private canEnter: () => boolean, private changed: (active: boolean) => void) {
    this.enterButton.addEventListener('click', () => {
      if (this.active) this.exit()
      else if (this.canEnter()) this.open()
    })
    this.toggle.addEventListener('click', () => {
      if (!this.active) return
      if (this.state.phase === 'finished') this.reset()
      this.state = togglePractice(this.state)
      this.refresh()
    })
    this.stance.addEventListener('change', () => {
      if (!this.active) return
      this.reset()
    })
    window.addEventListener('blur', this.blur)
    document.addEventListener('visibilitychange', this.hidden)
  }
  get active() { return !!this.scene }
  updateAvailability() { this.enterButton.disabled = !this.active && !this.canEnter() }
  private open() {
    if (this.scene) return
    const scene = new Scene(this.engine)
    this.scene = scene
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
      if (emissive) mat.emissiveColor = mat.diffuseColor.scale(0.55)
      return mat
    }
    const dark = material('stage-violet', '#352b65')
    const neon = material('stage-cyan', '#31d9d2', true)
    const gold = material('stage-gold', '#ffc357', true)
    const crowd = material('audience-purple', '#8266bb')
    const box = (name: string, x: number, y: number, z: number, w: number, h: number, d: number, mat: StandardMaterial) => {
      const mesh = MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene)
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
    this.target.material = material('target-hot-pink', '#ff467f', true)
    scene.onPointerObservable.add(info => {
      if (this.state.phase !== 'running') return
      const now = performance.now()
      if (now - this.lastShotAt < 90) return
      this.lastShotAt = now
      const hit = info.pickInfo?.pickedMesh === this.target
      this.state = practiceShot(this.state, hit ? this.state.target.id : null)
      this.refresh()
    }, PointerEventTypes.POINTERPICK)
    this.panel.hidden = false
    this.enterButton.textContent = 'Exit Cube World'
    this.changed(true)
    this.reset()
  }
  private reset() {
    const stance: Stance = this.stance.value === 'seated' ? 'seated' : 'standing'
    this.state = newPractice(20261214, stance)
    this.lastHit = 0; this.lastShotAt = -Infinity
    const y = stance === 'seated' ? 1.25 : 1.65
    this.camera?.position.set(0, y, 0)
    this.camera?.setTarget(new Vector3(0, y, 5))
    this.refresh()
  }
  private refresh() {
    const state = this.state
    const target = state.target
    this.target?.position.set(target.x, target.y, target.z)
    this.target?.scaling.setAll(target.size)
    this.target?.setEnabled(state.phase !== 'finished')
    this.toggle.textContent = state.phase === 'running' ? 'Pause' : state.phase === 'finished' ? 'Play again' :
      state.phase === 'paused' ? 'Resume' : 'Start practice'
    this.stance.disabled = state.phase === 'running'
    const accuracy = state.shots ? Math.round(100 * state.hits / state.shots) : 0
    this.result.textContent = Math.ceil((state.durationMs - state.elapsedMs) / 1000) +
      's · ' + state.hits + ' hits · ' + accuracy + '% accuracy'
    this.panel.dataset.phase = state.phase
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
    const before = Math.ceil((this.state.durationMs - this.state.elapsedMs) / 1000)
    this.state = tickPractice(this.state, deltaMs)
    if (before !== Math.ceil((this.state.durationMs - this.state.elapsedMs) / 1000) ||
        this.panel.dataset.phase !== this.state.phase) this.refresh()
    this.scene.render()
  }
  exit() {
    if (!this.scene) return
    this.scene.dispose()
    this.scene = undefined; this.target = undefined; this.camera = undefined
    this.panel.hidden = true
    this.enterButton.textContent = 'Cube World'
    this.changed(false)
    this.updateAvailability()
  }
  dispose() {
    this.exit()
    window.removeEventListener('blur', this.blur)
    document.removeEventListener('visibilitychange', this.hidden)
  }
}
