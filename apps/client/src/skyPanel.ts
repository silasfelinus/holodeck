// Controls for the sky and its music pulse (Conductor holodeck t-105), shared
// by the desktop Settings drawer and the in-VR tablet's Sky pages. Everything
// here is this person's own choice and stays in this browser, except "Make
// this the room's sky", which asks the room service and is refused for anyone
// but the owner.
import { SKY_PRESETS, isSkyPreset } from '../../../packages/scene-protocol/sky'
import type { SkySpec } from '../../../packages/scene-protocol/sky'
import { BEAT_OFFSET_LIMIT, SKY_LABELS, nextSkyPreset, stepOffset, stepStrength, strengthLabel } from './skyModel'
import type { SkySettings } from './skyModel'
import type { RoomSky } from './roomSky'
import type { SkyTabletAction, SkyTabletControls, SkyTabletState } from './toolkitState'

function element<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id)
  if (!node) throw new Error('Missing interface element: ' + id)
  return node as T
}

export function createSkyPanel(sky: RoomSky, saveRoomSky: (spec: SkySpec) => boolean, listening: () => string = () => ''):
    SkyTabletControls & { status(message: string): void } {
  const enabled = element<HTMLButtonElement>('sky-enabled')
  const preset = element<HTMLSelectElement>('sky-preset')
  const reduced = element<HTMLSelectElement>('sky-reduced')
  const pulse = element<HTMLSelectElement>('sky-pulse')
  const strength = element<HTMLSelectElement>('sky-strength')
  const follow = element<HTMLSelectElement>('sky-follow')
  const offset = element<HTMLInputElement>('sky-offset')
  const save = element<HTMLButtonElement>('sky-room-save')
  const note = element('sky-status')
  let message = ''
  let pending = ''
  let lastListening = ''
  preset.replaceChildren(new Option('Room sky', 'room'), ...SKY_PRESETS.map(id => new Option(SKY_LABELS[id], id)))

  const effectiveStrength = () => sky.settings().intensity ?? sky.roomDefault().intensity
  const effectiveFollow = () => sky.settings().follow ?? sky.roomDefault().follow
  function change(patch: Partial<SkySettings>) { message = ''; sky.change(patch) }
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
      if (settings.preset !== 'room' || settings.reactive !== 'room' || settings.intensity !== null || settings.follow !== null) {
        sky.change({ preset: 'room', reactive: 'room', intensity: null, follow: null }); return
      }
    }
    enabled.textContent = settings.enabled ? 'Sky effects: on' : 'Sky effects: off'
    enabled.setAttribute('aria-pressed', String(settings.enabled))
    preset.value = settings.preset
    for (const control of [preset, reduced, pulse, strength, follow, offset]) control.disabled = !settings.enabled
    preset.options[0]!.text = (sky.inRoom() ? 'Room sky (' : 'Hub sky (') + SKY_LABELS[sky.roomDefault().preset] + ')'
    reduced.value = settings.reduced === null ? 'auto' : settings.reduced ? 'on' : 'off'
    pulse.value = settings.reactive
    strength.value = settings.intensity === null ? 'room' : String(stepStrength(settings.intensity - 1e-6, 1))
    const f = settings.follow
    follow.value = !f ? 'room' : f.music && f.video ? 'both' : f.video ? 'video' : f.music ? 'music' : 'none'
    if (document.activeElement !== offset) offset.value = String(settings.beatOffsetMs)
    save.disabled = !canSave()
    lastListening = listening()
    note.textContent = message || (settings.enabled
      ? 'Showing ' + sky.label() + (sky.resolved().reduced ? ' · reduced effects' : '') + (lastListening ? ' · ' + lastListening : '') + ' · detail ' + sky.detail()
      : 'Flat background colour; no sky or pulse effects')
  }
  enabled.addEventListener('click', () => change({ enabled: !sky.settings().enabled }))
  preset.addEventListener('change', () => change({ preset: isSkyPreset(preset.value) ? preset.value : 'room' }))
  reduced.addEventListener('change', () => change({ reduced: reduced.value === 'auto' ? null : reduced.value === 'on' }))
  pulse.addEventListener('change', () => change({ reactive: pulse.value === 'on' || pulse.value === 'off' ? pulse.value : 'room' }))
  strength.addEventListener('change', () => change({ intensity: strength.value === 'room' ? null : Number(strength.value) }))
  follow.addEventListener('change', () => change({ follow: follow.value === 'room' ? null
    : { music: follow.value === 'music' || follow.value === 'both', video: follow.value === 'video' || follow.value === 'both' } }))
  offset.addEventListener('change', () => change({ beatOffsetMs: Number.isFinite(offset.valueAsNumber)
    ? Math.max(-BEAT_OFFSET_LIMIT, Math.min(BEAT_OFFSET_LIMIT, Math.round(offset.valueAsNumber))) : 0 }))
  save.addEventListener('click', requestSave)
  sky.subscribe(render)
  // What the sky is listening to changes without any setting changing.
  window.setInterval(() => { if (listening() !== lastListening) render() }, 1000)
  render()

  return {
    /** Progress or refusal of a room sky save, from the room connection. */
    status(text: string) { message = text; if (!text.startsWith('Saving')) pending = ''; render() },
    snapshot(): SkyTabletState {
      const settings = sky.settings()
      const resolved = sky.resolved()
      const f = effectiveFollow()
      return {
        label: sky.label(), following: settings.preset === 'room', inRoom: sky.inRoom(), enabled: settings.enabled,
        reduced: settings.reduced === null ? 'auto' : settings.reduced ? 'on' : 'off', canSave: canSave(),
        status: message || (sky.inRoom() ? 'Room sky: ' : 'Hub sky: ') + SKY_LABELS[sky.roomDefault().preset],
        pulse: settings.reactive, reacting: resolved.reactive && resolved.intensity > 0,
        strength: strengthLabel(effectiveStrength()) + (settings.intensity === null ? ' (room)' : ''),
        followMusic: f.music, followVideo: f.video, offsetMs: settings.beatOffsetMs, listening: listening(),
      }
    },
    activate(action: SkyTabletAction) {
      const settings = sky.settings()
      if (action === 'sky-toggle') change({ enabled: !settings.enabled })
      else if (action === 'sky-room') change({ preset: 'room' })
      else if (action === 'sky-previous' || action === 'sky-next') {
        if (settings.enabled) change({ preset: nextSkyPreset(sky.resolved().preset, action === 'sky-next' ? 1 : -1) })
      } else if (action === 'sky-reduced') change({ reduced: settings.reduced === null ? true : settings.reduced ? false : null })
      else if (action === 'sky-save') { message = ''; requestSave() }
      else if (action === 'sky-pulse-mode') change({ reactive: settings.reactive === 'room' ? 'on' : settings.reactive === 'on' ? 'off' : 'room' })
      else if (action === 'sky-strength-down' || action === 'sky-strength-up') change({ intensity: stepStrength(effectiveStrength(), action === 'sky-strength-up' ? 1 : -1) })
      else if (action === 'sky-follow-music') change({ follow: { ...effectiveFollow(), music: !effectiveFollow().music } })
      else if (action === 'sky-follow-video') change({ follow: { ...effectiveFollow(), video: !effectiveFollow().video } })
      else if (action === 'sky-offset-down' || action === 'sky-offset-up') change({ beatOffsetMs: stepOffset(settings.beatOffsetMs, action === 'sky-offset-up' ? 1 : -1) })
    },
  }
}
