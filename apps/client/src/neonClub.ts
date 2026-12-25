import {
  Color3, DynamicTexture, Mesh, MeshBuilder, Quaternion, StandardMaterial, TransformNode, Vector3,
} from '@babylonjs/core'
import type { Ray, Scene } from '@babylonjs/core'
import { CLUB, CLUB_FX, CLUB_PRESETS, CLUB_REST, cityBar, clubGlow } from '../../../packages/neon/club.ts'
import type { ClubPreset, ClubValues } from '../../../packages/neon/club.ts'
import { noteColor, WORLD_PALETTES } from '../../../packages/resonance/color.ts'
import type { EffectRack } from '../../../packages/resonance/effects.ts'
import { paletteFor } from '../../../packages/resonance/profiles.ts'
import { WorldPlayer } from './worldPlayer'
import type { Pictures } from './worldPlayer'
import type { MusicDesk } from './musicDesk'
import type { PlayerBody, Vec3 } from './worldPlayerBody'

const KEYS = ['previous', 'toggle', 'next'] as const
const DECK: PlayerBody = {
  face: { width: 1.34, at: [0, 1.68, -.60], opens: 4.5, look: {
    ground: ['#15132c', '#220b35'], rim: '#ec6cbb', corner: 22, title: '#fff3f9',
    text: '#e8def9', soft: '#b6aad5', key: '#4c3164', off: '#201833', lit: '#80e2dc',
    mark: '#e7dbff', litMark: '#162d33', bar: '#f37dbf', barBack: '#453257',
    font: 'system-ui,sans-serif', titleFont: 'system-ui,sans-serif',
  } },
  knobs: KEYS.map((does, i) => ({ does, at: [(i - 1) * .37, 1.09, -.69], radius: .13 })),
  cover: { at: [1.07, 1.10, -.18], radius: .37, lean: Math.PI / 2, record: true },
}
const COLORS = ['#53d5d2', '#b698fa', '#f783b7', '#f6ba99', '#6e98ee']
type SignalKey = keyof ClubValues
const PRESET_KEY = 'holodeck-neon-preset'
function initialPreset(): ClubPreset {
  try {
    const saved = localStorage.getItem(PRESET_KEY)
    if (saved && Object.hasOwn(CLUB_PRESETS, saved)) return saved as ClubPreset
  } catch { /* keep the default for guests with storage disabled */ }
  return 'groove'
}
type Moving = { node: Mesh; key: SignalKey; rest: Vec3; tint: Color3; paint: StandardMaterial; index: number }

function shade(scene: Scene, name: string, color: string) {
  const m = new StandardMaterial('neko-' + name, scene)
  m.diffuseColor = Color3.FromHexString(color)
  m.emissiveColor = m.diffuseColor.scale(.25)
  m.specularColor = Color3.Black()
  return m
}
function box(scene: Scene, name: string, at: Vec3, size: Vec3) {
  const mesh = MeshBuilder.CreateBox('neko-' + name, { width: size[0], height: size[1], depth: size[2] }, scene)
  mesh.position.set(...at)
  mesh.isPickable = false
  return mesh
}
function merge(parts: Mesh[]) {
  return Mesh.MergeMeshes(parts, true)!
}
export function neonPlaque(scene: Scene, parent: TransformNode, label: string, at: Vec3, width: number, color = '#f783b7') {
  const plate = MeshBuilder.CreatePlane('neko-sign-' + label, { width, height: width * .23 }, scene)
  plate.parent = parent; plate.position.set(...at)
  const picture = new DynamicTexture('neko-type-' + label, { width: 512, height: 116 }, scene, false)
  const ink = picture.getContext() as unknown as CanvasRenderingContext2D
  ink.fillStyle = '#181026'; ink.fillRect(0, 0, 512, 116)
  ink.strokeStyle = color; ink.lineWidth = 5; ink.strokeRect(4, 4, 504, 108)
  ink.font = 'bold 44px system-ui'; ink.textAlign = 'center'; ink.textBaseline = 'middle'
  ink.fillStyle = '#ffeaf9'; ink.fillText(label, 256, 56, 472); picture.update()
  const sign = shade(scene, label, '#ffffff')
  sign.disableLighting = true; sign.backFaceCulling = false
  sign.diffuseColor = sign.specularColor = sign.emissiveColor = Color3.Black(); sign.emissiveTexture = picture
  plate.material = sign
  return plate
}

export class NeonClub {
  readonly floor: Mesh
  readonly player: WorldPlayer
  private readonly root: TransformNode
  private readonly actions = new Map<Mesh, () => void>()
  private readonly moved: Moving[] = []
  private off?: () => void
  private active = false
  private built = false
  private preset: ClubPreset = initialPreset()
  private values = CLUB_REST
  private palette = paletteFor({ palette: 'world' }, WORLD_PALETTES.neon)
  private note: number | null = null
  private tones: readonly number[] = []
  private time = 0
  private drop = 0
  private soft = false
  private phrase = 0

  constructor(private readonly scene: Scene, desk: MusicDesk, pictures: Pictures, private readonly leave: () => void) {
    this.root = new TransformNode('neon-neko-underground', scene)
    this.root.position.set(...CLUB.origin)
    this.floor = MeshBuilder.CreateGround('neon-neko-collision-floor', { width: 60, height: 60 }, scene)
    this.floor.parent = this.root; this.floor.material = shade(scene, 'obsidian', '#242344')
    this.floor.checkCollisions = true
    this.player = new WorldPlayer(scene, desk, pictures, DECK, 'neko-decks')
    this.root.setEnabled(false)
  }

  private effect(key: SignalKey, node: Mesh, index: number, color: string, rest: Vec3 = [0, 0, 0]) {
    node.parent = this.root
    node.position.set(...rest)
    node.isPickable = false
    const paint = shade(this.scene, key + index, color)
    node.material = paint
    this.moved.push({ node, key, rest, index, paint, tint: Color3.FromHexString(color) })
  }

  private build() {
    const s = this.scene
    const body = [
      box(s, 'dais', [0, .11, 7.6], [8, .2, 5]), box(s, 'table', [0, .56, 6], [3.35, 1.10, 1.15]),
      box(s, 'speaker-left', [-4.9, 1.65, 7.6], [1.5, 3.30, 1.55]),
      box(s, 'speaker-right', [4.9, 1.65, 7.6], [1.5, 3.30, 1.55]),
    ]
    for (const side of [-1, 1]) for (let i = 0; i < 5; i++)
      body.push(box(s, 'balcony', [side * 13, .42 + i * .16, i * 3 - 5], [3.5, .8 + i * .32, 2.98]))
    const accents = merge([-1, 1].flatMap(side => [0, 1, 2].map(i =>
      box(s, 'speaker-grille', [side * 4.9, .85 + i * .64, 6.80], [1.03, .21, .063]))))
    accents.parent = this.root; accents.material = shade(s, 'iron-grilles', '#9e558e')
    const furniture = merge(body)
    furniture.parent = this.root; furniture.material = shade(s, 'velvet', '#52264f')
    const collision = box(s, 'deck-collision', [0, .54, 6], [3.35, 1.08, 1.15])
    collision.parent = this.root; collision.isVisible = false; collision.checkCollisions = true
    const city: Mesh[] = [], strips: Mesh[][] = [[], [], [], [], [], []]
    for (let i = 0; i < 15; i++) {
      const x = (i - 7) * 3.25, h = 4.4 + (i * 13 % 7) * 1.23, z = 19 + (i % 3) * 1.8
      city.push(box(s, 'tower', [x, h / 2, z], [2.5, h, 2.6]))
      for (let lane = 0; lane < 2; lane++)
        strips[i % strips.length]!.push(box(s, 'tower-light', [x + lane * .91 - .45, (h - 1) / 2, z - 1.33], [.55, h - 1, .045]))
    }
    const skyline = merge(city)
    skyline.parent = this.root; skyline.material = shade(s, 'night-skyline', '#272749')
    for (let i = 0; i < strips.length; i++) this.effect('facades', merge(strips[i]!), i, COLORS[i % COLORS.length]!)
    for (const [i, x] of [-2.75, -1.65, -.55, .55, 1.65, 2.75].entries()) {
      const tiles = Array.from({ length: 9 }, (_, row) => box(s, 'glass-tile', [0, 0, row * 1.09 - 4.4], [1.02, .046, 1.01]))
      this.effect('floor', merge(tiles), i, COLORS[i % COLORS.length]!, [x, .03, 0])
      this.effect('skyline', box(s, 'bass-mast', [0, 0, 0], [.15, 3.8, .14]), i, COLORS[i % COLORS.length]!, [(i - 2.5) * 7.6, 4, 17.6])
    }
    for (const side of [-1, 1]) {
      const at: Vec3 = [side * 6.9, 3.8, 6.8]
      const head = MeshBuilder.CreateSphere('neko-holo-head', { diameter: 1.14, segments: 8 }, s)
      const ear = (x: number) => {
        const node = MeshBuilder.CreateCylinder('neko-ear', { diameterTop: 0, diameterBottom: .47, height: .56, tessellation: 3 }, s)
        node.position.set(x, .53, 0); node.rotation.z = -x * .58
        return node
      }
      const cat = merge([head, ear(-.36), ear(.36)])
      this.effect('holoCats', cat, side, COLORS[side < 0 ? 0 : 2]!, at)
      const marks = merge([-1, 1].flatMap(eye => {
        const lid = box(s, 'holo-eye', [eye * .22, .055, -.537], [.16, .042, .035]); lid.rotation.z = eye * .17
        const whisker = box(s, 'holo-whisker', [eye * .29, -.127, -.51], [.23, .023, .036]); whisker.rotation.z = eye * -.06
        return [lid, whisker]
      }))
      marks.parent = cat; marks.material = shade(s, 'holo-ink-' + side, '#0d152b')
      const dancer = merge([
        box(s, 'dancer-core', [0, 0, 0], [.34, .68, .21]),
        box(s, 'dancer-head', [0, .54, 0], [.26, .27, .24]),
        box(s, 'dancer-arm', [.31, .2, 0], [.43, .09, .13]),
        box(s, 'dancer-arm', [-.31, .2, 0], [.43, .09, .13]),
        box(s, 'dancer-leg', [-.12, -.51, 0], [.12, .5, .16]),
        box(s, 'dancer-leg', [.12, -.51, 0], [.12, .5, .16]),
      ])
      this.effect('dancers', dancer, side, COLORS[side < 0 ? 1 : 3]!, [side * 7.2, 1.65, 5.3])
      const lines = Array.from({ length: 4 }, (_, i) => {
        const beam = box(s, 'light-line', [0, i * .31, i * .69], [.027, .027, 7.5])
        beam.rotation.y = side * (.55 + i * .19); return beam
      })
      this.effect('lasers', merge(lines), side, COLORS[side < 0 ? 0 : 2]!, [side * 4.4, 4.7, 4.3])
      const walk = Array.from({ length: 12 }, (_, i) => box(s, 'rail-stitch', [0, 0, i * .82 - 8], [.11, .034, .39]))
      this.effect('runway', merge(walk), side, '#de8bba', [side * 3.7, .035, 0])
    }
    for (let i = 0; i < 3; i++) {
      const ring = MeshBuilder.CreateTorus('neko-chromatic-rings', { diameter: 2.3 + i * 1.2, thickness: .035, tessellation: 40 }, s)
      this.effect('rings', ring, i, COLORS[i]!, [0, 4.9 + i * .65, 2.2])
    }
    this.effect('roof', merge([-1, 1].map(x => box(s, 'ceiling-rib', [x * 7.2, 0, 0], [.18, .085, 18]))), 0, COLORS[0]!, [0, 5.4, 2])
    this.effect('canopy', merge(Array.from({ length: 9 }, (_, i) => box(s, 'interlace', [0, 0, i * 1.7 - 7], [14.5, .04, .065]))), 0, COLORS[1]!, [0, 5.85, 2])
    this.effect('decks', box(s, 'deck-rim', [0, 0, 0], [3.34, .07, .09]), 0, COLORS[2]!, [0, 1.07, 5.39])
    for (let i = 0; i < 24; i++) {
      const a = i * Math.PI / 12
      this.effect('flock', box(s, 'drop-pixel', [0, 0, 0], [.105, .105, .105]), i, COLORS[i % COLORS.length]!, [Math.cos(a) * 5, 4, 4 + Math.sin(a) * 5])
    }
    neonPlaque(s, this.root, 'NEON NEKO UNDERGROUND', [0, 3.35, 9.2], 6.3).isPickable = false
    const bezel = box(s, 'marquee-shadow', [0, 3.36, 9.25], [6.6, 1.58, .09]); bezel.parent = this.root; bezel.material = shade(s, 'marquee-metal', '#543056')
    const back = neonPlaque(s, this.root, 'Back to Chimera Heights', [-2.8, 1.5, -12.4], 2.5, COLORS[0])
    this.actions.set(back, this.leave)
    for (const [i, preset] of (Object.keys(CLUB_PRESETS) as ClubPreset[]).entries()) {
      const plaque = neonPlaque(s, this.root, preset[0]!.toUpperCase() + preset.slice(1), [(i - 1) * 1.03, 1.05, 4.94], .95, COLORS[i]!)
      this.actions.set(plaque, () => {
        this.preset = preset
        try { localStorage.setItem(PRESET_KEY, preset) } catch { /* for this visit only */ }
      })
    }
    for (const [i, knob] of DECK.knobs!.entries()) {
      const button = box(s, 'deck-button', [knob.at[0], knob.at[1], CLUB.decks[2] + knob.at[2]], [.19, .058, .19])
      button.parent = this.root; button.material = shade(s, 'deck-button-' + i, COLORS[i]!)
    }
    this.built = true
  }

  update(on: boolean, rack: EffectRack, eyes: Vector3 | undefined, deltaMs: number) {
    if (on !== this.active) {
      this.active = on
      if (on) {
        if (!this.built) this.build()
        this.root.setEnabled(true)
        this.player.stand(new Vector3(CLUB.origin[0], 0, CLUB.origin[2] + CLUB.decks[2]), Quaternion.Identity())
        this.off = rack.mount(CLUB_FX, ({ values, sound, fired, profile }) => {
          this.values = values
          this.note = profile.reacting && sound.noteSure > .4 ? sound.note : null
          this.tones = profile.reacting ? [sound.sub, sound.bass, sound.low, sound.mid, sound.treble, sound.hitHigh].map(band => band * profile.strength) : []
          if (profile.reacting && sound.events.includes('section')) this.phrase = 1
          this.palette = paletteFor(profile.settings, WORLD_PALETTES.neon)
          this.soft = profile.settings.soft
          if (fired && !this.soft) this.drop = 1
        })
      } else {
        this.root.setEnabled(false); this.player.away(); this.off?.(); this.off = undefined
        this.values = CLUB_REST; this.time = this.drop = this.phrase = 0; this.tones = []; this.note = null
      }
    }
    if (!on) return
    const dt = Math.max(0, Math.min(deltaMs, 100)) * .001, preset = CLUB_PRESETS[this.preset]
    this.time += dt * preset.speed
    this.drop = Math.max(0, this.drop - dt * .58)
    this.phrase = Math.max(0, this.phrase - dt * .32)
    for (const { node, key, rest, tint, paint, index } of this.moved) {
      const v = this.values[key], amt = v * preset.power
      paint.emissiveColor.copyFrom(tint).scaleInPlace(clubGlow(v, preset.power))
      const sway = Math.sin(this.time * 1.7 + index * .63)
      if (key === 'facades') {
        const height = cityBar(this.soft ? v : (this.tones[index] ?? 0) * .68 + v * .32, preset.power)
        node.scaling.y += (height - node.scaling.y) * Math.min(1, dt * 3)
      } else if (key === 'floor') node.position.y = rest[1] + .052 * amt * (.5 + .5 * sway)
      else if (key === 'skyline') node.scaling.y = .45 + .5 * amt
      else if (key === 'rings') {
        node.rotation.z = .20 * sway; node.scaling.setAll(.92 + .2 * amt)
        if (this.note !== null) {
          const [r, g, b] = noteColor(this.note + index * 4, this.palette)
          paint.emissiveColor.set(r, g, b).scaleInPlace(clubGlow(v, preset.power))
        }
      } else if (key === 'holoCats') {
        node.position.y = rest[1] + .17 * sway + .46 * amt; node.rotation.y = .64 * sway + this.phrase * .45 * index
      } else if (key === 'dancers') {
        node.position.x = rest[0] + sway * (.24 + .65 * amt); node.rotation.z = sway * (.2 + this.phrase * .22)
      } else if (key === 'lasers') node.rotation.y = .18 * sway + index * .4 * this.drop * preset.power
      else if (key === 'flock') {
        node.setEnabled(index < (this.soft ? 8 : preset.swarm))
        node.position.y = rest[1] + sway * .20 + 1.2 * amt + this.drop * .8 * preset.power
        node.scaling.setAll(.65 + .47 * amt)
      } else if (key === 'canopy' || key === 'roof') node.position.y = rest[1] + .5 * amt
      else if (key === 'runway') node.scaling.x = .83 + .30 * amt
      else node.scaling.x = .83 + .16 * amt
    }
    this.player.update(eyes, performance.now())
  }

  press(ray: Ray) {
    if (!this.active) return false
    const hit = this.scene.pickWithRay(ray, mesh => this.actions.has(mesh as Mesh))
    if (hit?.pickedMesh && hit.distance <= 8) { this.actions.get(hit.pickedMesh as Mesh)?.(); return true }
    return this.player.press(ray)
  }
}
