import { Color3, Mesh, MeshBuilder, PointerEventTypes, StandardMaterial, VertexData } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import { highBoardHeight, highBoardRungCount, HIGH_BOARD_LENGTH, HIGH_BOARD_RUNG_SPACING, HIGH_BOARD_WIDTH } from '../../../packages/hidden-worlds/high-dive.ts'
import { emptyLevel, isHighBoard, machinesIn, MAX_LEVEL_BYTES, parseLevel, parseLevelJson, PIECES, readSlots } from '../../../packages/hidden-worlds/stunt-layout.ts'
import type { Level, Piece, PieceKind, SaveSlot } from '../../../packages/hidden-worlds/stunt-layout.ts'
import { openStuntPreset, STUNT_PRESETS } from '../../../packages/hidden-worlds/stunt-presets.ts'
import type { StuntPreset } from '../../../packages/hidden-worlds/stunt-presets.ts'

import { isMachine, machineOf, MACHINES, snapPiece, standOnDeck } from '../../../packages/hidden-worlds/machine-piece.ts'
import type { MachineSettings, MachineSpec, PlacedMachine } from '../../../packages/hidden-worlds/machine-piece.ts'
import { machineLook } from './stuntMachines.ts'
import type { MachineLook } from './stuntMachines.ts'
import { CANNON_MOUTH } from '../../../packages/hidden-worlds/stunt-cannon-presentation.ts'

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
function backdropMesh(scene: Scene, p: Piece, mouthMaterial: StandardMaterial) {
  const [w,h,d] = PIECES[p.kind].size
  if (p.kind === 'cannon') {
    // Bold stage-prop silhouette. Its local forward direction is +Z.
    const base=MeshBuilder.CreateBox(p.id+'-base',{width:w,height:.13,depth:d*.78},scene)
    base.position.y=-.08
    const tube=MeshBuilder.CreateCylinder(p.id+'-tube',{height:d*.82,diameterTop:.25,diameterBottom:.17,tessellation:16,cap:Mesh.CAP_START},scene)
    tube.rotation.x=CANNON_MOUTH.tilt
    tube.position.y=.045
    const rim=MeshBuilder.CreateTorus(p.id+'-rim',{diameter:.25,thickness:.047,tessellation:16},scene)
    rim.rotation.x=CANNON_MOUTH.tilt
    rim.position.set(0,CANNON_MOUTH.y,CANNON_MOUTH.z)
    const cannon=Mesh.MergeMeshes([base,tube,rim],true)!
    cannon.name=p.id
    const shadow = MeshBuilder.CreateDisc(p.id+'-shadow',{radius:.109,tessellation:24,sideOrientation:Mesh.DOUBLESIDE},scene)
    shadow.rotation.x=CANNON_MOUTH.tilt-Math.PI/2
    shadow.position.set(0,CANNON_MOUTH.y-.016,CANNON_MOUTH.z-.044)
    shadow.material=mouthMaterial
    shadow.parent=cannon
    shadow.isPickable=false
    return cannon
  }
  if (isHighBoard(p.kind)) {
    const rails:Mesh[]=[]
    for(const x of [-.13,.13]){
      const rail=MeshBuilder.CreateBox(p.id+'-rail',{width:.035,height:h,depth:.035},scene)
      rail.position.set(x,h/2,-.29)
      rails.push(rail)
    }
    for(let n=1;n<=highBoardRungCount(p);n++){
      const rung=MeshBuilder.CreateBox(p.id+'-rung',{width:.26,height:.023,depth:.041},scene)
      rung.position.set(0,n*HIGH_BOARD_RUNG_SPACING,-.29)
      rails.push(rung)
    }
    const ladder=Mesh.MergeMeshes(rails,true)!
    ladder.name=p.id
    const deck=MeshBuilder.CreateBox('high-board-deck',{width:HIGH_BOARD_WIDTH,height:.035,depth:HIGH_BOARD_LENGTH},scene)
    deck.position.y=h-.0175
    deck.parent=ladder
    deck.isPickable=false
    return ladder
  }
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
export function buildStuntEditor(scene: Scene, floor: Mesh, changed: (level: Level) => void, toggle: (editing: boolean) => void) {
  let layout = emptyLevel(), editing = false, armed = false, selected: string | undefined, dirty = false, epoch = 0
  let preset: StuntPreset | undefined
  let padPulse: { mesh: Mesh; y: number; elapsed: number } | undefined
  let slots: SaveSlot[] = []
  try { slots = readSlots(localStorage.getItem(STORAGE)) } catch { /* file export still works */ }
  const meshes = new Map<string,Mesh>()
  const looks = new Map<string,MachineLook>()
  const mouthMaterial = new StandardMaterial('cannon-mouth-shadow',scene)
  mouthMaterial.diffuseColor = Color3.FromHexString('#341123')
  mouthMaterial.specularColor = Color3.Black()
  const materials = new Map<PieceKind,StandardMaterial>()
  for (const key of Object.keys(PIECES) as PieceKind[]) {
    const spec = PIECES[key]
    menu('kind').append(option(spec.label,key))
    if (isMachine(key)) continue
    const mat = new StandardMaterial('stunt-' + key,scene)
    mat.diffuseColor = Color3.FromHexString(spec.color); mat.specularColor = Color3.Black()
    mat.backFaceCulling = false
    materials.set(key,mat)
  }
  const message = (text: string) => { $('status').textContent = text }
  // Settings come straight from the piece's own contract, so a new kind needs no new form.
  const fields = new Map<string,HTMLInputElement|HTMLSelectElement>()
  const settingFields = (piece?: Piece) => {
    const kind = piece?.kind ?? menu('kind').value as PieceKind, box = $('settings')
    fields.clear(); box.replaceChildren(); box.hidden = !isMachine(kind)
    if (!isMachine(kind)) return
    const spec: MachineSpec = MACHINES[kind], m = machineOf({kind,set:piece?.set})
    const add = (key: string, text: string, input: HTMLInputElement|HTMLSelectElement) => {
      const label = document.createElement('label')
      input.id = 'maker-set-' + key; label.htmlFor = input.id; label.textContent = text
      fields.set(key,input); box.append(label,input)
    }
    const number = (key: string, text: string, value: number, low: number, high: number, step: number) => {
      const input = document.createElement('input')
      input.type = 'number'; input.min = String(low); input.max = String(high); input.step = String(step); input.value = String(value)
      add(key,text,input)
    }
    const pick = (key: string, text: string, choices: readonly (readonly [string,string])[], value: string) => {
      const input = document.createElement('select')
      input.append(...choices.map(([id,name]) => option(name,id))); input.value = value
      add(key,text,input)
    }
    for (const [i,name] of ['Width','Height','Length'].entries())
      if (spec.min[i]! < spec.max[i]!) number('size'+i,name+' (m)',m.size[i]!,spec.min[i]!,spec.max[i]!,.01)
    const names = { speed:['Speed (m/s)',.1], delay:['Wind-up (s)',.1], hold:['Stays on (s), 0 = until reset',.1], angle:['Swing (°)',5], pitch:['Tilt (°)',1] } as const
    for (const key of Object.keys(names) as (keyof typeof names)[]) {
      const range = spec.range[key]
      if (range) number(key,names[key][0],m[key],range[0],range[1],names[key][1])
    }
    const triggers = { always:'Always on', touch:'When touched', use:'When you press', targets:'When every target is lit' }
    if (spec.triggers.length > 1) pick('trigger','Starts',spec.triggers.map(t => [t,triggers[t]]),m.trigger)
    if (spec.reversible) pick('dir','Direction',[['1','Right / forward'],['-1','Left / backward']],String(m.dir))
    if (spec.coats) pick('coat','Leaves on Debbie',[['','Nothing'],['mud','Mud'],['slime','Slime'],['soap','Soap'],['water','Water']],m.coat ?? '')
  }
  const settingValues = (): MachineSettings | undefined => {
    const kind = menu('kind').value as PieceKind
    if (!isMachine(kind) || !fields.size) return
    const base = machineOf({kind}), set: MachineSettings = {}, size = [...base.size] as [number,number,number]
    for (const [key,input] of fields) {
      if (key.startsWith('size')) size[Number(key[4])] = Number(input.value)
      else if (key === 'trigger' || key === 'coat') { if (input.value && input.value !== base[key]) Object.assign(set,{[key]:input.value}) }
      else { const k = key as 'speed'|'delay'|'hold'|'angle'|'pitch'|'dir'; if (Number(input.value) !== base[k]) Object.assign(set,{[k]:Number(input.value)}) }
    }
    if (size.some((n,i) => n !== base.size[i])) set.size = size
    return Object.keys(set).length ? set : undefined
  }
  const refreshCourse = () => {
    for (const id of Object.keys(STUNT_PRESETS)) button(id).setAttribute('aria-pressed',String(preset === id))
    button('retry').disabled = !layout.start
    $('course-hint').textContent = preset ? STUNT_PRESETS[preset].hint : layout.start ? 'Your saved course has a launch point.' : 'Pick a course or keep exploring the floor.'
  }
  const resetPadPulse = () => {
    if (!padPulse) return
    padPulse.mesh.position.y = padPulse.y
    padPulse.mesh.scaling.setAll(1)
    padPulse = undefined
  }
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
    settingFields(piece)
    button('snap').disabled = !piece || !isMachine(piece.kind)
    button('update').disabled = !piece
    button('remove').disabled = !piece
    for (const [key, body] of meshes) for (const mesh of [body, ...looks.has(key) ? body.getChildMeshes() : []]) {
      mesh.renderOutline = editing && key === selected
      mesh.outlineColor = Color3.FromHexString('#fff0bc')
      mesh.outlineWidth = .014
    }
  }
  const render = (next: Level, selection?: string, modified = true) => {
    resetPadPulse()
    ++epoch; layout = next; dirty = modified
    for (const mesh of meshes.values()) mesh.dispose()
    meshes.clear(); looks.clear()
    for (const p of machinesIn(layout.pieces)) {
      const look = machineLook(scene,p)
      looks.set(p.id,look); meshes.set(p.id,look.mesh)
    }
    for (const p of layout.pieces) {
      if (isMachine(p.kind)) continue
      const mesh = backdropMesh(scene,p,mouthMaterial)
      mesh.position.set(p.x,p.y + (p.kind === 'ramp' || p.kind === 'rope' || isHighBoard(p.kind) ? 0 : PIECES[p.kind].size[1]/2),p.z)
      mesh.rotation.y = p.turn*Math.PI/2
      mesh.material = materials.get(p.kind)!
      if(isHighBoard(p.kind)) for(const child of mesh.getChildMeshes()) child.material=mesh.material
      meshes.set(p.id,mesh)
    }
    coord('name').value = layout.name
    menu('pieces').replaceChildren(option('Select a piece',''), ...layout.pieces.map((p,i) => option((i+1) + ' · ' + PIECES[p.kind].label,p.id)))
    $('count').textContent = layout.pieces.length + (layout.pieces.length === 1 ? ' piece' : ' pieces')
    select(selection)
    refreshCourse()
    changed(layout)
  }
  const candidate = (pieceId: string): Piece => {
    const set = settingValues()
    return {
      id:pieceId,kind:menu('kind').value as PieceKind,
      x:coord('x').valueAsNumber,y:coord('y').valueAsNumber,z:coord('z').valueAsNumber,turn:Number(menu('turn').value),
      ...(set ? {set} : {}),
    }
  }
  const rename = () => { layout = parseLevel({ ...layout, name:coord('name').value }) }
  const put = (existing?: string) => {
    try {
      const made = candidate(existing ?? id())
      // A new machine piece joins the nearest free end; moving one by hand never jumps.
      const p = !existing && isMachine(made.kind) ? snapPiece(standOnDeck(made as PlacedMachine,machinesIn(layout.pieces)),machinesIn(layout.pieces)) : made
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
  button('snap').onclick = () => {
    const p = layout.pieces.find(p => p.id === selected)
    if (!p || !isMachine(p.kind)) return
    try {
      const joined = snapPiece(p as PlacedMachine,machinesIn(layout.pieces))
      if (joined === p) { message('No free end close enough. Move it nearer first.'); return }
      render(parseLevel({...layout,name:coord('name').value,pieces:layout.pieces.map(old => old.id === p.id ? joined : old)}),p.id)
      message(PIECES[p.kind].label + ' joined to the nearest end.')
    } catch(error) { reportError(error) }
  }
  menu('kind').onchange = () => settingFields()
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
  for (const id of Object.keys(STUNT_PRESETS) as StuntPreset[]) {
    button(id).onclick = () => {
      if (!mayReplace()) return
      preset = id
      render(openStuntPreset(id),undefined,false)
      setEditing(false)
    }
  }
  button('retry').onclick = () => { if (layout.start) { resetPadPulse(); refreshCourse(); setEditing(false) } }
  button('new').onclick = () => { if (mayReplace()) { preset = undefined; ++epoch; render(emptyLevel(),undefined,false); message('New empty room.') } }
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
    if (slot && mayReplace()) { preset = undefined; ++epoch; render(parseLevel(slot.level),undefined,false); message('Loaded ' + slot.level.name + '.') }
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
      preset = undefined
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
  const onOpen = new URL(location.href).searchParams.get('course')
  if (onOpen === 'cat-room-playground' || onOpen === 'reluctant-pinball') {
    preset = onOpen
    layout = openStuntPreset(onOpen)
  }
  refreshSlots()
  render(layout,undefined,false)
  return {
    editing: () => editing,
    looks: () => looks,
    isCatPlayground: () => layout.theme === 'cat-playground',
    show: (on: boolean) => { for (const mesh of meshes.values()) mesh.setEnabled(on) },
    flexHighBoard(id?:string,flex=0) {
      for(const [piece,mesh] of meshes) {
        const deck=mesh.getChildMeshes().find(m=>m.name==='high-board-deck')
        if(!deck)continue
        const deflection=piece===id?flex:0
        const spec=layout.pieces.find(p=>p.id===piece)
        if(!spec)continue
        deck.position.y=highBoardHeight(spec)-.0175-deflection/2
        deck.rotation.x=Math.atan2(deflection,HIGH_BOARD_LENGTH)
      }
    },
    aimCannon(id?: string, yaw?: number) {
      for (const p of layout.pieces) {
        if (p.kind !== 'cannon') continue
        const mesh = meshes.get(p.id)
        if (mesh) mesh.rotation.y = p.id === id && yaw !== undefined ? yaw : p.turn*Math.PI/2
      }
    },
    landOnPad(x: number, z: number, top: number) {
      const p = layout.pieces.find(p => {
        if (p.kind !== 'crash' || Math.abs(p.y + PIECES.crash.size[1] - top) > .002) return false
        const [w,,d] = PIECES.crash.size
        return Math.abs(x-p.x) <= (p.turn%2 ? d : w)/2 && Math.abs(z-p.z) <= (p.turn%2 ? w : d)/2
      })
      const mesh = p && meshes.get(p.id)
      if (!mesh) return
      resetPadPulse()
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
        padPulse = {mesh,y:mesh.position.y,elapsed:0}
      if (layout.start) $('course-hint').textContent = 'Crash pad landing! Retry or keep playing.'
    },
    tick(dt: number) {
      if (!padPulse) return
      padPulse.elapsed += dt
      const down = padPulse.elapsed < .045 ? padPulse.elapsed/.045 : Math.max(0,1-(padPulse.elapsed-.045)/.13)
      if (down === 0) { resetPadPulse(); return }
      const depth = down*.34
      padPulse.mesh.scaling.set(1+depth*.15,1-depth,1+depth*.15)
      padPulse.mesh.position.y = padPulse.y - PIECES.crash.size[1]*depth/2
    },
  }
}
