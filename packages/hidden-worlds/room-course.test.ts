import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRoomModel } from './room-model.ts'
import { ROOM_FIXTURES } from './room-fixtures.ts'
import { buildRoomCourse, clearCoursePath, findCourseRoute, replayCourseRoute } from './room-course.ts'

test('furnished rooms expose a floor-to-table route with swept trajectory replay',()=>{
  for(const name of ['tidy','cluttered']){
    const room=createRoomModel(ROOM_FIXTURES[name]),course=buildRoomCourse(room)
    const route=findCourseRoute(room,course,[-1,0,1],[0,.76,0])
    assert.ok(route,name)
    assert.match(route.start.surface,/floor/)
    assert.match(route.goal.surface,/table/)
    assert.ok(route.links.some(e=>e.move!=='run'))
    assert.ok(replayCourseRoute(room,course,route))
    const bad={...route,links:[{...route.links[0]!,points:[[50,0,0] as [number,number,number]]},...route.links.slice(1)]}
    assert.equal(replayCourseRoute(room,course,bad),false)
  }
})
test('wall and ceiling anchors carry local up, and are connected by candidates',()=>{
  const room=createRoomModel(ROOM_FIXTURES.tidy),course=buildRoomCourse(room)
  const wall=findCourseRoute(room,course,[-1,0,1],[2.25,1.7,0])
  const ceiling=findCourseRoute(room,course,[-1,0,1],[0,2.5,0])
  assert.ok(wall&&ceiling)
  assert.deepEqual(wall.goal.up,[-1,0,0]);assert.deepEqual(ceiling.goal.up,[0,-1,0])
  assert.ok(wall.links.some(e=>e.move==='climb'||e.move==='transfer'))
  assert.ok(replayCourseRoute(room,course,wall));assert.ok(replayCourseRoute(room,course,ceiling))
})
test('unreachable high table gets a clear lift and bridge route, not an impossible jump',()=>{
  const room=createRoomModel({...ROOM_FIXTURES.floorOnly,boxes:[{id:'high-table',label:'table',center:[0,.5,0],size:[1,1,1]}]})
  const c=buildRoomCourse(room),r=findCourseRoute(room,c,[-1.4,0,1.25],[0,1,0])
  assert.ok(r);assert.deepEqual(r.generated.map(e=>e.move),['lift','bridge','lift'])
  assert.ok(replayCourseRoute(room,c,r));assert.equal(clearCoursePath(room,[[-1,.3,0],[1,.3,0]],c.radius),false)
})
test('floor-only, empty and missed-furniture rooms retain reachable floor paths',()=>{
  for(const input of [ROOM_FIXTURES.floorOnly,{},ROOM_FIXTURES.missedFurniture]){
    const room=createRoomModel(input),c=buildRoomCourse(room),r=findCourseRoute(room,c,[-.7,0,1],[.7,0,1])
    assert.ok(r);assert.ok(replayCourseRoute(room,c,r));assert.ok(r.links.length)
    assert.equal(findCourseRoute(room,c,[0,0,0],[100,100,100]),null)
  }
})
test('course is repeatable, bounded and adjusted to hero size',()=>{
  const room=createRoomModel(ROOM_FIXTURES.narrow),a=buildRoomCourse(room,.3),b=buildRoomCourse(room,.3),large=buildRoomCourse(room,.8)
  assert.deepEqual(a,b);assert.ok(a.anchors.length<=420);assert.ok(large.anchors.length<a.anchors.length)
  assert.equal(large.radius,.4);assert.throws(()=>buildRoomCourse(room,NaN),RangeError)
})
