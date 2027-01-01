import {
  Camera, Color3, Color4, DirectionalLight, FreeCamera, HemisphericLight,
  MeshBuilder, Scene, StandardMaterial, Vector3,
} from '@babylonjs/core'
import type { AnimationGroup, Engine } from '@babylonjs/core'
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader'
import '@babylonjs/loaders/glTF/2.0'
import { advanceBowl, BOWL_SECONDS } from '../../../packages/hidden-worlds/bowl-rehearsal-timing.ts'
import type { BowlSplash } from '../../../packages/hidden-worlds/bowl-rehearsal-timing.ts'
import { HIGH_DIVE_ASSETS } from '../../../packages/hidden-worlds/high-dive-assets.ts'
import { managedHighDiveAssets } from './highDiveAssets.ts'

const assets = { model: HIGH_DIVE_ASSETS.bowl, flick: HIGH_DIVE_ASSETS.flick, slap: HIGH_DIVE_ASSETS.slap } as const

type Raw = Record<keyof typeof assets, ArrayBuffer>
const clip = 'Autonomous Bowl - Oval Breaches'
const assetKey = Object.keys(assets) as (keyof Raw)[]
const notReady = 'Use all three original files from the verified Oval Breach pack.'
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

async function readPack(files: readonly File[]): Promise<Raw> {
  if (files.length !== assetKey.length) throw new Error(notReady)
  const output = {} as Raw
  for (const key of assetKey) {
    const pinned = assets[key]
    const file = files.find(f => f.name === pinned.name)
    if (!file || file.size !== pinned.size) throw new Error(notReady)
    const bytes = await file.arrayBuffer()
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
    const sha = Array.from(hash, x => x.toString(16).padStart(2, '0')).join('')
    if (sha !== pinned.sha) throw new Error(notReady)
    output[key] = bytes
  }
  return output
}

interface BowlScene {
  scene: Scene
  camera: FreeCamera
  motions: AnimationGroup
  sounds: Record<BowlSplash, ArrayBuffer>
}
interface Options {
  clearInput: () => void
  quietStage: () => void
  soundLevel: () => number
}

async function prepare(engine: Engine, source: Raw): Promise<BowlScene> {
  // The staging scene is created only after local byte verification. It
  // doesn't replace, attach to, or animate the player's existing camera.
  const scene = new Scene(engine)
  try {
    scene.useRightHandedSystem = true
    scene.clearColor = Color4.FromHexString('#071A24FF')
    const camera = new FreeCamera('fixed bowl rehearsal view', new Vector3(.06, 4.16, .23), scene)
    camera.mode = Camera.ORTHOGRAPHIC_CAMERA
    camera.minZ = .025
    scene.activeCamera = camera
    const fill = new HemisphericLight('bowl fill', new Vector3(-.3, 1, -.4), scene)
    fill.intensity = 1.08
    fill.groundColor = Color3.FromHexString('#727F92')
    const key = new DirectionalLight('bowl spotlight', new Vector3(-.50, -1, -.6), scene)
    key.intensity = 1.7
    key.diffuse = Color3.FromHexString('#FFDDB1')
    const bank = await LoadAssetContainerAsync(new Uint8Array(source.model), scene, {
      pluginExtension: '.glb',
      pluginOptions: { gltf: { animationStartMode: 0 } },
    })
    const motions = bank.animationGroups.find(g => g.name === clip)
    if (!motions || bank.skeletons.length !== 5 || bank.animationGroups.length !== 1) {
      bank.dispose()
      throw new Error('The verified dancer scene did not initialize.')
    }
    bank.addAllToScene()
    for (const mesh of bank.meshes) {
      const material = mesh.material
      // Keep one surface and the glass rim; an overlapping transparent fill
      // shell hides the dancers from both static camera angles.
      if (mesh.name.includes('Water fill body')) mesh.setEnabled(false)
      if (material?.name.includes('Water surface')) {
        material.alpha = .18
        material.backFaceCulling = false
      }
      if (material?.name.includes('Aqua glass')) material.alpha = .13
    }
    const deck = MeshBuilder.CreateGround('bowl rehearsal floor', { width: 7, height: 7 }, scene)
    deck.position.y = -.025
    const deckMat = new StandardMaterial('deep paint', scene)
    deckMat.diffuseColor = Color3.FromHexString('#0C3445')
    deckMat.specularColor = Color3.Black()
    deck.material = deckMat
    motions.start(true)
    motions.pause()
    motions.goToFrame(motions.from)
    return { scene, camera, motions, sounds: { flick: source.flick, slap: source.slap } }
  } catch (error) {
    scene.dispose()
    throw error
  }
}

export function bowlRehearsal(engine: Engine, stage: HTMLCanvasElement, ui: Options) {
  const panel = $('bowl-rehearsal')
  const picker = $<HTMLInputElement>('bowl-files')
  const status = $('bowl-status')
  const mode = $('mode')
  const motion = $('motion')
  let readout = { mode: '', motion: '' }
  const enter = $<HTMLButtonElement>('bowl-enter')
  const playback = $('bowl-playback')
  const pause = $<HTMLButtonElement>('bowl-pause')
  const view = $<HTMLButtonElement>('bowl-view')
  const replay = $<HTMLButtonElement>('bowl-replay')
  const exit = $<HTMLButtonElement>('bowl-exit')
  const listeners = new AbortController()
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const otherControls = new Map<HTMLElement, boolean>()
  let sceneSet: BowlScene | undefined, loaded = false, loading = false, active = false
  let qualified = false, paused = false, overhead = true, time = 0, lifecycle = 0
  let audio: AudioContext | undefined
  let decoded: Partial<Record<BowlSplash, AudioBuffer>> = {}
  const audible = new Set<AudioBufferSourceNode>()

  function silence() {
    for (const source of audible) {
      source.stop()
      source.disconnect()
    }
    audible.clear()
  }
  function refresh() {
    enter.disabled = !loaded || loading || !qualified || active
    picker.disabled = active
    playback.hidden = !active
  }
  function staticView() {
    if (!sceneSet) return
    const { camera } = sceneSet
    if (overhead) {
      camera.position.set(.06, 4.16, .23)
      camera.setTarget(new Vector3(0, .73, 0))
    } else {
      camera.position.set(2.25, 2.62, -2.19)
      camera.setTarget(new Vector3(0, .95, 0))
    }
    view.textContent = overhead ? 'Switch to poolside view' : 'Switch to overhead view'
  }
  function project() {
    if (!sceneSet) return
    const { camera, motions } = sceneSet
    const aspect = Math.max(.35, stage.clientWidth / Math.max(1, stage.clientHeight))
    const width = Math.max(1.12, 1.15 * aspect)
    camera.orthoLeft = -width
    camera.orthoRight = width
    camera.orthoTop = width / aspect
    camera.orthoBottom = -width / aspect
    motions.goToFrame(motions.from + (motions.to - motions.from) * time / BOWL_SECONDS)
  }
  function selectTime(next: number) {
    time = next
    stage.dataset.bowlTime = time.toFixed(3)
    project()
  }
  function setPause(value: boolean) {
    paused = value
    pause.textContent = paused ? 'Play rehearsal' : 'Pause rehearsal'
    pause.setAttribute('aria-pressed', String(paused))
    if (paused) silence()
  }
  function headline() {
    status.textContent = !loaded ? 'Choose the three local rehearsal files. Nothing is uploaded.'
      : !qualified ? 'Possums are ready. Make a clean high dive to open the bowl.'
        : 'Clean dive. Enter the bowl, or keep swimming in the practice pool.'
  }
  async function unlockSound() {
    const scene = sceneSet
    if (!scene) return
    try {
      audio ??= new AudioContext()
      const context = audio
      await context.resume()
      for (const kind of ['flick', 'slap'] as const) {
        if (decoded[kind]) continue
        const buffer = await context.decodeAudioData(scene.sounds[kind].slice(0))
        if (sceneSet !== scene || audio !== context) return
        decoded[kind] = buffer
      }
    } catch {
      // Camera/playback never depend on the browser allowing sound.
    }
  }
  function cue(kind: BowlSplash) {
    const level = ui.soundLevel()
    const buffer = decoded[kind]
    const context = audio
    if (!level || !buffer || context?.state !== 'running') return
    const source = context.createBufferSource()
    const gain = context.createGain()
    gain.gain.value = level
    source.buffer = buffer
    source.connect(gain).connect(context.destination)
    audible.add(source)
    source.onended = () => {
      audible.delete(source)
      source.disconnect()
      gain.disconnect()
    }
    source.start()
  }
  function leave(focus = true) {
    if (!active) return
    active = false
    silence()
    for (const [node, inert] of otherControls) node.inert = inert
    otherControls.clear()
    delete stage.dataset.bowlTime
    delete stage.dataset.bowlState
    mode.textContent = readout.mode
    motion.textContent = readout.motion
    ui.clearInput()
    refresh()
    headline()
    if (focus) enter.focus({ preventScroll: true })
  }
  const load = async (files: File[], managed = false) => {
    if (!files.length || active) return
    const wanted = ++lifecycle
    loading = true
    refresh()
    status.textContent = managed ? 'Preparing the installed goldfish bowl…' : 'Checking the local rehearsal files…'
    try {
      const source = await readPack(files)
      if (wanted !== lifecycle) return
      const next = await prepare(engine, source)
      if (wanted !== lifecycle) { next.scene.dispose(); return }
      sceneSet?.scene.dispose()
      sceneSet = next
      decoded = {}
      loaded = true
      headline()
    } catch (error) {
      if (wanted !== lifecycle) return
      status.textContent = error instanceof Error && error.message === notReady
        ? notReady : 'The bowl rehearsal could not load. The practice pool still works.'
    } finally {
      if (wanted === lifecycle) { loading = false; refresh() }
    }
  }
  picker.addEventListener('change', () => {
    const files = Array.from(picker.files ?? [])
    picker.value = ''
    void load(files)
  }, { signal: listeners.signal })
  const installed = managedHighDiveAssets()
  if (installed) void installed(['bowl', 'flick', 'slap'], listeners.signal).then(files => {
    if (lifecycle === 0 && !listeners.signal.aborted) return load(files, true)
  }).catch(() => {})
  enter.onclick = () => {
    if (!loaded || loading || !qualified || active) return
    // A deliberate click changes only this flat Movement Studio stage.
    // No WebXR session or player headset camera is created or controlled here.
    active = true
    ui.clearInput()
    ui.quietStage()
    for (const node of Array.from(panel.parentElement!.children)) {
      if (!(node instanceof HTMLElement) || node === panel) continue
      otherControls.set(node, node.inert)
      node.inert = true
    }
    overhead = true
    staticView()
    selectTime(0)
    setPause(reduced.matches)
    stage.dataset.bowlState = 'active'
    readout = { mode: mode.textContent ?? '', motion: motion.textContent ?? '' }
    mode.textContent = 'Goldfish bowl rehearsal'
    motion.textContent = 'Five mermaid possums'
    status.textContent = 'Mermaid possums are in rehearsal. Return to keep swimming as Debbie.'
    refresh()
    void unlockSound()
    exit.focus({ preventScroll: true })
  }
  exit.onclick = () => leave()
  view.onclick = () => { overhead = !overhead; staticView() }
  replay.onclick = () => { silence(); selectTime(0); void unlockSound() }
  pause.onclick = () => { setPause(!paused); if (!paused) void unlockSound() }
  addEventListener('keydown', event => {
    if (active && event.code === 'Escape') { event.preventDefault(); leave() }
  }, { signal: listeners.signal })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) silence()
  }, { signal: listeners.signal })
  reduced.addEventListener('change', () => { if (active && reduced.matches) setPause(true) }, { signal: listeners.signal })
  refresh()
  return {
    recordDive(outcome: 'clean' | 'flop') {
      qualified = outcome === 'clean'
      refresh()
      if (loaded) headline()
    },
    reset() {
      leave(false)
      qualified = false
      refresh()
      if (loaded) headline()
    },
    render(seconds: number) {
      if (!active || !sceneSet) return false
      if (!document.hidden) {
        if (!paused) {
          const frame = advanceBowl(time, seconds)
          time = frame.time
          for (const splash of frame.cues) cue(splash)
        }
        selectTime(time)
        sceneSet.scene.render()
      }
      return true
    },
    dispose() {
      ++lifecycle
      leave(false)
      listeners.abort()
      sceneSet?.scene.dispose()
      if (audio) void audio.close().catch(() => {})
    },
  }
}
