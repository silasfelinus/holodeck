// Draws the sky (Conductor holodeck t-105): skyShader's one fragment shader is
// rendered into an equirectangular texture, and a dome that follows the camera
// shows it. The dome is an ordinary unlit mesh with no post-processing pass.
// Until the shader is ready, or if it cannot compile on this device, nothing
// is drawn and the room's flat background colour shows as it always did.
import { Color3, Color4, Effect, Mesh, ProceduralTexture, StandardMaterial, Texture, Vector2, VertexData } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import { SKY_PRESETS } from '../../../packages/scene-protocol/sky'
import type { SkyPreset } from '../../../packages/scene-protocol/sky'
import { SKY_FRAGMENT, SKY_SHADER_NAME } from './skyShader'
import { SKY_TIERS } from './skyModel'
import type { SkyFrame } from './skyModel'

/** Latitude rings and longitude segments: 2,304 triangles, one draw call. */
const RINGS = 24
const SEGMENTS = 48
const RADIUS = 900
const VOICES = ['skyVoiceA', 'skyVoiceB', 'skyVoiceC'] as const

/** u is longitude 0..1, v is latitude 0 (straight down) .. 1 (straight up): the mapping skyShader expects. */
export function domeData(radius = RADIUS) {
  const positions: number[] = [], uvs: number[] = [], indices: number[] = []
  for (let ring = 0; ring <= RINGS; ring++) {
    const v = ring / RINGS
    const lat = (v - 0.5) * Math.PI
    for (let segment = 0; segment <= SEGMENTS; segment++) {
      const u = segment / SEGMENTS
      const lon = u * Math.PI * 2
      positions.push(radius * Math.cos(lat) * Math.cos(lon), radius * Math.sin(lat), radius * Math.cos(lat) * Math.sin(lon))
      uvs.push(u, v)
    }
  }
  const row = SEGMENTS + 1
  for (let ring = 0; ring < RINGS; ring++) for (let segment = 0; segment < SEGMENTS; segment++) {
    const a = ring * row + segment, b = a + 1, c = a + row, d = c + 1
    indices.push(a, c, b, b, c, d)
  }
  const data = new VertexData()
  data.positions = positions; data.uvs = uvs; data.indices = indices
  return data
}

export class SkyDome {
  private readonly mesh: Mesh
  private readonly material: StandardMaterial
  private texture?: ProceduralTexture
  private tier = -1
  private visible = false
  private readonly times = new Vector2(0, 0)
  private readonly seeds = new Vector2(0, 0)
  private readonly tint = new Color3(0, 0, 0)
  private readonly pulse = new Color4(0, 0, 0, 0)
  private readonly tone = new Color4(0, 0, 0, 0)
  private readonly song = new Color4(0, 0, 0, 0)
  private readonly voices = [new Color3(), new Color3(), new Color3()] as const
  /** True once the shader has compiled and the first sky has been drawn into the texture. */
  ready = false

  constructor(private readonly scene: Scene) {
    Effect.ShadersStore[SKY_SHADER_NAME + 'PixelShader'] = SKY_FRAGMENT
    Effect.ShadersStore[SKY_SHADER_NAME + 'FragmentShader'] = SKY_FRAGMENT
    this.mesh = new Mesh('sky-dome', scene)
    domeData().applyToMesh(this.mesh)
    this.mesh.infiniteDistance = true
    this.mesh.isPickable = false
    this.mesh.checkCollisions = false
    this.mesh.alwaysSelectAsActiveMesh = true
    this.mesh.applyFog = false
    this.material = new StandardMaterial('sky-dome', scene)
    this.material.disableLighting = true
    this.material.backFaceCulling = false
    this.material.diffuseColor = Color3.Black()
    this.material.specularColor = Color3.Black()
    this.material.emissiveColor = Color3.Black()
    this.material.fogEnabled = false
    this.mesh.material = this.material
    this.mesh.setEnabled(false)
  }

  get step() { return this.tier }

  /** Rebuild the sky texture at a detail step (skyModel SKY_TIERS). */
  setTier(tier: number) {
    const next = Math.max(0, Math.min(SKY_TIERS.length - 1, Math.round(tier)))
    if (next === this.tier && this.texture) return
    const before = this.tier < 0 ? undefined : SKY_TIERS[this.tier]!
    const now = SKY_TIERS[next]!
    this.tier = next
    if (this.texture && before && before.width === now.width && before.height === now.height) {
      this.texture.refreshRate = now.every
      this.texture.setFloat('skyOctaves', now.octaves)
      return
    }
    const old = this.texture
    const texture = new ProceduralTexture('sky', { width: now.width, height: now.height }, SKY_SHADER_NAME, this.scene, null, false)
    texture.wrapU = Texture.CLAMP_ADDRESSMODE
    texture.wrapV = Texture.CLAMP_ADDRESSMODE
    texture.refreshRate = now.every
    // Every uniform is named before the effect is first built, or it would be left out of it.
    texture.setVector2('skyTimes', this.times)
    texture.setVector2('skySeeds', this.seeds)
    texture.setColor3('skyTint', this.tint)
    texture.setColor4('skyPulse', this.pulse)
    texture.setColor4('skyTone', this.tone)
    texture.setColor4('skySong', this.song)
    VOICES.forEach((name, i) => texture.setColor3(name, this.voices[i]!))
    for (const name of ['skyFlow', 'skyPresetA', 'skyPresetB', 'skyBlend', 'skyHue', 'skyMorph']) texture.setFloat(name, 0)
    texture.setFloat('skyVivid', 1)
    texture.setFloat('skyOctaves', now.octaves)
    texture.isEnabled = this.visible
    this.texture = texture
    this.material.emissiveTexture = texture
    this.ready = false
    texture.onGeneratedObservable.addOnce(() => { if (this.texture === texture) this.ready = true })
    old?.dispose()
  }

  setVisible(visible: boolean) {
    this.visible = visible
    this.mesh.setEnabled(visible)
    if (this.texture) this.texture.isEnabled = visible
  }

  /**
   * One frame. `from` and `to` are the two skies of a cross-fade (the same sky
   * when none is running); `blend` is how far into the new one, 0..1. `hue` is the
   * palette rotation both show, already gliding.
   * `glow` is the dome's brightness, 1 at rest, and takes effect this frame
   * even when the texture itself is redrawn only every few frames.
   */
  draw(from: { preset: SkyPreset; frame: SkyFrame }, to: { preset: SkyPreset; frame: SkyFrame }, blend: number,
    tint: readonly [number, number, number], hue: number, glow = 1) {
    const texture = this.texture
    if (!texture || !this.visible) return
    this.times.set(from.frame.time, to.frame.time)
    this.seeds.set(from.frame.seed, to.frame.seed)
    this.tint.set(tint[0], tint[1], tint[2])
    const mix = (a: number, b: number) => a + (b - a) * blend
    this.pulse.set(mix(from.frame.pulse[0], to.frame.pulse[0]), mix(from.frame.pulse[1], to.frame.pulse[1]),
      mix(from.frame.pulse[2], to.frame.pulse[2]), mix(from.frame.pulse[3], to.frame.pulse[3]))
    this.tone.set(mix(from.frame.tone[0], to.frame.tone[0]), mix(from.frame.tone[1], to.frame.tone[1]),
      mix(from.frame.tone[2], to.frame.tone[2]), mix(from.frame.tone[3], to.frame.tone[3]))
    this.song.set(mix(from.frame.song[0], to.frame.song[0]), mix(from.frame.song[1], to.frame.song[1]),
      mix(from.frame.song[2], to.frame.song[2]), mix(from.frame.song[3], to.frame.song[3]))
    // Both skies of a cross-fade hear the same chord.
    this.voices.forEach((voice, i) => voice.set(...to.frame.voices[i]!))
    texture.setFloat('skyPresetA', SKY_PRESETS.indexOf(from.preset))
    texture.setFloat('skyPresetB', SKY_PRESETS.indexOf(to.preset))
    texture.setFloat('skyBlend', blend)
    texture.setFloat('skyFlow', mix(from.frame.flow, to.frame.flow))
    texture.setFloat('skyHue', hue)
    texture.setFloat('skyMorph', mix(from.frame.morph, to.frame.morph))
    texture.setFloat('skyVivid', mix(from.frame.vivid, to.frame.vivid))
    texture.level = glow
  }

  dispose() {
    this.texture?.dispose()
    this.material.dispose()
    this.mesh.dispose()
  }
}
