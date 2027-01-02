import { test } from 'node:test'
import assert from 'node:assert/strict'
import { NullEngine, Quaternion, Ray, Scene, TransformNode, Vector3 } from '@babylonjs/core'
import { PoseHandlesXR } from '../src/poseHandlesXR.ts'
import { PoseStudio } from '../src/poseStudioTablet.ts'

function make(){
  const engine=new NullEngine()
  const scene=new Scene(engine)
  const studio=new PoseStudio()
  const canvas={dataset:{}}
  const handles=new PoseHandlesXR(scene,studio,canvas,()=>{})
  const setup=(joint,parent,offset)=>{
    const node=new TransformNode(joint,scene)
    node.parent=parent?.node??null
    node.position.copyFrom(offset)
    node.rotationQuaternion=Quaternion.Identity()
    return {joint,node,rest:Quaternion.Identity(),axes:[Vector3.Right(),Vector3.Up(),Vector3.Forward()]}
  }
  const head=setup('Head',null,new Vector3(0,.8,.3))
  const arm=setup('LeftForeArm',null,new Vector3(.3,.45,.3))
  const hand=setup('LeftHand',arm,new Vector3(0,-.2,0))
  const bones=[head,arm,hand]
  const draw=()=>handles.draw(bones,1)
  const frame=(at=hand.node.getAbsolutePosition(),closed=false,turn=Quaternion.Identity(),blocked=false)=>{
    return handles.frame([{side:'right',at,turn,ray:new Ray(at,Vector3.Forward()),closed,blocked}])
  }
  return {engine,scene,studio,canvas,handles,head,arm,hand,draw,frame}
}

test('VR blue handles only during local authoring; All and Selected share the existing tablet joint selector',()=>{
  const {engine,studio,scene,canvas,handles,draw}=make()
  try {
    studio.open();draw()
    assert.equal(canvas.dataset.xrPoseHandles,undefined)
    studio.spatial=true;draw()
    assert.equal(canvas.dataset.xrPoseHandles,'3')
    const head=scene.getMeshByName('Debbie pose handle Head')
    assert.equal(head.isPickable,false)
    assert.ok(head.material.alpha>0&&head.material.alpha<1)
    assert.ok(head.material.emissiveColor.b>head.material.emissiveColor.r)
    assert.equal(studio.press(100,470,true),'handled')
    draw()
    assert.equal(canvas.dataset.xrPoseHandles,'1')
    assert.equal(scene.getMeshByName('Debbie pose handle LeftHand').isEnabled(),false)
    studio.press(650,224,true);draw()
    assert.equal(canvas.dataset.xrPoseHandles,'0','an unmapped test joint cannot invent a handle')
    studio.close();draw()
    assert.equal(canvas.dataset.xrPoseHandles,undefined)
  }finally{handles.dispose();engine.dispose()}
})

test('grip rotation is relative and bounded; tablet ownership, tracking loss and release do not start a phantom grip',()=>{
  const {engine,studio,canvas,handles,head,draw,frame}=make()
  try {
    studio.open();studio.spatial=true;draw()
    const at=head.node.getAbsolutePosition()
    frame(at)
    assert.equal(frame(at,true,Quaternion.Identity(),true),undefined)
    assert.equal(frame(at,true),undefined,'drag begins only at fresh squeeze')
    frame(at)
    assert.equal(frame(at,true), 'right')
    assert.equal(canvas.dataset.xrPoseGrip,'right')
    assert.ok(studio.sample(0).Head.every(x=>x===0))
    frame(at,true,Quaternion.RotationAxis(Vector3.Up(),Math.PI/2))
    assert.ok(studio.sample(0).Head.every((x,i)=>x===(i===1?65:0)))
    handles.frame([])
    assert.equal(canvas.dataset.xrPoseGrip,undefined)
    assert.equal(frame(at,true),'right','an interrupted squeeze cannot fall through into a toy grab')
    assert.equal(canvas.dataset.xrPoseGrip,undefined)
    assert.equal(frame(at,false),undefined)
  }finally{handles.dispose();engine.dispose()}
})

test('Move uses a bounded parent solution, never changes the local segment length, and works with keyframe capture',()=>{
  const {engine,studio,scene,handles,arm,hand,draw,frame}=make()
  try {
    studio.open();studio.spatial=true
    studio.press(330,470,true);draw()
    const start=hand.node.getAbsolutePosition().clone(),local=hand.node.position.clone()
    frame(start)
    assert.equal(frame(start,true),'right')
    frame(start.add(new Vector3(0,0,.14)),true)
    assert.ok(studio.sample(0).LeftForeArm.some(v=>Math.abs(v)>20))
    assert.deepEqual(hand.node.position.asArray(),local.asArray())
    studio.press(90,365,true)
    assert.match(studio.view(true).labels.find(label=>label.text.startsWith('Captured')).text,/0\.00s/)
    assert.equal(scene.getMeshByName('Debbie pose handle Head').material.alpha,.26)
  }finally{handles.dispose();engine.dispose()}
})
