// The sky of whichever place the visitor is in (Conductor holodeck t-105): the
// launch hub's own sky, or the joined room's saved sky, eased from one to the
// other, with each person's own settings on top. main.ts tells it which room
// is showing and calls update() once a frame; skyPanel.ts and the tablet are
// its controls. It only ever draws: nothing here writes to the room.
import type { Scene } from '@babylonjs/core'
import { defaultSky } from '../../../packages/scene-protocol/sky'
import type { SkySpec } from '../../../packages/scene-protocol/sky'
import type { Snapshot } from '../../../packages/scene-protocol/index'
import { SkyDome } from './skyDome'
import {
  HUB_SKY, SILENT_DRIVE, SKY_LABELS, SKY_TIERS, SkyFade, SkyQuality, bestTier, loadSkySettings, resolveSky, roomSkyFrom,
  glideSkyHue, saveSkySettings, skyFrame, startTier,
} from './skyModel'
import type { ResolvedSky, SkyDrive, SkySettings } from './skyModel'

/** Frame rate the sky protects: the Quest 2 floor in a headset, an ordinary display elsewhere. */
const HEADSET_FPS = 72
const SCREEN_FPS = 60

export type RoomSky = ReturnType<typeof createRoomSky>

export function createRoomSky(scene: Scene, canvas: HTMLCanvasElement) {
  const storage = (() => { try { return window.localStorage } catch { return undefined } })()
  const motion = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : undefined
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches
  let settings = loadSkySettings(storage)
  let room: { background: string; sky?: SkySpec; key: string } | null = null
  let resolved = resolveSky(room, settings, motion?.matches ?? false)
  let drive: SkyDrive = SILENT_DRIVE
  let glow = 1
  let hue: number | null = null
  let headset = false
  let covered = false
  /** How fast the sky moves by itself against its own pace, and how far that has carried it from the shared clock, in seconds. */
  let pace = 1
  let carried = 0
  const dome = new SkyDome(scene)
  const fade = new SkyFade(resolved)
  const quality = new SkyQuality(startTier(coarse), bestTier(coarse))
  const tint: [number, number, number] = [...resolved.tint]
  const listeners = new Set<() => void>()
  // The sky waits for the page to finish loading, so its first frames never hold up the load.
  let loaded = document.readyState === 'complete'
  dome.setTier(quality.tier)

  function publish() {
    canvas.dataset.sky = resolved.visible ? resolved.preset : 'off'
    canvas.dataset.skyTier = String(quality.tier)
    canvas.dataset.skyReduced = String(resolved.reduced)
    canvas.dataset.skyReactive = String(resolved.reactive)
  }
  function refresh() {
    resolved = resolveSky(room, settings, motion?.matches ?? false)
    fade.target(resolved)
    dome.setVisible(resolved.visible && loaded && !covered)
    publish()
    for (const listener of listeners) listener()
  }
  motion?.addEventListener?.('change', refresh)
  if (!loaded) window.addEventListener('load', () => { loaded = true; refresh() }, { once: true })
  dome.setVisible(resolved.visible && loaded)
  publish()
  canvas.dataset.skyReady = 'false'

  return {
    /** The joined room's snapshot, or null in the launch hub. */
    setRoom(snapshot: Snapshot | null) {
      const environment = snapshot?.scene.environment
      room = snapshot && environment ? { background: environment.background, sky: environment.sky, key: snapshot.roomId } : null
      refresh()
    },
    /** A place with its own panorama hides this sky, and it stops drawing until uncovered. */
    cover(on: boolean) { if (on !== covered) { covered = on; dome.setVisible(resolved.visible && loaded && !covered) } },
    settings(): SkySettings { return { ...settings, follow: settings.follow ? { ...settings.follow } : null } },
    /** Change this person's own settings; kept in this browser only. */
    change(patch: Partial<SkySettings>) {
      settings = { ...settings, ...patch }
      saveSkySettings(storage, settings)
      refresh()
    },
    resolved(): ResolvedSky { return resolved },
    label() { return resolved.visible ? SKY_LABELS[resolved.preset] : 'Off (flat colour)' },
    inRoom() { return room !== null },
    /** The room's saved sky, or the default it shows without one. */
    roomDefault(): SkySpec { return room ? room.sky ?? defaultSky(room.background, room.key) : HUB_SKY },
    /** What "make this the room's sky" would save. */
    proposal(): SkySpec { return roomSkyFrom(resolved, settings, room ? room.sky ?? defaultSky(room.background, room.key) : HUB_SKY) },
    /** Sound for the sky to follow, and the dome's brightness this frame (1 at rest). */
    setDrive(next: SkyDrive, brightness = 1) { drive = next; glow = brightness },
    /** 1 is the sky's own pace, 0 holds it still. A change of pace never makes it jump. */
    setPace(next: number) { pace = Math.max(0, Math.min(2, next)) },
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } },
    update(deltaMs: number, fps: number, immersive: boolean) {
      if (immersive !== headset) {
        headset = immersive
        quality.reset(startTier(immersive || coarse), bestTier(immersive || coarse))
        dome.setTier(quality.tier)
        publish()
      } else if (resolved.visible && !covered && !document.hidden && quality.update(fps, immersive ? HEADSET_FPS : SCREEN_FPS, deltaMs)) {
        dome.setTier(quality.tier)
        publish()
      }
      if (!resolved.visible || !loaded || covered) return
      fade.advance(deltaMs)
      const ease = 1 - Math.exp(-Math.min(Math.max(deltaMs, 0), 250) / 600)
      for (let i = 0; i < 3; i++) tint[i] = tint[i]! + (fade.to.tint[i]! - tint[i]!) * ease
      carried += (pace - 1) * Math.min(Math.max(deltaMs, 0), 250) / 1000
      const clock = Date.now() / 1000 + carried
      const from = skyFrame(fade.from, clock, drive), to = skyFrame(fade.to, clock, drive), blend = fade.fading ? fade.blend : 0
      hue = glideSkyHue(hue, from.hue, to.hue, blend, deltaMs)
      dome.draw({ preset: fade.from.preset, frame: from }, { preset: fade.to.preset, frame: to }, blend, tint, hue, glow)
      if (dome.ready && canvas.dataset.skyReady !== 'true') canvas.dataset.skyReady = 'true'
      else if (!dome.ready && canvas.dataset.skyReady === 'true') canvas.dataset.skyReady = 'false'
    },
    /** Detail step in use, for the status line. */
    detail() { const tier = SKY_TIERS[quality.tier]!; return tier.width + ' × ' + tier.height + (tier.every > 1 ? ', every ' + tier.every + ' frames' : '') },
    dispose() { motion?.removeEventListener?.('change', refresh); dome.dispose() },
  }
}
