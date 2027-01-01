import { Camera, Color3, Color4, FreeCamera, Mesh, MeshBuilder, RenderTargetTexture, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import type { V3 } from '../../../packages/hidden-worlds/plumber-motion.ts'
import { stageFeedDue, stageFollowShot, type FollowShot } from '../../../packages/hidden-worlds/stage-follow-camera.ts'

/** A synthetic in-world monitor, not a headset camera or a recording surface. */
export function stageWallFeed(scene:Scene,canvas:HTMLCanvasElement,backWall:number,occlusion:readonly Mesh[]) {
  const root=new TransformNode('Stage Cam wall screen',scene)
  root.position.set(0,.665,backWall-.05)
  const frame=MeshBuilder.CreateBox('Stage Cam frame',{width:1.39,height:.77,depth:.05},scene)
  frame.parent=root
  const trim=new StandardMaterial('Stage Cam bronze trim',scene)
  trim.diffuseColor=Color3.FromHexString('#a0683e')
  trim.specularColor=Color3.Black()
  frame.material=trim
  const screen=MeshBuilder.CreatePlane('Stage Cam picture',{width:1.29,height:.726},scene)
  screen.parent=root
  screen.position.z=-.03
  const glass=new StandardMaterial('Stage Cam emissive display',scene)
  glass.disableLighting=true
  glass.diffuseColor=Color3.Black()
  glass.specularColor=Color3.Black()
  glass.emissiveColor=Color3.Black()
  screen.material=glass
  const tally=MeshBuilder.CreateSphere('Stage Cam tally',{diameter:.032,segments:8},scene)
  tally.parent=root
  tally.position.set(.674,.365,-.034)
  const lit=new StandardMaterial('Stage Cam tally light',scene)
  lit.disableLighting=true
  lit.emissiveColor=Color3.FromHexString('#fb7359')
  tally.material=lit
  for(const mesh of [frame,screen,tally])mesh.isPickable=false

  // The seated viewer's camera is never assigned or mutated by this module.
  const camera=new FreeCamera('Stage Cam director',Vector3.Zero(),scene)
  camera.fov=.52
  camera.minZ=.05
  camera.maxZ=20
  const target=new RenderTargetTexture('Stage Cam local framebuffer',{width:512,height:288},scene,{
    generateMipMaps:false,doNotChangeAspectRatio:false,generateStencilBuffer:false,
  })
  target.activeCamera=camera
  target.ignoreCameraViewport=true
  target.clearColor=Color4.FromHexString('#14243BFF')
  target.refreshRate=RenderTargetTexture.REFRESHRATE_RENDER_ONCE
  glass.emissiveTexture=target
  const excluded=new Set<Mesh>([frame,screen,tally,...occlusion])
  // Importing Debbie and editing layouts replace meshes asynchronously. Evaluate
  // dynamically so late props can appear, but never sample the screen into itself.
  target.renderListPredicate=mesh=>!excluded.has(mesh as Mesh)&&mesh.isEnabled()&&mesh.isVisible
  let on=false, last=-Infinity, shot:FollowShot|undefined, frames=0
  target.onAfterRenderObservable.add(()=>{
    canvas.dataset.stageFeedFrames=String(++frames)
  })
  root.setEnabled(false)
  canvas.dataset.stageFeed='off'
  const enable=(visible:boolean)=>{
    if(visible===on)return
    on=visible
    root.setEnabled(on)
    if(on){
      scene.customRenderTargets.push(target)
      canvas.dataset.stageFeed='live'
    } else {
      const i=scene.customRenderTargets.indexOf(target)
      if(i>=0)scene.customRenderTargets.splice(i,1)
      canvas.dataset.stageFeed='off'
      delete canvas.dataset.stageFeedTarget
      delete canvas.dataset.stageFeedSubject
      shot=undefined
      last=-Infinity
    }
  }
  return {
    update(subject:V3|undefined,dt:number,now=performance.now(),cutaway?:FollowShot){
      shot=!cutaway&&subject?stageFollowShot(shot,subject,dt):undefined
      const view=cutaway??shot
      enable(!!view)
      if(!view||!stageFeedDue(now,last))return
      last=now
      camera.position.set(...view.position)
      if(cutaway){
        camera.mode=Camera.ORTHOGRAPHIC_CAMERA
        camera.orthoLeft=-.50;camera.orthoRight=.50;camera.orthoTop=.28125;camera.orthoBottom=-.28125
      }else{
        camera.mode=Camera.PERSPECTIVE_CAMERA
        camera.fov=.52+Math.min(.14,Math.abs(subject![1]+.26-view.target[1]))
      }
      camera.setTarget(Vector3.FromArray(view.target))
      canvas.dataset.stageFeedSubject=cutaway?'midnight':'debbie'
      canvas.dataset.stageFeedTarget=view.target.map(n=>n.toFixed(3)).join(',')
      target.resetRefreshCounter()
    },
    dispose(){
      enable(false)
      target.dispose()
      camera.dispose()
      root.dispose()
      trim.dispose()
      glass.dispose()
      lit.dispose()
    },
  }
}
