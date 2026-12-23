// The wasteland's materials: `wasteShaders.ts` as Babylon knows them.
import { ShaderMaterial, Vector3, Vector4 } from '@babylonjs/core'
import '@babylonjs/core/Shaders/ShadersInclude/instancesDeclaration.js'
import '@babylonjs/core/Shaders/ShadersInclude/instancesVertex.js'
import type { Scene } from '@babylonjs/core'
import { FLAME_FRAGMENT, FLAME_VERTEX, GRAIN_FRAGMENT, GRAIN_VERTEX, GROUND_FRAGMENT, GROUND_VERTEX, RIFT_FRAGMENT, RIFT_VERTEX, SHADE_FRAGMENT, SHADE_VERTEX, SIGN_FRAGMENT, SIGN_VERTEX, SKY_FRAGMENT, SKY_VERTEX, WALL_FRAGMENT, WALL_VERTEX, WATER_FRAGMENT } from './wasteShaders'

const made = (scene: Scene, name: string, vertexSource: string, fragmentSource: string, attributes: string[], uniforms: string[], samplers: string[] = []) => {
  const material = new ShaderMaterial('waste-' + name, scene, { vertexSource, fragmentSource }, { attributes, uniforms: ['world', 'viewProjection', 'eye', 'gaze', 'now', ...uniforms], samplers })
  material.setVector3('eye', Vector3.Zero()); material.setVector3('gaze', Vector3.Zero()); material.setFloat('now', 0)
  return material
}
export const wasteWall = (scene: Scene) => { const m = made(scene, 'wall', WALL_VERTEX, WALL_FRAGMENT, ['position', 'color', 'lights', 'face', 'rim'], ['drawn', 'flash'], ['tiles']); m.setFloat('drawn', 0); m.setFloat('flash', 0); return m }
export const wasteGround = (scene: Scene) => { const m = made(scene, 'ground', GROUND_VERTEX, GROUND_FRAGMENT, ['position', 'lights'], ['drawn', 'lit'], ['tiles', 'light']); m.setFloat('drawn', 0); m.setVector4('lit', new Vector4(0, 0, 0, 1)); return m }
export const wasteSky = (scene: Scene) => { const m = made(scene, 'sky', SKY_VERTEX, SKY_FRAGMENT, ['position'], []); m.backFaceCulling = false; m.disableDepthWrite = true; return m }
export const wasteFlame = (scene: Scene) => { const m = made(scene, 'flame', FLAME_VERTEX, FLAME_FRAGMENT, ['position', 'uv'], []); m.backFaceCulling = false; return m }
export const wasteWater = (scene: Scene) => { const m = made(scene, 'water', GROUND_VERTEX, WATER_FRAGMENT, ['position', 'lights'], []); return m }
export const wasteGrain = (scene: Scene) => { const m = made(scene, 'grain', GRAIN_VERTEX, GRAIN_FRAGMENT, ['position', 'lights', 'sway'], ['blow', 'parted']); m.backFaceCulling = false; m.setFloat('blow', 0); m.setVector4('parted', new Vector4(0, 0, 0, 0)); return m }
export const wasteShade = (scene: Scene, who: number) => { const m = made(scene, 'shade', SHADE_VERTEX, SHADE_FRAGMENT, ['position', 'uv'], ['who', 'here']); m.backFaceCulling = false; m.setFloat('who', who); m.setFloat('here', 0); return m }
export const wasteSign = (scene: Scene) => made(scene, 'sign', SIGN_VERTEX, SIGN_FRAGMENT, ['position', 'uv', 'lights'], [], ['sheet'])
export const wasteRift = (scene: Scene, name: string, side: 0 | 1, turn: number, ahead: number) => { const m = made(scene, 'rift-' + name, RIFT_VERTEX, RIFT_FRAGMENT, ['position', 'uv'], ['turn', 'side', 'seen', 'ahead'], ['farSide']); m.setFloat('side', side); m.setFloat('turn', turn); m.setFloat('ahead', ahead); m.setFloat('seen', 0); return m }
