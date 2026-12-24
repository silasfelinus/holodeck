// The three fights of the Superfamous city: who comes, how they move and what
// every power does to them. The rules are pure (packages/superfamous/fight.ts and
// places.ts); this draws them and passes on what fire, fists, taxis, holes and
// shouts have hit. Animals in the zoo can be hit too, and that is the point: don't.
import type { AbstractMesh } from '@babylonjs/core'
import type { Part, Vec3 } from '../../../packages/superfamous/plan.ts'
import { FIGHT, FOES, Fight, GIRTH } from '../../../packages/superfamous/fight.ts'
import type { AnimalKind, Foe, FoeKind, How } from '../../../packages/superfamous/fight.ts'
import { PLACE_IDS } from '../../../packages/superfamous/places.ts'
import type { Place, PlaceId } from '../../../packages/superfamous/places.ts'
import type { Candidate } from '../../../packages/superfamous/loose.ts'
import { FAME } from '../../../packages/superfamous/slots.ts'
import { breathOn } from '../../../packages/superfamous/powers.ts'
import type { ActHost } from './cityActs'

const part = (shape: Part['shape'], at: Vec3, size: Vec3, color: string, look: Part['look'] = 'plain', more: Partial<Part> = {}): Part => ({ shape, at, size, color, look, seed: 5, ...more })
const both = (make: (s: number) => Part[]) => [-1, 1].flatMap(make)
/** Fronts are toward plus z. */
const BODIES: Record<FoeKind, Part[]> = {
  // They were somebody once, and dressed for it.
  zombie: [
    ...both(s => [part('tube', [s * 0.16, 0, 0], [0.24, 0.82, 0.24], '#2f2a4a'), part('ball', [s * 0.16, -0.02, 0.08], [0.26, 0.18, 0.42], '#171228')]),
    part('box', [0, 0.78, 0], [0.62, 0.68, 0.36], '#3a3560'), part('wedge', [0, 0.82, 0.17], [0.3, 0.6, 0.08], '#e8e0d0', 'plain', { roll: Math.PI }), part('box', [0, 1.33, 0.2], [0.26, 0.1, 0.06], '#ff4f9a'), part('box', [-0.2, 0.86, 0.185], [0.16, 0.2, 0.03], '#8fbf7a'),
    part('ball', [0, 1.4, 0.03], [0.46, 0.5, 0.46], '#8fc47c'), part('ball', [0, 1.68, -0.05], [0.5, 0.26, 0.48], '#5a3a5e'), part('box', [0.12, 1.84, 0.02], [0.08, 0.16, 0.1], '#5a3a5e', 'plain', { roll: -0.5 }),
    ...both(s => [part('ball', [s * 0.12, 1.6, 0.21], [0.17, 0.15, 0.08], '#ffe94a', 'glow'), part('ball', [s * 0.12, 1.65, 0.25], [0.05, 0.05, 0.04], '#120626')]), part('box', [0, 1.49, 0.22], [0.22, 0.05, 0.06], '#3a1a2a'), part('box', [0.05, 1.5, 0.25], [0.05, 0.05, 0.03], '#fff6e0'),
  ],
  // Origin story pending.
  mutant: [
    ...both(s => [part('tube', [s * 0.42, 0, 0], [0.42, 0.75, 0.42], '#6a3fa0', 'plain', { top: 1.2 }), part('ball', [s * 0.45, -0.02, 0.14], [0.5, 0.26, 0.66], '#8fe04a')]),
    part('ball', [0, 0.5, 0], [1.6, 1.5, 1.35], '#7f4fc0'), part('ball', [0, 0.72, 0.36], [1.05, 0.95, 0.75], '#b6f05a'), part('ball', [0, 1.45, 0.1], [0.95, 0.72, 0.85], '#7f4fc0'),
    ...([[-0.27, 1.78, 0.42, 0.26], [0.27, 1.74, 0.42, 0.22], [0, 1.98, 0.36, 0.32]] as const).flatMap(([x, y, z, w]) => [part('ball', [x, y, z], [w, w, w * 0.7], '#fff8d0', 'glow'), part('ball', [x, y + w * 0.3, z + w * 0.3], [w * 0.4, w * 0.4, w * 0.2], '#c01040')]),
    part('box', [0, 1.52, 0.5], [0.62, 0.12, 0.1], '#2a0c3a'), ...[-0.2, -0.07, 0.06, 0.19].map(x => part('cone', [x, 1.55, 0.54], [0.08, 0.13, 0.08], '#ffffff', 'plain', { top: 0 })),
    ...[0, 1, 2, 3].map(i => part('cone', [0, 1.75 - i * 0.32, -0.45 - i * 0.07], [0.3, 0.46, 0.2], '#ff7ac0', 'plain', { top: 0, tip: -0.7 })), part('tube', [0.3, 1.95, -0.1], [0.12, 0.5, 0.12], '#8fe04a', 'plain', { roll: -0.4 }), part('ball', [0.45, 2.36, -0.1], [0.26, 0.26, 0.26], '#a4ff4a', 'glow'),
  ],
  mite: [],
  // Tourists. They would like one of each to take home.
  alien: [
    ...[0, 1, 2].map(i => part('tube', [Math.sin(i * 2.094) * 0.2, 0, Math.cos(i * 2.094) * 0.2], [0.12, 0.6, 0.12], '#4fd0c0', 'plain', { yaw: i * 2.094, tip: -0.3, top: 1.4 })),
    part('ball', [0, 0.42, 0], [0.72, 0.62, 0.6], '#ff8a3b'), ...[[-0.2, 0.7, 0.25], [0.18, 0.6, 0.27], [0, 0.85, 0.22], [0.25, 0.85, 0.1]].map(([x, y, z]) => part('ball', [x!, y!, z!], [0.14, 0.14, 0.08], '#ffe94a')), part('box', [0.02, 0.58, 0.34], [0.24, 0.17, 0.12], '#2a2140'), part('tube', [0.02, 0.62, 0.42], [0.1, 0.1, 0.1], '#5fe0e6', 'glow', { tip: Math.PI / 2 }),
    part('ball', [0, 0.92, 0], [0.7, 0.62, 0.62], '#4fd0c0'), part('ball', [0, 1.06, 0.2], [0.46, 0.38, 0.26], '#ffffff', 'glow'), part('ball', [0, 1.15, 0.31], [0.17, 0.22, 0.09], '#7a1fd0'),
    ...both(s => [part('tube', [s * 0.2, 1.45, 0], [0.05, 0.3, 0.05], '#4fd0c0', 'plain', { roll: -s * 0.4 }), part('ball', [s * 0.27, 1.68, 0], [0.14, 0.14, 0.14], '#ff4fd8', 'glow')]), part('tube', [0, 1.46, 0], [0.62, 0.05, 0.62], '#ffd9a0'), part('tube', [0, 1.5, 0], [0.36, 0.14, 0.36], '#ffd9a0'),
  ],
}
/** Arms swing by themselves, about their shoulders. */
const ARMS: Record<FoeKind, { at: Vec3; parts: Part[] }> = {
  zombie: { at: [0, 1.32, 0.05], parts: both(s => [part('box', [s * 0.36, -0.09, 0.3], [0.17, 0.17, 0.62], '#3a3560'), part('ball', [s * 0.36, -0.1, 0.72], [0.18, 0.18, 0.24], '#8fc47c')]) },
  mutant: { at: [0, 1.2, 0.1], parts: both(s => [part('tube', [s * 0.86, -0.75, 0.2], [0.3, 0.95, 0.3], '#7f4fc0', 'plain', { roll: s * 0.35, tip: -0.5, top: 0.8 }), part('ball', [s * 1.0, -0.9, 0.45], [0.46, 0.46, 0.46], '#8fe04a'), part('tube', [s * 0.7, 0.1, 0.35], [0.14, 0.7, 0.14], '#b6f05a', 'plain', { roll: -s * 0.9, tip: 0.4 })]) },
  mite: { at: [0, 0, 0], parts: [] },
  alien: { at: [0, 0.85, 0.05], parts: [...both(s => [part('tube', [s * 0.38, -0.22, 0.16], [0.1, 0.5, 0.1], '#4fd0c0', 'plain', { tip: 1.1, roll: s * 0.3 })]), part('tube', [0.42, -0.02, 0.36], [0.12, 0.42, 0.12], '#c9d2e8', 'plain', { tip: Math.PI / 2 }), part('ball', [0.42, 0.1, 0.62], [0.18, 0.18, 0.18], '#ff4fd8', 'glow')] },
}
const ANIMALS: Record<AnimalKind, Part[]> = {
  elephant: [
    ...both(s => [part('tube', [s * 0.5, 0, 0.6], [0.52, 1.1, 0.52], '#9aa6c8'), part('tube', [s * 0.5, 0, -0.6], [0.52, 1.1, 0.52], '#9aa6c8')]), part('ball', [0, 0.75, -0.05], [1.9, 1.7, 2.4], '#a9b5d6'), part('ball', [0, 1.35, 1.1], [1.25, 1.2, 1.1], '#a9b5d6'),
    ...both(s => [part('ball', [s * 0.82, 1.35, 0.95], [0.9, 1.15, 0.22], '#c3a9d0', 'plain', { yaw: s * 0.5 }), part('ball', [s * 0.3, 2.02, 1.56], [0.17, 0.2, 0.1], '#120626')]), ...[0, 1, 2, 3].map(i => part('ball', [0, 1.35 - i * 0.29, 1.66 + Math.sin(i * 0.8) * 0.16], [0.42 - i * 0.05, 0.42, 0.42 - i * 0.05], '#a9b5d6')), part('ball', [0, 2.42, 0.95], [0.5, 0.18, 0.4], '#ff5fa2'),
  ],
  giraffe: [
    ...both(s => [part('tube', [s * 0.32, 0, 0.5], [0.22, 1.5, 0.22], '#ffc85a'), part('tube', [s * 0.32, 0, -0.5], [0.22, 1.5, 0.22], '#ffc85a')]), part('ball', [0, 1.25, 0], [1, 0.95, 1.7], '#ffc85a'), part('tube', [0, 1.8, 0.75], [0.36, 2, 0.36], '#ffc85a', 'plain', { tip: 0.22, top: 0.8 }), part('ball', [0, 3.6, 1.1], [0.44, 0.42, 0.75], '#ffc85a'),
    ...both(s => [part('ball', [s * 0.17, 3.86, 1.2], [0.12, 0.14, 0.1], '#120626'), part('tube', [s * 0.1, 3.95, 0.95], [0.06, 0.24, 0.06], '#8a5a2a'), part('ball', [s * 0.1, 4.14, 0.95], [0.12, 0.12, 0.12], '#8a5a2a')]), ...([[0.44, 1.6, 0.3], [-0.44, 1.7, -0.1], [0.42, 1.55, -0.45], [-0.4, 1.5, 0.5], [0.12, 2.5, 0.95], [-0.12, 3, 1.05]] as const).map(([x, y, z]) => part('ball', [x, y, z], [0.24, 0.3, 0.34], '#b0702a')),
  ],
  penguin: [part('ball', [0, 0.05, 0], [0.62, 0.95, 0.56], '#2a2e52'), part('ball', [0, 0.1, 0.09], [0.48, 0.76, 0.46], '#ffffff'), part('ball', [0, 0.8, 0.02], [0.42, 0.4, 0.42], '#2a2e52'), part('cone', [0, 0.9, 0.22], [0.12, 0.22, 0.12], '#ff9a2b', 'plain', { tip: Math.PI / 2, top: 0 }), ...both(s => [part('ball', [s * 0.1, 1, 0.19], [0.1, 0.12, 0.05], '#ffffff', 'glow'), part('ball', [s * 0.34, 0.3, 0], [0.12, 0.52, 0.3], '#2a2e52'), part('ball', [s * 0.15, 0, 0.12], [0.22, 0.08, 0.32], '#ff9a2b')]), part('wedge', [0, 0.74, 0.24], [0.24, 0.1, 0.08], '#ff3b5c')],
  flamingo: [...both(s => [part('tube', [s * 0.1, 0, 0], [0.05, 0.85, 0.05], '#ff7a9a')]), part('ball', [0, 0.75, -0.05], [0.5, 0.48, 0.8], '#ff8fc0'), part('tube', [0, 1.05, 0.3], [0.1, 0.7, 0.1], '#ff8fc0', 'plain', { tip: 0.25 }), part('ball', [0, 1.66, 0.42], [0.22, 0.22, 0.28], '#ff8fc0'), part('cone', [0, 1.72, 0.58], [0.1, 0.24, 0.1], '#2a2140', 'plain', { tip: 2.2, top: 0 }), ...both(s => [part('ball', [s * 0.1, 1.76, 0.48], [0.05, 0.06, 0.04], '#120626')])],
}
BODIES.mite = BODIES.mutant; ARMS.mite = ARMS.mutant
const LINES: Record<PlaceId, { begins: string; gone: string[]; hurt: string }> = {
  graves: { begins: 'The famous dead want a comeback.', gone: ['Cancelled. Again.', 'Rest is a career move.', 'No encore.'], hurt: 'Autograph hunters.' },
  lab: { begins: 'Side effects may include them.', gone: ['Back to the drawing board.', 'Origin story over.', 'Not peer reviewed.'], hurt: 'That will need a rinse.' },
  zoo: { begins: 'Aliens, here for the animals. Do not hit the animals!', gone: ['No souvenirs.', 'Visiting hours are over.', 'One star, would not abduct again.'], hurt: 'Tourists.' },
}

export class CityFights {
  run: Fight | null = null
  /** Nobody moves while a visitor is choosing powers. */
  paused = false
  private meshes?: { bodies: Record<'zombie' | 'mutant' | 'alien', AbstractMesh[]>; arms: Record<'zombie' | 'mutant' | 'alien', AbstractMesh[]>; animals: { mesh: AbstractMesh; kind: AnimalKind }[]; shots: Record<'bone' | 'slime' | 'zap', AbstractMesh[]>; frost: AbstractMesh[]; saucer: AbstractMesh }
  private readonly ran = new Map<number, number>()
  private hover: Vec3 = [0, 17, -129]
  constructor(private readonly host: ActHost, private readonly places: readonly Place[]) {}
  *build(): Generator<void> {
    const { host } = this, off = (list: AbstractMesh[]) => { for (const mesh of list) mesh.setEnabled(false); return list }
    const bodies = {} as Record<'zombie' | 'mutant' | 'alien', AbstractMesh[]>, arms = {} as typeof bodies
    for (const kind of ['zombie', 'mutant', 'alien'] as const) { bodies[kind] = off(host.thing(kind, BODIES[kind], FIGHT.slots)); arms[kind] = off(host.thing(kind + '-arms', ARMS[kind].parts, FIGHT.slots)); yield }
    const herd: AnimalKind[] = ['elephant', 'giraffe', 'penguin', 'penguin', 'flamingo', 'flamingo'], made = {} as Record<AnimalKind, AbstractMesh[]>
    for (const kind of ['elephant', 'giraffe', 'penguin', 'flamingo'] as const) made[kind] = off(host.thing(kind, ANIMALS[kind], herd.filter(k => k === kind).length))
    const used: Partial<Record<AnimalKind, number>> = {}, animals = herd.map(kind => { const n = used[kind] ?? 0; used[kind] = n + 1; return { mesh: made[kind][n]!, kind } })
    yield
    const shots = {
      bone: off(host.thing('bone', [part('tube', [0, -0.2, 0], [0.09, 0.4, 0.09], '#fff6e0'), ...both(s => [part('ball', [s * 0.06, 0.12, 0], [0.13, 0.13, 0.13], '#fff6e0'), part('ball', [s * 0.06, -0.26, 0], [0.13, 0.13, 0.13], '#fff6e0')])], 7)),
      slime: off(host.thing('slimeball', [part('ball', [0, -0.18, 0], [0.36, 0.36, 0.36], '#a4ff4a', 'glow'), part('ball', [0, -0.12, -0.2], [0.22, 0.22, 0.4], '#6fd02a', 'glow')], 7)), zap: off(host.thing('zapball', [part('ball', [0, -0.13, 0], [0.26, 0.26, 0.26], '#ffffff', 'glow'), part('ring', [0, -0.03, 0], [0.5, 0.06, 0], '#ff4fd8', 'glow')], 7)),
    }
    const frost = off(host.thing('frost', [0, 1, 2, 3, 4, 5].map(i => part('cone', [Math.sin(i * 1.05) * 0.42, 0, Math.cos(i * 1.05) * 0.42], [0.36, 0.7 + (i % 3) * 0.35, 0.36], i % 2 ? '#d8f6ff' : '#9fe0ff', 'glow', { top: 0, yaw: i * 1.05, tip: 0.22 })), FIGHT.slots))
    const saucer = off(host.thing('saucer', [part('ball', [0, 0, 0], [7, 1.3, 7], '#8d9ac0'), part('ball', [0, 0.5, 0], [3, 2.2, 3], '#5fe0e6', 'glow'), part('ring', [0, 0.45, 0], [6.6, 0.24, 0], '#ff4fd8', 'glow'), part('tube', [0, -0.1, 0], [2.2, 0.2, 2.2], '#b8ff6a', 'glow'), ...[0, 1, 2, 3, 4, 5].map(i => part('ball', [Math.sin(i * 1.05) * 2.7, 0.05, Math.cos(i * 1.05) * 2.7], [0.5, 0.4, 0.5], '#ffe94a', 'glow'))], 1))[0]!
    this.meshes = { bodies, arms, animals, shots, frost, saucer }
  }
  has(game: string): game is PlaceId { return (PLACE_IDS as readonly string[]).includes(game) }
  begin(id: PlaceId, seed: number): Fight {
    this.run = new Fight(this.places.find(p => p.id === id)!, this.host.solids, seed); this.ran.clear()
    return this.run
  }
  line(id: PlaceId) { return LINES[id].begins }
  end() { this.run = null; this.host.field.marks.length = 0; this.show(0, [0, 0, 0]) }

  // --- what hits them ----------------------------------------------------------
  /** Everyone here as something that can be hit or picked up. */
  /** How small one of them is drawn, on the way down a black hole. */
  shrunk: (id: number) => number = () => 1
  near(): Candidate[] {
    const { run } = this
    if (!run) return []
    return [...run.standing().map(f => ({ kind: 'foe', index: f.id, at: this.heart(f), size: FOES[f.kind].wide })), ...run.animals.filter(a => a.mood !== 'taken' && a.mood !== 'lifted').map(a => ({ kind: 'animal', index: a.id, at: [a.at[0], a.at[1] + GIRTH[a.kind].up, a.at[2]] as Vec3, size: GIRTH[a.kind].wide }))]
  }
  private heart(f: Foe): Vec3 { return [f.at[0], f.at[1] + (f.mood === 'lie' ? 0.35 : f.mood === 'held' ? 0 : FOES[f.kind].tall * 0.55), f.at[2]] }
  foes(): { id: number; at: Vec3 }[] { return this.run?.standing().filter(f => f.mood !== 'held').map(f => ({ id: f.id, at: this.heart(f) })) ?? [] }
  hit(what: { kind: string; index: number }, much: number, way: Vec3, how: How) { if (what.kind === 'animal') this.run?.hurtAnimal(what.index); else this.run?.hit(what.index, much, way, how) }
  /** Everything within so many metres. Animals run from noise and cold, but it does them no harm. */
  around(at: Vec3, radius: number, each: (id: number, way: Vec3) => void) { for (const foe of this.foes()) { const way: Vec3 = [foe.at[0] - at[0], 0, foe.at[2] - at[2]]; if (Math.hypot(way[0], foe.at[1] - at[1], way[2]) < radius) each(foe.id, way) } }
  shouted(eyes: Vec3, look: Vec3, power: number) { this.around(eyes, 10 + power * 14, (id, way) => { const long = Math.hypot(way[0], way[2]) || 1; if ((way[0] * look[0] + way[2] * look[2]) / long > 0.5) this.run?.hit(id, 0.8 + power * 1.6, way, 'shout') }) }
  breathed(from: Vec3, way: Vec3) { for (const foe of this.foes()) if (breathOn(from, way, foe.at)) this.run?.freeze(foe.id, 4) }
  frozen(at: Vec3) { this.around(at, 20, id => this.run?.freeze(id, 6)) }
  stone(at: readonly [number, number]) { this.around([at[0], 1, at[1]], 2.3, (id, way) => this.run?.hit(id, 4, way, 'stone')) }
  /** Somebody fast went through, or came down among them. */
  bowled(eyes: Vec3, speed: Vec3, now: number, landed: Vec3 | null) {
    if (!this.run) return
    if (landed) this.around([landed[0], landed[1] + 0.9, landed[2]], 2.6, (id, way) => this.run!.hit(id, 3, way, 'leap'))
    if (Math.hypot(speed[0], speed[2]) < 11) return
    this.around([eyes[0], eyes[1] - 0.6, eyes[2]], 1.9, id => { if (now - (this.ran.get(id) ?? -9) < 0.6) return; this.ran.set(id, now); this.run!.hit(id, 3, speed, 'run'); this.host.haptic('left', 0.7); this.host.haptic('right', 0.7) })
  }

  // --- a frame -------------------------------------------------------------------
  /** Whether it ended, and with what. `ouch` shakes whoever was hit. */
  step(seconds: number, now: number, eyes: Vec3, tall: number, ouch: () => void, shove: (from: Vec3) => void): number | null {
    const { run, host } = this
    if (!run) return null
    if (this.paused) { this.show(now, eyes); return null }
    const { audio } = host, lines = LINES[run.place.id]
    let score: number | null = null
    for (const event of run.step(seconds, eyes, tall)) switch (event.kind) {
      case 'wave': host.say(event.wave === 1 ? lines.begins : `Wave ${event.wave}.`, event.wave === 1 ? 4 : 2); audio.growl(); break
      case 'cleared': host.say(`Wave ${event.wave} is over. One life back.`, 2.6); audio.fanfare(); break
      case 'rises': case 'again': for (let i = 0; i < 12; i++) host.spark([event.foe.at[0] + (Math.random() - 0.5), 0.1, event.foe.at[2] + (Math.random() - 0.5)], [(Math.random() - 0.5) * 2, 1 + Math.random() * 3, (Math.random() - 0.5) * 2], run.place.id === 'graves' ? [0.45, 0.32, 0.3] : run.place.id === 'lab' ? [0.5, 0.9, 0.2] : [0.9, 0.35, 0.85], 0.2, 0.8, 1); if (event.kind === 'again') host.say('They get up again. Finish them down there, or use fire.', 3); break
      case 'hit': case 'falls': audio.thump(0.9, 2); this.burst(event.foe, 10); break
      case 'gone': audio.pop(); host.famous(FAME.foe); this.burst(event.foe, 26); if (run.score % 5 === 0) host.say(lines.gone[Math.floor(run.score / 5) % lines.gone.length]!, 1.6); break
      case 'splits': audio.splat(); break
      case 'shoots': audio.line(); break
      case 'splash': for (let i = 0; i < 8; i++) host.spark(event.at, [(Math.random() - 0.5) * 4, Math.random() * 3, (Math.random() - 0.5) * 4], event.shot.kind === 'zombie' ? [0.9, 0.85, 0.7] : event.shot.kind === 'alien' ? [1, 0.4, 0.9] : [0.55, 1, 0.25], 0.14, 0.5, 1); break
      case 'hurt': ouch(); shove(event.from); host.say(lines.hurt, 1.4); break
      case 'beams': audio.bend(true); host.say('They are taking one! Stop them.', 2); break
      case 'saved': audio.chime(6); host.say('Put down gently. Good.', 1.6); break
      case 'taken': ouch(); audio.bend(false); host.say(`They took the ${event.animal.kind}.`, 2.4); break
      case 'animal': ouch(); audio.squeak(); host.say(`Not the ${event.animal.kind}!`, 2.4); for (let i = 0; i < 10; i++) host.spark([event.animal.at[0], 1.6, event.animal.at[2]], [(Math.random() - 0.5) * 3, 2, (Math.random() - 0.5) * 3], [1, 0.9, 0.3], 0.12, 0.8, 1); break
      case 'over': score = event.score
    }
    host.field.marks = this.near().filter(c => c.kind === 'animal' || run.foes.find(f => f.id === c.index)?.mood !== 'held').map(c => ({ id: c.kind === 'animal' ? -1 - c.index : c.index, at: c.at, radius: c.size + 0.25 }))
    this.show(now, eyes)
    return score
  }
  private burst(foe: Foe, count: number) {
    const tone: Vec3 = foe.kind === 'zombie' ? [0.55, 0.8, 0.45] : foe.kind === 'alien' ? [1, 0.45, 0.85] : [0.6, 1, 0.25], [x, y, z] = this.heart(foe)
    for (let i = 0; i < count; i++) this.host.spark([x + (Math.random() - 0.5) * 0.6, y + (Math.random() - 0.5) * 0.8, z + (Math.random() - 0.5) * 0.6], [(Math.random() - 0.5) * 6 + foe.push[0] * 0.4, Math.random() * 4, (Math.random() - 0.5) * 6 + foe.push[2] * 0.4], i % 4 ? tone : [1, 0.85, 0.4], 0.13, 0.7, 1)
  }
  private show(now: number, eyes: Vec3) {
    const m = this.meshes
    if (!m) return
    const { run } = this, set = (mesh: AbstractMesh, on: boolean) => { if (mesh.isEnabled(false) !== on) mesh.setEnabled(on) }, used = { zombie: 0, mutant: 0, alien: 0 }
    let cold = 0
    for (const foe of run?.foes ?? []) {
      const kind = foe.kind === 'mite' ? 'mutant' : foe.kind, n = used[kind]++, body = m.bodies[kind][n], arms = m.arms[kind][n]
      if (!body || !arms) continue
      set(body, true); set(arms, true)
      const { tall, rises, pace } = FOES[foe.kind], big = (foe.kind === 'mite' ? 0.42 : 1) * (foe.mood === 'held' ? this.shrunk(foe.id) : 1), step = now * pace * 3.4 + foe.id * 1.7, going = foe.mood === 'walk'
      let y = 0, tip = 0, roll = 0, reach = Math.sin(step * 0.5) * 0.1
      if (foe.mood === 'rise') { const t = Math.min(1, foe.t / rises); y = -tall * (1 - t); reach = -0.9 * (1 - t); roll = Math.sin(now * 14) * 0.05 }
      if (going) { y = Math.abs(Math.sin(step)) * (foe.kind === 'zombie' ? 0.05 : 0.13); roll = Math.sin(step) * (foe.kind === 'zombie' ? 0.13 : 0.07); tip = foe.kind === 'zombie' ? 0.1 : 0.04 }
      if (foe.mood === 'strike') { const t = Math.min(1, foe.t / FIGHT.windup); tip = -0.25 + t * 0.6; reach = -1.2 + t * 1.7 }
      if (foe.mood === 'lie') { tip = -Math.PI / 2; y = 0.24; reach = foe.t > FIGHT.lies - 1.5 ? Math.sin(now * 26) * 0.25 : 0 }
      if (foe.mood === 'beam') reach = -0.7 + Math.sin(now * 9) * 0.1
      if (foe.mood === 'held') { tip = Math.sin(now * 5 + foe.id) * 0.5; roll = now * 2; reach = Math.sin(now * 20) * 0.6; y = -tall * 0.5 }
      const [x, , z] = foe.at, base = foe.at[1] + y, a = ARMS[foe.kind].at
      body.position.set(x, base, z); body.rotation.set(tip, foe.yaw, roll); body.scaling.setAll(big)
      // Shoulders go where the body's leaning takes them.
      const up = a[1] * big, out = a[2] * big, cy = Math.cos(tip) * up - Math.sin(tip) * out, cz = Math.sin(tip) * up + Math.cos(tip) * out
      arms.position.set(x + Math.sin(foe.yaw) * cz, base + cy, z + Math.cos(foe.yaw) * cz); arms.rotation.set(tip + reach, foe.yaw, roll); arms.scaling.setAll(big)
      if (foe.mood === 'frozen') { const f = m.frost[cold++]; if (f) { set(f, true); f.position.set(x, 0, z); f.rotation.y = foe.id; f.scaling.set(1 + FOES[foe.kind].wide, tall * 0.6, 1 + FOES[foe.kind].wide) } }
    }
    for (const kind of ['zombie', 'mutant', 'alien'] as const) for (let i = used[kind]; i < FIGHT.slots; i++) { set(m.bodies[kind][i]!, false); set(m.arms[kind][i]!, false) }
    for (let i = cold; i < m.frost.length; i++) set(m.frost[i]!, false)
    m.animals.forEach(({ mesh }, i) => {
      const animal = run?.animals[i], on = !!animal && animal.mood !== 'taken'
      set(mesh, on)
      if (!on) return
      const running = animal!.mood === 'flee', up = animal!.mood === 'lifted', step = now * (running ? 11 : 4) + i
      mesh.position.set(animal!.at[0], animal!.at[1] + (up ? Math.sin(now * 3) * 0.1 : Math.abs(Math.sin(step)) * (running ? 0.16 : 0.04)), animal!.at[2]); mesh.rotation.set(up ? Math.sin(now * 2.3) * 0.25 : 0, animal!.yaw + (up ? now : 0), up ? Math.sin(now * 1.9) * 0.2 : Math.sin(step) * 0.04)
      if (!up) return
      for (let k = 0; k < 3; k++) { const a = Math.random() * 6.28, r = 1.5; this.host.spark([animal!.at[0] + Math.sin(a) * r, Math.random() * 3, animal!.at[2] + Math.cos(a) * r], [0, 7, 0], [0.75, 1, 0.4], 0.09, 1.3) }
    })
    for (const [name, kinds] of [['bone', ['zombie']], ['slime', ['mutant', 'mite']], ['zap', ['alien']]] as const) { const list = run?.shots.filter(s => (kinds as readonly string[]).includes(s.kind)) ?? []; m.shots[name].forEach((mesh, i) => { const s = list[i]; set(mesh, !!s); if (s) { mesh.position.set(...s.at); mesh.rotation.set(now * 9, Math.atan2(s.way[0], s.way[2]), 0) } }) }
    // The saucer drifts over whoever is being lifted, and otherwise over the fountain.
    const zoo = run?.place.id === 'zoo'
    set(m.saucer, zoo)
    if (zoo) { const lifted = run!.animals.find(a => a.mood === 'lifted'), to = lifted?.at ?? [Math.sin(now * 0.2) * 14, 0, -129 + Math.cos(now * 0.17) * 8]; this.hover = [this.hover[0] + (to[0]! - this.hover[0]) * 0.03, 15 + Math.sin(now) * 0.5, this.hover[2] + (to[2]! - this.hover[2]) * 0.03]; m.saucer.position.set(...this.hover); m.saucer.rotation.set(Math.sin(now * 0.8) * 0.08, now * 0.7, Math.cos(now * 0.9) * 0.08) }
    void eyes
  }
}
