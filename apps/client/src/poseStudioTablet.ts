import { boundPose, copyPose, MAX_POSES, MAX_SEQUENCES, POSE_IDS, POSE_SECONDS, poseAt, readPoseSequences } from '../../../packages/hidden-worlds/familiar-poses.ts'
import type { FamiliarPose, PoseFrame, PoseJoint, PoseSequence } from '../../../packages/hidden-worlds/familiar-poses.ts'

export const MOVE_PARENT: Partial<Record<PoseJoint,PoseJoint>> = {
  LeftForeArm:'LeftArm',RightForeArm:'RightArm',LeftHand:'LeftForeArm',RightHand:'RightForeArm',
  LeftFoot:'LeftLeg',RightFoot:'RightLeg',
}
const key='holodeck.familiar.pose-studio.v1'
const names=['Head','L shoulder','R shoulder','L elbow','R elbow','L wrist','R wrist','Hips','L knee','R knee','L ankle','R ankle']
type Button={id:string;label:string;x:number;y:number;w:number;h:number;disabled?:boolean;on?:boolean}
type Label={text:string;x:number;y:number}
export const POSE_STUDIO_ENTRY={x:388,y:454,w:170,h:49}
export class PoseStudio {
  private name=''
  private note=''
  private selected=0
  private editingName=false
  private seq=0
  private playhead=0
  private time=0
  private loop=false
  private playing=false
  private frames:PoseFrame[]=[]
  private pose:FamiliarPose={}
  private sequences:PoseSequence[]=[]
  active=false
  spatial=false
  allHandles=true
  handleMode: 'rotate'|'move'='rotate'
  private readonly store: Pick<Storage,'getItem'|'setItem'> | undefined
  constructor(store?: Pick<Storage,'getItem'|'setItem'>){
    this.store=store
    try { this.sequences=readPoseSequences(store?.getItem(key)??'') } catch { /* browsing still works without storage */ }
  }
  get isPlaying(){return this.playing}
  get selectedJoint(){return POSE_IDS[this.selected]!}
  get canGrab(){return this.active&&this.spatial&&!this.playing&&!this.editingName}
  selectHandle(joint:PoseJoint){
    if(this.canGrab)this.selected=POSE_IDS.indexOf(joint)
  }
  updateHandle(joint:PoseJoint,angles:readonly number[]){
    if(!this.canGrab)return
    this.pose[joint]=boundPose(joint,angles.map(angle=>Math.round(angle*10)/10))
  }
  open(){ this.close(); this.active=true }
  close(){
    this.allHandles=true;this.handleMode='rotate'
    this.active=false;this.frames=[];this.pose={};this.time=0;this.playing=false;this.loop=false
    this.selected=0;this.seq=0;this.name='';this.note='';this.editingName=false
  }
  sample(dt:number){
    if(!this.active)return
    if(this.playing){
      this.playhead+=dt
      const start=this.frames[0]!.time,end=this.frames[this.frames.length-1]!.time
      if(this.playhead>=end){
        if(this.loop)this.playhead=start+(this.playhead-start)%(end-start)
        else { this.playing=false;this.time=end;this.pose=poseAt(this.frames,end);return this.pose }
      }
      return poseAt(this.frames,this.playhead)
    }
    return this.pose
  }
  private capture(){
    const at=this.frames.findIndex(f=>f.time===this.time),frame={time:this.time,pose:copyPose(this.pose)}
    if(at>=0)this.frames[at]=frame
    else if(this.frames.length<MAX_POSES)this.frames=[...this.frames,frame].sort((a,b)=>a.time-b.time)
    else { this.note='Keyframe limit reached';return }
    this.note='Captured keyframe at '+this.time.toFixed(2)+'s'
  }
  private save(name:string){
    const seq={name,loop:this.loop,frames:this.frames.map(f=>({time:f.time,pose:copyPose(f.pose)}))}
    if(this.frames.length<2||!name.trim())return
    if(this.sequences.some(s=>s.name===name)){this.note='Name exists. Choose a new name.';return}
    if(this.sequences.length>=MAX_SEQUENCES){this.note='Local shelf is full';return}
    const next=[...this.sequences,seq]
    try {
      if(!this.store)throw new Error('Unavailable')
      this.store.setItem(key,JSON.stringify({version:1,sequences:next}))
      this.sequences=next;this.seq=next.length-1
      this.editingName=false;this.note='Saved '+name+' on this browser'
    } catch { this.note='Local storage unavailable. Draft kept.' }
  }
  view(available:boolean):{buttons:Button[];labels:Label[]} {
    const buttons:Button[]=[],labels:Label[]=[]
    const b=(id:string,label:string,x:number,y:number,w:number,h:number,disabled=false,on=false)=>buttons.push({id,label,x,y,w,h,disabled,on})
    const l=(text:string,x:number,y:number)=>labels.push({text,x,y})
    if(this.editingName){
      l('Name your animation: '+this.name,32,188)
      for(const [row,keys] of ['1234567890','QWERTYUIOP','ASDFGHJKL','ZXCVBNM'].entries())
        Array.from(keys).forEach((c,i)=>b('type:'+c,c,32+i*70+row*7,214+row*48,62,42))
      b('type: ','Space',32,408,132,43)
      b('type:-','-',172,408,55,43)
      b('erase','Erase',235,408,108,43,!this.name)
      b('cancel-name','Back',357,408,124,43)
      b('commit','Save locally',497,408,239,43,!this.name.trim())
      l(this.note||'Only saved on this browser.',32,483)
      return {buttons,labels}
    }
    const joint=POSE_IDS[this.selected]!, angles=this.pose[joint]??[0,0,0]
    b('exit','Familiar',32,155,112,43)
    l(available?'Pose Studio  /  '+names[this.selected]:'Waiting for Debbie on a clear floor',160,185)
    b('prev-joint','Prev joint',32,204,132,46,!available)
    b('next-joint','Next joint',601,204,135,46,!available)
    for(const [i,name] of ['Bend','Turn','Twist'].entries()){
      const x=172+i*141
      l(name+' '+angles[i]+'°',x,217)
      b('angle:'+i+':-1','−',x,226,60,36,!available)
      b('angle:'+i+':1','+',x+66,226,60,36,!available)
    }
    b('scrub','Timeline '+this.time.toFixed(2)+' s  /  '+this.frames.length+' keys',32,278,704,42,!available)
    for(const frame of this.frames) l('•',37+frame.time/POSE_SECONDS*684,340)
    b('capture','Capture',32,346,130,43,!available)
    b('play',this.playing?'Stop':'Preview',174,346,130,43,this.frames.length<2||!available)
    b('loop','Loop',316,346,110,43,false,this.loop)
    b('name','Save as…',438,346,128,43,this.frames.length<2)
    b('neutral','Neutral',580,346,156,43,!available)
    b('prev-seq','◀',32,402,51,43,this.sequences.length<2)
    b('load',this.sequences[this.seq]?'Load '+this.sequences[this.seq]!.name:'No saved clips',91,402,341,43,!this.sequences[this.seq])
    b('next-seq','▶',440,402,51,43,this.sequences.length<2)
    b('cancel','Discard draft',505,402,231,43)
    if(this.spatial){
      b('handles',this.allHandles?'Handles: All':'Handles: Selected',32,453,243,40,!available,this.allHandles)
      b('grab-mode',this.handleMode==='rotate'?'Grip: Rotate':'Grip: Move',286,453,226,40,!available,true)
      l(this.note||(this.handleMode==='move'
        ? 'Grip an elbow, wrist or ankle to move it without stretching.'
        : 'Aim at or reach for a blue joint, then hold grip and turn.'),32,508)
    } else l(this.note||'Pose, capture, tap a later time on the bar, pose again.',32,480)
    return {buttons,labels}
  }
  press(x:number,y:number,available:boolean):'handled'|'exit'|undefined {
    const b=this.view(available).buttons.find(b=>!b.disabled&&x>=b.x&&x<b.x+b.w&&y>=b.y&&y<b.y+b.h)
    if(!b)return
    const id=b.id
    if(id==='exit'||id==='cancel'){this.close();return 'exit'}
    if(id==='handles')this.allHandles=!this.allHandles
    else if(id==='grab-mode')this.handleMode=this.handleMode==='rotate'?'move':'rotate'
    else if(id==='scrub'){
      this.time=Math.round((x-b.x)/b.w*POSE_SECONDS*4)/4;this.playing=false
      this.pose=poseAt(this.frames,this.time);this.note=''
    } else if(id==='capture'){this.playing=false;this.capture()}
    else if(id==='neutral'){this.playing=false;this.pose={}}
    else if(id==='play'){
      this.playing=!this.playing;this.playhead=this.frames[0]!.time
      if(!this.playing)this.pose=poseAt(this.frames,this.time)
    } else if(id==='loop')this.loop=!this.loop
    else if(id==='name'){this.editingName=true;this.name='';this.note='';this.playing=false}
    else if(id==='cancel-name'){this.editingName=false;this.note=''}
    else if(id==='erase')this.name=this.name.slice(0,-1)
    else if(id==='commit')this.save(this.name.trim())
    else if(id.startsWith('type:'))this.name=(this.name+id.slice(5)).slice(0,24)
    else if(id==='prev-joint'||id==='next-joint')this.selected=(this.selected+POSE_IDS.length+(id==='prev-joint'?-1:1))%POSE_IDS.length
    else if(id==='prev-seq'||id==='next-seq')this.seq=(this.seq+this.sequences.length+(id==='prev-seq'?-1:1))%this.sequences.length
    else if(id==='load'){
      const saved=this.sequences[this.seq]!
      this.frames=saved.frames.map(f=>({time:f.time,pose:copyPose(f.pose)}))
      this.loop=saved.loop;this.time=this.frames[0]!.time;this.pose=poseAt(this.frames,this.time)
      this.playing=false;this.note='Loaded '+saved.name
    } else if(id.startsWith('angle:')){
      const [,axis,dir]=id.split(':'),joint=POSE_IDS[this.selected]!
      const next=[...(this.pose[joint]??[0,0,0])]
      next[+axis!]+=10*(+dir!)
      this.pose[joint]=boundPose(joint,next);this.playing=false;this.note=''
    }
    return 'handled'
  }
}
