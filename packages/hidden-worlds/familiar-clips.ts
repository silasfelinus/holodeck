// Which of an animal's own clips answers each thing a familiar does. Packs name
// their clips in a hundred ways, so this reads names, not one pack's list.
import type { Move, Temper } from './familiar-mind.ts'

export type ClipInfo = Readonly<{ name:string; seconds:number }>
export type ClipPick = Readonly<{ name:string; loop:boolean; intro?:string }>
/** What a cat is asked for, in the words the tablet uses. */
export const CAT_WANTS = ['stand','walk','trot','run','turn','sit','lie','sleep','stretch','groom','stroke','meow','pounce'] as const
export type CatWant = typeof CAT_WANTS[number]
export type CatLife = {
  clips:Partial<Record<string,ClipPick>>
  moves:Move[]
  /** What this cat has no clip for, and what it does instead. */
  missing:{want:CatWant;uses:CatWant|'nothing'}[]
}
/** Curious, unhurried, and fond of you on its own terms. */
export const CAT_TEMPER:Temper={bold:.6,lively:.35,fond:.45}

const SAME:Readonly<Record<string,string>>={
  f:'forward',fwd:'forward',front:'forward',b:'back',bwd:'back',backward:'back',backwards:'back',bw:'back',fw:'forward',
  l:'left',lft:'left',r:'right',rgt:'right',sleeping:'sleep',asleep:'sleep',nap:'sleep',lying:'lie',laying:'lie',lay:'lie',laydown:'lie',
  sitting:'sit',seat:'sit',seated:'sit',walking:'walk',running:'run',gallop:'run',sprint:'run',trotting:'trot',jog:'trot',
  stretching:'stretch',yawn:'stretch',yawning:'stretch',licking:'groom',lick:'groom',grooming:'groom',cleaning:'groom',clean:'groom',wash:'groom',washing:'groom',
  caress:'stroke',petting:'stroke',pet:'stroke',petted:'stroke',purr:'stroke',stroking:'stroke',meowing:'meow',miaow:'meow',talk:'meow',
  jumping:'jump',leap:'jump',pouncing:'pounce',idling:'idle',breathe:'idle',breathing:'idle',begin:'start',finish:'end',stop:'end',standup:'end',getup:'end',
  turning:'turn',rotate:'turn',rotation:'turn',crouching:'crouch',sneak:'crouch',stalk:'crouch',
}
const NOISE=new Set(['anim','animation','as','a','sk','cat','cats','kitten','kitty','lowpoly','low','poly','rig','armature','ip','inplace','seq','take','mixamo','com','the'])
export function clipWords(name:string) {
  return name.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/([A-Za-z])(\d)/g,'$1 $2').toLowerCase().split(/[^a-z0-9]+/)
    .filter(word=>word&&!NOISE.has(word)).map(word=>SAME[word]??word)
}
type Ask={need:readonly string[];ban?:readonly string[]}
// Nothing here ever plays at somebody being hurt.
const NEVER=['death','die','dead','dying','hit','damage','hurt','stun','ragdoll','additive','add','pose','tpose','apose']
const STILL=['start','end','left','right','back','up','down','attack','swim','fall','eat','drink','turn','root','rm']
const GAIT=[...STILL,'crouch','jump','hide','idle','sit','lie','to']
const has=(words:readonly string[],need:readonly string[])=>need.every(n=>words.includes(n))

function find(clips:readonly (ClipInfo&{words:string[]})[],asks:readonly Ask[]) {
  for(const {need,ban=[]} of asks) {
    const fit=clips.filter(c=>has(c.words,need)&&!c.words.some(w=>!need.includes(w)&&(ban.includes(w)||NEVER.includes(w))))
      .sort((a,b)=>extra(a.words,need)-extra(b.words,need)||(a.name<b.name?-1:1))
    if(fit.length)return fit
  }
  return []
}
// The plainest name wins; going forward, looping and standing by are no strangers.
const extra=(words:readonly string[],need:readonly string[])=>words.reduce((n,w)=>n+(need.includes(w)?0:/^\d+$/.test(w)?.1:['forward','loop','idle','place','in'].includes(w)?.05:1),0)

export function catLife(list:readonly ClipInfo[]):CatLife {
  const clips=list.filter(c=>c.seconds>.05&&c.seconds<120).map(c=>({...c,words:clipWords(c.name)}))
  const one=(asks:readonly Ask[])=>find(clips,asks)[0]
  const stands=find(clips,[{need:['idle'],ban:[...STILL,'sit','lie','sleep','stroke','crouch','hide','jump','walk','run','trot','aggression','agression','angry','combat']},{need:['stand'],ban:[...STILL,'sit','lie']}])
  const into=(name:string)=>one([{need:[name,'start']},{need:[name,'down']},{need:['to',name]}])?.name
  const held=(name:string,ban:string[])=>one([{need:[name,'loop'],ban:[...STILL,...ban]},{need:[name,'idle'],ban:[...STILL,...ban]},{need:[name],ban:[...STILL,...ban]}])
  const own:Partial<Record<CatWant,ClipInfo>>={
    stand:stands[0],
    walk:one([{need:['walk'],ban:GAIT}]), trot:one([{need:['trot'],ban:GAIT}]), run:one([{need:['run'],ban:GAIT}]),
    turn:one([{need:['turn','left'],ban:['walk','run','trot','hide','crouch','swim','sit']}]),
    sit:held('sit',['stroke','sleep','lie','groom','stretch','meow','to']), lie:held('lie',['stroke','sleep','sit','groom','stretch','to']), sleep:held('sleep',['stroke','to']),
    stretch:one([{need:['stretch'],ban:['start','end']}]), groom:one([{need:['groom'],ban:['start','end']}]),
    stroke:one([{need:['stroke','sit']},{need:['stroke'],ban:['lie','start','end']},{need:['stroke']}]),
    meow:one([{need:['meow']}]),
    pounce:one([{need:['pounce']},{need:['play'],ban:['start','end']},{need:['jump','place']},{need:['jump','forward'],ban:['run']},{need:['jump'],ban:['run','up','down','start','end','fall']}]),
  }
  const nearest:Record<CatWant,CatWant[]>={
    stand:['sit','lie','walk'],walk:['trot','run'],trot:['run','walk'],run:['trot','walk'],turn:['walk','trot'],
    sit:['lie','stand'],lie:['sleep','sit','stand'],sleep:['lie','sit','stand'],stretch:['groom','stand'],groom:['sit','stand'],
    stroke:['sit','stand'],meow:['sit','stand'],pounce:[],
  }
  const missing:CatLife['missing']=[], out:CatLife['clips']={}
  const once=new Set<CatWant>(['stretch','meow','pounce'])
  for(const want of CAT_WANTS) {
    const mine=own[want], from=mine?want:nearest[want].find(other=>own[other])
    if(!mine)missing.push({want,uses:from??'nothing'})
    const clip=mine??(from&&own[from])
    if(!clip)continue
    const settles=from==='sit'||from==='lie'||from==='sleep'
    const intro=settles?into(from):undefined
    out[want]={name:clip.name,loop:!(from&&once.has(from)),...(intro&&intro!==clip.name?{intro}:{})}
  }
  const right=one([{need:['turn','right'],ban:['walk','run','trot','hide','crouch','swim','sit']}])
  if(own.turn&&right)out.turnRight={name:right.name,loop:true}
  if(own.turn)out.turnLeft={name:own.turn.name,loop:true}
  delete out.turn
  // Other ways of standing about, and being stroked lying down.
  stands.slice(1,3).forEach((clip,i)=>{out['idle'+(i+2)]={name:clip.name,loop:true}})

  const length=(want:CatWant,least:number,most:number):[number,number]=>{const s=Math.max(least,Math.min(most,own[want]?.seconds??least));return [s,s]}
  const moves:Move[]=[
    {id:'gaze',act:'look',seconds:[2.5,5],eyes:'about'},
    {id:'watch',act:'look',seconds:[4,8],eyes:'player'},
    {id:'sit',act:'rest',seconds:[7,14],eyes:'player',then:'groom'},
    {id:'lie',act:'rest',seconds:[10,22],eyes:'about',energy:[0,.75]},
    {id:'sleep',act:'rest',seconds:[18,40],eyes:'shut',energy:[0,.5],restores:.022,then:'stretch'},
    {id:'groom',act:'rest',seconds:[4,8],eyes:own.groom?'ahead':'player'},
    {id:'hello',act:'greet',seconds:[3,5],eyes:'player'},
    {id:'stroke',act:'petted',seconds:[2.5,4],eyes:own.stroke?'ahead':'player'},
  ]
  if(own.stretch)moves.push({id:'stretch',act:'look',seconds:length('stretch',1,9),eyes:'ahead'})
  if(own.pounce)moves.push({id:'pounce',act:'play',seconds:length('pounce',.5,4),eyes:'ahead'})
  if(own.meow)moves.push({id:'meow',act:'greet',seconds:length('meow',.6,5),eyes:'player'})
  stands.slice(1,3).forEach((clip,i)=>moves.push({id:'idle'+(i+2),act:i?'show':'look',seconds:[Math.min(9,Math.max(2,clip.seconds)),Math.min(12,Math.max(3,clip.seconds*1.4))],eyes:'ahead'}))
  return {clips:out,moves,missing}
}
