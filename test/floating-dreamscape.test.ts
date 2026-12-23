import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ARRANGEMENTS, DEFAULT_DREAMSCAPE, GALLERY_ENVIRONMENTS, GALLERY_TIERS, defaultGalleryConfig, floorShown, galleryScreens, parseGalleryConfig, withFloor, withLayout } from '../packages/gallery-core/screens.ts'
import type { DreamscapeSettings, GalleryConfig, SurfacePose } from '../packages/gallery-core/screens.ts'
import {
  DREAM_BOARD, DREAM_EYE, DREAM_PORTAL, FLIGHT_RADIUS, MAX_SHELL, PERCH_RADIUS, clampFlight, clampPerch, floatingDreamscape, flyStep,
} from '../packages/gallery-core/dreamscape.ts'
import { DOME_RADIUS, ENVIRONMENTS, ENVIRONMENT_TRIANGLES, PROP_FAR, PROP_NEAR, environmentProps, propPose } from '../packages/gallery-core/environments.ts'
import type { BuiltEnvironment } from '../packages/gallery-core/environments.ts'

type Vec3 = [number, number, number]
function dream(settings: Partial<DreamscapeSettings> = {}, counts?: [number, number, number, number]): GalleryConfig {
  const config = withLayout(defaultGalleryConfig(), 'floating-dreamscape')
  config.dreamscape = { ...config.dreamscape, ...settings }
  if (counts) GALLERY_TIERS.forEach((tier, i) => { config.tiers[tier].count = counts[i]! })
  return parseGalleryConfig(config)
}
const build = (config: GalleryConfig) => floatingDreamscape(config, galleryScreens(config))
const away = (p: Vec3) => Math.hypot(p[0], p[1] - DREAM_EYE, p[2])

/** Rays from the home spot through a grid on every screen must meet that screen first and no other: checked without the placer's own test. */
function hidden(poses: readonly SurfacePose[]) {
  const frames = poses.map(p => {
    const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw), ce = Math.cos(p.pitch), se = Math.sin(p.pitch)
    return { p, right: [cy, 0, -sy] as Vec3, up: [-se * sy, ce, -se * cy] as Vec3, out: [ce * sy, se, ce * cy] as Vec3, at: [p.position[0], p.position[1] - DREAM_EYE, p.position[2]] as Vec3 }
  })
  const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  for (const f of frames) for (const u of [-0.5, 0, 0.5]) for (const v of [-0.5, 0, 0.5]) {
    const ray = [0, 1, 2].map(i => f.at[i]! + f.right[i]! * u * f.p.width + f.up[i]! * v * f.p.height) as Vec3
    for (const other of frames) {
      if (other === f) continue
      const slope = dot(ray, other.out)
      if (slope <= 1e-6) continue
      const t = dot(other.at, other.out) / slope
      const hit = [0, 1, 2].map(i => ray[i]! * t - other.at[i]!) as Vec3
      if (Math.abs(dot(hit, other.right)) < other.p.width / 2 && Math.abs(dot(hit, other.up)) < other.p.height / 2) return f.p.id + ' and ' + other.p.id
    }
  }
  return null
}

/** Shortest way from a point to a screen's rectangle. */
function toScreen(from: Vec3, p: SurfacePose) {
  const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw), ce = Math.cos(p.pitch), se = Math.sin(p.pitch)
  const to = [0, 1, 2].map(i => from[i]! - p.position[i]!)
  const along = (axis: number[], half: number) => { const v = axis.reduce((sum, a, i) => sum + a * to[i]!, 0); return Math.max(0, Math.abs(v) - half) }
  return Math.hypot(along([cy, 0, -sy], p.width / 2), along([-se * sy, ce, -se * cy], p.height / 2), along([ce * sy, se, ce * cy], 0))
}

/** All that a profile was before version 5. */
const OLD_PERFORMANCE = { profile: 'desktop', maxVideos: 6 }
test('a wall saved before the Dreamscape opens exactly as it was', () => {
  const { dreamscape: _d, effects: _e, floors: _f, museum: _m, frames: _r, ...rest } = defaultGalleryConfig()
  const upgraded = parseGalleryConfig({ ...rest, performance: OLD_PERFORMANCE, version: 1 })
  assert.deepEqual(upgraded, defaultGalleryConfig())
  assert.equal(upgraded.layout, 'wall-of-wonders')
  assert.throws(() => parseGalleryConfig({ ...defaultGalleryConfig(), version: 1 }), 'version 1 never held these fields')
  assert.throws(() => parseGalleryConfig({ ...rest, performance: OLD_PERFORMANCE, version: 2 }))
})

test('floors: hidden in the Dreamscape and in space until chosen, kept per layout, and older setups still open', () => {
  const wall = defaultGalleryConfig(), around = (config: GalleryConfig, environment: GalleryConfig['environment']) => ({ ...config, environment })
  assert.deepEqual(GALLERY_ENVIRONMENTS.filter(e => !floorShown(around(wall, e))), ['cosmic-void', 'the-void'], 'nothing underfoot in space or in The Void')
  for (const e of GALLERY_ENVIRONMENTS) assert.equal(floorShown(around(dream(), e)), false, e)
  // Either way round, in either layout, without touching the other one.
  const bare = withFloor(wall, false), shown = withFloor(withLayout(bare, 'floating-dreamscape'), true)
  assert.equal(floorShown(bare), false)
  assert.equal(floorShown(shown), true)
  assert.equal(floorShown(withLayout(shown, 'wall-of-wonders')), false, 'the wall kept its own choice')
  assert.equal(floorShown(withFloor(around(wall, 'cosmic-void'), true)), true)
  assert.deepEqual(withFloor(bare, true), wall, 'back to the default is no change to a saved setup')
  // A setup saved before floors had a switch.
  const { floors: _f, museum: _m, frames: _r, ...before } = dream({ arrangement: 'ring', distance: 9 })
  const opened = parseGalleryConfig({ ...before, performance: OLD_PERFORMANCE, version: 2 })
  assert.deepEqual(opened, dream({ arrangement: 'ring', distance: 9 }))
  assert.equal(floorShown(opened), false)
  assert.throws(() => parseGalleryConfig({ ...dream(), performance: OLD_PERFORMANCE, version: 2 }), 'version 2 never held floors')
  assert.throws(() => parseGalleryConfig({ ...before, performance: OLD_PERFORMANCE, version: 3 }))
})

test('Dreamscape settings are strict, and nothing moves the visitor by default', () => {
  assert.equal(DEFAULT_DREAMSCAPE.flight, false)
  for (const bad of [{ arrangement: 'grid' }, { distance: 3 }, { distance: 19 }, { scale: 0.1 }, { density: 1.2 }, { flight: 1 }, { drift: 1 }])
    assert.throws(() => dream(bad as Partial<DreamscapeSettings>), JSON.stringify(bad))
  assert.throws(() => parseGalleryConfig({ ...defaultGalleryConfig(), environment: 'moon' }))
  // Opening the Dreamscape from the dark room chooses somewhere to float; anywhere else is kept both ways.
  assert.equal(withLayout(defaultGalleryConfig(), 'floating-dreamscape').environment, 'cosmic-void')
  const ocean = { ...dream(), environment: 'oceanic-dream' as const }
  assert.equal(withLayout(withLayout(ocean, 'wall-of-wonders'), 'floating-dreamscape').environment, 'oceanic-dream')
})

test('every arrangement floats the default 36 screens at the chosen distance, all facing home, none hiding another', () => {
  for (const arrangement of ARRANGEMENTS) {
    const config = dream({ arrangement }), layout = build(config)
    assert.equal(layout.poses.length, 36, arrangement)
    assert.deepEqual(layout.unplaced, [])
    assert.equal(layout.distance, 7)
    assert.ok(Math.abs(layout.nearest - 7) < 0.02, arrangement + ' nearest ' + layout.nearest)
    const giant = layout.poses.find(p => p.tier === 'giant')!
    assert.ok(giant.yaw === 0 && giant.position[0] === 0 && giant.position[2] > 0, arrangement + ' puts the giant in front')
    for (const p of layout.poses) {
      const d = away(p.position)
      const out: Vec3 = [Math.cos(p.pitch) * Math.sin(p.yaw), Math.sin(p.pitch), Math.cos(p.pitch) * Math.cos(p.yaw)]
      assert.ok(Math.hypot(p.position[0] / d - out[0], (p.position[1] - DREAM_EYE) / d - out[1], p.position[2] / d - out[2]) < 0.01, p.id + ' faces home')
      assert.ok(p.pitch < 1.2 && p.pitch > -0.95, p.id + ' within a comfortable look')
    }
    assert.equal(hidden(layout.poses), null, arrangement)
    assert.deepEqual(build(config), layout, 'deterministic')
  }
})

test('the arrangements are what they say: all round, level rings, a winding ribbon, separate depths', () => {
  const sphere = build(dream({ arrangement: 'sphere', density: 0 })).poses
  for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 0, -1], [0, 0.8, 0.6], [0, -0.6, -0.8]] as Vec3[])
    assert.ok(sphere.some(p => (p.position[0] * x + (p.position[1] - DREAM_EYE) * y + p.position[2] * z) / 7 > 0.62), 'a screen toward ' + [x, y, z])
  const levels = new Set(build(dream({ arrangement: 'ring' })).poses.map(p => p.pitch.toFixed(2)))
  assert.ok(levels.size >= 3 && levels.size <= 7, levels.size + ' levels')
  const spiral = build(dream({ arrangement: 'spiral' })).poses.filter(p => p.tier !== 'giant')
  assert.ok(new Set(spiral.map(p => p.pitch)).size > 25, 'every screen at its own height')
  const cluster = build(dream({ arrangement: 'cluster' }))
  assert.ok(cluster.farthest - cluster.nearest > 1.5, 'clouds at different depths')
})

test('distance, scale and density each do their own job', () => {
  for (const arrangement of ARRANGEMENTS) {
    assert.ok(build(dream({ arrangement, distance: 12 })).nearest > 11.9)
    const small = build(dream({ arrangement, scale: 0.5 })), normal = build(dream({ arrangement }))
    assert.ok(Math.abs(small.poses[0]!.width * 2 - normal.poses[0]!.width) < 0.01)
    const front = (density: number) => { const p = build(dream({ arrangement, density })).poses; return p.reduce((sum, s) => sum + Math.acos(s.position[2] / away(s.position)), 0) / p.length }
    if (arrangement !== 'spiral') assert.ok(front(1) < front(0) - 0.2, arrangement + ' gathers in when denser')
    else assert.ok(Math.max(...build(dream({ arrangement, density: 1 })).poses.map(p => p.pitch)) !== Math.max(...build(dream({ arrangement, density: 0 })).poses.map(p => p.pitch)))
  }
})

test('big fleets move out until they fit; portrait and moved screens keep to the rules', () => {
  for (const arrangement of ARRANGEMENTS) for (const counts of [[1, 4, 32, 63], [2, 8, 40, 150]] as [number, number, number, number][]) {
    const started = performance.now(), layout = build(dream({ arrangement }, counts)), ms = performance.now() - started
    assert.deepEqual(layout.unplaced, [], arrangement + ' ' + counts)
    assert.ok(layout.farthest <= MAX_SHELL + 0.01)
    assert.equal(hidden(layout.poses), null, arrangement + ' ' + counts)
    assert.ok(ms < 8000, arrangement + ' ' + ms.toFixed(0) + ' ms')
  }
  assert.ok(build(dream({ arrangement: 'sphere' }, [2, 8, 40, 150])).distance > 7)
  const config = dream()
  config.tiers.small.aspect = '9:16'
  config.overrides = [{ screen: 'midsize-0', scale: 1.5, offset: [0, 0, 2], aspect: null }]
  const layout = build(parseGalleryConfig(config)), tall = layout.poses.find(p => p.id === 'small-0')!, plain = build(dream()).poses.find(p => p.id === 'small-0')!
  assert.ok(tall.height > tall.width && Math.abs(tall.height * tall.width - plain.height * plain.width) < 0.02, 'the same picture area')
  assert.ok(Math.abs(away(layout.poses.find(p => p.id === 'midsize-0')!.position) - 5) < 0.02, 'brought two metres nearer')
  assert.deepEqual(build(dream({}, [0, 0, 0, 0])).poses, [])
})

test('the rings to stand in are clear of every screen, the lectern and the arch', () => {
  for (const arrangement of ARRANGEMENTS) for (const distance of [4, 7, 18]) {
    const layout = build(dream({ arrangement, distance }))
    assert.equal(layout.perches[0]!.id, 'home')
    assert.deepEqual(layout.perches[0]!.position, [0, 0, 0])
    assert.equal(new Set(layout.perches.map(p => p.id)).size, layout.perches.length)
    assert.ok(new Set(layout.perches.map(p => p.position[1])).size >= 3, 'different heights')
    for (const perch of layout.perches) {
      const head: Vec3 = [perch.position[0], perch.position[1] + DREAM_EYE, perch.position[2]]
      assert.ok(away(head) <= FLIGHT_RADIUS, perch.id + ' inside the space')
      // From the feet to above the head, nothing within arm's reach of the body.
      for (const p of layout.poses) for (const height of [0.1, 0.6, 1.1, 1.65, 1.9]) {
        const d = toScreen([head[0], perch.position[1] + height, head[2]], p)
        assert.ok(d > 0.6, arrangement + ' ' + distance + ' m: ' + perch.id + ' has room beside ' + p.id + ' (' + d.toFixed(2) + ' m)')
      }
      if (perch.id === 'home') continue
      for (const spot of [DREAM_BOARD.position, DREAM_PORTAL]) assert.ok(Math.hypot(spot[0] - head[0], spot[2] - head[2]) > PERCH_RADIUS, perch.id)
    }
  }
})

test('standing still stays in the ring, and flight never leaves the space or moves by itself', () => {
  const perch = build(dream()).perches[2]!
  const held = clampPerch([perch.position[0] + 9, 40, perch.position[2]], perch)
  assert.ok(Math.hypot(held[0] - perch.position[0], held[2] - perch.position[2]) <= PERCH_RADIUS)
  assert.equal(held[1], perch.position[1] + DREAM_EYE)
  assert.ok(Math.abs(away(clampFlight([80, 60, -20])) - FLIGHT_RADIUS) < 1e-6)
  const inside: Vec3 = [3, 4, 5]
  assert.equal(clampFlight(inside), inside)
  assert.deepEqual(flyStep({ x: 0.1, y: -0.1 }, [0, 0, 1], 2, 0.016), [0, 0, 0], 'a resting stick')
  const up = flyStep({ x: 0, y: -1 }, [0, 0.6, 0.8], 2, 0.05)
  assert.ok(Math.abs(up[1] - 0.06) < 1e-9 && Math.abs(up[2] - 0.08) < 1e-9, 'forward follows the look, up included')
  const right = flyStep({ x: 1, y: 0 }, [0, 0.6, 0.8], 2, 0.05)
  assert.ok(right[0] > 0.09 && right[1] === 0, 'sideways stays level')
  assert.ok(Math.hypot(...flyStep({ x: 0, y: -1 }, [0, 0, 1], 2, 5)) <= 0.2 + 1e-9, 'a long frame is no leap')
})

test('each environment is a small, sound set of props that no visitor can fly into', () => {
  for (const id of Object.keys(ENVIRONMENTS) as BuiltEnvironment[]) {
    const props = environmentProps(id)
    assert.ok(props.length >= 6 && props.length <= 18, id + ' ' + props.length + ' props, one draw call each')
    assert.ok(props.reduce((sum, p) => sum + p.mesh.indices.length / 3, 0) <= ENVIRONMENT_TRIANGLES, id + ' triangle budget')
    assert.equal(new Set(props.map(p => p.name)).size, props.length)
    assert.ok(props.some(p => p.motion), id + ' has something that moves')
    for (const prop of props) {
      const { positions, normals, colors, uvs, indices } = prop.mesh, n = positions.length / 3
      assert.ok(n > 0 && normals.length === n * 3 && colors.length === n * 4 && uvs.length === n * 2, prop.name)
      assert.ok(indices.every(i => Number.isInteger(i) && i >= 0 && i < n), prop.name + ' indices')
      assert.ok([...positions, ...colors].every(Number.isFinite) && colors.every(c => c >= 0 && c <= 1.0001), prop.name + ' numbers')
      for (const seconds of [0, 7, 41, 133]) {
        const pose = propPose(prop, seconds), c = Math.cos(pose.yaw), s = Math.sin(pose.yaw)
        assert.ok(pose.opacity >= 0 && pose.opacity <= 1)
        for (let v = 0; v < n; v += 5) {
          const x = positions[v * 3]! * pose.scale[0], y = positions[v * 3 + 1]! * pose.scale[1], z = positions[v * 3 + 2]! * pose.scale[2]
          const d = away([x * c + z * s + pose.position[0], y + pose.position[1], z * c - x * s + pose.position[2]])
          assert.ok(d > PROP_NEAR - 2 && d < PROP_FAR, id + ' ' + prop.name + ' at ' + d.toFixed(1) + ' m')
        }
      }
    }
  }
  assert.ok(PROP_FAR + FLIGHT_RADIUS < DOME_RADIUS, 'the panorama is always behind them')
})

test('nothing in any environment flashes, and nothing in it moves fast', () => {
  for (const id of Object.keys(ENVIRONMENTS) as BuiltEnvironment[]) for (const prop of environmentProps(id)) {
    let from = propPose(prop, 0)
    for (let step = 1; step <= 600; step++) {
      const to = propPose(prop, step / 5), restarted = !!prop.motion?.rise && to.opacity < 0.05 && from.opacity < 0.05
      // Far below the three flashes a second that can set off a seizure: no light gains or loses even a third of itself in a second.
      assert.ok(Math.abs(to.opacity - from.opacity) * 5 < 0.34, id + ' ' + prop.name + ' flickers')
      if (!restarted) assert.ok(Math.hypot(...to.position.map((v, i) => v - from.position[i]!)) * 5 < 1, id + ' ' + prop.name + ' darts about')
      assert.ok(Math.max(...to.scale.map((v, i) => Math.abs(v - from.scale[i]!))) * 5 < 0.12, id + ' ' + prop.name + ' throbs')
      from = to
    }
  }
})
