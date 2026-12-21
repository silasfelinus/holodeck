import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  HUB, HUB_BUDGET, HUB_CLICK_REACH, HUB_DESTINATIONS, HUB_PREVIEW_ROUTES, HUB_SIDES, HUB_SPAWN, HUB_WALK_IN, hubDestination, hubDoorNotice, hubLayout, hubOrbit, portalAt,
} from '../apps/client/src/launchHubLayout.ts'

const layout = hubLayout()

test('one doorway per room, each on its own side; only an open walk-in room behind the spawn', () => {
  assert.deepEqual(HUB_DESTINATIONS.map(d => d.id),
    ['media-room', 'cube-world', 'band-stage', 'arcade', 'space-couch', 'tarot', 'hub-styles', 'kind-robots-world'])
  assert.equal(HUB_SIDES['cube-world'], 2, 'Cube World is to the right of the spawn, on a straight side')
  const sides = Object.values(HUB_SIDES)
  assert.equal(new Set(sides).size, sides.length)
  // Side 4 is the wall behind the spawn: no door to click there, only the Band Stage's open doorway.
  assert.equal(HUB_SIDES['band-stage'], 4)
  assert.ok(HUB_WALK_IN.has('band-stage'))
  assert.equal(HUB_SIDES['media-room'], 0, 'the Media Room is straight ahead of the spawn')
  assert.equal(layout.portals.length, HUB_DESTINATIONS.length)
  // Flat previews are offered as links only to the client's own fixed preview routes.
  assert.deepEqual(Object.values(HUB_PREVIEW_ROUTES).sort(), ['arcade', 'nexus', 'space-couch', 'tarot'])
  for (const d of HUB_DESTINATIONS) assert.equal(d.mode === 'preview', d.id in HUB_PREVIEW_ROUTES, d.id)
  assert.equal(hubDestination('../etc'), undefined)
})

test('portals sit in the walls and face the core', () => {
  const [cx, , cz] = HUB.center
  for (const portal of layout.portals) {
    const dx = portal.membrane[0] - cx, dz = portal.membrane[2] - cz
    assert.ok(Math.abs(Math.hypot(dx, dz) - (HUB.apothem + HUB.wallThickness / 2)) < 0.01, portal.destination.id)
    // Babylon planes face local -z; rotated by yaw that normal is -(sin, cos): towards the centre.
    const normal = [-Math.sin(portal.yaw), -Math.cos(portal.yaw)]
    assert.ok(normal[0]! * -dx + normal[1]! * -dz > 0, portal.destination.id + ' faces inward')
    assert.ok(portal.sign[1] > HUB.doorHeight && portal.sign[1] + portal.signSize[1] / 2 < HUB.wallHeight, 'sign on the lintel')
  }
})

test('the hall stays inside the Quest 2 budget', () => {
  assert.ok(layout.parts.length <= HUB_BUDGET.parts, 'parts ' + layout.parts.length)
  const groups = new Set(layout.parts.map(p => p.material + p.collision))
  // Merged groups + membranes + signs + title + orbit markers ≈ draw calls.
  // Walk-in doorways have a sign and no membrane.
  const draws = groups.size + layout.portals.length * 2 - HUB_WALK_IN.size + 1 + hubOrbit(0).length + 1
  assert.ok(draws <= 40, 'draw calls ' + draws)
  assert.ok(new Set(layout.parts.map(p => p.material)).size <= HUB_BUDGET.materials)
  for (const color of Object.values(layout.colors)) assert.match(color, /^#[0-9a-f]{6}$/)
  for (const part of layout.parts) assert.ok(part.position[1] - part.size[1] / 2 > -0.01, 'nothing below the floor')
})

test('the spawn and the walk to the core are clear', () => {
  const [sx, , sz] = HUB_SPAWN.position
  // Each solid part as a yawed footprint, grown by the 0.32 m camera ellipsoid.
  const blocks = (part: typeof layout.parts[number], x: number, z: number) => {
    const yaw = part.rotation?.[1] ?? 0
    const dx = x - part.position[0], dz = z - part.position[2]
    const u = Math.cos(yaw) * dx - Math.sin(yaw) * dz, v = Math.sin(yaw) * dx + Math.cos(yaw) * dz
    return Math.abs(u) < part.size[0] / 2 + 0.32 && Math.abs(v) < part.size[2] / 2 + 0.32
  }
  for (let z = sz; z <= sz + 4; z += 0.25) {
    const blocker = layout.parts.find(p => p.collision && blocks(p, sx, z))
    assert.equal(blocker, undefined, 'blocked at z ' + z)
  }
  assert.ok(layout.parts.some(p => p.collision && blocks(p, sx, HUB.center[2])), 'the core console is solid')
  assert.equal(portalAt(HUB_SPAWN.position, layout.portals), undefined)
  // Clicking the canvas to focus it from the spawn or the core never opens a door on desktop.
  // Walk-in doorways have nothing to click.
  for (const portal of layout.portals.filter(p => !HUB_WALK_IN.has(p.destination.id))) {
    for (const from of [HUB_SPAWN.position, [HUB.center[0], 1.65, HUB.center[2]]]) {
      assert.ok(Math.hypot(portal.membrane[0] - from[0]!, portal.membrane[2] - from[2]!) > HUB_CLICK_REACH, portal.destination.id)
    }
  }
  assert.equal(portalAt([0, 1.65, HUB.center[2]], layout.portals), undefined)
})

test('walking into any doorway is noticed, built or not', () => {
  const [cx, , cz] = HUB.center
  const at = (side: number, radial: number, tangent = 0): [number, number, number] => {
    const yaw = side * Math.PI / 4
    return [cx + Math.sin(yaw) * radial + Math.cos(yaw) * tangent, 1.65, cz + Math.cos(yaw) * radial - Math.sin(yaw) * tangent]
  }
  // A desktop camera stops 0.32 m (its ellipsoid) before the membrane.
  const stop = HUB.apothem + HUB.wallThickness / 2 - 0.32
  assert.equal(portalAt(at(0, stop), layout.portals), 'media-room')
  assert.equal(portalAt(at(1, stop), layout.portals), 'arcade')
  assert.equal(portalAt(at(2, stop), layout.portals), 'cube-world')
  assert.equal(portalAt(at(0, stop - 1.5), layout.portals), undefined, 'not from the middle of the room')
  assert.equal(portalAt(at(0, stop, HUB.doorWidth / 2 + 0.3), layout.portals), undefined, 'not beside the doorway')
  assert.equal(portalAt(at(7, stop), layout.portals), 'kind-robots-world', 'an unbuilt room still answers, with a notice')
})

test('a doorway never closes the page or the VR session: unbuilt rooms say so', () => {
  const door = (id: string) => hubDestination(id)!
  for (const immersive of [false, true]) {
    for (const id of ['arcade', 'space-couch', 'tarot', 'hub-styles', 'kind-robots-world']) {
      assert.match(hubDoorNotice(door(id), immersive) ?? '', /Not built yet/, id)
    }
  }
  // The built rooms' doorways stand open, on the page and in the headset.
  for (const immersive of [false, true]) {
    assert.equal(hubDoorNotice(door('media-room'), immersive), undefined)
    assert.equal(hubDoorNotice(door('cube-world'), immersive), undefined)
    assert.equal(hubDoorNotice(door('band-stage'), immersive), undefined)
  }
  // Every sign says up front which rooms are not built.
  for (const d of HUB_DESTINATIONS) {
    assert.equal(/not built yet/i.test(d.detail), d.mode === 'preview' || d.mode === 'soon', d.id)
  }
})

test('orbit markers circle the halo ring', () => {
  const a = hubOrbit(0), b = hubOrbit(1)
  assert.equal(a.length, HUB_DESTINATIONS.length)
  assert.notDeepEqual(a[0]!.position, b[0]!.position)
  for (const marker of a) assert.ok(Math.abs(Math.hypot(marker.position[0] - HUB.center[0], marker.position[2] - HUB.center[2]) - 1.15) < 0.01)
})

test('atrium planter footprints preserve every radial doorway approach', () => {
  const planters = layout.parts.filter(part => part.material === 'soil')
  assert.equal(planters.length, 8)
  for (const portal of layout.portals) {
    for (const part of planters) {
      const dx = part.position[0] - HUB.center[0], dz = part.position[2] - HUB.center[2]
      const radial = dx * Math.sin(portal.yaw) + dz * Math.cos(portal.yaw)
      const lateral = dx * Math.cos(portal.yaw) - dz * Math.sin(portal.yaw)
      if (radial > HUB.daisRadius && radial < HUB.apothem) {
        assert.ok(Math.abs(lateral) > HUB.doorWidth / 2 + part.size[0] / 2 + 0.32)
      }
    }
  }
})

test('no two differently coloured box faces share a plane (no z-fighting flicker)', () => {
  // Each box as min/max extents in its own yawed frame: u along the wall, y up, v radial.
  const boxes = layout.parts.filter(p => p.shape === 'box').map(part => {
    const yaw = part.rotation?.[1] ?? 0
    const [x, y, z] = part.position
    const u = Math.cos(yaw) * x - Math.sin(yaw) * z, v = Math.sin(yaw) * x + Math.cos(yaw) * z
    const [w, h, d] = part.size
    return { part, yaw, min: [u - w / 2, y - h / 2, v - d / 2], max: [u + w / 2, y + h / 2, v + d / 2] }
  })
  const near = (a: number, b: number) => Math.abs(a - b) < 0.002
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]!, b = boxes[j]!
      if (a.part.material === b.part.material || !near(a.yaw, b.yaw)) continue
      for (let axis = 0; axis < 3; axis++) {
        const others = [0, 1, 2].filter(k => k !== axis)
        // The two faces' rectangles must overlap with real area to fight.
        const overlap = others.every(k => Math.min(a.max[k]!, b.max[k]!) - Math.max(a.min[k]!, b.min[k]!) > 0.002)
        if (!overlap) continue
        // Only faces pointing the same way fight; a max face meeting a min face is two boxes touching.
        for (const [fa, fb] of [[a.min[axis]!, b.min[axis]!], [a.max[axis]!, b.max[axis]!]] as const) {
          // Undersides resting on the floor are hidden by it.
          if (axis === 1 && near(fa, 0)) continue
          assert.ok(!near(fa, fb), `${a.part.material} and ${b.part.material} share a face plane at ${a.part.position} / ${b.part.position}`)
        }
      }
    }
  }
})
