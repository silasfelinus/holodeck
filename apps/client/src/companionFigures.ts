// The sisters standing in the hall: their own models (sisterModels.ts), or,
// where a model cannot be had, the procedural figure in her saved wardrobe look.
import { Color3, DynamicTexture, Mesh, MeshBuilder, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import { COMPANION_NAMES } from '../../../packages/scene-protocol/companion-appearance.ts'
import type { CompanionAccount, CompanionSlug } from '../../../packages/scene-protocol/companion-appearance.ts'
import { COMPANION_SPOTS, companionCast } from './companionCast.ts'
import { buildRigBody } from './rigBody.ts'
import type { PlayerAppearance } from '../../../packages/scene-protocol/player-appearance.ts'
import { SisterModel } from './sisterModels.ts'
import type { Troupe } from '../../../packages/choreography/index.ts'

/** How far each steps aside to dance, in metres, so that open arms do not meet. */
const ROOM_TO_DANCE: Record<CompanionSlug, number> = { serendipity: -.35, sabrina: .1 }

type Stand = { dispose(): void }
type Figure = { root: TransformNode; look: PlayerAppearance; key: string; plate: Mesh; settled: boolean; model: SisterModel | null; stand: Stand | null }

export class CompanionFigures {
  private readonly scene: Scene
  private readonly figures = new Map<CompanionSlug, Figure>()
  private readonly settled: (slug: CompanionSlug, kind: 'model' | 'procedural') => void
  private talking: CompanionSlug | null = null
  private hearing: CompanionSlug | null = null
  private troupe: Troupe | null = null
  constructor(scene: Scene, settled: (slug: CompanionSlug, kind: 'model' | 'procedural') => void = () => {}) {
    this.scene = scene
    this.settled = settled
    scene.registerBeforeRender(() => {
      const elapsed = scene.getEngine().getDeltaTime()
      const { troupe } = this
      for (const [slug, figure] of this.figures) {
        if (!figure.model) continue
        figure.model.dance(troupe?.pose(slug) ?? null, troupe?.dancing ?? 0)
        const x = COMPANION_SPOTS[slug][0] + ROOM_TO_DANCE[slug] * (troupe?.dancing ?? 0)
        if (figure.root.position.x !== x) figure.root.position.x = x
        figure.model.step(elapsed)
      }
    })
    scene.onAfterAnimationsObservable.add(() => { for (const figure of this.figures.values()) figure.model?.look() })
  }
  /** The sister now speaking a reply; null stops her. */
  speaking(slug: CompanionSlug | null) { this.talking = slug; this.direct() }
  /** The sister someone is talking to; null when nobody is. */
  listening(slug: CompanionSlug | null) { if (slug !== this.hearing) { this.hearing = slug; this.direct() } }
  /** The words she is on, and how far into them the voice has come. */
  line(slug: CompanionSlug, text: string, char: number) { this.figures.get(slug)?.model?.say(text, char) }
  /** The dancing they join in while music plays; null and they only idle. */
  danceWith(troupe: Troupe | null) { this.troupe = troupe }
  present(): CompanionSlug[] { return [...this.figures.keys()] }
  update(list: readonly CompanionAccount[] | null) {
    for (const { slug, appearance } of companionCast(list)) {
      const key = JSON.stringify(appearance), figure = this.figures.get(slug)
      if (!figure) { void this.arrive(slug, this.place(slug, appearance, key)); continue }
      if (figure.key === key) continue
      figure.look = appearance; figure.key = key
      if (figure.model) void figure.model.wear(appearance)
      else if (figure.settled) { figure.stand?.dispose(); figure.stand = this.procedural(slug, figure) }
    }
  }
  private async arrive(slug: CompanionSlug, figure: Figure) {
    this.figures.set(slug, figure)
    figure.model = await SisterModel.load(this.scene, slug)
    figure.settled = true
    if (figure.model) {
      // Dressed before she is seen, so she does not change in front of you.
      figure.model.root.setEnabled(false)
      await figure.model.wear(figure.look)
      figure.model.root.setEnabled(true)
      figure.model.root.parent = figure.root; this.direct() }
    else figure.stand = this.procedural(slug, figure)
    this.settled(slug, figure.model ? 'model' : 'procedural')
  }
  private direct() {
    for (const [slug, figure] of this.figures) figure.model?.act(this.talking === slug ? 'speak' : this.hearing === slug ? 'listen' : 'idle')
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
