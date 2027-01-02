// Virtual circus props, in metres. The torch flame is a static decorative surface.
import { Clay, ball, lathe, rod } from './clay.ts'
import type { Vec3 } from './world.ts'

export const JUGGLING = {
  'juggling-ball': { radius: 0.057, gripToCenter: [0, 0, .043] },
  'juggling-club': { radius: 0.058, gripToCenter: [0, .103, 0] },
  'juggling-torch': { radius: 0.044, gripToCenter: [0, .091, 0] },
} as const satisfies Record<string, { radius: number; gripToCenter: Readonly<Vec3> }>
export type JugglingId = keyof typeof JUGGLING
export const isJuggling = (id: string): id is JugglingId => Object.hasOwn(JUGGLING, id)

export function jugglingShapes() {
  const beanbag = new Clay(), club = new Clay(), torch = new Clay()
  beanbag.add(ball(16, 12), '#c33167', { size: .053, look: 'shine' })
  for (let k = 0; k < 4; k++) {
    const axis = k * Math.PI * .5
    beanbag.add(rod(Array.from({ length: 11 }, (_, i): Vec3 => {
      const a = Math.PI * i / 10
      return [.053 * Math.sin(a) * Math.cos(axis), .053 * Math.cos(a), .053 * Math.sin(a) * Math.sin(axis)]
    }), .0023, 5), k % 2 ? '#fbc047' : '#f7e8ae')
  }
  const onY = { turn: [-Math.PI / 2, 0, 0] as Vec3 }
  club.add(lathe([[0,-.164],[.025,-.162],[.026,-.147],[.016,-.138],[.016,-.062],[.025,-.047],[.051,-.016],[.055,.018],[.049,.065],[.039,.107],[.023,.139],[0,.154]], 16), '#23a79f', { ...onY, look: 'shine' })
  club.add(lathe([[.017,-.136],[.018,-.132],[.018,-.071],[.017,-.068]], 14), '#38293c', onY)
  club.add(lathe([[.053,-.008],[.055,-.002],[.056,.015],[.055,.021]], 16), '#fae593', onY)
  club.add(lathe([[.043,.087],[.042,.096],[.039,.11],[.037,.117]], 16), '#ec6691', onY)
  torch.add(lathe([[0,-.147],[.024,-.145],[.024,-.131],[.017,-.128],[.018,.066],[.038,.076],[.042,.101],[.038,.115],[0,.115]], 14), '#664351', onY)
  torch.add(lathe([[.019,-.127],[.020,-.120],[.020,-.049],[.018,-.044]], 14), '#f0d88a', onY)
  torch.add(lathe([[.039,.092],[.043,.098],[.042,.108],[.038,.115]], 14), '#cf9c47', onY)
  torch.add(lathe([[0,.11],[.031,.113],[.034,.128],[.026,.149],[.016,.158],[0,.191]], 9), '#eb7042', onY)
  torch.add(ball(8, 5), '#f7c358', { at: [.024,.132,0], size: [.010,.022,.013] })
  return { 'juggling-ball': beanbag.lump, 'juggling-club': club.lump, 'juggling-torch': torch.lump }
}

/** Track the speed of a point on the prop above the palm. Subtracting the palm's
 * velocity removes the throw's translation, leaving its wrist-driven tumble. */
export const WRIST_ARM = 0.15
export function wristTumble(up: Vec3, palm: Vec3, above: Vec3): Vec3 {
  const [x, y, z] = above.map((v, i) => (v - palm[i]!) / WRIST_ARM) as Vec3
  const turning: Vec3 = [up[1] * z - up[2] * y, up[2] * x - up[0] * z, up[0] * y - up[1] * x]
  const k = Math.min(1, 24 / (Math.hypot(...turning) || 1))
  return turning.map(v => v * k) as Vec3
}
