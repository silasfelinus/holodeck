import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm,symlink,mkdir} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {GalleryFolderSetStore,FolderSetConflict,parseFolderSetUpdate} from '../packages/gallery-core/foldersets.ts'
const id=(n:number)=>n.toString(16).padStart(64,'0')
const uuid=(n:number)=>'12345678-1234-1234-1234-'+n.toString(16).padStart(12,'0')
const set=(n:number)=>({id:uuid(n),name:'Gallery '+n,folders:[{libraryId:'art',folderId:id(n),recursive:true}],settings:{minSeconds:30,maxSeconds:120,staticMode:false}})
const allow=async()=>true
test('strict folderset schema and limits',()=>{
 assert.deepEqual(parseFolderSetUpdate({baseRevision:0,sets:[set(1)]}),{baseRevision:0,sets:[set(1)]})
 for(const bad of [{...set(1),actorId:2},{...set(1),settings:{...set(1).settings,maxSeconds:2}},{...set(1),folders:[{...set(1).folders[0],path:'/private'}]}])
   assert.throws(()=>parseFolderSetUpdate({baseRevision:0,sets:[bad]}))
 assert.throws(()=>parseFolderSetUpdate({baseRevision:0,sets:[set(1),set(1)]}))
 assert.throws(()=>parseFolderSetUpdate({baseRevision:0,sets:Array.from({length:9},(_,i)=>set(i))}))
})
test('account isolation, persistence, stale writes, hidden references and preservation',async()=>{
 const root=await mkdtemp(join(tmpdir(),'holodeck-foldersets-'))
 try{
  const store=new GalleryFolderSetStore(root)
  assert.deepEqual(await store.load(1,allow),{version:1,revision:0,sets:[],hasHiddenSets:false})
  const initial={baseRevision:0,sets:[set(1),set(2)]}
  const results=await Promise.allSettled([store.save(1,initial,allow),store.save(1,initial,allow)])
  assert.equal(results[0].status,'fulfilled')
  assert.ok(results[1].status==='rejected'&&results[1].reason instanceof FolderSetConflict)
  const restarted=new GalleryFolderSetStore(root)
  assert.deepEqual((await restarted.load(2,allow)).sets,[])
  const partial=async(folders:readonly {folderId:string}[])=>folders.every(f=>f.folderId!==id(2))
  const view=await restarted.load(1,partial)
  assert.deepEqual(view.sets,[set(1)]);assert.equal(view.hasHiddenSets,true)
  await assert.rejects(restarted.save(1,{baseRevision:1,sets:[set(2)]},partial))
  const updated=await restarted.save(1,{baseRevision:1,sets:[set(3)]},partial)
  assert.deepEqual(updated.sets,[set(3)])
  assert.deepEqual((await restarted.load(1,allow)).sets,[set(3),set(2)])
  await assert.rejects(restarted.load(0,allow))
 }finally{await rm(root,{recursive:true,force:true})}
})
test('refuses symlink storage root',async()=>{
 const root=await mkdtemp(join(tmpdir(),'holodeck-folderset-link-'))
 try{
  await mkdir(join(root,'other'))
  await symlink(join(root,'other'),join(root,'.gallery-foldersets'),'dir')
  await assert.rejects(new GalleryFolderSetStore(root).save(1,{baseRevision:0,sets:[set(1)]},allow))
 }finally{await rm(root,{recursive:true,force:true})}
})
