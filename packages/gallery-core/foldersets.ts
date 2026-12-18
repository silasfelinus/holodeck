import { mkdir, open, rename, unlink, lstat } from 'node:fs/promises'
import { constants } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { join, resolve } from 'node:path'
import { MediaAccessError } from '../media-catalog/delivery.ts'

import { galleryFolders } from './catalog.ts'
import type { GalleryFolder } from './catalog.ts'
import type { GallerySettings } from './timeline.ts'

export type GalleryFolderSet = { id: string; name: string; folders: GalleryFolder[]; settings: GallerySettings }
export type FolderSetSnapshot = { version: 1; revision: number; sets: GalleryFolderSet[] }
export type FolderSetUpdate = { baseRevision: number; sets: GalleryFolderSet[] }
type Authorize = (folders: readonly GalleryFolder[]) => Promise<boolean>
const MAX_BYTES = 16 * 1024
const MAX_REVISION = Number.MAX_SAFE_INTEGER
const code = (error: unknown) => (error as NodeJS.ErrnoException)?.code
function exact(value: unknown, keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== keys.length || keys.some(key => !Object.hasOwn(value,key))) throw Error('Invalid folderset fields')
  return value as Record<string,unknown>
}
function revision(value: unknown) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value >= MAX_REVISION) throw Error('Invalid folderset revision')
  return value
}
function sets(value: unknown): GalleryFolderSet[] {
  if (!Array.isArray(value) || value.length > 8) throw Error('Too many gallery foldersets')
  const ids = new Set<string>()
  let count = 0
  return value.map(raw => {
    const row = exact(raw,['id','name','folders','settings'])
    if (typeof row.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(row.id) ||
        ids.has(row.id) || typeof row.name !== 'string' || !row.name.trim() || row.name.length > 80 ||
        /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(row.name)) throw Error('Invalid gallery folderset')
    ids.add(row.id)
    const folders = galleryFolders(row.folders)
    count += folders.length
    if (count > 32) throw Error('Too many saved folders')
    const config = exact(row.settings,['minSeconds','maxSeconds','staticMode'])
    const {minSeconds,maxSeconds,staticMode} = config
    if (typeof minSeconds !== 'number' || typeof maxSeconds !== 'number' || !Number.isInteger(minSeconds) || !Number.isInteger(maxSeconds) ||
        minSeconds < 5 || maxSeconds > 3600 || minSeconds > maxSeconds || typeof staticMode !== 'boolean') throw Error('Invalid gallery dwell')
    return {id:row.id,name:row.name.trim(),folders,settings:{minSeconds,maxSeconds,staticMode}}
  })
}
export function parseFolderSetUpdate(value:unknown):FolderSetUpdate {
  const row=exact(value,['baseRevision','sets'])
  return {baseRevision:revision(row.baseRevision),sets:sets(row.sets)}
}
export function parseFolderSetSnapshot(value:unknown):FolderSetSnapshot {
  const row=exact(value,['version','revision','sets'])
  if(row.version!==1)throw Error('Unsupported gallery folderset version')
  return {version:1,revision:revision(row.revision),sets:sets(row.sets)}
}
export class FolderSetConflict extends Error {}

export class GalleryFolderSetStore {
  readonly #root: string
  readonly #pending = new Map<number, Promise<unknown>>()
  constructor(root: string) {
    if (!root.trim()) throw Error('Private storage required')
    this.#root = join(resolve(root), '.gallery-foldersets')
  }
  #file(actorId: number) {
    if (!Number.isSafeInteger(actorId) || actorId <= 0) throw new MediaAccessError()
    return join(this.#root, String(actorId) + '.json')
  }
  async #read(actorId: number): Promise<FolderSetSnapshot> {
    const path = this.#file(actorId)
    try {
      const root = await lstat(this.#root)
      if (!root.isDirectory() || root.isSymbolicLink()) throw Error('Invalid folderset storage')
      const handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
      try {
        const stat = await handle.stat()
        if (!stat.isFile() || stat.nlink !== 1 || stat.size > MAX_BYTES) throw Error('Invalid folderset storage')
        const bytes = Buffer.alloc(stat.size + 1)
        const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0)
        if (bytesRead !== stat.size) throw Error('Invalid folderset storage')
        return parseFolderSetSnapshot(JSON.parse(bytes.subarray(0, bytesRead).toString('utf8')))
      } finally { await handle.close() }
    } catch (error) {
      if (code(error) === 'ENOENT') return { version: 1, revision: 0, sets: [] }
      throw error
    }
  }
  async #write(actorId: number, snapshot: FolderSetSnapshot) {
    const bytes = Buffer.from(JSON.stringify(snapshot) + '\n')
    if (bytes.length > MAX_BYTES) throw Error('Playlist storage exceeds budget')
    await mkdir(this.#root, { recursive: true, mode: 0o700 })
    const stat = await lstat(this.#root)
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw Error('Invalid folderset storage')
    const temp = join(this.#root, '.pending-' + randomUUID())
    const handle = await open(temp, 'wx', 0o600)
    try {
      try { await handle.writeFile(bytes); await handle.sync() } finally { await handle.close() }
      await rename(temp, this.#file(actorId))
    } finally { await unlink(temp).catch(() => {}) }
  }
  // Denied sets are omitted as a unit, including names. Preserve them on
  // visible-list saves rather than accidentally deleting hidden references.
  private async partition(snapshot: FolderSetSnapshot, authorize: Authorize) {
    const visible: GalleryFolderSet[] = [], hidden: GalleryFolderSet[] = []
    for (const set of snapshot.sets) (await authorize(set.folders) ? visible : hidden).push(set)
    return {visible,hidden}
  }
  async load(actorId:number,authorize:Authorize) {
    const snapshot=await this.#read(actorId)
    const {visible,hidden}=await this.partition(snapshot,authorize)
    return {...snapshot,sets:visible,hasHiddenSets:hidden.length>0}
  }
  async save(actorId:number,input:FolderSetUpdate,authorize:Authorize) {
    this.#file(actorId)
    const update=parseFolderSetUpdate(input)
    const previous=this.#pending.get(actorId)??Promise.resolve()
    const work=previous.catch(()=>{}).then(async()=>{
      const current=await this.#read(actorId)
      if(current.revision!==update.baseRevision)throw new FolderSetConflict()
      const {hidden}=await this.partition(current,authorize)
      const hiddenIds=new Set(hidden.map(set=>set.id))
      for(const set of update.sets)if(hiddenIds.has(set.id)||!await authorize(set.folders))throw new MediaAccessError()
      const snapshot=parseFolderSetSnapshot({version:1,revision:current.revision+1,sets:[...update.sets,...hidden]})
      await this.#write(actorId,snapshot)
      return {...snapshot,sets:update.sets,hasHiddenSets:hidden.length>0}
    })
    this.#pending.set(actorId,work)
    try{return await work}finally{if(this.#pending.get(actorId)===work)this.#pending.delete(actorId)}
  }
}
