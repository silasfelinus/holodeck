import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  HUB, HUB_BUDGET, HUB_CLICK_REACH, HUB_DESTINATIONS, HUB_GATE, HUB_GATES, HUB_PREVIEW_ROUTES, HUB_SIDES, HUB_SPAWN, HUB_WALK_IN, hubDestination, hubDoorNotice, hubGateReturn, hubLayout, hubOrbit, portalAt,
} from '../apps/client/src/launchHubLayout.ts'
import { WARDROBE_MIRROR } from '../apps/client/src/hubWardrobeLayout.ts'

const layout = hubLayout()

test('one doorway per room, each on its own side; only an open walk-in room behind the spawn', () => {
  assert.deepEqual(HUB_DESTINATIONS.map(d => d.id),
    ['media-room', 'cube-world', 'band-stage', 'arcade', 'space-couch', 'tarot', 'slime-city', 'kind-robots-world', 'infinite-gallery', 'superfamous', 'alien-midwife', 'alchemy-lab', 'princess-bridge', 'velvet-crypt'])
  assert.equal(HUB_SIDES['cube-world'], 2, 'Cube World is to the right of the spawn, on a straight side')
  const sides = Object.values(HUB_SIDES)
  assert.equal(new Set(sides).size, sides.length)
  // Side 4 is the wall behind the spawn: no door to click there, only the Band Stage's open doorway.
  assert.equal(HUB_SIDES['band-stage'], 4)
  assert.ok(HUB_WALK_IN.has('band-stage'))
  assert.equal(HUB_SIDES['media-room'], 0, 'the Media Room is straight ahead of the spawn')
  assert.equal(layout.portals.length, HUB_DESTINATIONS.length)
  // Flat previews are offered as links only to the client's own fixed preview routes.
  assert.deepEqual(Object.values(HUB_PREVIEW_ROUTES).sort(), ['arcade', 'tarot'])
  for (const d of HUB_DESTINATIONS) assert.equal(d.mode === 'preview', d.id in HUB_PREVIEW_ROUTES, d.id)
  assert.equal(hubDestination('../etc'), undefined)
})

test('portals sit in the walls and face the core', () => {
  const [cx, , cz] = HUB.center
  assert.deepEqual(layout.portals.filter(p => p.freestanding).map(p => p.destination.id), [...HUB_GATES])
  for (const portal of layout.portals.filter(p => !p.freestanding)) {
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
  // Merged groups + membranes + signs + title + orbit markers (one mesh) ≈ draw calls.
  // Walk-in doorways have a sign and no membrane; the gallery gate's sign is part of its membrane.
  const draws = groups.size + layout.portals.length * 2 - HUB_WALK_IN.size - layout.portals.filter(p => p.freestanding).length + 1 + 1 + 1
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
  const lifted = at(3, stop)
  assert.equal(portalAt([lifted[0], 3.96, lifted[2]], layout.portals), 'space-couch', 'eyes lifted by a planter still get in')
  assert.equal(portalAt(at(0, stop, HUB.doorWidth / 2 + 0.3), layout.portals), undefined, 'not beside the doorway')
  assert.equal(portalAt(at(7, stop), layout.portals), 'kind-robots-world', 'an unbuilt room still answers, with a notice')
})

for (const [id, mode] of [['infinite-gallery', 'gallery'], ['superfamous', 'city'], ['alien-midwife', 'ward'], ['alchemy-lab', 'lab'], ['princess-bridge', 'bridge'], ['velvet-crypt', 'crypt']] as const) test('the ' + id + ' is entered from inside the hall, through its own gate', () => {
  // Owner direction 2026-12-21: "Link should be inside the holodeck hub, not only reachable outside for testing."
  const gate = layout.portals.find(p => p.destination.id === id)!
  assert.equal(gate.destination.mode, mode)
  assert.equal(hubDoorNotice(gate.destination), undefined, 'it opens; it never says not built')
  const [cx, , cz] = HUB.center
  const radialOf = (p: readonly number[]) => Math.sin(gate.yaw) * (p[0]! - cx) + Math.cos(gate.yaw) * (p[2]! - cz)
  assert.ok(Math.abs(radialOf(gate.membrane) - HUB_GATE.radial) < 0.01)
  // Ahead of the spawn: inside a flat page's view without turning (the bridge's is a short look to the right, and the club's one to the left), and nothing solid stands in the straight walk there.
  const [sx, , sz] = HUB_SPAWN.position
  const bearing = Math.atan2(gate.membrane[0] - sx, gate.membrane[2] - sz)
  assert.ok(Math.abs(bearing) < (id === 'princess-bridge' || id === 'velvet-crypt' ? 1.1 : id === 'alien-midwife' || id === 'alchemy-lab' ? 0.65 : 0.35), 'bearing ' + bearing)
  const solid = layout.parts.filter(p => p.collision)
  const blockedAt = (x: number, z: number, parts = solid) => parts.find(part => {
    const yaw = part.rotation?.[1] ?? 0, dx = x - part.position[0], dz = z - part.position[2]
    return Math.abs(Math.cos(yaw) * dx - Math.sin(yaw) * dz) < part.size[0] / 2 + 0.32 && Math.abs(Math.sin(yaw) * dx + Math.cos(yaw) * dz) < part.size[2] / 2 + 0.32
  })
  let entered: string | undefined
  for (let t = 0; t <= 1 && !entered; t += 0.01) {
    const at: [number, number, number] = [sx + (gate.membrane[0] - sx) * t, 1.65, sz + (gate.membrane[2] - sz) * t]
    assert.equal(blockedAt(at[0], at[2]), undefined, 'blocked at ' + at)
    entered = portalAt(at, layout.portals)
  }
  assert.equal(entered, id)
  // The dressing mirror, frame included, neither hides the gate from the spawn nor stands in that walk.
  if (id === 'infinite-gallery') {
  const [mx, , mz] = WARDROBE_MIRROR.position, mirrorEdge = mx + WARDROBE_MIRROR.width / 2 + 0.09
  const gateEdge = Math.min(...[-1, 1].map(s => {
    const t = s * (HUB_GATE.width / 2 + HUB_GATE.post)
    return Math.atan2(gate.membrane[0] + Math.cos(gate.yaw) * t - sx, gate.membrane[2] - Math.sin(gate.yaw) * t - sz)
  }))
  assert.ok(Math.atan2(mirrorEdge - sx, mz - sz) < gateEdge, 'the mirror covers the gate')
  assert.ok(sx + (gate.membrane[0] - sx) * (mz - sz) / (gate.membrane[2] - sz) - 0.32 > mirrorEdge, 'the mirror stands in the way')
  }
  if (id === 'alchemy-lab') {
    const [mx, , mz] = WARDROBE_MIRROR.position, edge = mx - WARDROBE_MIRROR.width / 2 - 0.09
    const gateEdge = Math.max(...[-1, 1].map(s => { const t = s * (HUB_GATE.width / 2 + HUB_GATE.post); return Math.atan2(gate.membrane[0] + Math.cos(gate.yaw) * t - sx, gate.membrane[2] - Math.sin(gate.yaw) * t - sz) }))
    assert.ok(Math.atan2(edge - sx, mz - sz) > gateEdge, 'the mirror covers the gate')
    assert.ok(sx + (gate.membrane[0] - sx) * (mz - sz) / (gate.membrane[2] - sz) + 0.32 < edge, 'the mirror stands in the way')
  }
  // Coming back out stands clear of the gate, so it does not open again at once, and clear of everything solid.
  const back = hubGateReturn(id)
  assert.equal(portalAt(back.position, layout.portals), undefined)
  assert.equal(blockedAt(back.position[0], back.position[2]), undefined)
  // From behind it is only a wall.
  assert.equal(portalAt([cx + Math.sin(gate.yaw) * (HUB_GATE.radial + 0.6), 1.65, cz + Math.cos(gate.yaw) * (HUB_GATE.radial + 0.6)], layout.portals), undefined)
  // It leaves the approach to every other doorway open.
  const gateParts = solid.filter(p => p.rotation && Math.abs(p.rotation[1] - gate.yaw) < 0.001)
  assert.equal(gateParts.length, 3)
  for (const portal of layout.portals.filter(p => p !== gate)) {
    for (let radial = HUB.daisRadius; radial < HUB.apothem; radial += 0.1) for (const tangent of [-1, 0, 1]) {
      const x = cx + Math.sin(portal.yaw) * radial + Math.cos(portal.yaw) * tangent, z = cz + Math.cos(portal.yaw) * radial - Math.sin(portal.yaw) * tangent
      assert.equal(blockedAt(x, z, gateParts), undefined, portal.destination.id)
    }
  }
})

test('a doorway never closes the page or the VR session: unbuilt rooms say so', () => {
  const door = (id: string) => hubDestination(id)!
  for (const immersive of [false, true]) {
    for (const id of ['arcade', 'tarot', 'kind-robots-world']) {
      assert.match(hubDoorNotice(door(id), immersive) ?? '', /Not built yet/, id)
    }
  }
  // The built rooms' doorways stand open, on the page and in the headset.
  for (const immersive of [false, true]) {
    assert.equal(hubDoorNotice(door('media-room'), immersive), undefined)
    assert.equal(hubDoorNotice(door('cube-world'), immersive), undefined)
    assert.equal(hubDoorNotice(door('band-stage'), immersive), undefined)
    assert.equal(hubDoorNotice(door('space-couch'), immersive), undefined)
    assert.equal(hubDoorNotice(door('slime-city'), immersive), undefined)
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
  assert.equal(planters.length, 2, 'the six gates stand in place of the others')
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
