import type { PrivateMediaCatalog } from '../media-catalog/index.ts'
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
// Existing catalog performs root authorization on every page. Pin each
// library revision across selected folders and reject any over-budget set;
// never silently sample inaccessible paths or truncate an oversized set.
export async function authorizedGalleryImages(catalog: Pick<PrivateMediaCatalog,'browse'>, bearer:string, folders:unknown):Promise<GalleryImage[]> {
  const selections=galleryFolders(folders)
  const revisions=new Map<string,string>()
  const images=new Map<string,GalleryImage>()
  let pages=0
  for(const folder of selections){
    let offset=0
    do{
      if(++pages>80)throw Error('Gallery selection exceeds page budget')
      const page=await catalog.browse(bearer,folder.libraryId,{kind:'image',folderId:folder.folderId,recursive:folder.recursive,offset,limit:100,revision:revisions.get(folder.libraryId)})
      const revision=revisions.get(folder.libraryId)
      if(!opaque.test(page.revision)||(revision!==undefined&&revision!==page.revision))throw Error('Gallery catalog changed')
      revisions.set(folder.libraryId,page.revision)
      if(page.total>MAX_GALLERY_IMAGES)throw Error('Gallery image limit')
      for(const item of page.items){
        if(item.kind!=='image'||!opaque.test(item.id))throw Error('Invalid gallery catalog response')
        const image={libraryId:folder.libraryId,itemId:item.id}
        images.set(image.libraryId+':'+image.itemId,image)
        if(images.size>MAX_GALLERY_IMAGES)throw Error('Gallery image limit')
      }
      if(page.nextOffset===null)break
      if(!Number.isSafeInteger(page.nextOffset)||page.nextOffset<=offset)throw Error('Invalid gallery pagination')
      offset=page.nextOffset
    }while(true)
  }
  return galleryImages([...images.values()])
}
