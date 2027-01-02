import type { ModelAccess } from './modelFormat.ts'

export type LibraryCat={library:string;item:string;name:string;label:string;bytes:number}
const opaque=/^[0-9a-f]{64}$/, slug=/^[a-z][a-z0-9-]{0,63}$/
const CAT=/^(?:cats?|kittens?|kitty|kitties|feline)$/
const words=(text:string)=>text.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/([A-Za-z])(\d)/g,'$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
/** A cat by its name, never a catapult or a cactus. */
export const isCat=(text:string)=>words(text).some(word=>CAT.test(word))
export const catLabel=(name:string)=>words(name.replace(/\.glb$/i,'')).filter(word=>!/^(?:sk|sm|skm|mesh|low|poly|lowpoly)$/.test(word)).map(word=>word[0]!.toUpperCase()+word.slice(1)).join(' ').slice(0,24)||'Cat'

class Refused extends Error {}
// One sign-in, captured by the caller, asks everything. If it is no longer the one in use
// before a question or after its answer, the answer belongs to nobody.
const asker=(access:ModelAccess,current:()=>boolean,fetcher:typeof fetch)=>async(path:string)=>{
  if(!current())throw new Refused('Account changed')
  const res=await fetcher(access.origin+path,{headers:{Authorization:'Bearer '+access.bearer},credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)})
  const body=res.ok?await res.json():undefined
  if(!current())throw new Refused('Account changed')
  if(!res.ok)throw Object.assign(new Error('Library unavailable'),{status:res.status})
  return body
}

/** The 3D assets library, where finished models are installed (Conductor's MODEL-INSTALLS.md). */
const INSTALLS='models'

/**
 * The 3D libraries the server calls private to this account, and who that account is. Being
 * able to read a shared library does not make what is in it one's own. The one exception is 3D
 * assets, for an account that has a private library here: its owner installs cats there.
 */
export async function ownShelves(access:ModelAccess,current:()=>boolean,allows:(library:string)=>boolean,fetcher:typeof fetch=fetch):Promise<{owner:string;shelves:string[]}> {
  let all
  try { all=await asker(access,current,fetcher)('/media/libraries') } catch(error) {
    // Turned away is an answer: this account has nothing here.
    if([401,403].includes((error as {status?:number}).status??0))return {owner:'',shelves:[]}
    throw error
  }
  if(!Number.isSafeInteger(all?.actorId)||all.actorId<=0)throw new Error('No account')
  type Row={id?:unknown;kinds?:unknown;mature?:unknown;adminOnly?:unknown}
  const models=(Array.isArray(all.libraries)?all.libraries:[]).filter((row:Row)=>
    typeof row?.id==='string'&&slug.test(row.id)&&Array.isArray(row.kinds)&&row.kinds.includes('model')&&row.mature!==true&&allows(row.id))
  const shelves=models.filter((row:Row)=>row.adminOnly===true).slice(0,8)
  if(shelves.length)shelves.push(...models.filter((row:Row)=>row.id===INSTALLS&&row.adminOnly!==true).slice(0,1))
  return {owner:String(all.actorId),shelves:shelves.map((row:{id:string})=>row.id)}
}

/** The cats in them, asked of the room service the same way the media page asks. Names and ids stay in this page's memory. */
export async function cats(access:ModelAccess,current:()=>boolean,allows:(library:string)=>boolean,fetcher:typeof fetch=fetch):Promise<{owner:string;cats:LibraryCat[]}> {
  const get=asker(access,current,fetcher), {owner,shelves}=await ownShelves(access,current,allows,fetcher), found=new Map<string,LibraryCat>()
  if(!owner)throw new Error('Library unavailable')
  const take=(library:string,raw:unknown,inCats:boolean)=>{
    const item=(raw as {item?:Record<string,unknown>})?.item
    if(!item||item.kind!=='model'||typeof item.id!=='string'||!opaque.test(item.id)||typeof item.name!=='string'||!/\.glb$/i.test(item.name)||!Number.isSafeInteger(item.bytes))return
    if(inCats||isCat(item.name))found.set(library+item.id,{library,item:item.id,name:item.name,label:catLabel(item.name),bytes:item.bytes as number})
  }
  let answered=0
  for(const id of shelves)for(const query of ['cat','kitten']) {
    try {
      const page=await get('/media/libraries/'+id+'/gallery?'+new URLSearchParams({offset:'0',limit:'200',show:'model',query}))
      answered++
      for(const tile of Array.isArray(page.tiles)?page.tiles:[]) {
        if(tile?.type==='folder'&&typeof tile.id==='string'&&opaque.test(tile.id)&&isCat(String(tile.name))) {
          const inside=await get('/media/libraries/'+id+'/gallery?'+new URLSearchParams({offset:'0',limit:'200',show:'model',folderId:tile.id}))
          for(const each of Array.isArray(inside.tiles)?inside.tiles:[])take(id,each,true)
        } else take(id,tile,false)
      }
    } catch(error) { if(error instanceof Refused)throw error /* else one shelf that is still being read does not hide the others */ }
  }
  if(shelves.length&&!answered)throw new Error('Library unavailable')
  // Skeletons first: SK_ is how the converter's packs name a body that can move.
  const rank=(cat:LibraryCat)=>/^sm_/i.test(cat.name)?2:/^sk/i.test(cat.name)?0:1
  const order=new Intl.Collator('en',{numeric:true,sensitivity:'base'})
  return {owner,cats:[...found.values()].sort((a,b)=>rank(a)-rank(b)||order.compare(a.name,b.name))}
}

/**
 * One known file, by its exact name and size, in any 3D library this account can read. Shared
 * ones count: this is for a cat that is the same for everybody, never for one of one's own.
 */
export async function namedFile(access:ModelAccess,current:()=>boolean,allows:(library:string)=>boolean,name:string,bytes:number,fetcher:typeof fetch=fetch):Promise<LibraryCat|undefined> {
  const get=asker(access,current,fetcher), all=await get('/media/libraries')
  const shelves=(Array.isArray(all?.libraries)?all.libraries:[]).filter((row:{id?:unknown;kinds?:unknown;mature?:unknown})=>
    typeof row?.id==='string'&&slug.test(row.id)&&Array.isArray(row.kinds)&&row.kinds.includes('model')&&row.mature!==true&&allows(row.id)).slice(0,8).map((row:{id:string})=>row.id) as string[]
  // The 3D assets library is where files are put by hand, so it is asked first.
  shelves.sort((a,b)=>Number(b===INSTALLS)-Number(a===INSTALLS))
  let silent=false
  for(const id of shelves) {
    try {
      const page=await get('/media/libraries/'+id+'/gallery?'+new URLSearchParams({offset:'0',limit:'200',show:'model',query:name.replace(/\.glb$/i,'')}))
      for(const tile of Array.isArray(page.tiles)?page.tiles:[]) {
        const item=tile?.item
        if(item?.kind==='model'&&typeof item.id==='string'&&opaque.test(item.id)&&typeof item.name==='string'&&item.name.toLowerCase()===name.toLowerCase()&&item.bytes===bytes)
          return {library:id,item:item.id,name:item.name,label:catLabel(item.name),bytes}
      }
    } catch(error) { if(error instanceof Refused)throw error;silent=true }
  }
  if(silent)throw new Error('Library unavailable')
  return
}
