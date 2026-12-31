import { Color3, Mesh, MeshBuilder, PointerEventTypes, StandardMaterial, VertexData } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import { emptyLevel, MAX_LEVEL_BYTES, parseLevel, parseLevelJson, PIECES, readSlots } from '../../../packages/hidden-worlds/stunt-layout.ts'
import type { Level, Piece, PieceKind, SaveSlot } from '../../../packages/hidden-worlds/stunt-layout.ts'

const STORAGE = 'holodeck.break-a-leg.layouts.v1'
const $ = <T extends HTMLElement>(id: string) => document.getElementById('maker-' + id) as T
const button = (id: string) => $<HTMLButtonElement>(id)
const coord = (id: string) => $<HTMLInputElement>(id)
const menu = (id: string) => $<HTMLSelectElement>(id)
const rounded = (n: number) => Math.round(n*100)/100
function option(label: string, value: string) {
  const o = document.createElement('option'); o.textContent = label; o.value = value; return o
}
function id() { return globalThis.crypto.randomUUID() }
function backdropMesh(scene: Scene, p: Piece) {
  const [w,h,d] = PIECES[p.kind].size
  if (p.kind === 'rope') {
    const diameter = .042
    const cable = MeshBuilder.CreateCylinder(p.id + '-cable', {height:d,diameter,tessellation:12},scene)
    cable.rotation.x = Math.PI / 2
    cable.position.y = h - diameter / 2
    const posts = [-1,1].map(side => {
      const post = MeshBuilder.CreateCylinder(p.id + '-post', {height:h,diameterTop:.066,diameterBottom:.11,tessellation:10},scene)
      post.position.set(0,h/2,side*(d/2-.055))
      return post
    })
    const rope = Mesh.MergeMeshes([cable,...posts],true)!
    rope.name = p.id
    return rope
  }
  if (p.kind !== 'ramp') return MeshBuilder.CreateBox(p.id, { width:w, height:h, depth:d }, scene)
  // Bottom corners and two high corners; top rises toward local +z.
  const positions = [-w/2,0,-d/2, w/2,0,-d/2, w/2,0,d/2, -w/2,0,d/2, w/2,h,d/2, -w/2,h,d/2]
  const indices = [0,1,2,0,2,3, 0,5,4,0,4,1, 2,4,5,2,5,3, 0,3,5, 1,4,2]
  const mesh = new Mesh(p.id,scene)
  const normals: number[] = []
  VertexData.ComputeNormals(positions,indices,normals)
  const data = new VertexData(); data.positions = positions; data.indices = indices; data.normals = normals
  data.applyToMesh(mesh)
  return mesh
}

/** The designer never receives a real-room scan or account data. */
export function buildStuntEditor(scene: Scene, floor: Mesh, changed: (pieces: readonly Piece[]) => void, toggle: (editing: boolean) => void) {
  let layout = emptyLevel(), editing = false, armed = false, selected: string | undefined, dirty = false, epoch = 0
  let slots: SaveSlot[] = []
  try { slots = readSlots(localStorage.getItem(STORAGE)) } catch { /* file export still works */ }
  const meshes = new Map<string,Mesh>()
  const materials = new Map<PieceKind,StandardMaterial>()
  for (const key of Object.keys(PIECES) as PieceKind[]) {
    const spec = PIECES[key]
    menu('kind').append(option(spec.label,key))
    const mat = new StandardMaterial('stunt-' + key,scene)
    mat.diffuseColor = Color3.FromHexString(spec.color); mat.specularColor = Color3.Black()
    mat.backFaceCulling = false
    materials.set(key,mat)
  }
  const message = (text: string) => { $('status').textContent = text }
  const reportError = (error: unknown) => message(error instanceof Error ? error.message : 'This layout could not be opened.')
  const refreshSlots = (choice = menu('slots').value) => {
    menu('slots').replaceChildren(option('Choose a saved layout',''), ...slots.map(s => option(s.level.name,s.id)))
    menu('slots').value = slots.some(s => s.id === choice) ? choice : ''
    button('load').disabled = !menu('slots').value
  }
  const select = (value: string | undefined) => {
    selected = value
    const piece = layout.pieces.find(p => p.id === selected)
    menu('pieces').value = piece?.id ?? ''
    if (piece) {
      menu('kind').value = piece.kind
      for (const k of ['x','y','z','turn'] as const) coord(k).value = String(piece[k])
    }
    button('update').disabled = !piece
    button('remove').disabled = !piece
    for (const [key, mesh] of meshes) {
      mesh.renderOutline = editing && key === selected
      mesh.outlineColor = Color3.FromHexString('#fff0bc')
      mesh.outlineWidth = .014
    }
  }
  const render = (next: Level, selection?: string, modified = true) => {
    ++epoch; layout = next; dirty = modified
    for (const mesh of meshes.values()) mesh.dispose()
    meshes.clear()
    for (const p of layout.pieces) {
      const mesh = backdropMesh(scene,p)
      mesh.position.set(p.x,p.y + (p.kind === 'ramp' || p.kind === 'rope' ? 0 : PIECES[p.kind].size[1]/2),p.z)
      mesh.rotation.y = p.turn*Math.PI/2
      mesh.material = materials.get(p.kind)!
      meshes.set(p.id,mesh)
    }
    coord('name').value = layout.name
    menu('pieces').replaceChildren(option('Select a piece',''), ...layout.pieces.map((p,i) => option((i+1) + ' · ' + PIECES[p.kind].label,p.id)))
    $('count').textContent = layout.pieces.length + (layout.pieces.length === 1 ? ' piece' : ' pieces')
    select(selection)
    changed(layout.pieces)
  }
  const candidate = (pieceId: string): Piece => ({
    id:pieceId,kind:menu('kind').value as PieceKind,
    x:coord('x').valueAsNumber,y:coord('y').valueAsNumber,z:coord('z').valueAsNumber,turn:Number(menu('turn').value),
  })
  const rename = () => { layout = parseLevel({ ...layout, name:coord('name').value }) }
  const put = (existing?: string) => {
    try {
      const p = candidate(existing ?? id())
      const pieces = existing ? layout.pieces.map(old => old.id === existing ? p : old) : [...layout.pieces,p]
      render(parseLevel({...layout, name:coord('name').value, pieces}),p.id)
      message(PIECES[p.kind].label + (existing ? ' updated.' : ' placed.'))
    } catch(error) { reportError(error) }
  }
  const setEditing = (next: boolean) => {
    editing = next; armed = false
    $('fields').hidden = !next
    button('edit').setAttribute('aria-pressed',String(next))
    button('play').setAttribute('aria-pressed',String(!next))
    toggle(next)
    select(selected)
    message(next ? 'Choose a piece and place it on the floor, or type its coordinates.' : 'Play test: land on platforms, ride ramps, and try the pads.')
  }
  button('edit').onclick = () => setEditing(true)
  button('play').onclick = () => setEditing(false)
  button('add').onclick = () => put()
  button('place').onclick = () => { armed = true; message('Tap the room floor to add this piece.') }
  button('update').onclick = () => { if (selected) put(selected) }
  button('remove').onclick = () => {
    try {
      render(parseLevel({...layout,name:coord('name').value,pieces:layout.pieces.filter(p => p.id !== selected)}))
      message('Piece removed.')
    } catch(error) { reportError(error) }
  }
  menu('pieces').onchange = () => { armed = false; select(menu('pieces').value || undefined) }
  menu('slots').onchange = () => refreshSlots()
  coord('name').oninput = () => { dirty = true }
  const mayReplace = () => !dirty || confirm('Replace the current unsaved layout?')
  button('new').onclick = () => { if (mayReplace()) { ++epoch; render(emptyLevel(),undefined,false); message('New empty room.') } }
  button('save').onclick = () => {
    try {
      rename()
      const key = id(), next = [...slots,{id:key,level:layout}]
      if (next.length > 12) { message('This device has 12 saved layouts. Export this layout as a file instead.'); return }
      localStorage.setItem(STORAGE, JSON.stringify(next))
      slots = next; dirty = false; refreshSlots(key); message('Saved a copy on this browser.')
    } catch(error) { reportError(error) }
  }
  button('load').onclick = () => {
    const slot = slots.find(s => s.id === menu('slots').value)
    if (slot && mayReplace()) { ++epoch; render(parseLevel(slot.level),undefined,false); message('Loaded ' + slot.level.name + '.') }
  }
  button('export').onclick = () => {
    try {
      rename()
      const url = URL.createObjectURL(new Blob([JSON.stringify(layout,null,2)],{type:'application/json'}))
      const link = document.createElement('a')
      link.href = url; link.download = 'break-a-leg-layout.json'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url),1000)
      message('Exported the current layout as JSON.')
    } catch(error) { reportError(error) }
  }
  coord('import').onchange = async () => {
    const input = coord('import'), file = input.files?.[0]; input.value = ''
    if (!file || !mayReplace()) return
    const attempt = ++epoch
    try {
      if (file.size > MAX_LEVEL_BYTES) throw new Error('This layout file is too large.')
      const next = parseLevelJson(await file.text())
      if (attempt !== epoch || scene.isDisposed) return
      render(next)
      message('Imported ' + next.name + '. Save a copy to keep it on this browser.')
    } catch(error) { if (attempt === epoch) reportError(error) }
  }
  scene.onPointerObservable.add(pointer => {
    if (!editing || pointer.type !== PointerEventTypes.POINTERTAP) return
    if (armed) {
      const pick = scene.pick(scene.pointerX, scene.pointerY, node => node === floor)
      if (!pick?.pickedPoint) { message('Tap inside the room floor.'); return }
      armed = false
      coord('x').value = String(rounded(pick.pickedPoint.x))
      coord('z').value = String(rounded(pick.pickedPoint.z))
      put()
    } else {
      const pick = scene.pick(scene.pointerX,scene.pointerY, node => meshes.get(node.name) === node)
      if (pick?.pickedMesh) select(pick.pickedMesh.name)
    }
  })
  refreshSlots()
  render(layout,undefined,false)
  return { editing: () => editing, show: (on: boolean) => { for (const mesh of meshes.values()) mesh.setEnabled(on) } }
}
