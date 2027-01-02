import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PoseStudio } from '../apps/client/src/poseStudioTablet.ts'

test('spatial authoring exposes All/Selected, allows bounded angles, and preserves version-one local clips',()=>{
  const values=new Map<string,string>()
  const studio=new PoseStudio({
    getItem:key=>values.get(key)??null,setItem:(key,value)=>{values.set(key,value)},
  })
  studio.open()
  assert.ok(!studio.view(true).buttons.some(button=>button.id==='handles'))
  studio.updateHandle('Head',[44,0,0])
  assert.deepEqual(studio.sample(0),{})
  studio.spatial=true
  assert.equal(studio.press(120,465,true),'handled')
  assert.equal(studio.allHandles,false)
  assert.equal(studio.press(350,465,true),'handled')
  assert.equal(studio.handleMode,'move')
  studio.selectHandle('LeftHand')
  assert.equal(studio.selectedJoint,'LeftHand')
  studio.updateHandle('LeftForeArm',[800,-100,20])
  studio.press(80,364,true)
  studio.press(384,295,true)
  studio.updateHandle('LeftForeArm',[15,3,2])
  studio.press(80,364,true)
  studio.press(500,364,true)
  studio.press(42,220,true)
  studio.press(530,422,true)
  const stored=JSON.parse([...values.values()][0]!)
  assert.equal(stored.version,1)
  assert.deepEqual(stored.sequences[0].frames[0].pose.LeftForeArm,[135,-15,15])
  assert.deepEqual(stored.sequences[0].frames[1].pose.LeftForeArm,[15,3,2])
  studio.close();studio.open()
  assert.equal(studio.handleMode,'rotate')
  assert.equal(studio.allHandles,true)
})
