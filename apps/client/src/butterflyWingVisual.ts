import { Color3, Mesh, StandardMaterial, TransformNode, VertexData, Vector3 } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'

/** Two pairs of faceted butterfly wings, as a self-contained local wearable. */
export class ButterflyWingVisual {
  readonly root: TransformNode
  private blades: TransformNode[] = []
  constructor(scene: Scene) {
    this.root = new TransformNode('butterfly-wearable', scene)
    this.root.setEnabled(false)
    const colors = ['#3a1554', '#fb6ead', '#ffbd78', '#7843c8']
    const material = colors.map((color, i) => {
      const mat = new StandardMaterial('butterfly-color-' + i, scene)
      mat.diffuseColor = Color3.FromHexString(color); mat.emissiveColor = mat.diffuseColor.scale(0.35); mat.backFaceCulling = false
      return mat
    })
    const contours = [
      [[0,0],[0.28,0.42],[0.66,0.59],[0.77,0.42],[0.70,0.19],[0.47,-0.04],[0.17,-0.10]],
      [[0,0],[0.39,-0.03],[0.54,-0.20],[0.44,-0.44],[0.25,-0.48],[0.12,-0.23]],
    ]
    for (const direction of [-1,1]) {
      const joint = new TransformNode('butterfly-hinge', scene)
      joint.parent = this.root; joint.position.x = direction * 0.13
      this.blades.push(joint)
      for (const [i, contour] of contours.entries()) for (let layer = 0; layer < 3; layer++) {
        const mesh = new Mesh('butterfly-lobe', scene), data = new VertexData(), vertices = [(i ? 0.25 : 0.35)*direction, i ? -0.19 : 0.22, -0.035 - layer * 0.006], faces = []
        const size = [1,0.86,0.54][layer]!, center = [i ? 0.25 : 0.35, i ? -0.19 : 0.22]
        for (const [x,y] of contour) vertices.push((center[0]!+(x!-center[0]!)*size)*direction, center[1]!+(y!-center[1]!)*size, -layer*0.007)
        for (let j=0;j<contour.length;j++) faces.push(0,j+1,(j+1)%contour.length+1)
        const normals: number[] = []; VertexData.ComputeNormals(vertices,faces,normals)
        data.positions=vertices; data.indices=faces; data.normals=normals; data.applyToMesh(mesh)
        mesh.parent=joint; mesh.material=material[layer===0 ? 0 : layer===2 ? 2 : i ? 3 : 1]!; mesh.isPickable=false
      }
    }
  }
  update(visible: boolean, eyes: Vector3, yaw: number, pulse: number, gentle: boolean) {
    this.root.setEnabled(visible)
    if (!visible) return
    this.root.position.copyFrom(eyes)
    this.root.position.y -= 0.54
    this.root.position.x -= Math.sin(yaw) * 0.24
    this.root.position.z -= Math.cos(yaw) * 0.24
    this.root.rotation.y = yaw
    this.blades.forEach((joint, i) => { joint.rotation.y = (i ? -1 : 1) * (0.34 + (gentle ? 0.16 : 0.64) * pulse) })
  }
}
