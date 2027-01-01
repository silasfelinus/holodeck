import type { Vec3 } from '../toys/world.ts'
import type { RoomScanSample, ScanFrame } from './room-scan-preview.ts'

export const ROOM_MESH_CHUNKS = 256
const TRIANGLE_BUDGET = 48_000
const labels = new Set(['wall','floor','ceiling','door','window','table','couch','chair','desk','shelf','cabinet','screen','global mesh','room'])

type Candidate = { label: string; vertices: Float32Array; indices: Uint32Array; matrix: number[] }
type SavedMesh = { label: string; vertices: number[]; indices: number[] }

export function locatedRoomMeshes<S,R>(frame: ScanFrame<S,R>, ref: R) {
  const chunks: Candidate[] = []
  let visited = 0, truncated = false
  try {
    for (const raw of frame.detectedMeshes ?? []) {
      if (visited++ >= ROOM_MESH_CHUNKS) { truncated = true; break }
      try {
        if (!raw || typeof raw !== 'object') continue
        const mesh = raw as { meshSpace?: S; vertices?: unknown; indices?: unknown; semanticLabel?: unknown }
        if (mesh.meshSpace == null || !(mesh.vertices instanceof Float32Array) || !(mesh.indices instanceof Uint32Array) ||
          mesh.vertices.length < 9 || mesh.vertices.length % 3 || mesh.indices.length < 3 || mesh.indices.length % 3) continue
        const transform = frame.getPose(mesh.meshSpace, ref)?.transform.matrix
        if (!transform || transform.length !== 16) continue
        const matrix = Array.from(transform)
        if (!matrix.every(Number.isFinite)) continue
        const name = typeof mesh.semanticLabel === 'string' ? mesh.semanticLabel.toLowerCase() : ''
        chunks.push({ label: labels.has(name) ? name : 'unlabeled', vertices:mesh.vertices, indices:mesh.indices, matrix })
      } catch { /* skip an individual unlocated or inaccessible chunk */ }
    }
  } catch { /* unavailable feature */ }
  return { chunks, truncated }
}

function point({vertices, matrix:m}: Candidate, index: number): Vec3 | undefined {
  const at = index * 3
  if (at + 2 >= vertices.length) return
  const x=vertices[at]!, y=vertices[at+1]!, z=vertices[at+2]!
  const out: Vec3 = [m[0]!*x+m[4]!*y+m[8]!*z+m[12]!, m[1]!*x+m[5]!*y+m[9]!*z+m[13]!, m[2]!*x+m[6]!*y+m[10]!*z+m[14]!]
  return out.every(v => Number.isFinite(v) && Math.abs(v) <= 100) ? out : undefined
}

function triangle(chunk: Candidate, n: number) {
  const ids = Array.from(chunk.indices.subarray(n * 3,n * 3 + 3))
  if (new Set(ids).size !== 3) return
  const [a,b,c] = ids.map(i=>point(chunk,i))
  if (!a || !b || !c) return
  return { ids, points: [a,b,c] }
}

/** Sparse real triangular edges in passthrough, not an invented boundary or volume. */
export function roomMeshPreview(chunks: readonly Candidate[]): Vec3[][] {
  const preview: Vec3[][] = []
  const chunkStride = Math.max(1, Math.ceil(chunks.length / 32))
  for (let i=0; i<chunks.length; i+=chunkStride) {
    const chunk=chunks[i]!, count=chunk.indices.length/3, stride=Math.max(1,Math.ceil(count/6))
    for (let n=0;n<count;n+=stride) {
      const t=triangle(chunk,n)
      if (t) preview.push([...t.points,t.points[0]!])
    }
  }
  return preview
}

const mm = (v: number) => Math.round(v*1000)/1000

export function captureQuestRoom(sample: RoomScanSample, meshes: ReturnType<typeof locatedRoomMeshes>) {
  const planes = sample.outlines.map(({label,vertices}) => ({label,vertices:vertices.map(p=>p.map(mm))}))
  const exported: SavedMesh[] = []
  const total = meshes.chunks.reduce((n,{indices}) => n + indices.length/3,0)
  // Spread sampling over all located chunks instead of saving only the first pieces.
  const stride = Math.max(1,Math.ceil(total/(TRIANGLE_BUDGET-ROOM_MESH_CHUNKS)))
  let kept=0
  const min=[Infinity,Infinity,Infinity], max=[-Infinity,-Infinity,-Infinity]
  function include(p: readonly number[]) {
    for(let i=0;i<3;i++){min[i]=Math.min(min[i]!,p[i]!);max[i]=Math.max(max[i]!,p[i]!)}
  }
  for(const p of planes) for(const v of p.vertices) include(v)
  for (const chunk of meshes.chunks) {
    const saved: SavedMesh = {label:chunk.label,vertices:[],indices:[]}
    const remap = new Map<number,number>()
    for (let n=0;n<chunk.indices.length/3;n+=stride) {
      const t=triangle(chunk,n)
      if(!t) continue
      for(const [i,idx] of t.ids.entries()) {
        let next=remap.get(idx)
        if(next===undefined){
          const xyz=t.points[i]!.map(mm)
          next=saved.vertices.length/3;remap.set(idx,next)
          saved.vertices.push(...xyz);include(xyz)
        }
        saved.indices.push(next)
      }
      kept++
    }
    if (saved.indices.length) exported.push(saved)
  }
  if (!planes.length&&!exported.length) return
  const span = max.map((x,i)=>mm(x-min[i]!)) as Vec3
  const incomplete = sample.truncated || meshes.truncated || stride>1 || kept<total ||
    (typeof sample.meshes==='number'&&exported.length<sample.meshes) ||
    (typeof sample.planes==='number'&&planes.length<sample.planes)
  const coverage = {planesReported:sample.planes,planesSaved:planes.length,meshesReported:sample.meshes,
    meshesLocated:meshes.chunks.length,meshesSaved:exported.length,trianglesSaved:kept,truncated:incomplete,observedSizeM:span}
  const json=JSON.stringify({schema:'holodeck-quest-outline-capture',version:2,units:'meters',
    referenceSpace:'local-floor',coordinates:'webxr-right-handed-y-up',source:'webxr-scene',
    registered:false,playBoundaryUsed:false,coverage,planes,meshes:exported})+'\n'
  return {json,coverage}
}
