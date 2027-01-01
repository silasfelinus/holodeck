import test from 'node:test'
import assert from 'node:assert/strict'
import { FAMILIAR_HEIGHTS, FAMILIAR_DEFAULT_SIZE, familiarPathFits, type ClearTrace } from './familiar-clearance.ts'
import { HERO_HEIGHT } from './plumber-motion.ts'

test('height preserves the original familiar size by default', () => {
  assert.equal(FAMILIAR_HEIGHTS[FAMILIAR_DEFAULT_SIZE], HERO_HEIGHT)
})

const underTable:ClearTrace=(a,b)=>!(a[1]<.52&&b[1]>=.52&&b[2]>=.4&&b[2]<=1.6)
test('a small familiar can enter a low passage; a taller one cannot walk or grow there', () => {
  assert.equal(familiarPathFits([0,0,0],[0,0,1],.3556,underTable),true)
  assert.equal(familiarPathFits([0,0,0],[0,0,1],.762,underTable),false)
  assert.equal(familiarPathFits([0,0,1],[0,0,1],.762,underTable),false)
  assert.equal(familiarPathFits([0,0,1],[0,0,1],.3556,underTable),true)
})

test('width and step change with the familiar body too', () => {
  const narrow:ClearTrace=(a,b)=>Math.abs(a[0])<.2&&Math.abs(b[0])<.2
  assert.equal(familiarPathFits([0,0,0],[0,0,1],.4572,narrow),true)
  assert.equal(familiarPathFits([0,0,0],[0,0,1],.762,narrow),false)
  assert.equal(familiarPathFits([0,0,0],[0,.2,1],.4572,()=>true),false)
  assert.equal(familiarPathFits([0,0,0],[0,.2,1],.762,()=>true),true)
})
