// Controls for the sky (Conductor holodeck t-105), shared by the desktop
// Settings drawer and the in-VR tablet's Sky page. Everything here is this
// person's own choice and stays in this browser, except "Make this the room's
// sky", which asks the room service and is refused for anyone but the owner.
import { SKY_PRESETS, isSkyPreset } from '../../../packages/scene-protocol/sky'
import type { SkySpec } from '../../../packages/scene-protocol/sky'
import { SKY_LABELS, nextSkyPreset } from './skyModel'
import type { RoomSky } from './roomSky'
import type { SkyTabletAction, SkyTabletControls, SkyTabletState } from './toolkitState'

function element<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id)
  if (!node) throw new Error('Missing interface element: ' + id)
  return node as T
}

export function createSkyPanel(sky: RoomSky, saveRoomSky: (spec: SkySpec) => boolean): SkyTabletControls & { status(message: string): void } {
  const enabled = element<HTMLButtonElement>('sky-enabled')
  const preset = element<HTMLSelectElement>('sky-preset')
  const reduced = element<HTMLSelectElement>('sky-reduced')
  const save = element<HTMLButtonElement>('sky-room-save')
  const note = element('sky-status')
  let message = ''
  let pending = ''
  preset.replaceChildren(new Option('Room sky', 'room'), ...SKY_PRESETS.map(id => new Option(SKY_LABELS[id], id)))

  function canSave() { return sky.inRoom() && sky.resolved().visible && JSON.stringify(sky.proposal()) !== JSON.stringify(sky.roomDefault()) }
  function requestSave() {
    if (!canSave()) return
    const spec = sky.proposal()
    pending = saveRoomSky(spec) ? JSON.stringify(spec) : ''
  }
  function render() {
    const settings = sky.settings()
    if (pending && JSON.stringify(sky.roomDefault()) === pending) {
      pending = ''
      message = 'Saved as the room sky: ' + SKY_LABELS[sky.roomDefault().preset]
      // The room now holds this sky, so this person goes back to following the room.
      if (settings.preset !== 'room') { sky.change({ preset: 'room' }); return }
    }
    enabled.textContent = settings.enabled ? 'Sky effects: on' : 'Sky effects: off'
    enabled.setAttribute('aria-pressed', String(settings.enabled))
    preset.value = settings.preset
    preset.disabled = reduced.disabled = !settings.enabled
    preset.options[0]!.text = sky.inRoom() ? 'Room sky (' + SKY_LABELS[sky.roomDefault().preset] + ')' : 'Hub sky (' + SKY_LABELS[sky.roomDefault().preset] + ')'
    reduced.value = settings.reduced === null ? 'auto' : settings.reduced ? 'on' : 'off'
    save.disabled = !canSave()
    note.textContent = message || (settings.enabled
      ? 'Showing ' + sky.label() + (sky.resolved().reduced ? ' · reduced effects' : '') + ' · detail ' + sky.detail()
      : 'Flat background colour; no sky or pulse effects')
  }
  enabled.addEventListener('click', () => { message = ''; sky.change({ enabled: !sky.settings().enabled }) })
  preset.addEventListener('change', () => { message = ''; sky.change({ preset: isSkyPreset(preset.value) ? preset.value : 'room' }) })
  reduced.addEventListener('change', () => { message = ''; sky.change({ reduced: reduced.value === 'auto' ? null : reduced.value === 'on' }) })
  save.addEventListener('click', requestSave)
  sky.subscribe(render)
  render()

  return {
    /** Progress or refusal of a room sky save, from the room connection. */
    status(text: string) { message = text; if (!text.startsWith('Saving')) pending = ''; render() },
    snapshot(): SkyTabletState {
      const settings = sky.settings()
      return {
        label: sky.label(), following: settings.preset === 'room', inRoom: sky.inRoom(), enabled: settings.enabled,
        reduced: settings.reduced === null ? 'auto' : settings.reduced ? 'on' : 'off', canSave: canSave(),
        status: message || (sky.inRoom() ? 'Room sky: ' : 'Hub sky: ') + SKY_LABELS[sky.roomDefault().preset],
      }
    },
    activate(action: SkyTabletAction) {
      const settings = sky.settings()
      message = ''
      if (action === 'sky-toggle') sky.change({ enabled: !settings.enabled })
      else if (action === 'sky-room') sky.change({ preset: 'room' })
      else if (action === 'sky-previous' || action === 'sky-next') {
        if (settings.enabled) sky.change({ preset: nextSkyPreset(sky.resolved().preset, action === 'sky-next' ? 1 : -1) })
      } else if (action === 'sky-reduced') sky.change({ reduced: settings.reduced === null ? true : settings.reduced ? false : null })
      else if (action === 'sky-save') requestSave()
    },
  }
}
