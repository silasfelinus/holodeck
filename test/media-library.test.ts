import {test} from 'node:test'
import assert from 'node:assert/strict'
import {displayTitle,posterHue,progressFraction,RecentMedia,resumePoint,videoTitle} from '../apps/client/src/mediaLibrary.ts'

test('film and episode file names become readable titles',()=>{
  assert.deepEqual(displayTitle('The.Matrix.1999.1080p.BluRay.x264.mkv','video'),{title:'The Matrix',detail:'1999'})
  assert.deepEqual(displayTitle('Spirited Away (2001).mp4','video'),{title:'Spirited Away',detail:'2001'})
  assert.deepEqual(displayTitle('Blade Runner 2049 (2017) 2160p.mkv','video'),{title:'Blade Runner 2049',detail:'2017'})
  assert.deepEqual(displayTitle('Doctor.Who.S03E10.Blink.720p.HDTV.mkv','video'),{title:'Blink',detail:'Doctor Who · S3 · E10'})
  assert.deepEqual(displayTitle('Bluey - s02e05.mp4','video'),{title:'Bluey',detail:'Bluey · S2 · E5'})
  assert.deepEqual(displayTitle('IMG_2041.jpg','image'),{title:'IMG 2041',detail:''})
  assert.deepEqual(displayTitle('home-movie.webm','video'),{title:'home-movie',detail:''})
})

test('poster hue is stable and bounded',()=>{
  assert.equal(posterHue('a'.repeat(64)),posterHue('a'.repeat(64)))
  assert.ok(posterHue('f'.repeat(64))>=0&&posterHue('f'.repeat(64))<360)
})

test('resume skips the first minute and the credits',()=>{
  assert.equal(resumePoint({seconds:30,duration:6000}),0)
  assert.equal(resumePoint({seconds:1234.7,duration:6000}),1234)
  assert.equal(resumePoint({seconds:5900,duration:6000}),0)
  assert.equal(resumePoint(undefined),0)
  assert.equal(progressFraction({seconds:3000,duration:6000}),0.5)
  assert.equal(progressFraction({seconds:3000,duration:0}),0)
})

function memory(){const map=new Map<string,string>();return{getItem:(k:string)=>map.get(k)??null,setItem:(k:string,v:string)=>{map.set(k,v)},removeItem:(k:string)=>{map.delete(k)},map}}
const id=(c:string)=>c.repeat(64)

test('recent list is bounded, deduplicated, per account and keeps resume points',()=>{
  const store=memory()
  const mine=new RecentMedia(store,'7'),theirs=new RecentMedia(store,'8')
  mine.touch({libraryId:'movies',itemId:id('a'),kind:'video',name:'The Matrix'},1)
  mine.progress('movies',id('a'),1500.4,8160)
  mine.touch({libraryId:'pictures',itemId:id('b'),kind:'image',name:'Beach'},2)
  mine.touch({libraryId:'movies',itemId:id('a'),kind:'video',name:'The Matrix'},3)
  assert.deepEqual(mine.list().map(r=>r.itemId),[id('a'),id('b')])
  assert.equal(mine.get('movies',id('a'))?.seconds,1500)
  assert.equal(mine.get('movies',id('a'))?.duration,8160)
  assert.deepEqual(theirs.list(),[])
  for(let i=0;i<40;i++)mine.touch({libraryId:'pictures',itemId:i.toString(16).padStart(64,'0'),kind:'image',name:'p'+i},10+i)
  assert.equal(mine.list().length,24)
  mine.touch({libraryId:'../etc',itemId:id('c'),kind:'video',name:'bad'})
  mine.touch({libraryId:'movies',itemId:'not-opaque',kind:'video',name:'bad'})
  assert.ok(mine.list().every(r=>/^[0-9a-f]{64}$/.test(r.itemId)&&r.libraryId!=='../etc'))
  store.setItem('holodeck.media.recent.v1:7','{broken')
  assert.deepEqual(mine.list(),[])
  mine.clear()
})

test('Radarr and Sonarr metadata win over file names when present',()=>{
  assert.deepEqual(videoTitle('Sherlock.Jr.1924.1080p.mkv',{title:'Sherlock Jr.',year:1924,runtimeMinutes:45}),{title:'Sherlock Jr.',detail:'1924 · 45 min'})
  assert.deepEqual(videoTitle('Bluey - S01E02.mkv',{title:'Hospital',show:'Bluey',season:1,episode:2}),{title:'Hospital',detail:'Bluey · S01E02'})
  assert.deepEqual(videoTitle('motion.webm'),displayTitle('motion.webm','video'))
})
