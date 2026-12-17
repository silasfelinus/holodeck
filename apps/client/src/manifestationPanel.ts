import { HUB_CAPABILITIES } from '../../../packages/scene-protocol/manifestation'
import type { createSavedLayoutPreview } from './savedLayoutPreview'
import type { Bounds, Manifestation } from '../../../packages/scene-protocol/manifestation'
import type { ManifestationChoice, RoomConnection } from './roomConnection'

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

// Private authorized inspection only; never a collision oracle or gameplay scene.
export class ManifestationPanel {
  private panel = el<HTMLDetailsElement>('manifestation-panel')
  private refresh = el<HTMLButtonElement>('manifestation-refresh')
  private choice = el<HTMLSelectElement>('manifestation-choice')
  private inspect = el<HTMLButtonElement>('manifestation-inspect')
  private arrival = el<HTMLSelectElement>('manifestation-arrival')
  private status = el<HTMLElement>('manifestation-status')
  private canvas = el<HTMLCanvasElement>('manifestation-map')
  private threeD = el<HTMLButtonElement>('manifestation-3d')
  private overview = el<HTMLButtonElement>('manifestation-overview')
  private stage = el<HTMLCanvasElement>('manifestation-world')
  private walk = el<HTMLButtonElement>('manifestation-walk')
  private movement = el<HTMLElement>('manifestation-movement')
  private renderer?: ReturnType<typeof createSavedLayoutPreview>
  private renderGeneration = 0
  private choices: ManifestationChoice[] = []
  private current?: Manifestation
  private previewSession?: AbortController
  private generation = 0
  private available = false
  private roomRevision = 0

  constructor(private connection: RoomConnection) {
    this.refresh.addEventListener('click', () => { void this.list() })
    this.choice.addEventListener('change', () => {
      this.generation++
      this.clearPreview()
      this.inspect.disabled = !this.choice.value
    })
    this.inspect.addEventListener('click', () => { void this.preview() })
    this.arrival.addEventListener('change', () => this.draw())
    this.threeD.addEventListener('click', () => {
      if (this.renderer || !this.stage.hidden) this.stop3D()
      else void this.start3D()
    })
    this.overview.addEventListener('click', () => { this.renderer?.overview(); this.setWalkControls(false) })
    this.walk.addEventListener('click', () => {
      if (!this.renderer) return
      const active = this.stage.dataset.previewMode !== 'walk'
      if (active) this.renderer.enterWalk()
      else this.renderer.leaveWalk()
      this.setWalkControls(active)
    })
    this.movement.addEventListener('click', event => {
      const action = (event.target as HTMLElement).closest<HTMLButtonElement>('button')?.dataset.previewMove
      if (!this.renderer || this.stage.dataset.previewMode !== 'walk') return
      if (action === 'forward') this.renderer.step(1,0)
      else if (action === 'back') this.renderer.step(-1,0)
      else if (action === 'left') this.renderer.step(0,-1)
      else if (action === 'right') this.renderer.step(0,1)
      else if (action === 'turn-left') this.renderer.turn(Math.PI/6)
      else if (action === 'turn-right') this.renderer.turn(-Math.PI/6)
    })
    window.addEventListener('pagehide', () => this.clearPreview(), { once: true })
    this.panel.addEventListener('toggle', () => {
      if (!this.panel.open) {
        this.generation++
        this.clearPreview()
        this.refresh.disabled = !this.available
        this.choice.disabled = !this.available || !this.choices.length
        this.inspect.disabled = !this.available || !this.choice.value
        if (this.available) this.status.textContent = this.choices.length ? 'Choose a saved layout.' : 'Find saved layouts for this room.'
      }
    })
  }

  setRoom(revision: number) {
    if (revision === this.roomRevision) return
    this.roomRevision = revision
    this.available = revision > 0
    this.generation++
    this.clearPreview()
    this.choices = []
    this.choice.replaceChildren(new Option('Choose layout', ''))
    this.choice.disabled = this.inspect.disabled = true
    this.refresh.disabled = !this.available
    this.panel.hidden = !this.available
    if (!this.available) this.panel.open = false
    this.status.textContent = this.available ? 'Find saved layouts for this room.' : 'Room disconnected.'
  }

  private setWalkControls(active: boolean) {
    this.walk.textContent = active ? 'Return to orbit' : 'Walk preview'
    this.walk.setAttribute('aria-pressed',String(active))
    this.movement.hidden = !active
  }

  private stop3D() {
    this.renderGeneration++
    this.renderer?.dispose()
    this.renderer = undefined
    this.stage.hidden = true
    this.overview.hidden = true
    this.walk.hidden = true
    this.setWalkControls(false)
    this.threeD.textContent = 'Inspect in 3D'
    this.threeD.disabled = !this.current
  }

  private async start3D() {
    const m = this.current
    if (!m || !this.available) return
    const generation = ++this.renderGeneration
    this.threeD.disabled = true
    try {
      const { createSavedLayoutPreview } = await import('./savedLayoutPreview')
      if (generation !== this.renderGeneration || this.current !== m) return
      this.stage.hidden = false
      this.renderer = createSavedLayoutPreview(this.stage, m)
      this.overview.hidden = false
      this.walk.hidden = false
      this.threeD.textContent = 'Close 3D view'
      this.draw()
      this.renderer.overview()
    } catch {
      if (generation === this.renderGeneration) {
        this.stop3D()
        this.status.textContent = '3D inspection unavailable; schematic remains available.'
      }
    } finally {
      if (generation === this.renderGeneration) this.threeD.disabled = !this.current
    }
  }

  private clearPreview() {
    this.stop3D()
    this.threeD.disabled = true
    this.previewSession?.abort()
    this.previewSession = undefined
    this.current = undefined
    delete this.canvas.dataset.instance
    this.arrival.replaceChildren(new Option('Entrance', 'spawn'))
    this.arrival.disabled = true
    this.canvas.hidden = true
    delete this.canvas.dataset.manifestation
    delete this.canvas.dataset.arrival
    this.canvas.getContext('2d')?.clearRect(0, 0, this.canvas.width, this.canvas.height)
  }

  private async list() {
    if (!this.available) return
    const generation = ++this.generation
    this.clearPreview()
    this.choices = []
    this.choice.replaceChildren(new Option('Choose layout', ''))
    this.refresh.disabled = this.choice.disabled = this.inspect.disabled = true
    this.status.textContent = 'Loading authorized layouts…'
    try {
      const choices = await this.connection.listManifestations()
      if (generation !== this.generation || !this.available) return
      this.choices = choices
      for (const c of choices) this.choice.add(new Option(c.id + ' · rev ' + c.revision, c.id))
      this.choice.disabled = !choices.length
      this.status.textContent = choices.length ? 'Choose a saved layout.' : 'No authorized saved layouts.'
    } catch {
      if (generation === this.generation) this.status.textContent = 'Saved layouts unavailable.'
    } finally { if (generation === this.generation) this.refresh.disabled = !this.available }
  }

  private async preview() {
    const choice = this.choices.find(c => c.id === this.choice.value)
    if (!this.available || !choice) return
    const generation = ++this.generation
    this.clearPreview()
    this.inspect.disabled = true
    this.status.textContent = 'Checking current room and catalog access…'
    try {
      const controller = new AbortController()
      this.previewSession = controller
      const result = await this.connection.openManifestationPreview(choice, controller.signal, () => {
        if (generation !== this.generation || controller.signal.aborted) return
        this.generation++
        this.clearPreview()
        this.inspect.disabled = !this.available || !this.choice.value
        this.status.textContent = 'Private preview ended. Refresh saved layouts.'
      })
      if (generation !== this.generation || !this.available || controller.signal.aborted) return
      this.current = result.manifestation
      this.canvas.dataset.instance = result.instanceId
      this.arrival.add(new Option('Fallback', 'fallback'))
      for (const capability of HUB_CAPABILITIES) this.arrival.add(new Option(capability, capability))
      this.arrival.disabled = false
      this.threeD.disabled = false
      this.draw()
    } catch {
      if (generation === this.generation) {
        this.clearPreview()
        this.status.textContent = 'Layout preview refused or unavailable. Refresh saved layouts.'
      }
    } finally { if (generation === this.generation) this.inspect.disabled = !this.available || !this.choice.value }
  }

  private draw() {
    const m = this.current
    if (!m || !this.available) return
    const context = this.canvas.getContext('2d')
    if (!context) { this.status.textContent = 'Schematic renderer unavailable.'; return }
    const { width, height } = this.canvas
    const minX = Math.min(...m.navigation.map(b => b.min[0]))
    const maxX = Math.max(...m.navigation.map(b => b.max[0]))
    const minZ = Math.min(...m.navigation.map(b => b.min[2]))
    const maxZ = Math.max(...m.navigation.map(b => b.max[2]))
    const scale = Math.min((width - 48) / (maxX - minX), (height - 48) / (maxZ - minZ))
    const x = (v: number) => width / 2 + (v - (minX + maxX) / 2) * scale
    const z = (v: number) => height / 2 - (v - (minZ + maxZ) / 2) * scale
    const rect = (b: Bounds, color: string) => {
      context.fillStyle = color
      context.fillRect(x(b.min[0]), z(b.max[2]), (b.max[0] - b.min[0]) * scale, (b.max[2] - b.min[2]) * scale)
    }
    context.fillStyle = '#132233'
    context.fillRect(0, 0, width, height)
    m.navigation.forEach(b => rect(b, '#395a71'))
    m.obstacles.forEach(b => rect(b, '#a67c52'))
    const marker = (position: number[], color: string, size: number) => {
      context.beginPath()
      context.arc(x(position[0]!), z(position[2]!), size, 0, Math.PI * 2)
      context.fillStyle = color
      context.fill()
    }
    m.anchors.forEach(a => marker(a.pose.position, '#c5d9ea', 4))
    const selected = this.arrival.value
    const pose = selected === 'fallback' ? m.fallback : selected === 'spawn' ? m.scene.spawn :
      m.anchors.find(a => a.capability === selected)?.pose
    if (!pose) return
    marker(pose.position, '#69f2bb', 9)
    this.renderer?.inspect(pose, selected)
    this.canvas.hidden = false
    this.canvas.dataset.manifestation = m.id
    this.canvas.dataset.arrival = selected
    this.status.textContent = m.id + ' · rev ' + m.revision + ' · ' + m.anchors.length +
      ' stations · ' + selected + ' at (' + pose.position.map(v => v.toFixed(2)).join(', ') + ') · preview only'
  }
}
