// The one catalog call the gallery needs, as a structural type: the room
// service passes its PrivateMediaCatalog, the browser a fetch over the same
// authorized /media/libraries/:id/items route (no Node types in the client).
export type CatalogBrowse = { browse(bearer: string, libraryId: string, options: { kind: 'image' | 'video'; folderId: string; recursive: boolean; offset: number; limit: number; revision?: string }):
  Promise<{ revision: string; items: readonly { kind: string; id: string; name?: string }[]; total: number; nextOffset: number | null }> }
import { galleryImages, MAX_GALLERY_IMAGES } from './timeline.ts'
import type { GalleryImage } from './timeline.ts'
export type GalleryFolder = { libraryId: string; folderId: string; recursive: boolean }
const slug=/^[a-z][a-z0-9-]{0,63}$/
const opaque=/^[0-9a-f]{64}$/
export function galleryFolders(input: unknown): GalleryFolder[] {
  if(!Array.isArray(input)||!input.length||input.length>8)throw Error('Invalid gallery folders')
  const seen=new Set<string>()
  return input.map(value=>{
    if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==3||
       typeof value.libraryId!=='string'||!slug.test(value.libraryId)||
       typeof value.folderId!=='string'||!opaque.test(value.folderId)||typeof value.recursive!=='boolean')throw Error('Invalid gallery folder')
    const id=value.libraryId+':'+value.folderId
    if(seen.has(id))throw Error('Duplicate gallery folder')
    seen.add(id)
    return {libraryId:value.libraryId,folderId:value.folderId,recursive:value.recursive}
  })
}
const PAGE=100
/** Fewer pages than this for one selection, however large its folders are. */
const MAX_PAGES=80
// Existing catalog performs root authorization on every page. Pin each
// library revision across selected folders; never silently sample
// inaccessible paths. Folders that hold more than a wall can keep in mind
// take turns: whole pages spread evenly over all of them, others each `day`.
export async function authorizedGalleryImages(catalog: CatalogBrowse, bearer:string, folders:unknown):Promise<GalleryImage[]> {
  return authorizedGalleryItems(catalog,bearer,folders,'image')
}
// The same authorized walk for the screen engine's random video playlists (t-032).
export async function authorizedGalleryItems(catalog: CatalogBrowse, bearer:string, folders:unknown, kind:'image'|'video', day=Math.floor(Date.now()/86_400_000)):Promise<GalleryImage[]> {
  const selections=galleryFolders(folders)
  const revisions=new Map<string,string>()
  const images=new Map<string,GalleryImage>()
  let pages=0
  const read=async(folder:GalleryFolder,offset:number)=>{
    if(++pages>MAX_PAGES)throw Error('Gallery selection exceeds page budget')
    const page=await catalog.browse(bearer,folder.libraryId,{kind,folderId:folder.folderId,recursive:folder.recursive,offset,limit:PAGE,revision:revisions.get(folder.libraryId)})
    const revision=revisions.get(folder.libraryId)
    if(!opaque.test(page.revision)||(revision!==undefined&&revision!==page.revision))throw Error('Gallery catalog changed')
    revisions.set(folder.libraryId,page.revision)
    for(const item of page.items){
      if(item.kind!==kind||!opaque.test(item.id))throw Error('Invalid gallery catalog response')
      if(images.size<MAX_GALLERY_IMAGES)images.set(folder.libraryId+':'+item.id,{libraryId:folder.libraryId,itemId:item.id,...(kind==='image'&&typeof item.name==='string'&&/\.gif$/i.test(item.name)&&{gif:true as const})})
    }
    if(page.nextOffset!==null&&(!Number.isSafeInteger(page.nextOffset)||page.nextOffset<=offset))throw Error('Invalid gallery pagination')
    return page
  }
  const firsts:Awaited<ReturnType<typeof read>>[]=[]
  for(const folder of selections)firsts.push(await read(folder,0))
  const total=firsts.reduce((sum,page)=>sum+page.total,0)
  for(const [i,folder] of selections.entries()){
    const first=firsts[i]!
    if(total<=MAX_GALLERY_IMAGES)for(let next=first.nextOffset;next!==null;)next=(await read(folder,next)).nextOffset
    else {
      // The first page is in hand already; the rest is this folder's share of what is left.
      const rest=Math.ceil(first.total/PAGE)-1,share=Math.min(rest,Math.max(1,Math.floor((MAX_GALLERY_IMAGES/PAGE-selections.length)*first.total/total)))
      for(let n=0;n<share;n++)await read(folder,PAGE*(1+(Math.floor(n*rest/share)+day%rest)%rest))
    }
  }
  return galleryImages([...images.values()])
}
