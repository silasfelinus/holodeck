import type { Vec3 } from '../toys/world.ts'
import { ROOM_MESH_CHUNKS } from './room-scan-mesh.ts'

interface ScanPoint { x: number; y: number; z: number }
interface ScanPlane<S> { planeSpace: S; polygon: readonly ScanPoint[]; semanticLabel?: string | null }
export interface ScanFrame<S,R> {
  detectedPlanes?: Iterable<ScanPlane<S>>
  detectedMeshes?: Iterable<unknown>
  getPose(space:S,ref:R): {transform:{matrix:ArrayLike<number>}} | null
}
export interface RoomScanSample {
  planes: 'unavailable' | number
  meshes: 'unavailable' | number
  outlines: { label:string; vertices:Vec3[] }[]
  truncated:boolean
}
const MAX=48, MAX_POINTS=64
const safeLabel=new Set(['wall','floor','ceiling','door','window','table','couch','chair','desk','shelf','cabinet','screen'])

export function readRoomScan<S,R>(frame:ScanFrame<S,R>,ref:R):RoomScanSample {
  const result:RoomScanSample={planes:'unavailable',meshes:'unavailable',outlines:[],truncated:false}
  try {
    const planes = frame.detectedPlanes
    if (planes) {
      result.planes=0
      for (const plane of planes) {
        if (result.planes>=MAX) {result.truncated=true;break}
        result.planes++
        const n=plane.polygon.length
        if (n<3||n>MAX_POINTS) continue
        let m: ArrayLike<number> | undefined
        try {m=frame.getPose(plane.planeSpace,ref)?.transform.matrix} catch {continue}
        if (!m||m.length!==16||!Array.from(m).every(Number.isFinite)) continue
        const matrix=m
        const vertices:Vec3[]=plane.polygon.map(({x,y,z})=>[
          matrix[0]!*x+matrix[4]!*y+matrix[8]!*z+matrix[12]!,
          matrix[1]!*x+matrix[5]!*y+matrix[9]!*z+matrix[13]!,
          matrix[2]!*x+matrix[6]!*y+matrix[10]!*z+matrix[14]!,
        ])
        if (!vertices.every(p=>p.every(v=>Number.isFinite(v)&&Math.abs(v)<=100))) continue
        const label=typeof plane.semanticLabel==='string'?plane.semanticLabel.toLowerCase():''
        result.outlines.push({label:safeLabel.has(label)?label:'unlabeled',vertices})
      }
    }
  } catch {result.planes='unavailable';result.outlines=[]}
  try {
    const meshes=frame.detectedMeshes
    if (meshes) {
      result.meshes=0
      for (const _ of meshes) {
        if (result.meshes>=ROOM_MESH_CHUNKS) {result.truncated=true;break}
        result.meshes++
      }
    }
  } catch {result.meshes='unavailable'}
  return result
}

/** Diagnostic export, not a registered room or a headset boundary. No images or IDs. */
export function encodeQuestOutlineCapture(sample: RoomScanSample) {
  if (sample.planes === 'unavailable' || !sample.outlines.length) return undefined
  const planes = sample.outlines.slice(0, MAX).map(({label,vertices}) => ({
    label: safeLabel.has(label) ? label : 'unlabeled',
    vertices: vertices.map(point => point.map(v => Math.round(v * 1000) / 1000)),
  }))
  return JSON.stringify({ schema: 'holodeck-quest-outline-capture', version: 1, units: 'meters',
    referenceSpace: 'local-floor', coordinates: 'webxr-right-handed-y-up', source: 'webxr-plane-detection',
    registered: false, coverage: { planesReported:sample.planes, planesSaved:planes.length,
      meshesReported:sample.meshes, truncated:sample.truncated }, planes }, null, 2) + '\n'
}
