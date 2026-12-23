// Everything seen only once the couch has left the ground, by name (t-139),
// so that it can all be modelled somewhere other than between two frames.
// Pure; apps/client/src/spaceCouch.worker.ts runs these.
import { CREATURE_MAKERS, campMesh, craftMesh, creatureMesh, depositMesh, ioneEyeMesh, ioneMesh } from './cast.ts'
import { THING_NAMES, blasterMesh, chesterfieldMesh, cratesMesh, oasisMesh, reclinerMesh, shotMesh, thingMesh, velvetMesh, zooMesh } from './fleet.ts'
import { auditorMesh, barMesh, buoyMesh, cakeMesh, cocoaMesh, counterfeitMesh, courierMesh, hoopGlowMesh, hoopsMesh, koiMesh, moxMesh, passengerMesh, tardigradeMesh } from './figures.ts'
import { FURNITURE } from './extras.ts'
import { CRUMB_IDS, cometMesh, crumbMesh, furnitureMesh, strayMesh, tailMesh, zeroMesh } from './oddments.ts'
import { cloudMesh, flakesMesh, frostMesh, groundMesh, mistMesh, solarMesh, starsMesh, veilMesh } from './places.ts'
import type { MeshData } from './sculpt.ts'

const creatures = Object.fromEntries(Object.keys(CREATURE_MAKERS).map(id => ['creature-' + id, () => creatureMesh(id)]))
export const SKY_MAKERS: Readonly<Record<string, () => MeshData>> = {
  ground: groundMesh, stars: starsMesh, solar: solarMesh, veil: veilMesh, frost: frostMesh, flakes: flakesMesh, mist: mistMesh,
  'clouds-below': () => cloudMesh(false), 'clouds-above': () => cloudMesh(true),
  'meet-lighthouse': buoyMesh, 'meet-auditor': auditorMesh, 'meet-tardigrade': tardigradeMesh, 'meet-courier': courierMesh, 'meet-counterfeit': counterfeitMesh, 'meet-birthday': moxMesh, 'meet-koi': () => koiMesh(),
  'koi-2': () => koiMesh(true), cocoa: cocoaMesh, passenger: passengerMesh, cake: cakeMesh, hoops: hoopsMesh, hoop: hoopGlowMesh,
  ione: ioneMesh, 'ione-eye': ioneEyeMesh, bar: barMesh, camp: campMesh,
  'craft-loveseat': () => craftMesh('loveseat'), 'craft-cruiser': () => craftMesh('cruiser'), 'craft-shuttle': () => craftMesh('shuttle'), 'craft-vending': () => craftMesh('vending'),
  springsteel: () => depositMesh('springsteel'), velvetite: () => depositMesh('velvetite'), lumenite: () => depositMesh('lumenite'), lint: () => depositMesh('lint'),
  recliner: reclinerMesh, chesterfield: chesterfieldMesh, blaster: blasterMesh, shot: () => shotMesh(true), bolt: () => shotMesh(false), crates: cratesMesh, oasis: oasisMesh, zoo: zooMesh, velvet: velvetMesh,
  ...Object.fromEntries(THING_NAMES.map(id => ['thing-' + id, () => thingMesh(id)])),
  ...creatures,
  ...Object.fromEntries(FURNITURE.map(f => ['house-' + f.id, () => furnitureMesh(f.id)])), ...Object.fromEntries(CRUMB_IDS.map(id => ['crumb-' + id, () => crumbMesh(id)])),
  comet: cometMesh, tail: tailMesh, zero: zeroMesh, stray: strayMesh,
}
/** A mesh in lists that cross from a worker without being copied. */
export type PackedMesh = { positions: Float32Array; normals: Float32Array; colors: Float32Array; uvs: Float32Array; indices: Uint32Array }
export const packed = (mesh: MeshData): PackedMesh => ({ positions: new Float32Array(mesh.positions), normals: new Float32Array(mesh.normals), colors: new Float32Array(mesh.colors), uvs: new Float32Array(mesh.uvs), indices: new Uint32Array(mesh.indices) })
