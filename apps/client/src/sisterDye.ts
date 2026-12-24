// Saved wardrobe colours on the sisters' own models. Their pictures are flat
// two-tone cloth and hair, so each colour is found by its hue and dyed, folds
// and stitching kept. A channel still at her default leaves the picture as it
// was painted. Pure data, no Babylon.
import { COMPANION_DEFAULTS } from '../../../packages/scene-protocol/companion-appearance.ts'
import type { CompanionSlug } from '../../../packages/scene-protocol/companion-appearance.ts'
import type { PlayerAppearance } from '../../../packages/scene-protocol/player-appearance.ts'

type Channel = 'hair' | 'outfit' | 'gloves'
/** What to dye in one picture: cloth of one hue, or whatever is nearly black (her dark hair, not its silver). */
type Rule = { channel: Channel; hue: number | 'dark'; light: number }
export type Dye = { hue: number | 'dark'; light: number; color: [number, number, number] }

/** By material name in tools/sisters-set. `light` is the painted colour's own brightness, 0 to 255. */
const RULES: Record<CompanionSlug, Record<string, Rule[]>> = {
  serendipity: {
    suit: [{ channel: 'outfit', hue: 275, light: 64 }, { channel: 'gloves', hue: 178, light: 147 }],
    boots: [{ channel: 'outfit', hue: 275, light: 51 }, { channel: 'gloves', hue: 178, light: 120 }],
    'face-back': [{ channel: 'gloves', hue: 183, light: 65 }],
    hair: [{ channel: 'hair', hue: 'dark', light: 13 }],
  },
  sabrina: {
    suit: [{ channel: 'outfit', hue: 345, light: 35 }],
    boots: [{ channel: 'gloves', hue: 350, light: 45 }],
    'face-back': [{ channel: 'outfit', hue: 340, light: 32 }],
    hair: [{ channel: 'hair', hue: 14, light: 64 }],
  },
}

/** The dyes a look needs, by material; none where she keeps her own colours. */
export function dyesFor(slug: CompanionSlug, look: PlayerAppearance): Map<string, Dye[]> {
  const own = COMPANION_DEFAULTS[slug], out = new Map<string, Dye[]>()
  for (const [material, rules] of Object.entries(RULES[slug])) {
    const dyes = rules.filter(rule => look[rule.channel].toLowerCase() !== own[rule.channel].toLowerCase()).map(rule => {
      const hex = parseInt(look[rule.channel].slice(1), 16)
      return { hue: rule.hue, light: rule.light, color: [hex >> 16, hex >> 8 & 255, hex & 255] as [number, number, number] }
    })
    if (dyes.length) out.set(material, dyes)
  }
  return out
}

const ramp = (value: number, from: number, to: number) => Math.max(0, Math.min(1, (value - from) / (to - from)))

/** Dye RGBA pixels in place, from one pixel up to another. */
export function dyePixels(pixels: Uint8Array | Uint8ClampedArray, dyes: readonly Dye[], from = 0, to = pixels.length / 4) {
  for (let i = from * 4; i < to * 4; i += 4) {
    const r = pixels[i]!, g = pixels[i + 1]!, b = pixels[i + 2]!
    const most = Math.max(r, g, b), spread = most - Math.min(r, g, b)
    if (!most) continue
    const light = r * .3 + g * .59 + b * .11
    const hue = !spread ? 0 : 60 * (most === r ? ((g - b) / spread + 6) % 6 : most === g ? (b - r) / spread + 2 : (r - g) / spread + 4)
    let red = r, green = g, blue = b
    for (const dye of dyes) {
      const share = dye.hue === 'dark' ? 1 - ramp(light, 45, 110)
        : (1 - ramp(Math.abs((hue - dye.hue + 540) % 360 - 180), 22, 40)) * ramp(spread / most, .2, .38)
      if (!share) continue
      // Half the painted shading on near-black, where a small step is a large ratio.
      const shade = dye.hue === 'dark' ? .5 + .5 * Math.min(2.4, light / dye.light) : Math.min(1.8, light / dye.light)
      red += (dye.color[0] * shade - red) * share
      green += (dye.color[1] * shade - green) * share
      blue += (dye.color[2] * shade - blue) * share
    }
    pixels[i] = Math.min(255, red); pixels[i + 1] = Math.min(255, green); pixels[i + 2] = Math.min(255, blue)
  }
}
