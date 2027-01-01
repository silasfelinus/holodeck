import { Engine, Scene, ArcRotateCamera, HemisphericLight, Vector3 } from '@babylonjs/core'
import { ModelViewer } from '../src/modelViewer.ts'
import { PrivateFamiliarRuntime, type FamiliarGrant, type FamiliarScope, type FamiliarSlot } from '../src/privateFamiliar.ts'
import { AR_LAYER } from '../src/arControl.ts'

const canvas=document.querySelector<HTMLCanvasElement>('#proof')!
const input=document.querySelector<HTMLInputElement>('#selected')!
const engine=new Engine(canvas,false)
const scene=new Scene(engine)
const camera=new ArcRotateCamera('owner rehearsal',Math.PI/2,1.25,3.5,new Vector3(0,.6,0),scene)
new HemisphericLight('preview light',Vector3.Up(),scene)
engine.runRenderLoop(()=>scene.render())
function expect(ok: unknown, label: string): asserts ok {if(!ok)throw Error(label)}

input.onchange=async()=>{
  const [avatar,cat]=input.files??[]
  try {
    const clips=JSON.parse(document.body.dataset.clips!) as Record<FamiliarSlot,string>
    expect(avatar&&cat,'owner-selected local binaries')
    const bytes={avatar:new Uint8Array(await avatar.arrayBuffer()),cat:new Uint8Array(await cat.arrayBuffer())}
    let allowed=true
    let reads=0
    const transport: typeof fetch=async (request,init)=>{
      const slot=new URL(String(request)).pathname.split('/').at(-2)
      const h=new Headers(init?.headers), range=/^bytes=(\d+)-(\d+)$/.exec(h.get('Range')??'')
      if(!allowed||h.get('Authorization')!=='Bearer local-owner-fixture'||!range||slot!=='avatar'&&slot!=='cat')
        return new Response(null,{status:403})
      reads++
      return new Response(bytes[slot].slice(+range[1]!,+range[2]!+1),
        {status:206,headers:{'Content-Type':'model/gltf-binary'}})
    }
    const sha=async (file: Uint8Array<ArrayBuffer>) =>
      Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',file)),n=>n.toString(16).padStart(2,'0')).join('')
    const reviewers: Record<FamiliarSlot,FamiliarGrant> = {
      avatar:{owner:'local-owner',session:'local-session',slot:'avatar',destination:'familiar',audience:'owner-only',
        access:{origin:location.origin,bearer:'local-owner-fixture'},source:{library:'owner-only',item:'avatar',name:'avatar.glb',bytes:bytes.avatar.length},
        sha256:await sha(bytes.avatar),clip:clips.avatar},
      cat:{owner:'local-owner',session:'local-session',slot:'cat',destination:'familiar',audience:'owner-only',
        access:{origin:location.origin,bearer:'local-owner-fixture'},source:{library:'owner-only',item:'cat',name:'cat.glb',bytes:bytes.cat.length},
        sha256:await sha(bytes.cat),clip:clips.cat},
    }
    const runtime=new PrivateFamiliarRuntime(async (_,slot)=>reviewers[slot],()=>new ModelViewer(scene,Vector3.Zero()).familiarPlayback(transport))
    const scope: FamiliarScope={owner:'local-owner',session:'local-session',place:'proof',presentation:'flat',spots:{avatar:[-.65,0,0],cat:[.65,0,0]}}
    const shown=(slot: FamiliarSlot)=>runtime.state(slot)==='visible'
    const playing=()=>scene.animationGroups.filter(g=>g.isPlaying)
    const baseCamera=camera.position.clone()
    runtime.context({...scope,owner:'different-owner'})
    await runtime.toggle('avatar')
    expect(!shown('avatar')&&reads===0,'different owner made no asset request')
    runtime.context(scope)
    await Promise.all([runtime.toggle('avatar'),runtime.toggle('cat')])
    expect(shown('avatar')&&shown('cat')&&playing().length===2,'two exact approved clips')
    expect(Object.values(clips).every(clip=>playing().some(g=>g.name===clip)),'rendering pinned motions')
    await runtime.toggle('avatar')
    expect(!shown('avatar')&&shown('cat')&&playing().length===1,'independent toggling')
    runtime.context({...scope,presentation:'ar'})
    expect(scene.meshes.length===0&&playing().length===0,'presentation change cleanup')
    await runtime.toggle('cat')
    expect(shown('cat')&&scene.meshes.length>0&&scene.meshes.every(mesh=>mesh.layerMask===AR_LAYER),'only on AR layer')
    runtime.context({...scope,presentation:'ar',spots:{avatar:undefined,cat:undefined}})
    expect(!shown('cat')&&scene.meshes.length===0,'AR tracking loss cleanup')
    runtime.context(scope)
    allowed=false
    await runtime.toggle('avatar')
    expect(runtime.state('avatar')==='unavailable'&&scene.meshes.length===0,'revoked source never loaded')
    runtime.clear()
    expect(camera.position.equals(baseCamera)&&scene.animationGroups.length===0,'no camera move, no retained actors')
    document.body.dataset.proof='passed'
  }catch(error){
    document.body.dataset.proof='failed'
    document.body.dataset.error=String(error)
  }
}
document.body.dataset.ready='yes'
