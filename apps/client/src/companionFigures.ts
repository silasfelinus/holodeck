// The sisters standing in the hall: their own models (sisterModels.ts), or,
// where a model cannot be had, the procedural figure in her saved wardrobe look.
import { Color3, Color4, DynamicTexture, FreeCamera, Mesh, MeshBuilder, RenderTargetTexture, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import { COMPANION_NAMES } from '../../../packages/scene-protocol/companion-appearance.ts'
import type { CompanionAccount, CompanionSlug } from '../../../packages/scene-protocol/companion-appearance.ts'
import { COMPANION_SPOTS, companionCast } from './companionCast.ts'
import { buildRigBody } from './rigBody.ts'
import type { PlayerAppearance } from '../../../packages/scene-protocol/player-appearance.ts'
import { SisterModel } from './sisterModels.ts'
import type { Build, Held, Pose, Troupe } from '../../../packages/choreography/index.ts'
import type { Outfit, Wall } from '../../../packages/costumes/index.ts'

/** How far each steps aside to dance, in metres, so that open arms do not meet. */
const ROOM_TO_DANCE: Record<CompanionSlug, number> = { serendipity: -.35, sabrina: .1 }

/** Somewhere else to be than the hall: a booth in a music world. `awake` is how far off she still moves. */
export type Station = { x: number; y: number; z: number; yaw: number; pose: Pose; held: readonly Held[]; much: number; awake: number; /** What her costume has to stay behind: a desk. */ wall?: Wall | null }
type Stand = { dispose(): void }
type Figure = { root: TransformNode; look: PlayerAppearance; key: string; plate: Mesh; settled: boolean; model: SisterModel | null; preview?: SisterModel; showPreview?: boolean; stand: Stand | null; /** The costume she has on; undefined while she changes. */ dressed?: Outfit | null }

const shown = (figure: Figure): SisterModel | null => figure.showPreview ? figure.preview ?? figure.model : figure.model

export class CompanionFigures {
  private readonly scene: Scene
  private readonly figures = new Map<CompanionSlug, Figure>()
  private readonly settled: (slug: CompanionSlug, kind: 'model' | 'procedural') => void
  private previewGeneration = 0
  private list: readonly CompanionAccount[] | null = null
  /** Looks being tried on in the wardrobe, seen here only. */
  private trying: ReadonlyMap<CompanionSlug, PlayerAppearance> = new Map()
  private readonly changed: (slug: CompanionSlug) => void
  private talking: CompanionSlug | null = null
  private hearing: CompanionSlug | null = null
  private troupe: Troupe | null = null
  private readonly stations = new Map<CompanionSlug, Station | 'away'>()
  private readonly costumes = new Map<CompanionSlug, Outfit>()
  constructor(scene: Scene, settled: (slug: CompanionSlug, kind: 'model' | 'procedural') => void = () => {}, changed: (slug: CompanionSlug) => void = () => {}) {
    this.changed = changed
    this.scene = scene
    this.settled = settled
    scene.registerBeforeRender(() => {
      const elapsed = scene.getEngine().getDeltaTime()
      const { troupe } = this
      for (const [slug, figure] of this.figures) {
        const model = shown(figure), station = this.stations.get(slug)
        if (station) {
          if (station === 'away') continue
          figure.root.position.set(station.x, station.y, station.z); figure.root.rotation.y = station.yaw
          model?.dance(station.pose, station.much, station.held)
          model?.step(elapsed, station.awake)
          continue
        }
        if (!model) continue
        model.dance(troupe?.pose(slug) ?? null, troupe?.dancing ?? 0)
        const x = COMPANION_SPOTS[slug][0] + ROOM_TO_DANCE[slug] * (troupe?.dancing ?? 0)
        if (figure.root.position.x !== x) figure.root.position.x = x
        model.step(elapsed)
      }
    })
    scene.onAfterAnimationsObservable.add(() => {
      for (const [slug, figure] of this.figures) {
        const model = shown(figure)
        if (!model) continue
        model.look()
        const station = this.stations.get(slug)
        if (station !== 'away') model.drape(scene.getEngine().getDeltaTime(), station?.wall)
      }
    })
  }
  /** The sister now speaking a reply; null stops her. */
  speaking(slug: CompanionSlug | null) { this.talking = slug; this.direct() }
  /** The sister someone is talking to; null when nobody is. */
  listening(slug: CompanionSlug | null) { if (slug !== this.hearing) { this.hearing = slug; this.direct() } }
  /** The words she is on, and how far into them the voice has come. */
  line(slug: CompanionSlug, text: string, char: number) { this.figures.get(slug)?.model?.say(text, char) }
  /** The dancing they join in while music plays; null and they only idle. */
  danceWith(troupe: Troupe | null) { this.troupe = troupe }
  /** At work in another place, `away` while she is not to be seen there, or null: back in the hall, where she always is. */
  station(slug: CompanionSlug, station: Station | 'away' | null) {
    const was = this.stations.get(slug) ?? null, figure = this.figures.get(slug)
    if (station) this.stations.set(slug, station); else this.stations.delete(slug)
    if (!figure || station === was || (station && was && (station === 'away') === (was === 'away'))) return
    this.settle(slug, figure)
  }
  private settle(slug: CompanionSlug, figure: Figure) {
    const station = this.stations.get(slug)
    figure.root.setEnabled(station !== 'away')
    // Her name is for the hall.
    figure.plate.setEnabled(!station)
    if (!station) { figure.root.position.copyFromFloats(...COMPANION_SPOTS[slug]); figure.root.rotation.y = Math.PI }
  }
  /** What a world has her wear while she works there (packages/costumes), over the look she has saved; null for her own clothes. Nobody sees her change. */
  costume(slug: CompanionSlug, outfit: Outfit | null) {
    if ((this.costumes.get(slug) ?? null) === outfit) return
    if (outfit) this.costumes.set(slug, outfit); else this.costumes.delete(slug)
    const figure = this.figures.get(slug)
    if (!figure) return
    figure.dressed = undefined
    if (figure.model && figure.settled) { figure.model.root.setEnabled(false); void this.dress(slug, figure) }
  }
  /** She is here, and has on what she should. */
  ready(slug: CompanionSlug): boolean { const figure = this.figures.get(slug); return !!figure?.settled && (!figure.model || figure.dressed === (this.costumes.get(slug) ?? null)) }
  dressedAs(slug: CompanionSlug): string { return this.figures.get(slug)?.model?.dressedAs() ?? 'no model' }
  /** How bright the light of her costume is; 1 at rest. */
  glow(slug: CompanionSlug, much: number) { this.figures.get(slug)?.model?.glow(much) }
  /** Where she stands. */
  whereabouts(slug: CompanionSlug): Vector3 { return this.figures.get(slug)?.root.position ?? Vector3.Zero() }
  /** How high her hips are and how large she is drawn, which a walk has to know. */
  build(slug: CompanionSlug): { leg: number; size: number } { return this.figures.get(slug)?.model?.build() ?? { leg: 1, size: 1 } }
  /** The same for whoever plays something; null without a model of her own. */
  frame(slug: CompanionSlug): Build | null { return this.figures.get(slug)?.model?.frame() ?? null }
  present(): CompanionSlug[] { return [...this.figures.keys()] }
  update(list: readonly CompanionAccount[] | null) {
    this.previewGeneration++
    this.list = list
    for (const [slug, figure] of this.figures) if (figure.preview && !list?.some(sister => sister.slug === slug && sister.editable)) {
      figure.preview.disposePreview(); delete figure.preview; figure.showPreview = false
      figure.model?.root.setEnabled(true)
      this.changed(slug)
    }
    this.show()
  }
  /** Unsaved looks from the wardrobe go on her at once; without one she wears what is saved. */
  tryOn(looks: ReadonlyMap<CompanionSlug, PlayerAppearance>) { this.trying = looks; this.show() }
  private show() {
    for (const { slug, appearance: saved } of companionCast(this.list)) {
      const appearance = this.trying.get(slug) ?? saved
      const key = JSON.stringify(appearance), figure = this.figures.get(slug)
      if (!figure) { void this.arrive(slug, this.place(slug, appearance, key)); continue }
      if (figure.key === key) continue
      figure.look = appearance; figure.key = key
      if (figure.model && figure.settled) void this.dress(slug, figure)
      else if (figure.settled) { figure.stand?.dispose(); figure.stand = this.procedural(slug, figure) }
    }
  }
  private async arrive(slug: CompanionSlug, figure: Figure) {
    this.figures.set(slug, figure)
    this.settle(slug, figure)
    figure.model = await SisterModel.load(this.scene, slug)
    if (figure.model) {
      // Dressed before she is seen, so she does not change in front of you.
      figure.model.root.setEnabled(false)
      figure.model.root.parent = figure.root
      let look: PlayerAppearance, outfit: Outfit | null
      do { look = figure.look; outfit = this.costumes.get(slug) ?? null; await figure.model.wear(look, outfit) } while (look !== figure.look || outfit !== (this.costumes.get(slug) ?? null))
      figure.dressed = outfit
      figure.model.root.setEnabled(true)
      figure.settled = true
      this.fitted(slug, figure)
      this.direct()
    } else {
      figure.settled = true
      figure.stand = this.procedural(slug, figure)
    }
    this.settled(slug, figure.model ? 'model' : 'procedural')
  }
  previewing(slug: CompanionSlug) { return this.figures.get(slug)?.showPreview === true }
  async selectPreview(slug: CompanionSlug, enabled: boolean, data?: ArrayBuffer): Promise<boolean> {
    const figure = this.figures.get(slug)
    if (!figure?.model || !this.list?.some(sister => sister.slug === slug && sister.editable)) return false
    const generation = ++this.previewGeneration
    if (data) {
      const model = await SisterModel.load(this.scene, slug, data)
      if (!model) return false
      if (generation !== this.previewGeneration || !this.list?.some(sister => sister.slug === slug && sister.editable)) { model.disposePreview(); return false }
      figure.preview?.disposePreview()
      figure.preview = model
      model.root.parent = figure.root
    }
    if (enabled && !figure.preview) return false
    figure.showPreview = enabled
    figure.model.root.setEnabled(!enabled)
    figure.preview?.root.setEnabled(enabled)
    this.direct()
    this.changed(slug)
    return true
  }
  hasPreview(slug: CompanionSlug) { return !!this.figures.get(slug)?.preview }

  private async dress(slug: CompanionSlug, figure: Figure) {
    const outfit = this.costumes.get(slug) ?? null
    if (!await figure.model!.wear(figure.look, outfit)) return
    figure.dressed = outfit; figure.model!.root.setEnabled(!figure.showPreview)
    this.fitted(slug, figure)
  }
  private fitted(slug: CompanionSlug, figure: Figure) {
    // Her name stays clear of tall hair.
    figure.plate.position.y = Math.max(2.12, figure.model!.tall() + .16)
    this.changed(slug)
  }
  /** Her own model as she stands now, for the wardrobe dialog; null when the fallback figure is standing in. */
  async portrait(slug: CompanionSlug, yaw: number, close: boolean, side: number): Promise<ImageData | null> {
    const figure = this.figures.get(slug), model = figure && shown(figure)
    if (!figure?.settled || !model) return null
    const scene = this.scene, at = figure.root.getAbsolutePosition(), tall = model.tall()
    const middle = at.add(new Vector3(0, close ? tall - .33 : tall / 2, 0)), span = close ? .8 : tall * 1.08
    const facing = figure.root.rotation.y + yaw, away = 4
    const camera = new FreeCamera('companion-portrait', middle.add(new Vector3(Math.sin(facing) * away, 0, Math.cos(facing) * away)), scene, false)
    camera.setTarget(middle)
    camera.fov = 2 * Math.atan(span / 2 / away)
    camera.minZ = .1; camera.maxZ = 12
    const picture = new RenderTargetTexture('companion-portrait', side, scene, false)
    try {
      picture.activeCamera = camera
      picture.clearColor = new Color4(.13, .26, .29, 1)
      // Only her: the city's particles may never be ready, and would hold the picture up.
      picture.renderParticles = picture.renderSprites = false
      // Her wig may be swapped while we wait, and a new one's material takes a slow device seconds.
      const until = performance.now() + 15_000
      for (;;) {
        picture.renderList = model.drawn()
        if (picture.isReadyForRendering() || performance.now() > until) break
        await new Promise(resolve => setTimeout(resolve, 30))
      }
      picture.render()
      const read = await picture.readPixels()
      if (!read) return null
      const pixels = new Uint8Array(read.buffer, read.byteOffset, side * side * 4), out = new ImageData(side, side)
      for (let row = 0; row < side; row++) out.data.set(pixels.subarray(row * side * 4, (row + 1) * side * 4), (side - 1 - row) * side * 4)
      for (let i = 3; i < out.data.length; i += 4) out.data[i] = 255
      return out
    } finally { picture.dispose(); camera.dispose() }
  }
  private direct() {
    for (const [slug, figure] of this.figures) shown(figure)?.act(this.talking === slug ? 'speak' : this.hearing === slug ? 'listen' : 'idle')
  }
  private place(slug: CompanionSlug, look: PlayerAppearance, key: string): Figure {
    const scene = this.scene
    const root = new TransformNode('companion-' + slug, scene)
    root.position.copyFromFloats(...COMPANION_SPOTS[slug])
    root.rotation.y = Math.PI
    const label = new DynamicTexture('companion-label-' + slug, { width: 512, height: 128 }, scene, true)
    const ctx = label.getContext() as CanvasRenderingContext2D
    ctx.fillStyle = '#0b1424'; ctx.fillRect(0, 0, 512, 128)
    ctx.fillStyle = look.outfit; ctx.fillRect(0, 0, 512, 10)
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillStyle = '#f4f7fb'; ctx.font = 'bold 56px sans-serif'
    ctx.fillText(COMPANION_NAMES[slug], 256, 70, 490); label.update(true)
    const card = new StandardMaterial('companion-' + slug + '-label', scene)
    card.diffuseTexture = label; card.emissiveColor = new Color3(1,1,1)
    card.disableLighting = true; card.backFaceCulling = false
    const plate = MeshBuilder.CreatePlane('companion-label-' + slug, { width: .9, height: .225 }, scene)
    plate.parent = root; plate.position.set(0, 2.12, 0); plate.material = card
    plate.isPickable = false; plate.checkCollisions = false; plate.billboardMode = Mesh.BILLBOARDMODE_Y
    return { root, look, key, plate, settled: false, model: null, stand: null }
  }
  private procedural(slug: CompanionSlug, figure: Figure): Stand {
    const scene = this.scene
    const body = buildRigBody(scene, 'companion-' + slug + '-body', slug, figure.look)
    body.root.parent = figure.root
    figure.plate.position.y = figure.look.pieces?.headwear === 'top-hat' ? 2.25 : 2.08
    const { bones } = body
    // Small resting pose. These are true bone transforms, not detached limbs.
    bones[4]!.setRotation(new Vector3(0,slug === 'sabrina' ? -.075 : .075,0))
    let phase = 0
    const idle = () => {
      phase = (phase + Math.min(scene.getEngine().getDeltaTime(), 50) / 1000) % (Math.PI * 2 * 10)
      const breath = Math.sin(phase * 1.5)
      bones[2]!.setRotation(new Vector3(breath * .012, 0, 0))
      bones[6]!.setRotation(new Vector3(0, 0, .09 + breath * .018))
      bones[12]!.setRotation(new Vector3(0, 0, -.09 - breath * .018))
      const nod = this.talking === slug ? Math.sin(phase * 6.5) * .045 : 0
      bones[4]!.setRotation(new Vector3(nod, (slug === 'sabrina' ? -.075 : .075) + Math.sin(phase * .6) * .035, 0))
    }
    scene.registerBeforeRender(idle)
    return { dispose() { scene.unregisterBeforeRender(idle); body.dispose() } }
  }
}
