import { Color3, DynamicTexture, MeshBuilder, Scene, StandardMaterial, TransformNode } from '@babylonjs/core'
import { BandPlate, type BandPhase } from '../../../packages/hidden-worlds/band-plate.ts'

// Original miniature classical rehearsal waltz; no recording, score excerpt or generated asset.
const bars = [[62,69,65,50],[67,70,64,48],[65,62,69,46],[71,67,64,45],
  [74,69,72,50],[70,65,67,46],[64,71,68,45],[69,64,62,50]]
function synth(ctx:AudioContext){
  const rate=ctx.sampleRate, beat=.26
  const b=ctx.createBuffer(1,Math.floor(rate*beat*bars.length*3),rate), out=b.getChannelData(0)
  const note=(midi:number, pulse:number, level:number,length:number)=>{
    const start=Math.round(pulse*beat*rate), f=440*2**((midi-69)/12)
    for(let i=0;i<length*rate&&start+i<out.length;i++){
      const t=i/rate,w=2*Math.PI*f*t
      out[start+i]!+=level*Math.min(t/.012,1)*Math.exp(-8*t)*(Math.sin(w)+.2*Math.sin(2*w)+.11*Math.sin(3*w))
    }
  }
  bars.forEach((bar,i)=>{const p=i*3; note(bar[3]!,p,.085,.32)
    for(let j=0;j<3;j++)note(bar[j]!,p+j,.15,.22)
  })
  return b
}
export function clockworkRehearsal(scene:Scene,canvas:HTMLCanvasElement) {
  const plate=new BandPlate(), root=new TransformNode('Clockworkestra rehearsal',scene)
  root.position.set(-.57,0,1.04)
  const mat=(name:string,hex:string)=>{const m=new StandardMaterial(name,scene);m.diffuseColor=Color3.FromHexString(hex);return m}
  const brass=mat('clockwork brass','#c59444'), off=mat('BAND idle','#413243'), hot=mat('BAND contact','#f0c04e')
  hot.emissiveColor=Color3.FromHexString('#986320')
  const lizard=mat('Basil rehearsal blockout','#987654'), wormMat=mat('worm on a string','#f68191')
  const deck=MeshBuilder.CreateBox('BAND pressure plate',{width:.24,depth:.26,height:.035},scene)
  deck.parent=root;deck.position.set(.81,.022,0);deck.material=off
  const sign=MeshBuilder.CreatePlane('BAND sign',{width:.21,height:.075},scene)
  sign.parent=root;sign.position.set(.81,.077,.132);sign.rotation.y=Math.PI
  const label=mat('BAND label','#ffffff'), text=new DynamicTexture('BAND lettered sign',{width:256,height:80},scene)
  text.drawText('BAND',24,60,'bold 58px sans-serif','#fff1c4','#4c3225',true,true)
  label.diffuseTexture=text;label.emissiveColor=Color3.FromHexString('#533119');sign.material=label
  const basil= new TransformNode('Basil rehearsal stand-in',scene);basil.parent=root
  const box=(name:string,x:number,y:number,z:number,sx:number,sy:number,sz:number,m:StandardMaterial,parent:TransformNode)=>{
    const v=MeshBuilder.CreateBox(name,{width:sx,height:sy,depth:sz},scene);v.parent=parent;v.position.set(x,y,z);v.material=m;v.isPickable=false;return v
  }
  box('Basil body',-.07,.073,0,.18,.105,.1,lizard,basil);box('Basil head',.04,.107,0,.10,.09,.08,lizard,basil)
  box('Basil tail',-.20,.046,0,.13,.032,.03,lizard,basil)
  for(const x of [-.12,.01])for(const z of [-.06,.06])box('Basil toes',x,.018,z,.058,.024,.032,lizard,basil)
  const lure=box('worm bait',.28,.2,0,.03,.061,.03,wormMat,root)
  const string=box('worm string',.28,.32,0,.004,.24,.004,brass,root)
  const wire=box('clockwork charge rail',1.02,.019,0,.29,.02,.03,off,root)
  const gears=[0,1,2].map(i=>box('clockwork player '+i,1.10+i*.09,.115,0,.065,.16,.085,brass,root))
  const start=document.querySelector<HTMLButtonElement>('#clockwork-start')!, knock=document.querySelector<HTMLButtonElement>('#clockwork-knock')!
  const mute=document.querySelector<HTMLButtonElement>('#clockwork-mute')!
  const reset=document.querySelector<HTMLButtonElement>('#clockwork-reset')!, status=document.querySelector('#clockwork-status')!
  let reduce=false, level=.60
  let context:AudioContext|undefined, gain:GainNode|undefined, buffer:AudioBuffer|undefined, voice:AudioBufferSourceNode|undefined
  let enabled=false, muted=false, clock=0, previous:BandPhase|undefined
  function unlock(){ if(!context){context=new AudioContext();gain=context.createGain();gain.connect(context.destination);buffer=synth(context)}
    gain!.gain.value=level*.42; void context.resume().catch(()=>{})
  }
  function stop(){if(voice){voice.stop();voice.disconnect();voice=undefined}}
  function gate(){if(!enabled||plate.phase!=='on'||muted||level===0||document.hidden){stop();return}
    if(!voice&&context&&gain&&buffer){voice=context.createBufferSource();voice.buffer=buffer;voice.loop=true;voice.connect(gain);voice.start()}
  }
  function cough(){
    if(muted||level===0||document.hidden||!context||!gain)return
    const n=context.createBuffer(1,Math.round(context.sampleRate*.14),context.sampleRate)
    const d=n.getChannelData(0);let seed=47, low=0
    for(let i=0;i<d.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;low+=.24*((seed/2**31-1)-low);d[i]=low*Math.sin(Math.PI*i/d.length)*.30}
    const s=context.createBufferSource();s.buffer=n;s.connect(gain);s.onended=()=>s.disconnect();s.start()
  }
  const refresh=()=>{
    const state=plate.phase
    if(previous!==state){ status.textContent=({silent:'Silent.',cough:'A cough.',lure:'The worm drops.',follow:'Basil follows the worm.',on:'BAND powered.',off:'Basil is off the plate. Music stopped.'})[state]
      canvas.dataset.clockwork=state; knock.disabled=state!=='on'; if(state==='cough')cough();previous=state
    }
    gate();deck.material=wire.material=state==='on'?hot:off
    basil.position.x=plate.foot;basil.position.y=state==='follow'&&!reduce ? .012*Math.abs(Math.sin(plate.time*23)):0
    const bait=state==='lure'||state==='follow';lure.setEnabled(bait);string.setEnabled(bait)
    lure.position.x=string.position.x=.27+plate.foot
    lure.position.y=.13+Math.max(0,1.4-plate.time)*.24;string.position.y=lure.position.y+.15
    gears.forEach((g,i)=>{g.rotation.z=state==='on'&&!reduce?Math.sin(clock*18+i)*.27:0})
  }
  start.addEventListener('click',()=>{try{unlock()}catch{/* Silent visual fallback. */}enabled=true;stop();plate.start();refresh()})
  knock.addEventListener('click',()=>{plate.knockOff();refresh()})
  mute.addEventListener('click',()=>{muted=!muted;mute.setAttribute('aria-pressed',String(muted));gate()})
  reset.addEventListener('click',()=>{plate.reset();refresh()})
  const hidden=()=>{if(document.hidden){plate.reset();refresh()}}
  document.addEventListener('visibilitychange',hidden)
  root.setEnabled(false)
  return {
    setPreferences(volume:number,reduced:boolean){level=volume;reduce=reduced;if(gain)gain.gain.value=level*.42;gate()},
    update(show:boolean,dt:number){start.disabled=!show;root.setEnabled(show&&enabled);if(!show){plate.reset();enabled=false}else if(enabled){clock=(clock+Math.min(.1,Math.max(0,dt)))%1000;plate.step(dt)}refresh()},
    dispose(){document.removeEventListener('visibilitychange',hidden);stop();void context?.close();root.dispose();}
  }
}
