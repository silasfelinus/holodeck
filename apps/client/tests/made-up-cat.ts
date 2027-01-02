// A cat nobody owns: boxes on a skeleton, in the shape the Unreal converter writes
// (centimetres, facing along x, one skin, clips that share it, walking off as it walks).
type Q=[number,number,number,number]
type Part={bone:string;at:[number,number,number];size:[number,number,number]}
// name, parent, place from the parent in centimetres
const BONES:[string,string|null,[number,number,number]][]=[
  ['root',null,[0,0,0]],['pelvis','root',[-12,18,0]],['spine','pelvis',[14,1,0]],['neck','spine',[10,3,0]],['head','neck',[6,6,0]],
  ['tail_01','pelvis',[-6,2,0]],['tail_02','tail_01',[-9,3,0]],
  ['leg_fl','spine',[7,-3,-4]],['paw_fl','leg_fl',[0,-9,0]],['leg_fr','spine',[7,-3,4]],['paw_fr','leg_fr',[0,-9,0]],
  ['leg_bl','pelvis',[-2,-2,-4]],['paw_bl','leg_bl',[0,-9,0]],['leg_br','pelvis',[-2,-2,4]],['paw_br','leg_br',[0,-9,0]],
]
const PARTS:Part[]=[
  {bone:'pelvis',at:[3,0,0],size:[16,9,9]},{bone:'spine',at:[3,0,0],size:[14,9,8]},{bone:'neck',at:[3,2,0],size:[6,6,5]},{bone:'head',at:[3,1,0],size:[9,8,8]},
  {bone:'head',at:[1,6,-2.6],size:[2,4,2]},{bone:'head',at:[1,6,2.6],size:[2,4,2]},
  {bone:'tail_01',at:[-4,1,0],size:[10,2.4,2.4]},{bone:'tail_02',at:[-4,2,0],size:[9,2,2]},
  ...['fl','fr','bl','br'].flatMap(l=>[{bone:'leg_'+l,at:[0,-4.5,0],size:[3.4,9,3]},{bone:'paw_'+l,at:[.6,-3,0],size:[3.6,6,3]}] as Part[]),
]
const about=(axis:'x'|'y'|'z',degrees:number):Q=>{const h=degrees*Math.PI/360,s=Math.sin(h);return [axis==='x'?s:0,axis==='y'?s:0,axis==='z'?s:0,Math.cos(h)]}
type Key={turn?:Record<string,Q>;move?:Record<string,[number,number,number]>}
type Clip={name:string;seconds:number;keys:Key[]}
const z=(a:number)=>about('z',a)
const stride=(swing:number,far:number,bob=0)=>[0,.25,.5,.75,1].map(t=>{
  const s=Math.sin(t*Math.PI*2)*swing,c=Math.cos(t*Math.PI*2)*swing
  return {turn:{leg_fl:z(s),leg_br:z(s),leg_fr:z(-s),leg_bl:z(-s),paw_fl:z(-Math.max(0,c)),paw_br:z(-Math.max(0,c)),paw_fr:z(-Math.max(0,-c)),paw_bl:z(-Math.max(0,-c)),tail_01:about('y',s*.4)},
    move:{root:[far*t,0,0] as [number,number,number],pelvis:[-12,18+bob*Math.abs(Math.sin(t*Math.PI*2)),0] as [number,number,number]}}
})
const SIT:Key={turn:{pelvis:z(42),leg_bl:z(20),leg_br:z(20),paw_bl:z(-62),paw_br:z(-62),spine:z(-4),leg_fl:z(-38),leg_fr:z(-38),neck:z(-22),tail_01:z(-30)},move:{pelvis:[-9,10,0]}}
const LIE:Key={turn:{leg_bl:z(80),leg_br:z(80),paw_bl:z(-82),paw_br:z(-82),leg_fl:z(80),leg_fr:z(80),paw_fl:z(0),paw_fr:z(0),tail_01:about('y',40)},move:{pelvis:[-12,6,0]}}
const SLEEP:Key={turn:{...LIE.turn,neck:z(-55),head:z(10),tail_01:about('y',95)},move:{pelvis:[-12,5.4,0]}}
const BOW:Key={turn:{pelvis:z(-16),spine:z(-12),leg_fl:z(75),leg_fr:z(75),leg_bl:z(16),leg_br:z(16),neck:z(30),tail_01:z(-35)},move:{pelvis:[-12,17.5,0]}}
const STAND:Key={turn:{},move:{pelvis:[-12,18,0]}}
const wag=(key:Key,by:number):Key=>({...key,turn:{...key.turn,tail_02:about('y',by)}})
const ALL:Clip[]=[
  {name:'Cat_Idle_1',seconds:3,keys:[wag(STAND,-20),wag(STAND,20),wag(STAND,-20)]},
  {name:'Cat_Idle_2',seconds:3,keys:[STAND,{...STAND,turn:{head:about('x',25)}},STAND]},
  {name:'Cat_Walk_F',seconds:1,keys:stride(28,44)},{name:'Cat_Walk_B',seconds:1,keys:stride(28,-44)},
  {name:'Cat_Trot_F',seconds:.6,keys:stride(36,62,1)},{name:'Cat_Run_F',seconds:.45,keys:stride(48,95,3)},
  {name:'Cat_Turn_L',seconds:1,keys:stride(14,0)},{name:'Cat_Turn_R',seconds:1,keys:stride(14,0)},
  {name:'Cat_Sit_start',seconds:.8,keys:[STAND,SIT]},{name:'Cat_Sit_loop',seconds:3,keys:[wag(SIT,-15),wag(SIT,15),wag(SIT,-15)]},
  {name:'Cat_Lie_start',seconds:1,keys:[STAND,LIE]},{name:'Cat_Lie_loop',seconds:3,keys:[wag(LIE,-15),wag(LIE,15),wag(LIE,-15)]},
  {name:'Cat_Sleep_loop',seconds:4,keys:[SLEEP,{...SLEEP,move:{pelvis:[-12,5.8,0]}},SLEEP]},
  {name:'Cat_Stretch',seconds:2.4,keys:[STAND,BOW,BOW,STAND]},
  {name:'Cat_Caress_idle_sit',seconds:2,keys:[SIT,{...SIT,turn:{...SIT.turn,head:about('x',-30)}},SIT]},
  {name:'Cat_Jump_Place',seconds:.9,keys:[STAND,{...STAND,move:{pelvis:[-12,30,0]}},STAND]},
  {name:'Cat_Death_1',seconds:1,keys:[STAND,LIE]},
]
/** Leave names out to see what a cat does without them. */
export function madeUpCat(without:readonly string[]=[]):Uint8Array<ArrayBuffer> {
  const bytes:number[]=[], views:object[]=[], accessors:object[]=[]
  const add=(data:Float32Array|Uint16Array|Uint8Array,type:string,componentType:number,count:number,target?:number,range?:object)=>{
    while(bytes.length%4)bytes.push(0)
    views.push({buffer:0,byteOffset:bytes.length,byteLength:data.byteLength,...(target?{target}:{})})
    bytes.push(...new Uint8Array(data.buffer,data.byteOffset,data.byteLength))
    return accessors.push({bufferView:views.length-1,componentType,count,type,...range})-1
  }
  const index=new Map(BONES.map(([name],i)=>[name,i])), place=new Map<string,[number,number,number]>()
  for(const [name,parent,at] of BONES){const p=parent?place.get(parent)!:[0,0,0];place.set(name,[p[0]!+at[0],p[1]!+at[1],p[2]!+at[2]])}
  const position:number[]=[],normal:number[]=[],joints:number[]=[],weights:number[]=[],indices:number[]=[]
  for(const {bone,at,size} of PARTS) {
    const o=place.get(bone)!
    for(const [a,b,c] of [[0,1,2],[1,2,0],[2,0,1]] as const)for(const side of [-1,1]) {
      const first=position.length/3
      for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]] as const) {
        const p=[0,0,0],n=[0,0,0];p[a]=side;p[b]=u;p[c]=v;n[a]=side
        position.push(...p.map((k,i)=>o[i]!+at[i]!+k*size[i]!/2));normal.push(...n);joints.push(index.get(bone)!,0,0,0);weights.push(1,0,0,0)
      }
      indices.push(...(side>0?[0,1,2,0,2,3]:[0,2,1,0,3,2]).map(i=>first+i))
    }
  }
  const count=position.length/3, ends=(pick:typeof Math.min)=>[0,1,2].map(i=>pick(...position.filter((_,n)=>n%3===i)))
  const attributes={POSITION:add(new Float32Array(position),'VEC3',5126,count,34962,{min:ends(Math.min),max:ends(Math.max)}),NORMAL:add(new Float32Array(normal),'VEC3',5126,count,34962),
    JOINTS_0:add(new Uint8Array(joints),'VEC4',5121,count,34962),WEIGHTS_0:add(new Float32Array(weights),'VEC4',5126,count,34962)}
  const faces=add(new Uint16Array(indices),'SCALAR',5123,indices.length,34963)
  const inverse=add(new Float32Array(BONES.flatMap(([name])=>{const [x,y,w]=place.get(name)!;return [1,0,0,0,0,1,0,0,0,0,1,0,-x,-y,-w,1]})),'MAT4',5126,BONES.length)
  const animations=ALL.filter(clip=>!without.some(word=>clip.name.includes(word))).map(({name,seconds,keys})=>{
    const samplers:object[]=[],channels:object[]=[]
    const input=add(new Float32Array(keys.map((_,i)=>seconds*i/(keys.length-1))),'SCALAR',5126,keys.length,undefined,{min:[0],max:[Math.fround(seconds)]})
    for(const [bone,,rest] of BONES) {
      const turns=keys.flatMap(key=>key.turn?.[bone]??[0,0,0,1]), moves=keys.flatMap(key=>key.move?.[bone]??rest)
      samplers.push({input,output:add(new Float32Array(turns),'VEC4',5126,keys.length)});channels.push({sampler:samplers.length-1,target:{node:index.get(bone)!+2,path:'rotation'}})
      if(bone==='root'||bone==='pelvis'){samplers.push({input,output:add(new Float32Array(moves),'VEC3',5126,keys.length)});channels.push({sampler:samplers.length-1,target:{node:index.get(bone)!+2,path:'translation'}})}
    }
    return {name,samplers,channels}
  })
  const nodes=[{name:'scene',children:[1,2],scale:[.01,.01,.01]},{name:'body',mesh:0,skin:0},
    ...BONES.map(([name,,translation])=>({name,translation,rotation:[0,0,0,1],children:BONES.flatMap(([,parent],i)=>parent===name?[i+2]:[])})).map(n=>n.children.length?n:{...n,children:undefined})]
  while(bytes.length%4)bytes.push(0)
  const doc={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes,meshes:[{primitives:[{attributes,indices:faces,material:0}]}],
    materials:[{pbrMetallicRoughness:{baseColorFactor:[.9,.55,.2,1],metallicFactor:0}}],skins:[{joints:BONES.map((_,i)=>i+2),inverseBindMatrices:inverse,skeleton:2}],
    animations,buffers:[{byteLength:bytes.length}],bufferViews:views,accessors}
  let text=JSON.stringify(doc);text=text.padEnd(Math.ceil(text.length/4)*4)
  const json=new TextEncoder().encode(text), out=new Uint8Array(28+json.length+bytes.length), head=new DataView(out.buffer)
  head.setUint32(0,0x46546c67,true);head.setUint32(4,2,true);head.setUint32(8,out.length,true);head.setUint32(12,json.length,true);head.setUint32(16,0x4e4f534a,true)
  out.set(json,20);head.setUint32(20+json.length,bytes.length,true);head.setUint32(24+json.length,0x004e4942,true);out.set(bytes,28+json.length)
  return out
}
