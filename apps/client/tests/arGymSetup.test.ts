import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ArGymSetup, type GymInventory } from '../src/arGymSetup.ts'

const tap = (gym: ArGymSetup, action: string) => {
  const b = gym.view().buttons.find(b => b.action===action)!
  return gym.press(b.x+b.width/2,b.y+b.height/2)
}
const floor: GymInventory = {
  floor:{id:'fixture-floor',label:'floor',center:[0,0,0],normal:[0,1,0],width:4.6,height:3.8},
  obstacles: [{id:'fixture-wall',label:'wall',center:[2.3,1,0],normal:[-1,0,0],width:3.8,height:2}],
}

test('first-open setup can preview a separate virtual mat when there is no room reading', () => {
  const seen: (string|null)[] = []
  const gym = new ArGymSetup(()=>null,s=>seen.push(s))
  gym.open(true)
  assert.equal(gym.view().buttons.find(b=>b.action==='floor')?.disabled,true)
  tap(gym,'virtual')
  tap(gym,'preview')
  assert.ok(gym.view().dots)
  tap(gym,'mark')
  const { chart } = gym.view()
  gym.press(chart.x+chart.width/2,chart.y+chart.height/2)
  assert.deepEqual(gym.view().marks,[4])
  assert.equal(gym.view().dots,null)
  tap(gym,'preview')
  const shifted = gym.view().dots
  assert.ok(shifted && Math.hypot(...shifted.mat.center)>.2)
  tap(gym,'reset')
  assert.deepEqual(gym.view().marks,[])
  gym.open(false)
  assert.equal(seen.at(-1),null)
  gym.open(true)
  assert.deepEqual(gym.view().marks,[])
})

test('a confirmed floor plan is removed if its inventory changes, then requires a new choice', () => {
  let inventory: GymInventory|null = floor
  const gym = new ArGymSetup(()=>inventory,()=>{})
  gym.open(true)
  tap(gym,'floor')
  tap(gym,'preview')
  assert.equal(gym.view().dots?.source,'confirmed-surface')
  inventory=null
  assert.equal(gym.invalidateChanged(),true)
  assert.equal(gym.view().dots,null)
  assert.equal(gym.view().buttons.find(b=>b.action==='preview')?.disabled,true)
  inventory=floor
  assert.equal(gym.view().dots,null)
})
