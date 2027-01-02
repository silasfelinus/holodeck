import { ball, Clay, lathe } from './clay.ts'
import type { Vec3 } from './world.ts'

export const MAGIC_TOYS = ['magic-hat', 'stage-puffer'] as const
export type MagicToy = typeof MAGIC_TOYS[number]
export const isMagicToy = (id: string): id is MagicToy => id === 'magic-hat' || id === 'stage-puffer'
export type MagicShape = MagicToy
export const HAT_OPENING: Vec3 = [0, .155, .102]
export const PUFF_TIP: Vec3 = [0, .045, .165]

/** Hand coordinates in hat-model space. Reach through the brim, not its sides or base. */
export function reachesHat([x,y,z]: Vec3): boolean {
  return y >= HAT_OPENING[1] - .065 && y <= HAT_OPENING[1] + .068 &&
    Math.hypot(x-HAT_OPENING[0],z-HAT_OPENING[2]) < .095
}

export function magicShapes(): Record<MagicShape, Clay['lump']> {
  const hat=new Clay(), wand=new Clay()
  const up: Vec3 = [-Math.PI/2,0,0], hatAt: Vec3 = [0,0,HAT_OPENING[2]]
  const purple='#30203e', pink='#c84b89', lining='#8e2b62', gold='#e6bc53'
  const hatPiece=(profile: readonly (readonly [number,number])[], color: string) =>
    hat.add(lathe(profile, 20), color, { at:hatAt,turn:up })
  // Upside down, as they are held for this: the crown in the hand, the brim round an actual hollow opening.
  hatPiece([[0,-.03],[.108,-.03],[.119,-.021],[.113,.02],[.108,.08],[.109,.128],[.118,.145],[.15,.147],[.18,.155],[.189,.166],[.184,.169],[.15,.16],[.118,.157],[.1,.15]],purple)
  hatPiece([[.101,.151],[.097,.1],[.1,.0],[0,-.004]],lining)
  hatPiece([[.109,.084],[.1145,.087],[.1145,.126],[.11,.131]],pink)
  hatPiece([[.182,.155],[.193,.162],[.195,.171],[.187,.174],[.18,.168]],gold)
  hat.add(ball(9,6),gold,{ at:[0,.107,-.013],size:.016,look:'shine' })
  wand.add(lathe([[0,-.11],[.029,-.106],[.029,-.095],[.022,-.087],[.02,.075],[.029,.095],[.041,.115],[.043,.152],[.03,.169],[0,.173]],13),purple,{at:[0,.045,0]})
  for(const z of [-.071,-.049,-.027]) wand.add(lathe([[.021,z],[.025,z+.004],[.023,z+.011]],10),pink,{at:[0,.045,0]})
  wand.add(ball(10,7),gold,{at:[0,.045,.161],size:[.032,.032,.019],look:'shine'})
  return {'magic-hat':hat.lump,'stage-puffer':wand.lump}
}
