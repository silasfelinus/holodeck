// Theatre screens for the music worlds (Conductor resonance-worlds t-020): where they hang and
// what they hide, the light of the film, what follows a music video, and their page on the tablet.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ABYSSAL, DREAM_THEATRE, NEON, SUNSET, DEFAULT_SCREENS, EFFECT_WORLDS, FAERIE, FilmLight, LOOKS, MAX_BRIGHTNESS_SWING, MUSIC_VIDEO, PlayOn, SCREEN_EFFECTS, SCREEN_SHAPES, axes, hangScreens, hereSpot, hushOf, isScreenSpot, meetsScreen, parseSettings, pictureSize, spotFor,
} from '../packages/resonance/index.ts'
import { projectionScreens } from '../packages/resonance/screens.ts'
import type { ScreenShape, Vec3 } from '../packages/resonance/index.ts'
import { POSTS, ground } from '../packages/abyssal/plan.ts'
import { PODIUMS } from '../packages/neon/plan.ts'
import { POSTS as SCENERY, deckAt } from '../packages/dream-theatre/plan.ts'
import { ROCKS as BEACH_ROCKS, TOWER, ground as sand } from '../packages/sunset/plan.ts'
import { CALLS } from '../packages/sunset/signs.ts'
import { LEAVES, OAK, TREES, ground as glenFloor } from '../packages/faerie/plan.ts'
import { EffectProfiles } from '../apps/client/src/effectProfiles.ts'
import { EffectsTablet } from '../apps/client/src/effectsTablet.ts'

const WIDE = 16 / 9, SEA = ABYSSAL.screens!, GLEN = FAERIE.screens!, CLUB = NEON.screens!
/** What may stand before a screen in each world: its ground, and posts from one height to another. A lantern on its vine is no wider than a hand, and may. */
const OUTDOORS = [
  { screens: SEA, ground, posts: POSTS },
  { screens: GLEN, ground: glenFloor, posts: [...TREES.map(t => ({ at: [t.at[0], t.at[2]], radius: 0.85 * t.size, from: 0, to: 14 })), ...LEAVES.map(l => ({ at: [l.at[0], l.at[2]], radius: 0.8 * l.size, from: l.at[1] - 0.6 * l.size, to: l.at[1] + 0.6 * l.size })), { at: [OAK.at[0], OAK.at[2]], radius: OAK.radius, from: 0, to: 14 }, { at: [0, 1], radius: 0.7, from: 0, to: 1.1 }] },
  // Its wall and speakers are in neon-life.test.ts.
  { screens: CLUB, ground: () => 0, posts: PODIUMS.map(p => ({ at: [p.at[0], p.at[2]], radius: p.radius, from: 0, to: p.high })) },
  { screens: DREAM_THEATRE.screens!, ground: deckAt, posts: SCENERY },
  { screens: SUNSET.screens!, ground: sand, posts: [...BEACH_ROCKS.map(r => ({ at: [r.at[0], r.at[2]], radius: Math.min(r.size[0], r.size[2]), from: 0, to: r.at[1] + r.size[1] * 0.7 })), { at: [TOWER.at[0], TOWER.at[2]], radius: 1.7, from: 0, to: 4.9 }, { at: [CALLS.at[0], CALLS.at[2]], radius: 1.3, from: 0, to: 3.3 }] },
] as const

test('in every world with screens, each hangs clear of the ground with nothing before it, whatever its shape and size', () => {
  const worlds = EFFECT_WORLDS.filter(w => w.screens)
  assert.deepEqual(OUTDOORS.map(o => o.screens), worlds.map(w => w.screens)); assert.deepEqual(worlds.map(w => w.id), ['abyssal', 'faerie', 'neon', 'theatre', 'sunset'], 'a new world comes with its own way of being looked at here')
  for (const world of worlds) assert.ok(world.controls.includes('screen'), world.id)
  for (const { screens, ground, posts } of OUTDOORS) for (const spot of screens.spots) for (const shape of spot.shapes) for (const screenSize of [0, 0.6, 1]) for (const aspect of [WIDE, 4 / 3, 2.39]) {
    const poses = hangScreens(spot, { screenShape: shape, screenSize }, aspect, ground), name = [spot.id, shape, screenSize].join(' ')
    assert.equal(poses.length, { one: 1, three: 3, round: 6 }[shape], name)
    for (const pose of poses) {
      const { across, up } = axes(pose), eyes: Vec3 = shape === 'round' ? [spot.ring!.middle[0], spot.eyes[1], spot.ring!.middle[2]] : spot.eyes
      for (const u of [-1, -0.5, 0, 0.5, 1]) for (const v of [-1, 0, 1]) {
        const at = pose.position.map((c, i) => c + across[i]! * u * pose.width / 2 + up[i]! * v * pose.height / 2) as Vec3
        assert.ok(at[1] - ground(at[0], at[2]) > 0.2, name + ' ' + pose.id + ' touches the ground')
        for (let t = 0.02; t < 1; t += 0.02) {
          const [x, y, z] = spot.eyes.map((e, i) => e + (at[i]! - e) * t) as Vec3
          assert.ok(y > ground(x, z), name + ' ' + pose.id + ' is behind a rise')
          for (const post of posts) assert.ok(Math.hypot(x - post.at[0], z - post.at[1]) >= post.radius || y < post.from || y > post.to, name + ' ' + pose.id + ' is behind a pillar')
        }
      }
      // Looked at squarely, and pressed where it is.
      const way = pose.position.map((c, i) => c - eyes[i]!) as Vec3, far = Math.hypot(...way), ray = way.map(v => v / far) as Vec3
      assert.ok(Math.abs(meetsScreen(pose, eyes, ray) - far) < 1e-6, name); assert.equal(meetsScreen(pose, eyes, ray.map(v => -v) as Vec3), Infinity)
      const beside = pose.position.map((c, i) => c + across[i]! * pose.width * 0.52 - eyes[i]!) as Vec3
      assert.equal(meetsScreen(pose, eyes, beside), Infinity, name)
    }
    // Side by side, and none over another.
    for (const [i, a] of poses.entries()) for (const b of poses.slice(i + 1)) assert.ok(Math.hypot(...a.position.map((c, k) => c - b.position[k]!)) > (a.width + b.width) / 2 * 0.86, name + ' ' + a.id + ' ' + b.id)
  }
})
test('a picture keeps its shape, and a screen has no bars', () => {
  for (const [aspect, w, h] of [[WIDE, 8, 4.5], [2, 8, 4], [1, 4.5, 4.5], [0.75, 3.375, 4.5]] as const) { const size = pictureSize(aspect, 8); assert.ok(Math.abs(size.width - w) < 1e-9 && Math.abs(size.height - h) < 1e-9, String(aspect)) }
  for (const odd of [0, NaN, -1, Infinity]) assert.deepEqual(pictureSize(odd, 8), { width: 8, height: 4.5 })
})
test('a place of one\'s own is kept, and counts only where it was made', () => {
  const spot = hereSpot('abyssal', [1.234, 2.5, -7.77], 7), found = spotFor(SEA, 'abyssal', spot)
  assert.ok(isScreenSpot(spot), spot); assert.equal(parseSettings({ screenSpot: spot }).screenSpot, spot)
  assert.equal(found.id, 'here'); assert.deepEqual(found.eyes, [1.2, 2.5, -7.8])
  const [pose] = hangScreens(found, DEFAULT_SCREENS, WIDE, ground)
  assert.ok(Math.abs(Math.sin(pose!.yaw - 7)) < 0.02 && pose!.pitch > 0, 'before whoever hung it, and a little up')
  assert.equal(spotFor(SEA, 'other', spot).id, 'hall'); assert.equal(spotFor(SEA, 'abyssal', 'gone').id, 'hall'); assert.equal(spotFor(SEA, 'abyssal', 'edge').id, 'edge')
  for (const far of [[999.94, 0, -999.94], [0, 0, 0]] as Vec3[]) for (const yaw of [-Math.PI, 0, Math.PI, 40]) assert.ok(isScreenSpot(hereSpot('abyssal', far, yaw)), hereSpot('abyssal', far, yaw))
  for (const bad of ['here:', 'here:abyssal:a,b,c,d', 'A', 'x'.repeat(40), 3, null]) assert.equal(isScreenSpot(bad), false)
})

const frame = (paint: (x: number, y: number) => [number, number, number]) => { const [w, h] = LOOKS, out: number[] = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out.push(...paint(x, y), 255); return out }
test('the light of a film follows its colours and never flashes, however the film does', () => {
  const light = new FilmLight(), white = frame(() => [255, 255, 255]), black = frame(() => [0, 0, 0])
  // A strobe of ten a second, for five seconds, at 72 frames a second.
  let most = 0, worst = 0
  const seen: number[] = []
  for (let i = 0; i < 360; i++) { if (i % 4 === 0) light.sees(Math.floor(i / 7.2) % 2 ? white : black); light.update(true, false, 1000 / 72); seen.push(light.tone[0]); if (i > 72) { const last = seen.slice(-24); worst = Math.max(worst, Math.max(...last) - Math.min(...last)) } most = Math.max(most, light.tone[0]) }
  assert.ok(worst < 0.2 && worst < MAX_BRIGHTNESS_SWING, 'a third of a second never sees more than a shade: ' + worst); assert.ok(most < 0.75, String(most))
  const calm = new FilmLight(); calm.sees(white); for (let i = 0; i < 36; i++) calm.update(true, true, 1000 / 72)
  assert.ok(calm.tone[0] < 0.25, 'and with reduced flashing it is slower yet')
  // A red left and a blue right, each on its own side.
  const both = new FilmLight(); both.sees(frame(x => x < 4 ? [255, 0, 0] : [0, 0, 255])); for (let i = 0; i < 300; i++) both.update(true, false, 14)
  const [left, right] = both.edges; assert.ok(left[0] > 0.9 && left[2] < 0.1 && right[2] > 0.9 && right[0] < 0.1, JSON.stringify(both.edges))
  for (let i = 0; i < 600; i++) both.update(false, false, 14)
  assert.equal(both.showing, 0); assert.ok(both.tone.every(v => v < 0.01), 'out')
  both.sees([]); assert.deepEqual([hushOf(0, 1), hushOf(1, 0), hushOf(1, 1)], [1, 1, 0.55])
})
test('what a screen adds is small', () => {
  const sum = (key: 'draws' | 'triangles') => SCREEN_EFFECTS.reduce((all, e) => all + e.cost[key], 0)
  assert.ok(sum('draws') <= 2 && sum('triangles') < 400)
})

test('one music video follows another: the next, or a surprise that does not come round before all have', () => {
  const ids = ['a', 'b', 'c', 'd', 'e'].map(letter => letter.repeat(64)), [a, b, c, , e] = ids as [string, string, string, string, string], play = new PlayOn(() => 7)
  assert.deepEqual([play.next('v', ids, a, 'next'), play.next('v', ids, e, 'next'), play.next('v', ids, a, 'stop'), play.next('v', [a], a, 'shuffle'), play.next('v', ids, 'gone', 'next')], [b, null, null, null, a])
  let now = c; const met: string[] = []
  for (let i = 0; i < 25; i++) { const next = play.next('v', ids, now, 'shuffle')!; assert.notEqual(next, now); met.push(next); now = next }
  for (const id of ids) assert.ok(met.filter(m => m === id).length >= 3, id + ': ' + met.join(''))
  assert.ok(MUSIC_VIDEO < 20 * 60, 'an episode is not one')
})

test('its page on the tablet: on and off, how many, where, how large and dark, and what follows', () => {
  let here = 0
  const p = new EffectProfiles(undefined), tablet = new EffectsTablet(p, { snapshot: () => ({ enabled: true, offsetMs: 0 }) as never, activate() {} })
  tablet.screenHere = () => { here++ }
  p.enter(ABYSSAL)
  const press = (page: 'effects' | 'effects-screen', id: string) => { const v = tablet.view(page), b = v.buttons.find(x => x.id === id) ?? v.bars.find(x => x.id === id)!; return tablet.press(page, b.x + b.width / 2, b.y + b.height / 2) }
  assert.equal(press('effects', 'go|effects-screen'), 'effects-screen')
  assert.equal(p.resolved().screen, false, 'nobody finds one hanging that they did not ask for')
  press('effects-screen', 'turn|screen'); assert.equal(p.resolved().screen, true)
  press('effects-screen', 'turn|screen'); assert.equal(p.resolved().screen, false)
  press('effects-screen', 'screen|shape-three'); assert.deepEqual([p.resolved().screen, p.resolved().screenShape], [true, 'three'], 'choosing one switches it on')
  press('effects-screen', 'screen|spot-temple'); assert.equal(p.resolved().screenSpot, 'temple')
  const shapes = SCREEN_SHAPES.filter((shape: ScreenShape) => !tablet.view('effects-screen').buttons.find(b => b.id === 'screen|shape-' + shape)!.disabled)
  assert.deepEqual(shapes, ['one'], 'there is room for one there')
  press('effects-screen', 'up|screenSize'); press('effects-screen', 'set|screenDark'); press('effects-screen', 'screen|after')
  assert.deepEqual([p.resolved().screenSize, p.resolved().screenDark, p.resolved().screenAfter], [0.65, 0.5, 'shuffle'])
  press('effects-screen', 'undo'); assert.equal(p.resolved().screenAfter, 'next')
  press('effects-screen', 'screen|here'); assert.equal(here, 1)
  assert.equal(press('effects-screen', 'go|library'), 'library'); assert.equal(press('effects-screen', 'go|effects'), 'effects')
  p.reset(); assert.equal(p.resolved().screen, false)
})


test('Dream Theatre retains its authored screen and mirrors other spots without duplicate stage poses', () => {
  const screens = DREAM_THEATRE.screens!, stage = spotFor(screens, DREAM_THEATRE.id, 'stage')
  const portable = spotFor(screens, DREAM_THEATRE.id, hereSpot(DREAM_THEATRE.id, [3, 1.6, -5], 0))
  const settings = { ...DEFAULT_SCREENS, screen: true }
  const fixed = projectionScreens(screens, stage, settings, WIDE, deckAt)
  assert.equal(fixed.length, 1)
  const mirrored = projectionScreens(screens, portable, settings, WIDE, deckAt)
  assert.equal(mirrored.length, 2)
  assert.deepEqual(mirrored[0], fixed[0])
  assert.deepEqual(projectionScreens(screens, portable, { ...settings, screen: false }, WIDE, deckAt), fixed)
  assert.equal(projectionScreens(screens, stage, { ...settings, screenShape: 'three' }, WIDE, deckAt).length, 3)
  assert.equal(projectionScreens(screens, stage, { ...settings, screenShape: 'round' }, WIDE, deckAt).length, 7)
  assert.deepEqual(projectionScreens(screens, portable, settings, WIDE, deckAt, true), hangScreens(portable, settings, WIDE, deckAt))
  assert.deepEqual(projectionScreens(SEA, SEA.spots[0]!, settings, WIDE, ground), hangScreens(SEA.spots[0]!, settings, WIDE, ground))
})
