import type { ModelAccess } from './modelFormat.ts'

export type LibraryCat={library:string;item:string;name:string;label:string;bytes:number}
const opaque=/^[0-9a-f]{64}$/, slug=/^[a-z][a-z0-9-]{0,63}$/
const CAT=/^(?:cats?|kittens?|kitty|kitties|feline)$/
const words=(text:string)=>text.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/([A-Za-z])(\d)/g,'$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
/** A cat by its name, never a catapult or a cactus. */
export const isCat=(text:string)=>words(text).some(word=>CAT.test(word))
export const catLabel=(name:string)=>words(name.replace(/\.glb$/i,'')).filter(word=>!/^(?:sk|sm|skm|mesh|low|poly|lowpoly)$/.test(word)).map(word=>word[0]!.toUpperCase()+word.slice(1)).join(' ').slice(0,24)||'Cat'

/**
 * The cats in the 3D libraries this account may open, asked of the room service the same
 * way the media page asks. Names and ids stay in this page's memory.
 */
export async function cats(access:()=>ModelAccess|undefined,allows:(library:string)=>boolean,fetcher:typeof fetch=fetch):Promise<{owner:string;cats:LibraryCat[]}> {
  const get=async(path:string)=>{
    const now=access()
    if(!now)throw Error('No session')
    const res=await fetcher(now.origin+path,{headers:{Authorization:'Bearer '+now.bearer},credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)})
    if(!res.ok)throw Error('Library unavailable')
    return res.json()
  }
  const all=await get('/media/libraries'), found=new Map<string,LibraryCat>()
  const take=(library:string,raw:unknown,inCats:boolean)=>{
    const item=(raw as {item?:Record<string,unknown>})?.item
    if(!item||item.kind!=='model'||typeof item.id!=='string'||!opaque.test(item.id)||typeof item.name!=='string'||!/\.glb$/i.test(item.name)||!Number.isSafeInteger(item.bytes))return
    if(inCats||isCat(item.name))found.set(library+item.id,{library,item:item.id,name:item.name,label:catLabel(item.name),bytes:item.bytes as number})
  }
  const shelves=(Array.isArray(all.libraries)?all.libraries:[]).filter((row:{id?:unknown;kinds?:unknown;mature?:unknown})=>
    typeof row?.id==='string'&&slug.test(row.id)&&Array.isArray(row.kinds)&&row.kinds.includes('model')&&row.mature!==true&&allows(row.id)).slice(0,8) as {id:string}[]
  let answered=0
  for(const {id} of shelves)for(const query of ['cat','kitten']) {
    try {
      const page=await get('/media/libraries/'+id+'/gallery?'+new URLSearchParams({offset:'0',limit:'200',show:'model',query}))
      answered++
      for(const tile of Array.isArray(page.tiles)?page.tiles:[]) {
        if(tile?.type==='folder'&&typeof tile.id==='string'&&opaque.test(tile.id)&&isCat(String(tile.name))) {
          const inside=await get('/media/libraries/'+id+'/gallery?'+new URLSearchParams({offset:'0',limit:'200',show:'model',folderId:tile.id}))
          for(const each of Array.isArray(inside.tiles)?inside.tiles:[])take(id,each,true)
        } else take(id,tile,false)
      }
    } catch { /* one shelf that is still being read does not hide the others */ }
  }
  if(shelves.length&&!answered)throw Error('Library unavailable')
  // Skeletons first: SK_ is how the converter's packs name a body that can move.
  const rank=(cat:LibraryCat)=>/^sm_/i.test(cat.name)?2:/^sk/i.test(cat.name)?0:1
  const order=new Intl.Collator('en',{numeric:true,sensitivity:'base'})
  return {owner:String(all.actorId??''),cats:[...found.values()].sort((a,b)=>rank(a)-rank(b)||order.compare(a.name,b.name))}
}
