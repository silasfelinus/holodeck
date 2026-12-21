import {test} from 'node:test'
import assert from 'node:assert/strict'
import {GalleryTimeline,galleryImages} from '../packages/gallery-core/timeline.ts'
import {galleryFolders,authorizedGalleryImages} from '../packages/gallery-core/catalog.ts'
import type {PrivateMediaCatalog} from '../packages/media-catalog/index.ts'
const id=(n:number)=>n.toString(16).padStart(64,'0')
const images=Array.from({length:9},(_,i)=>({libraryId:'art',itemId:id(i+1)}))
const fixed={minSeconds:30,maxSeconds:30,staticMode:false}
test('seeded shuffle draws all references before repeating and is independent of input order',()=>{
 const a=new GalleryTimeline(images,12,1,0,fixed),b=new GalleryTimeline([...images].reverse(),12,1,0,fixed)
 const draws=new Set<string>()
 for(let i=0;i<9;i++){const x=a.snapshot(),y=b.snapshot();assert.deepEqual(x,y);draws.add(x.frames[0]!.image!.itemId);a.next(0,i+1);b.next(0,i+1)}
 assert.equal(draws.size,9)
})
test('frame deadlines, pins, pause and static mode',()=>{
 const a=new GalleryTimeline(images,13,3,100,fixed)
 const first=a.snapshot();assert.equal(new Set(first.frames.map(x=>x.image?.itemId)).size,3)
 a.pin(0,true,200);a.pause(true,300);assert.equal(a.tick(40000).frames[1]!.image?.itemId,first.frames[1]!.image?.itemId)
 a.pause(false,40300);assert.equal(a.snapshot().frames[1]!.due,70100)
 const after=a.tick(70200);assert.deepEqual(after.frames[0]!.image,first.frames[0]!.image)
 assert.ok(after.frames.slice(1).every(f=>f.due===100200))
 const s=new GalleryTimeline(images,1,1,0,{...fixed,staticMode:true})
 assert.equal(s.tick(90000).frames[0]!.due,null)
 const before=s.snapshot().frames[0]!.image;s.next(0,90001);assert.notDeepEqual(s.snapshot().frames[0]!.image,before)
})
test('empty and undersized sets, revocation even for pinned paused frame, bounded inputs',()=>{
 const e=new GalleryTimeline([],0,3,0);assert.ok(e.snapshot().frames.every(f=>f.image===null&&f.due===null))
 const a=new GalleryTimeline(images.slice(0,1),1,3,0);a.pin(0,true,1);a.pause(true,2)
 const after=a.refresh([],3);assert.ok(after.frames.every(f=>f.image===null&&!f.pinned))
 assert.throws(()=>new GalleryTimeline(images,1,257,0));assert.equal(new GalleryTimeline(images,1,200,0).snapshot().frames.length,200);assert.throws(()=>galleryImages([{libraryId:'../x',itemId:id(1)}]))
 assert.throws(()=>a.tick(1))
})
test('catalog uses authorized paginated folder selections and rejects revision drift or denied access',async()=>{
 const folders=[{libraryId:'art',folderId:id(20),recursive:true},{libraryId:'art',folderId:id(21),recursive:false}]
 assert.throws(()=>galleryFolders([...folders,folders[0]]));assert.throws(()=>galleryFolders([{...folders[0],path:'/private'}]))
 const calls:unknown[]=[]
 const browse=async(bearer:string,libraryId:string,options:any)=>{
   calls.push({bearer,libraryId,options})
   if(bearer!=='allowed')throw Error('denied')
   const items=options.offset===0?[{kind:'image',id:id(1)}]:[{kind:'image',id:id(2)}]
   return {revision:id(30),items,total:2,nextOffset:options.offset===0?1:null}
 }
 const catalog={browse} as unknown as Pick<PrivateMediaCatalog,'browse'>
 assert.deepEqual(await authorizedGalleryImages(catalog,'allowed',folders),images.slice(0,2))
 assert.equal(calls.length,4)
 assert.equal((calls[1] as any).options.revision,id(30))
 assert.equal((calls[2] as any).options.recursive,false)
 await assert.rejects(authorizedGalleryImages(catalog,'denied',folders))
 const drift={browse:async(...args:Parameters<typeof browse>)=>({...await browse(...args),revision:args[2].offset?id(31):id(30)})} as unknown as Pick<PrivateMediaCatalog,'browse'>
 await assert.rejects(authorizedGalleryImages(drift,'allowed',folders))
})
