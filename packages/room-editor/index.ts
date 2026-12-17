import { parseRevision, parseSnapshot, references, roomRole, SceneError } from '../scene-protocol/index.ts'
import type { Reference, RevisionInput, Snapshot } from '../scene-protocol/index.ts'
import { moveTarget } from '../scene-protocol/interactions.ts'

type Authorize = (reference: Reference) => boolean
type Local = { edit: RevisionInput; selected: string | null }
const LIMIT = 32
function fail(code: SceneError['code'], message: string): never { throw new SceneError(code, message) }
function same(a: unknown, b: unknown) { return JSON.stringify(a) === JSON.stringify(b) }
function revision(s: Snapshot): RevisionInput {
  return parseRevision({ baseRevision: s.revision, name: s.name, access: s.access, scene: s.scene })
}
function editor(s: Snapshot, actor: number) {
  const role = roomRole(s.access, actor)
  if (role !== 'owner' && role !== 'editor') fail('forbidden', 'Editor membership required')
  return role
}
function validateRefs(s: Snapshot, authorize: Authorize) {
  for (const ref of references(s)) {
    if (authorize(ref) !== true) fail('forbidden', 'Catalog reference not authorized')
  }
}

// Private in-memory draft. The room service still owns writes and authorization.
export function createRoomEditor(input: unknown, actor: number, authorize: Authorize) {
  let base = parseSnapshot(input)
  editor(base, actor)
  validateRefs(base, authorize)
  let local: Local = { edit: revision(base), selected: null }
  let past: Local[] = [], future: Local[] = []
  let latest = base, conflict = false, closed = false
  let pending: RevisionInput | null = null

  function close() {
    closed = true
    past = []; future = []; pending = null
    local.selected = null
  }
  function working(edit = local.edit): Snapshot {
    return { ...base, name: edit.name, access: edit.access, scene: edit.scene }
  }
  function active() {
    if (closed) fail('forbidden', 'Editor closed')
    try { validateRefs(working(), authorize) } catch (error) { close(); throw error }
  }
  function editable() {
    active()
    if (conflict || pending) fail('conflict', 'Resolve current revision before editing')
    editor(base, actor)
  }
  function selection(state: Local): Local {
    return { ...state, selected: state.edit.scene.objects.some(o => o.id === state.selected) ? state.selected : null }
  }
  function change(candidate: RevisionInput, selected = local.selected) {
    editable()
    const edit = parseRevision(candidate)
    if (edit.baseRevision !== base.revision) fail('conflict', 'Wrong base revision')
    if (edit.access.ownerId !== base.access.ownerId ||
        (editor(base, actor) !== 'owner' && !same(edit.access, base.access))) fail('forbidden', 'Only owner may edit membership')
    validateRefs(working(edit), authorize)
    if (same(edit, local.edit)) return
    past = [...past, structuredClone(local)].slice(-LIMIT)
    future = []
    local = selection({ edit, selected })
  }
  function replaceBase(snapshot: Snapshot) {
    editor(snapshot, actor)
    validateRefs(snapshot, authorize)
    base = snapshot; latest = snapshot
    local = { edit: revision(base), selected: null }
    past = []; future = []; conflict = false; pending = null
  }
  function checkIdentity(snapshot: Snapshot) {
    if (snapshot.roomId !== base.roomId || snapshot.locationId !== base.locationId ||
        snapshot.access.ownerId !== base.access.ownerId) fail('invalid', 'Room identity changed')
  }
  function checkObservation(snapshot: Snapshot) {
    checkIdentity(snapshot)
    if (snapshot.revision < latest.revision) fail('conflict', 'Stale observation')
    if (snapshot.revision === latest.revision && !same(snapshot, latest)) {
      close(); fail('conflict', 'Inconsistent revision')
    }
    try { editor(snapshot, actor); validateRefs(snapshot, authorize) }
    catch (error) { close(); throw error }
    latest = snapshot
  }
  return {
    view() {
      active()
      return { roomId: base.roomId, revision: base.revision, conflict, pending: pending !== null,
        dirty: !same(local.edit, revision(base)), canUndo: !conflict && !pending && past.length > 0,
        canRedo: !conflict && !pending && future.length > 0,
        selected: local.selected, draft: structuredClone(local.edit) }
    },
    select(id: string | null) {
      active()
      if (id !== null && !local.edit.scene.objects.some(o => o.id === id)) fail('not-found', 'Object not found')
      local.selected = id
    },
    rename(name: string) { change({ ...local.edit, name }) },
    setEnvironment(environment: RevisionInput['scene']['environment']) {
      change({ ...local.edit, scene: { ...local.edit.scene, environment } })
    },
    setSpawn(spawn: RevisionInput['scene']['spawn']) {
      change({ ...local.edit, scene: { ...local.edit.scene, spawn } })
    },
    setAccess(access: RevisionInput['access']) { change({ ...local.edit, access }) },
    place(object: unknown) {
      editable()
      const candidate = parseRevision({ ...local.edit,
        scene: { ...local.edit.scene, objects: [...local.edit.scene.objects, object] } })
      const placed = candidate.scene.objects.at(-1)!
      // Reuse the shared overlap check even for an authored immovable object.
      const preview = working(candidate)
      const check = { ...preview, scene: { ...preview.scene,
        objects: preview.scene.objects.map(o => o.id === placed.id ? { ...o, interaction: 'move' as const } : o) } }
      moveTarget(check, actor, placed.id, placed.transform.position)
      change(candidate, placed.id)
    },
    move(id: string, position: unknown) {
      editable()
      const target = moveTarget(working(), actor, id, position)
      change({ ...local.edit, scene: { ...local.edit.scene, objects: local.edit.scene.objects.map(o =>
        o.id === id ? { ...o, transform: { ...o.transform, position: target.position } } : o) } }, id)
    },
    remove(id: string) {
      editable()
      if (!local.edit.scene.objects.some(o => o.id === id)) fail('not-found', 'Object not found')
      change({ ...local.edit, scene: { ...local.edit.scene, objects: local.edit.scene.objects.filter(o => o.id !== id) } })
    },
    undo() {
      editable()
      const previous = past.at(-1)
      if (!previous) return false
      validateRefs(working(previous.edit), authorize)
      past.pop(); future.push(structuredClone(local)); local = selection(previous)
      return true
    },
    redo() {
      editable()
      const next = future.at(-1)
      if (!next) return false
      validateRefs(working(next.edit), authorize)
      future.pop(); past.push(structuredClone(local)); local = selection(next)
      return true
    },
    prepareCommit(): RevisionInput {
      editable()
      if (same(local.edit, revision(base))) fail('invalid', 'No draft changes')
      pending = structuredClone(local.edit)
      return structuredClone(pending)
    },
    rejectCommit() {
      active()
      if (!pending) fail('conflict', 'No pending revision')
      pending = null; conflict = true
    },
    acceptCommit(input: unknown) {
      active()
      if (!pending || conflict) fail('conflict', 'No current pending revision')
      const snapshot = parseSnapshot(input)
      checkIdentity(snapshot)
      if (snapshot.revision !== base.revision + 1 || snapshot.parentRevision !== base.revision ||
          snapshot.authoredBy !== actor ||
          !same(revision(snapshot), { ...pending, baseRevision: snapshot.revision })) {
        pending = null; conflict = true
        fail('conflict', 'Commit receipt mismatch')
      }
      try { replaceBase(snapshot) } catch (error) { close(); throw error }
    },
    observe(input: unknown) {
      if (closed) fail('forbidden', 'Editor closed')
      const snapshot = parseSnapshot(input)
      checkObservation(snapshot)
      if (snapshot.revision > base.revision) conflict = true
    },
    reload(input: unknown) {
      if (closed) fail('forbidden', 'Editor closed')
      const snapshot = parseSnapshot(input)
      checkObservation(snapshot)
      replaceBase(snapshot)
    },
    close,
  }
}
