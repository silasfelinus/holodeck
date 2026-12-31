import { PLUNGER_LIMIT, PlungerPop } from '../../../packages/hidden-worlds/plunger-pop.ts'
import type { Vec3 } from '../../../packages/toys/world.ts'

const stage = document.querySelector<HTMLCanvasElement>('#booth')!
const ctx = stage.getContext('2d')!
const equip = document.querySelector<HTMLButtonElement>('#equip')!
const clear = document.querySelector<HTMLButtonElement>('#clear')!
const score = document.querySelector('#score')!
const targets = document.querySelector('#targets')!
const plungers = document.querySelector('#plungers')!
const status = document.querySelector('#message')!
const eye: Vec3 = [0,1.1,0]
const face: Vec3 = [0,0,1]
const game = new PlungerPop()
let aim = [.5,.5], prior = 0
const focal = (w:number,h:number) => Math.min(w*.82,h*1.08)
const clamp = (n:number,lo:number,hi:number) => Math.min(hi,Math.max(lo,n))

function pop() {
  if(!game.equipped)return
  const {width:w,height:h} = stage.getBoundingClientRect()
  if(!w||!h)return
  const f=focal(w,h)
  game.shoot(eye,[(aim[0]!-.5)*w/f,-(aim[1]!-.5)*h/f,1])
}
function drop(message='Toy down. Pick it up to start a new run.') {
  game.drop()
  equip.textContent='Equip pop gun';equip.setAttribute('aria-pressed','false')
  clear.disabled=true
  status.textContent=message
}
equip.addEventListener('click',()=>{
  if(game.equipped){drop();return}
  game.equip({eye,face})
  equip.textContent='Drop pop gun';equip.setAttribute('aria-pressed','true')
  clear.disabled=false
  status.textContent='Ready. Aim for the painted circles.'
  stage.focus()
})
clear.addEventListener('click',()=>{
  game.clearShots()
  status.textContent='All plungers cleared.'
})
function move(event:PointerEvent) {
  const r=stage.getBoundingClientRect()
  if(r.width&&r.height)aim=[clamp((event.clientX-r.left)/r.width,.02,.98),clamp((event.clientY-r.top)/r.height,.02,.98)]
}
stage.addEventListener('pointermove',move)
stage.addEventListener('pointerdown',event=>{
  if(event.button!==0||!event.isPrimary||!game.equipped)return
  event.preventDefault();stage.focus();move(event);pop()
})
stage.addEventListener('keydown',event=>{
  const shift:Record<string,[number,number]>={ArrowLeft:[-.025,0],ArrowRight:[.025,0],ArrowUp:[0,-.025],ArrowDown:[0,.025]}
  if(!game.equipped)return
  if(event.code==='Space'){
    event.preventDefault();if(!event.repeat)pop();return
  }
  const step=shift[event.key]
  if(!step)return
  event.preventDefault()
  aim=[clamp(aim[0]!+step[0],.02,.98),clamp(aim[1]!+step[1],.02,.98)]
})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&game.equipped)drop('Rehearsal paused. Equip the toy to resume.')})
window.addEventListener('pagehide',()=>{if(game.equipped)drop()})

function ring(x:number,y:number,r:number,color:string){
  ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()
}
function draw(now:number) {
  const events=game.step(prior?(now-prior)/1000:0);prior=now
  for(const event of events)status.textContent=event.kind==='target'?'Pop! One point. New target up.':'Stuck to the virtual panel.'
  const snapshot=game.snapshot()
  score.textContent=String(snapshot.score);targets.textContent=String(snapshot.targets.length)
  clear.disabled=!game.equipped
  const stuck=snapshot.shots.filter(s=>s.stuck).length
  plungers.textContent=snapshot.shots.length+' / '+PLUNGER_LIMIT
  stage.dataset.stuck=String(stuck)
  stage.dataset.targetIds=snapshot.targets.map(t=>t.id).join(',')
  const {width:w,height:h}=stage.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,2)
  if(stage.width!==Math.round(w*dpr)||stage.height!==Math.round(h*dpr)){
    stage.width=Math.round(w*dpr);stage.height=Math.round(h*dpr)
  }
  ctx.setTransform(dpr,0,0,dpr,0,0)
  const f=focal(w,h)
  const project=([x,y,z]:Vec3):[number,number,number]=>[w/2+x*f/z,h/2-(y-eye[1])*f/z,f/z]
  const bg=ctx.createRadialGradient(w/2,h*.45,0,w/2,h*.5,Math.max(w,h)*.63)
  bg.addColorStop(0,'#5b3f50');bg.addColorStop(1,'#161727')
  ctx.fillStyle=bg;ctx.fillRect(0,0,w,h)
  const [x0,y0]=project([-1.325,1.95,2.65]),[x1,y1]=project([1.325,.25,2.65])
  ctx.fillStyle='#35283c';ctx.fillRect(x0,y0,x1-x0,y1-y0)
  ctx.strokeStyle='#c89661';ctx.lineWidth=2;ctx.strokeRect(x0,y0,x1-x0,y1-y0)
  ctx.fillStyle='#e9bf8e';ctx.font='600 11px system-ui';ctx.textAlign='center'
  ctx.fillText('VIRTUAL PRACTICE PANEL',w/2,y0+15)
  for(const t of [...snapshot.targets].sort((a,b)=>b.at[2]-a.at[2])){
    const [x,y,k]=project(t.at),r=t.radius*k
    ring(x,y,r+3,'#1e182d');ring(x,y,r,'#fff0ce');ring(x,y,r*.77,'#ec6a67')
    ring(x,y,r*.56,'#fff0ce');ring(x,y,r*.34,'#20aa9b');ring(x,y,r*.12,'#ffdc79')
  }
  for(const s of snapshot.shots){
    if(s.at[2]<.13)continue
    const [x,y,k]=project(s.at),r=clamp(k*.033,3,13)
    ctx.strokeStyle='#ffce65';ctx.lineWidth=Math.max(2,r*.36)
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+r*.8,y+r*1.05);ctx.stroke()
    ring(x,y,r,s.stuck?'#e37974':'#ff8e7d')
    ring(x+r*.8,y+r*1.05,r*.35,'#6ae4d4')
  }
  if(game.equipped){
    const x=aim[0]!*w,y=aim[1]!*h
    ctx.strokeStyle='#fff0ce';ctx.lineWidth=1.75;ctx.beginPath();ctx.arc(x,y,9,0,Math.PI*2)
    ctx.moveTo(x-13,y);ctx.lineTo(x-5,y);ctx.moveTo(x+5,y);ctx.lineTo(x+13,y)
    ctx.moveTo(x,y-13);ctx.lineTo(x,y-5);ctx.moveTo(x,y+5);ctx.lineTo(x,y+13);ctx.stroke()
  } else {
    ctx.fillStyle='#22172acc';ctx.fillRect(w/2-104,h/2-24,208,48)
    ctx.fillStyle='#fff1dc';ctx.font='650 16px system-ui';ctx.fillText('Equip the pop gun',w/2,h/2+6)
  }
  requestAnimationFrame(draw)
}
requestAnimationFrame(draw)
