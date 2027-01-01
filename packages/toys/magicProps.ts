import { ball, Clay, lathe, rod } from './clay.ts'
import type { Vec3 } from './world.ts'

export const MAGIC_TOYS = ['magic-hat', 'stage-puffer'] as const
export type MagicToy = typeof MAGIC_TOYS[number]
export const isMagicToy = (id: string): id is MagicToy => id === 'magic-hat' || id === 'stage-puffer'
export const GIFTS = ['hat-rabbit', 'hat-roses', 'hat-moon'] as const
export type Gift = typeof GIFTS[number]
export type MagicShape = MagicToy | Gift
export const HAT_OPENING: Vec3 = [0, .155, .102]
export const PUFF_TIP: Vec3 = [0, .045, .165]

/** Hand coordinates in hat-model space. Reach through the brim, not its sides or base. */
export function reachesHat([x,y,z]: Vec3): boolean {
  return y >= HAT_OPENING[1] - .065 && y <= HAT_OPENING[1] + .068 &&
    Math.hypot(x-HAT_OPENING[0],z-HAT_OPENING[2]) < .095
}

/** Shuffle the whole small set before each round, with no repeat across round boundaries. */
export class MagicDeck {
  private bag: Gift[] = []
  private last?: Gift
  private readonly rand: () => number
  constructor(rand = Math.random) { this.rand = rand }
  draw(): Gift {
    if (!this.bag.length) {
      this.bag = [...GIFTS]
      for (let i=this.bag.length-1; i>0; i--) {
        const j = Math.floor(this.rand()*(i+1))
        ;[this.bag[i],this.bag[j]] = [this.bag[j]!,this.bag[i]!]
      }
      if (this.bag[0] === this.last) [this.bag[0],this.bag[1]]=[this.bag[1]!,this.bag[0]!]
    }
    return this.last = this.bag.shift()!
  }
}

export function magicShapes(): Record<MagicShape, Clay['lump']> {
  const hat=new Clay(), wand=new Clay(), rabbit=new Clay(), roses=new Clay(), moon=new Clay()
  const up: Vec3 = [-Math.PI/2,0,0], hatAt: Vec3 = [0,0,HAT_OPENING[2]]
  const purple='#30203e', pink='#c84b89', gold='#e6bc53', cream='#f9ead4'
  const hatPiece=(profile: readonly (readonly [number,number])[], color: string) =>
    hat.add(lathe(profile, 20), color, { at:hatAt,turn:up })
  // An actual hollow opening; the lower grip supports its base from underneath.
  hatPiece([[0,-.025],[.122,-.025],[.175,-.012],[.177,.003],[.163,.012],[.101,.014],[.106,.05],[.11,.127],[.12,.155],[.101,.155],[.101,.132],[.091,.016],[0,.016]],purple)
  hatPiece([[.11,.108],[.116,.14],[.119,.149]],pink)
  hatPiece([[.12,.15],[.121,.154],[.114,.159],[.102,.157]],gold)
  hat.add(ball(9,6),gold,{ at:[0,.125,-.007],size:.016,look:'shine' })
  wand.add(lathe([[0,-.11],[.029,-.106],[.029,-.095],[.022,-.087],[.02,.075],[.029,.095],[.041,.115],[.043,.152],[.03,.169],[0,.173]],13),purple,{at:[0,.045,0]})
  for(const z of [-.071,-.049,-.027]) wand.add(lathe([[.021,z],[.025,z+.004],[.023,z+.011]],10),pink,{at:[0,.045,0]})
  wand.add(ball(10,7),gold,{at:[0,.045,.161],size:[.032,.032,.019],look:'shine'})
  rabbit.add(ball(12,8),cream,{ at:[0,.045,0],size:[.063,.08,.045] }).add(ball(12,8),cream,{ at:[0,.114,-.018],size:[.057,.054,.041] })
  for(const side of [-1,1]) {
    rabbit.add(ball(9,6),cream,{at:[side*.032,.184,-.013],size:[.018,.052,.014],turn:[0,0,-side*.14]})
    rabbit.add(ball(8,6),pink,{at:[side*.033,.191,-.026],size:[.009,.037,.005],turn:[0,0,-side*.14]})
    rabbit.add(ball(7,5),purple,{at:[side*.025,.125,-.054],size:.009})
    rabbit.add(ball(8,6),cream,{at:[side*.04,-.013,-.025],size:[.027,.02,.039]})
  }
  rabbit.add(ball(7,5),pink,{at:[0,.104,-.059],size:[.013,.008,.007]})
  rabbit.add(ball(8,6),'#45babb',{at:[0,.063,-.036],size:[.031,.01,.012]})
  for (const [x,y,z] of [[-.047,.126,.01],[.01,.169,.021],[.054,.117,-.008]] as const) {
    roses.add(rod([[0,-.015,0],[x*.7,y*.6,z],[x,y,z]],.005,6),'#2b965c')
    for(let i=0;i<5;i++) {const a=i*Math.PI*.4; roses.add(ball(7,5),'#b93a67',{at:[x+Math.cos(a)*.022,y,z+Math.sin(a)*.021],size:[.021,.019,.017],turn:[0,a,0]})}
    roses.add(ball(8,5),'#ef78a1',{at:[x,y+.008,z],size:.021})
  }
  roses.add(ball(8,6),gold,{at:[0,.017,0],size:[.03,.007,.013]})
  const arc=Array.from({length:19},(_,i):Vec3=>{const a=(i/18)*3.95+.54;return [Math.cos(a)*.064,.079+Math.sin(a)*.074,0]})
  moon.add(rod(arc,arc.map((_,i)=>.004+Math.sin(Math.PI*i/18)*.025),9),gold,{look:'shine'})
  moon.add(ball(9,6),'#61cbb4',{at:[.046,.108,-.009],size:.018})
  return {'magic-hat':hat.lump,'stage-puffer':wand.lump,'hat-rabbit':rabbit.lump,'hat-roses':roses.lump,'hat-moon':moon.lump}
}
