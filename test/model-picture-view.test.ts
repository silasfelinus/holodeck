import test from 'node:test'
import assert from 'node:assert/strict'
import { pictureView, PICTURE_FOV } from '../apps/client/src/modelPictureView.ts'

test('the Library picture frames the whole model from the front and above', () => {
  for (const [min, max] of [[[-.5, 0, -.5], [.5, 1.8, .5]], [[10, 2, 3], [10.02, 2.01, 3.03]], [[-40, -1, -6], [40, 9, 6]]] as const) {
    const view = pictureView(min as [number, number, number], max as [number, number, number])
    const radius = Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2
    const distance = Math.hypot(...view.eye.map((n, i) => n - view.target[i]!) as [number, number, number])
    // The bounding sphere fits inside the view cone.
    assert.ok(Math.asin(Math.min(1, radius / distance)) <= PICTURE_FOV / 2 + 1e-9)
    assert.ok(view.near > 0 && view.near < distance - radius && view.far > distance + radius)
    assert.ok(view.eye[1] > view.target[1], 'from above')
    assert.ok(view.eye[2] < view.target[2], 'from the front (the viewer side)')
  }
})
