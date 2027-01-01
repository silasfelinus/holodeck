import test from 'node:test'
import assert from 'node:assert/strict'
import { CANNON_MOUTH, CANNON_REVEAL_SECONDS, cannonPresentation } from './stunt-cannon-presentation.ts'
import { PIECES } from './stunt-layout.ts'

const prop = { x:1.2, y:.2, z:-.6 }
const start: [number,number,number] = [prop.x,prop.y+.14,prop.z]

test('the loaded look is head-only at the authored or live-aimed mouth', () => {
  for (const yaw of [0,Math.PI/2,Math.PI,Math.PI*1.5,Math.PI/2+.31]) {
    const p = cannonPresentation(prop,yaw,start)
    assert.equal(p.clip,'Cannon Peek')
    const { point, normal } = p.crop!
    assert.deepEqual(normal.map(n=>n || 0),[0,-1,0])
    assert.ok(Math.abs(point[0]-prop.x-CANNON_MOUTH.z*Math.sin(yaw))<1e-9)
    assert.ok(Math.abs(point[2]-prop.z-CANNON_MOUTH.z*Math.cos(yaw))<1e-9)
    assert.equal(point[1],prop.y+PIECES.cannon.size[1]/2+CANNON_MOUTH.y+.034)
    assert.ok(p.position[1]<point[1]) // avatar origin is below the cropping plane
  }
})

test('the first firing frame matches the peek; the ejection clears the crop and follows the same simulation', () => {
  const yaw = Math.PI/2
  const ready = cannonPresentation(prop,yaw,start)
  const fired = cannonPresentation(prop,yaw,start,0)
  assert.deepEqual(fired.pose,ready.pose)
  assert.deepEqual(fired.crop,ready.crop)
  assert.deepEqual(fired.position,ready.position)
  assert.equal(fired.clip,'Cannon Eject')
  assert.equal(cannonPresentation(prop,yaw,start,.09).clip,'Cannon Eject')
  assert.notDeepEqual(cannonPresentation(prop,yaw,start,.09).crop?.normal,ready.crop?.normal)
  const simulated: [number,number,number] = [1.92,.66,-.6]
  const airborne = cannonPresentation(prop,yaw,simulated,CANNON_REVEAL_SECONDS)
  assert.equal(airborne.clip,'Cannon Flail')
  assert.equal(airborne.crop,undefined)
  const later = cannonPresentation(prop,yaw,simulated,.33)
  assert.deepEqual(later.position,simulated)
  assert.deepEqual(simulated,[1.92,.66,-.6])
  assert.ok(Math.abs(later.pose.angles.hips[0])>40)
  assert.notDeepEqual(later.pose.angles.leftArm,later.pose.angles.rightArm)
  assert.ok(Math.abs(later.pose.angles.leftLeg[0]-later.pose.angles.rightLeg[0])>30)
  assert.notDeepEqual(airborne.pose.angles.rightArm,later.pose.angles.rightArm)
})
