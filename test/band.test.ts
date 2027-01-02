// The women of Monstrique on stage (Conductor holodeck t-184), on made-up music
// and on the sisters' bones, which are the bones Meshy's rig gives the band too.
// How fur, coats and gowns take it still needs their own models and eyes.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { BAND, Band, DANCE_BONES, DanceRig, GUITAR, HAND, HAND_MIC, KEYBOARD, LEFT, LOWERS, RIGHT, SIGNATURES, STAND_MIC, UPPERS, WAYS, atEase, buildOf, memberStyle } from '../packages/choreography/index.ts'
import type { Booking, Job, Performer } from '../packages/choreography/index.ts'
import { turned, leaning } from '../packages/choreography/quat.ts'
import type { RestBone } from '../packages/choreography/rig.ts'
import { B } from '../packages/choreography/pose.ts'
import { SILENCE } from '../packages/resonance/index.ts'
import type { Resonance, ResonanceEvent } from '../packages/resonance/index.ts'

const RIGS = JSON.parse(readFileSync(new URL('./fixtures/sister-rigs.json', import.meta.url), 'utf8')) as Record<'serendipity' | 'sabrina', RestBone[]>
const rigFor = (i = 0) => DanceRig.read(RIGS[i % 2 ? 'sabrina' : 'serendipity'], 0.01)!
const at = (rig: DanceRig, bone: typeof DANCE_BONES[number]) => rig.places[DANCE_BONES.indexOf(bone)]!
const apart = (a: readonly number[], b: readonly number[]) => Math.hypot(...a.map((v, i) => v - b[i]!))
function perform(band: Band, seconds: number, each: (t: number) => void, { bpm = 120, intensity = (_: number) => 0.6, events = [] as [number, ResonanceEvent][], fps = 72 } = {}) {
  let beats = 0
  for (let f = 0; f < seconds * fps; f++) {
    const t = f / fps; beats += bpm / 60 / fps
    band.update({ ...SILENCE, active: 1, calm: 0, bpm, beatSure: 0.8, beatPhase: beats % 1, beatCount: Math.floor(beats), intensity: intensity(t), events: events.filter(([when]) => when > t - 1 / fps && when <= t).map(([, name]) => name) } as Resonance, true, 1000 / fps)
    each(t)
  }
}
const now = (p: Performer) => p.dancer.now!

test('any number of them perform together: one, a quartet, all eleven', () => {
  for (const lineup of [['siobhan'], ['draculina', 'roxie', 'coral', 'siobhan'], BAND] as const) {
    const band = new Band(lineup.map(who => ({ who })), 3), seen = lineup.map(() => new Set<string>())
    perform(band, 40, t => { if (t > 5) band.performers.forEach((p, i) => { seen[i]!.add(now(p).lower + now(p).upper); assert.ok(p.pose.every(Number.isFinite)) }) }, { fps: 36 })
    assert.equal(band.dancing, 1); for (const s of seen) assert.ok(s.size >= 3)
  }
  assert.throws(() => new Band([]), RangeError)
})

test('each keeps to the steps her clothes and her instrument leave her, however loud it gets', () => {
  const pairs = new Set(UPPERS.filter(m => m.pair).map(m => m.id))
  for (const loud of [0.05, 0.5, 1]) {
    const band = new Band(BAND.map(who => ({ who })), 17)
    perform(band, 300, t => {
      if (t < 5) return
      for (const p of band.performers) {
        const { lower, upper } = now(p)
        assert.ok(WAYS[p.who].steps.includes(lower), `${p.who} does ${lower}`)
        if (p.job) assert.ok(!pairs.has(upper), `${p.who} needs both hands for ${upper}`)
        if (p.job?.rooted) assert.ok(!['spin', 'hair-toss', 'sink-and-rise'].includes(now(p).moment ?? ''), `${p.who} leaves her place for ${now(p).moment}`)
      }
    }, { fps: 12, intensity: () => loud, events: [30, 70, 110, 150, 190, 230, 270].map(s => [s, s % 20 ? 'drop' : 'section']) })
  }
  for (const who of BAND) { const style = memberStyle(who); assert.ok(LOWERS.every(m => !style.likes(m) || WAYS[who].steps.includes(m.id)), who) }
})

test('a drop is each woman’s own signature, and it can be asked for', () => {
  const band = new Band(BAND.map(who => ({ who })), 8); let marks: (string | null)[] = []
  perform(band, 24, t => { if (Math.abs(t - 21.3) < 0.007) marks = band.performers.map(p => now(p).moment) }, { events: [[21, 'drop']] })
  assert.deepEqual(marks, BAND.map(who => SIGNATURES[who].id))
  assert.equal(new Set(marks).size, BAND.length)
  const one = new Band([{ who: 'roxie' }], 2); let low = Infinity, free = 1
  perform(one, 20, t => { const p = one.performers[0]!; if (Math.abs(t - 10) < 0.007) p.sign(Math.round(one.clock.count)); if (t > 10 && t < 14) { low = Math.min(low, p.hands[RIGHT].much); assert.equal(p.hands[LEFT].much, 1) } if (t > 19) free = p.hands[RIGHT].much })
  assert.equal(low, 0, 'the windmill lets go of the strings'); assert.equal(free, 1, 'and comes back to them')
})

test('hands are where the instrument is, on both builds', () => {
  const jobs: [Job, (rig: DanceRig, p: Performer) => void][] = [
    [HAND_MIC, (rig, p) => {
      const { pose } = p, head = leaning(pose[B.hYaw]!, pose[B.hPitch]!, pose[B.hRoll]!), lips = p.build.lips.map((v, i) => turned(head, p.build.lips)[i]! + at(rig, 'Head')[i]!)
      // A spin turns her head with the rest of her, which this does not follow.
      if (Math.abs(pose[B.turn]!) < 1e-6) assert.ok(apart(at(rig, 'RightHand'), lips) < 0.36, 'the mic is at her mouth')
      assert.deepEqual(HAND_MIC.prop(p.build, p.hands).at, p.hands[RIGHT].at, 'and in her hand')
    }],
    [STAND_MIC, (rig, p) => {
      const mic = p.build, lips = [0, mic.skull + mic.lips[1], mic.ahead + mic.lips[2]], head = leaning(p.pose[B.hYaw]!, p.pose[B.hPitch]!, p.pose[B.hRoll]!), here = turned(head, mic.lips).map((v, i) => v + at(rig, 'Head')[i]!)
      assert.ok(apart(here, lips) < 0.2, `her mouth is ${apart(here, lips).toFixed(2)} m from the mic`)
    }],
    [GUITAR, rig => { const [l, r] = [at(rig, 'LeftHand'), at(rig, 'RightHand')]; assert.ok(apart(l, r) > 0.3 && apart(l, r) < 0.85, 'one on the neck, one on the strings: ' + apart(l, r)) }],
    [KEYBOARD, (rig, p) => { for (const hand of ['LeftHand', 'RightHand'] as const) { const y = at(rig, hand)[1]; assert.ok(y > 0.97 * p.build.hips && y < 1.13 * p.build.hips, 'over the keys: ' + y) } }],
  ]
  for (const i of [0, 1]) for (const [job, check] of jobs) {
    const rig = rigFor(i), band = new Band([{ who: 'siobhan', job, build: buildOf(rig) } satisfies Booking], 5), [p] = band.performers as [Performer]
    perform(band, 60, t => {
      if (t < 5 || p.dancer.marking(band.clock.count)) return
      rig.solve(p.pose, p.hands, p.build.narrow); check(rig, p)
      for (const side of job.busy) {
        // The wrist is as far from the thing as the grip says: nothing was out of reach.
        const hold = p.hands[side], wrist = at(rig, side === LEFT ? 'LeftHand' : 'RightHand')
        if (!hold.on && hold.much === 1) assert.ok(Math.abs(apart(wrist, hold.at) - (hold.grip ?? HAND)) < 0.02, `${job.id}: ${side ? 'right' : 'left'} hand ${(apart(wrist, hold.at) * 100).toFixed(0)} cm away`)
        assert.ok(rig.turns.every(q => q.every(Number.isFinite)))
      }
    }, { fps: 36 })
  }
})

test('nobody jerks, goes through the floor or puts a hand through her own head', () => {
  for (const [i, who] of BAND.entries()) for (const bpm of [84, 138]) {
    const rig = rigFor(i), band = new Band([{ who, build: buildOf(rig) }], i + bpm), [p] = band.performers as [Performer], last: Record<string, number[]> = {}
    perform(band, 50, t => {
      rig.solve(p.pose, p.hands, p.build.narrow)
      for (const bone of ['Hips', 'Head', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot'] as const) {
        const here = [...at(rig, bone)], most = bone.endsWith('Hand') ? 9.8 : bone.endsWith('Foot') ? 4.5 : 2.8
        if (last[bone] && t > 4) { const speed = apart(here, last[bone]!) * 72; assert.ok(speed < most, `${who} at ${bpm}: ${bone} ${speed.toFixed(1)} m/s at ${t.toFixed(2)} in ${now(p).moment ?? now(p).upper}`) }
        last[bone] = here
      }
      if (t < 4) return
      for (const toe of ['LeftToeBase', 'RightToeBase'] as const) assert.ok(at(rig, toe)[1] > 0, who + ': toes through the floor')
      const head = at(rig, 'Head')
      for (const hand of ['LeftHand', 'RightHand'] as const) assert.ok(apart(at(rig, hand), [head[0], head[1] + 0.1, head[2] + 0.03]) > 0.12, `${who}: ${hand} in her head at ${t.toFixed(2)} in ${now(p).moment ?? now(p).upper}`)
    }, { bpm, intensity: t => t < 15 ? 0.3 : 0.95, events: [[16, 'drop'], [27, 'section'], [36, 'drop']] })
  }
})

test('someone made with her feet together does not stand with her legs crossed', () => {
  // Draculina's legs as Meshy made them: both start from nearly the middle.
  const slim = RIGS.sabrina.map(b => b.name === 'LeftUpLeg' || b.name === 'RightUpLeg' ? { ...b, position: [b.position[0] * 0.3, b.position[1], b.position[2]] as [number, number, number] } : b)
  for (const [bones, narrow] of [[RIGS.serendipity, 0.09], [RIGS.sabrina, 0.09], [slim, null]] as const) {
    const rig = DanceRig.read(bones, 0.01)!, build = buildOf(rig)
    if (narrow !== null) assert.equal(build.narrow, narrow, 'the sisters stand as they always did')
    rig.solve(atEase(), [], build.narrow)
    assert.ok(at(rig, 'LeftFoot')[0] - at(rig, 'RightFoot')[0] > 0.15, 'feet ' + (at(rig, 'LeftFoot')[0] - at(rig, 'RightFoot')[0]).toFixed(2) + ' m apart')
  }
})

test('they do not move alike: Siobhan bounces most, Cleo least', () => {
  const band = new Band([{ who: 'siobhan' }, { who: 'cleo' }, { who: 'vixie' }, { who: 'coral' }], 12), moved = [0, 0, 0, 0], was = [0, 0, 0, 0]
  perform(band, 120, t => { band.performers.forEach((p, i) => { const y = p.pose[B.py]!; if (t > 6) moved[i]! += Math.abs(y - was[i]!); was[i] = y }) }, { fps: 36 })
  assert.ok(moved[0]! > moved[2]! && moved[2]! > moved[1]! * 2, moved.map(m => m.toFixed(1)).join(' '))
})
