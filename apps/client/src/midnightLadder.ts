import { TransformNode } from '@babylonjs/core'
import type { AnimationGroup, AssetContainer, Scene } from '@babylonjs/core'
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader'
import '@babylonjs/loaders/glTF/2.0'
import { midnightLadderFrame, MIDNIGHT_LADDER_CLIP, MIDNIGHT_MEOW_SECONDS, MIDNIGHT_RETREAT_CLIP, MIDNIGHT_WALK_CLIP } from '../../../packages/hidden-worlds/midnight-ladder.ts'
import type { Piece } from '../../../packages/hidden-worlds/stunt-layout.ts'
import type { StuntSound } from './stuntSound.ts'

// The selected local files are the reviewed authored scene assets, not arbitrary
// loaders or remote URLs. They stay in this page; no upload, save or room state.
const sizes={model:941680,meow:73964}
const hashes={
  model:'717786468c70cd59b00c7749d8897eb14f6abc4d608670f71ffbd54bad873ddd',
  meow:'4b973bf8599de4bfcef900eb61b7b4703ce287baf30a1e4fa660e256fa519e4d',
}
type AssetKind=keyof typeof sizes

async function reviewedBytes(file:File,kind:AssetKind) {
  if(file.size!==sizes[kind])throw new Error('Use the original Midnight rehearsal files.')
  const bytes=await file.arrayBuffer()
  const digest=await crypto.subtle.digest('SHA-256',bytes)
  const hash=[...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,'0')).join('')
  if(hash!==hashes[kind])throw new Error('Use the original Midnight rehearsal files.')
  return bytes
}

export function midnightLadder(scene:Scene,canvas:HTMLCanvasElement,picker:HTMLInputElement,status:HTMLElement,sound:StuntSound){
  const root=new TransformNode('Midnight ladder mark',scene)
  root.setEnabled(false)
  const groups=new Map<string,AnimationGroup>()
  let bank:AssetContainer|undefined, wav:AudioBuffer|undefined, group:AnimationGroup|undefined
  let active:Piece|undefined,elapsed=0,epoch=0
  const leave=()=>{
    root.setEnabled(false)
    active=undefined
    group?.stop()
    group=undefined
    delete canvas.dataset.midnightClip
  }
  const ready=()=>{
    canvas.dataset.midnightAssets=bank?'ready':'missing'
    status.textContent=bank
      ? (wav?'Midnight and her meow are loaded for this visit. Retry course to rehearse the mount.':'Midnight is loaded for this visit; no meow file selected. Retry course to rehearse the mount.')
      : 'Choose the original Midnight GLB and optional meow WAV. Files stay on this device.'
  }
  ready()
  picker.onchange=async()=>{
    const files=Array.from(picker.files??[])
    picker.value=''
    if(!files.length)return
    const revision=++epoch
    const model=files.find(f=>f.name.toLowerCase().endsWith('.glb'))
    const meow=files.find(f=>f.name.toLowerCase().endsWith('.wav'))
    status.textContent='Preparing Midnight locally…'
    try{
      const wavBytes=meow?await reviewedBytes(meow,'meow'):undefined
      let nextWav:AudioBuffer|undefined
      if(wavBytes)nextWav=await new OfflineAudioContext(1,1,48000).decodeAudioData(wavBytes)
      if(revision!==epoch)return
      if(model){
        const bytes=await reviewedBytes(model,'model')
        if(revision!==epoch)return
        const incoming=await LoadAssetContainerAsync(new Uint8Array(bytes),scene,{
          pluginExtension:'.glb',pluginOptions:{gltf:{animationStartMode:0}},
        })
        const required=[MIDNIGHT_LADDER_CLIP,MIDNIGHT_RETREAT_CLIP,MIDNIGHT_WALK_CLIP]
        if(revision!==epoch){incoming.dispose();return}
        const imported=required.map(name=>incoming.animationGroups.find(g=>g.name===name))
        if(incoming.skeletons.length!==1||imported.some(g=>!g)){
          incoming.dispose()
          throw new Error('The Midnight performance could not be loaded.')
        }
        leave()
        bank?.dispose()
        bank=incoming
        groups.clear()
        imported.forEach(g=>groups.set(g!.name,g!))
        bank.addAllToScene()
        for(const node of bank.rootNodes)node.parent=root
        for(const mesh of bank.meshes)mesh.isPickable=false
      }
      if(nextWav)wav=nextWav
      ready()
    }catch{
      if(revision===epoch)status.textContent='Could not load those files. Keep the original Midnight GLB and optional meow WAV; Debbie can still dive.'
    }
  }
  return {
    start(piece:Piece|undefined) {
      if(!bank||piece?.kind!=='ceilingBoard')return
      leave()
      elapsed=0
      active=piece
    },
    step(dt:number,allowed:boolean) {
      if(!active)return
      if(!allowed){leave();return}
      const was=elapsed
      elapsed+=dt
      const frame=midnightLadderFrame(active,elapsed)
      if(!frame){leave();return}
      root.position.set(...frame.position)
      root.rotation.y=frame.yaw
      const next=groups.get(frame.clip)!
      if(group!==next){
        group?.stop()
        next.start(false)
        next.pause()
        group=next
      }
      next.goToFrame(next.from+(next.to-next.from)*frame.phase)
      root.setEnabled(true)
      canvas.dataset.midnightClip=frame.clip
      if(wav&&was<MIDNIGHT_MEOW_SECONDS&&elapsed>=MIDNIGHT_MEOW_SECONDS)sound.playFoley(wav)
      return frame.shot
    },
    reset:leave,
    dispose(){
      ++epoch
      picker.onchange=null
      leave()
      bank?.dispose()
      root.dispose()
    },
  }
}
