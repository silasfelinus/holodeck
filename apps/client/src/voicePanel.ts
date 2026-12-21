import type { VoiceCommand, VoiceEvent, VoiceSignal } from '../../../packages/scene-protocol/voice'
import type { PresenceFrame } from '../../../packages/scene-protocol/presence'
import type { Pose, Vec3 } from '../../../packages/scene-protocol/index'
import { directionalPan, proximityVolume } from './voiceProximity'
import { XRVoiceGate } from './xrVoiceGate'
import { microphoneState } from './micState'
import { voiceLevelActive } from './roomAudioMix'
import { browserCaptionEngine, LocalVoiceCaptions } from './localVoiceCaptions'

type DirectionalGraph = {
  source: MediaStreamAudioSourceNode
  pan: StereoPannerNode
  output: MediaStreamAudioDestinationNode
}
type Remote = { connection: RTCPeerConnection; audio: HTMLAudioElement; control: HTMLDivElement; muted: boolean; outputReady: boolean; timer?: number
  received?: MediaStream; directional?: DirectionalGraph; directionUnavailable?: boolean }
function el<T extends HTMLElement>(id: string) { return document.getElementById(id) as T }

// Opted-in participants use local ICE only. No external STUN/TURN, recording,
// automatic microphone activation, or signaling payloads in durable state.
export class VoicePanel {
  private available = false
  private xrActive = false
  private xrGate = new XRVoiceGate()
  private generation = 0
  private joining = false
  // Why voice last ended, kept on screen until the next join (later peer events must not wipe it).
  private ended = ''
  private stream?: MediaStream
  private self?: string
  private remotes = new Map<string, Remote>()
  private roster = new Set<string>()
  private joinTimer?: number
  private joinButton = el<HTMLButtonElement>('voice-join')
  private talkButton = el<HTMLButtonElement>('voice-talk')
  private muteButton = el<HTMLButtonElement>('voice-mute')
  private microphone = el<HTMLSelectElement>('voice-microphone')
  private speaker = el<HTMLSelectElement>('voice-speaker')
  private outputStatus = el<HTMLElement>('voice-output-status')
  private refreshDevices = el<HTMLButtonElement>('voice-refresh-devices')
  private deviceStatus = el<HTMLElement>('voice-device-status')
  private deviceRequest = 0
  private status = el<HTMLElement>('voice-status')
  private panel = el<HTMLElement>('voice-panel')
  private muted = false
  private peerNumber = 0
  private proximity = el<HTMLInputElement>('voice-proximity')
  private listener: Pose | null = null
  private audioContext?: AudioContext
  private positions = new Map<string, Vec3>()
  private presenceSelf?: string
  private poseAt = -Infinity
  private nextMix = 0
  private mixTimer?: number
  private volumeSupported = (() => {
    try {
      const audio = document.createElement('audio')
      audio.volume = 0.5
      return audio.volume === 0.5
    } catch { return false }
  })()
  private peerControls = document.createElement('div')
  private captionStatus = document.createElement('div')
  private captionText = document.createElement('div')
  private stopCaptions = document.createElement('button')
  private captions = new LocalVoiceCaptions(view => {
    this.captionStatus.textContent = view.status
    this.captionText.textContent = view.text
  })
  constructor(private send: (command: VoiceCommand) => boolean) {
    this.peerControls.className = 'chat-mutes'
    this.peerControls.setAttribute('role', 'group')
    this.peerControls.setAttribute('aria-label', 'Individual voice peers')
    this.panel.append(this.peerControls)
    this.captionStatus.textContent = 'Captions off'
    this.captionStatus.setAttribute('role', 'status')
    this.captionText.setAttribute('aria-live', 'polite')
    this.stopCaptions.type = 'button'
    this.stopCaptions.textContent = 'Stop local captions'
    this.stopCaptions.addEventListener('click', () => this.captions.stop())
    this.panel.append(this.captionStatus, this.captionText, this.stopCaptions)
    this.joinButton.addEventListener('click', () => {
      if (this.stream || this.joining) this.stop(true)
      else void this.join()
    })
    const talk = (enabled: boolean) => { if (!this.xrActive) this.setTalking(enabled) }
    this.talkButton.addEventListener('pointerdown', event => {
      if (!event.isPrimary || this.talkButton.disabled) return
      this.talkButton.setPointerCapture(event.pointerId); talk(true)
    })
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      this.talkButton.addEventListener(name, () => talk(false))
    this.talkButton.addEventListener('keydown', event => {
      if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); if (!event.repeat) talk(true) }
    })
    this.talkButton.addEventListener('keyup', event => {
      if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); talk(false) }
    })
    this.talkButton.addEventListener('blur', () => talk(false))
    window.addEventListener('blur', () => this.releaseTalk())
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.releaseTalk(); this.captions.stop() } })
    window.addEventListener('pagehide', () => this.stop(true), { once: true })
    this.muteButton.addEventListener('click', () => {
      this.muted = !this.muted
      for (const remote of this.remotes.values()) {
        this.applyMute(remote)
      }
      this.update()
    })
    this.proximity.addEventListener('change', () => {
      if (this.proximity.checked && this.self) this.enableDirectional()
      this.mix()
    })
    this.refreshDevices.addEventListener('click', () => { void this.listMicrophones() })
    this.update()
  }
  private speechSampleAt = -Infinity
  private speechSample = false
  speechActive(now = performance.now()) {
    if (!this.self || !this.available || document.hidden) {
      this.speechSample = false; this.speechSampleAt = -Infinity; return false
    }
    if (this.stream?.getAudioTracks().some(track => track.enabled && track.readyState === 'live')) return true
    if (now - this.speechSampleAt < 100) return this.speechSample
    this.speechSampleAt = now; this.speechSample = false
    for (const remote of this.remotes.values()) {
      if (remote.audio.muted || remote.audio.paused || remote.audio.volume <= 0 ||
          !remote.outputReady || remote.connection.connectionState !== 'connected') continue
      try {
        if (remote.connection.getReceivers().some(receiver => receiver.track.kind === 'audio' &&
          receiver.getSynchronizationSources().some(source => voiceLevelActive(source.audioLevel, source.timestamp, now)))) {
          this.speechSample = true; break
        }
      } catch { /* Unsupported receiver telemetry: local push-to-talk still works. */ }
    }
    return this.speechSample
  }
  microphoneState() { return microphoneState(this.joining, !!this.self, this.stream?.getAudioTracks() ?? []) }
  private setTalking(enabled: boolean) {
    const talking = enabled && !!this.self && !!this.stream && this.available && !document.hidden
    for (const track of this.stream?.getAudioTracks() ?? []) {
      if (track.enabled !== talking) track.enabled = talking
    }
    this.panel.dataset.talking = String(talking)
    this.talkButton.setAttribute('aria-pressed', String(talking))
  }
  private releaseTalk() {
    this.xrGate.reset()
    this.setTalking(false)
  }
  updateXRVoice(active: boolean, pressed: boolean | null) {
    if (active !== this.xrActive) {
      this.xrActive = active
      this.releaseTalk()
    }
    if (active) this.setTalking(this.xrGate.update(
      this.available && !!this.self && !!this.stream && !document.hidden, pressed))
  }
  setAvailable(value: boolean) {
    this.available = value
    if (!value) {
      this.stop(false)
      this.deviceRequest++
      this.proximity.checked = false
      this.updatePresence(null)
      this.listener = null
      this.microphone.replaceChildren(new Option('System default', ''))
      this.speaker.replaceChildren(new Option('System default', ''))
      this.outputStatus.textContent = ''
      this.deviceStatus.textContent = ''
    }
    this.update()
  }
  private update(message?: string) {
    this.joinButton.disabled = !this.available
    this.joinButton.textContent = this.stream || this.joining ? 'Leave voice' : 'Join voice'
    this.talkButton.disabled = !this.self
    this.muteButton.disabled = !this.self
    this.proximity.disabled = !this.self || !this.volumeSupported
    this.proximity.title = this.volumeSupported ? '' : 'Browser does not support per-peer volume'
    this.microphone.disabled = !this.available || !!this.stream || this.joining
    this.speaker.disabled = this.microphone.disabled || !this.supportsOutput()
    if (this.available && !this.supportsOutput()) this.outputStatus.textContent = 'This browser uses the system audio output.'
    this.refreshDevices.disabled = !this.available || this.joining || !navigator.mediaDevices?.enumerateDevices
    this.muteButton.textContent = this.muted ? 'Unmute audio' : 'Mute audio'
    const connected = [...this.remotes.values()].filter(remote => remote.connection.connectionState === 'connected').length
    this.panel.dataset.connected = String(connected)
    this.panel.dataset.joined = String(!!this.self)
    if (message) this.status.textContent = message
    else if (this.ended && !this.joining && !this.self && this.available) this.status.textContent = this.ended
    else if (!this.available) this.status.textContent = 'Join a private room first'
    else if (this.joining) this.status.textContent = 'Requesting microphone and room consent…'
    else if (this.self) this.status.textContent = connected + ' voice peer(s) connected · hold to talk'
    else this.status.textContent = 'Voice off · join explicitly'
  }
  private supportsOutput() {
    return typeof (HTMLMediaElement.prototype as HTMLMediaElement & { setSinkId?: unknown }).setSinkId === 'function'
  }
  private async listMicrophones() {
    if (!this.available || !navigator.mediaDevices?.enumerateDevices) return
    const request = ++this.deviceRequest
    try {
      const devices = await navigator.mediaDevices.enumerateDevices()
      if (!this.available || request !== this.deviceRequest) return
      const chosen = this.microphone.value
      const options = [new Option('System default', '')]
      const seen = new Set(['', 'default'])
      for (const device of devices) {
        if (device.kind !== 'audioinput' || seen.has(device.deviceId)) continue
        seen.add(device.deviceId)
        options.push(new Option(device.label || 'Microphone ' + options.length, device.deviceId))
      }
      if (chosen && !seen.has(chosen)) {
        options.push(new Option('Selected microphone unavailable', chosen))
      }
      this.microphone.replaceChildren(...options)
      this.microphone.value = chosen
      if (this.supportsOutput()) {
        const selected = this.speaker.value
        const outputs = [new Option('System default', '')]
        const outputIds = new Set(['', 'default'])
        for (const device of devices) {
          if (device.kind !== 'audiooutput' || outputIds.has(device.deviceId)) continue
          outputIds.add(device.deviceId)
          outputs.push(new Option(device.label || 'Speaker ' + outputs.length, device.deviceId))
        }
        if (selected && !outputIds.has(selected)) outputs.push(new Option('Selected output unavailable', selected))
        this.speaker.replaceChildren(...outputs)
        this.speaker.value = selected
        if (!this.stream && !this.joining) this.outputStatus.textContent = selected && !outputIds.has(selected)
          ? 'Selected output unavailable; select another before joining.'
          : 'Leave voice before changing output. Browser permissions may limit available devices.'
      }
      this.deviceStatus.textContent = chosen && !seen.has(chosen)
        ? 'Choose another microphone before joining.'
        : 'Leave voice before changing microphone. Device names depend on browser permission.'
    } catch {
      if (request === this.deviceRequest && this.available) this.deviceStatus.textContent = 'Microphone list unavailable.'
    }
  }
  private async join() {
    if (!this.available || this.stream || this.joining) return
    if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') {
      this.update('Secure browser microphone/WebRTC required'); return
    }
    this.joining = true
    this.ended = ''
    const generation = ++this.generation
    this.update()
    try {
      const selected = this.microphone.value
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: selected ? { deviceId: { exact: selected } } : true, video: false,
      })
      for (const track of stream.getTracks()) track.enabled = false
      if (this.generation !== generation || !this.available) { stream.getTracks().forEach(track => track.stop()); return }
      this.stream = stream
      for (const track of stream.getAudioTracks()) {
        track.addEventListener('ended', () => {
          if (this.stream === stream) this.error('Microphone disconnected; choose a device and rejoin')
        }, { once: true })
      }
      void this.listMicrophones()
      if (!this.send({ type: 'voice-join' })) throw Error('Room unavailable')
      this.joinTimer = window.setTimeout(() => {
        if (generation === this.generation && !this.self) this.error('Voice join timed out')
      }, 15_000)
    } catch {
      if (generation === this.generation) { this.stop(true); this.update('Microphone unavailable or voice join failed') }
    }
  }
  updatePresence(frame: PresenceFrame | null) {
    this.positions.clear()
    this.presenceSelf = frame?.self
    this.poseAt = frame ? performance.now() : -Infinity
    for (const player of frame?.players ?? []) this.positions.set(player.id, player.pose.head.position)
    this.mix()
  }
  updateListener(pose: Pose | null) {
    if (!pose && !this.listener) return
    this.listener = pose
    const now = performance.now()
    if (now < this.nextMix && pose) return
    this.nextMix = now + 100
    this.mix()
  }
  private mix() {
    this.captions.reconcile()
    if (!this.remotes.size || !this.volumeSupported) return
    const valid = !document.hidden && !!this.self && this.self === this.presenceSelf && performance.now() - this.poseAt <= 1500
    for (const [id, remote] of this.remotes) {
      const listener = valid ? this.listener : null
      const position = this.positions.get(id) ?? null
      remote.audio.volume = this.proximity.checked
        ? proximityVolume(listener?.position ?? null, position)
        : 1
      this.mixDirectional(remote, this.proximity.checked, directionalPan(listener, position))
    }
    this.captions.reconcile()
  }
  private enableDirectional() {
    // A listening preference activated by the user's checkbox, not an extra
    // microphone permission. The graph never connects to context.destination.
    try {
      if (typeof AudioContext === 'undefined' || !AudioContext.prototype.createStereoPanner) return
      const context = this.audioContext ??= new AudioContext()
      if (context.state !== 'running') void context.resume().then(() => {
        if (this.audioContext === context) this.mix()
      }).catch(() => {})
    } catch { /* distance-only fallback */ }
  }
  private mixDirectional(remote: Remote, enabled: boolean, pan: number) {
    const context = this.audioContext
    if (!enabled || context?.state !== 'running') {
      if (remote.directional) {
        this.disposeDirectional(remote)
        remote.audio.srcObject = remote.received ?? null
        this.applyMute(remote)
      }
      return
    }
    if (!remote.received || remote.directionUnavailable) return
    if (!remote.directional) {
      let source: MediaStreamAudioSourceNode | undefined
      let panner: StereoPannerNode | undefined
      let output: MediaStreamAudioDestinationNode | undefined
      try {
        source = context.createMediaStreamSource(remote.received)
        panner = context.createStereoPanner()
        output = context.createMediaStreamDestination()
        panner.pan.value = pan
        source.connect(panner)
        panner.connect(output)
        remote.directional = { source, pan: panner, output }
        // Reuse the already authorized and sink-routed element. No second
        // playback destination, recording, or bypass of peer/global mute.
        remote.audio.srcObject = output.stream
        this.applyMute(remote)
      } catch {
        source?.disconnect(); panner?.disconnect()
        output?.stream.getTracks().forEach(track => track.stop())
        remote.directional = undefined
        remote.directionUnavailable = true
        remote.audio.srcObject = remote.received
        this.applyMute(remote)
      }
    } else {
      remote.directional.pan.pan.setTargetAtTime(pan, context.currentTime, 0.04)
    }
  }
  private disposeDirectional(remote: Remote) {
    const graph = remote.directional
    if (!graph) return
    remote.directional = undefined
    graph.source.disconnect(); graph.pan.disconnect()
    graph.output.stream.getTracks().forEach(track => track.stop())
  }
  private applyMute(remote: Remote) {
    remote.audio.muted = this.muted || remote.muted || !remote.outputReady
    if (!remote.audio.muted && remote.audio.srcObject) void remote.audio.play().catch(() => {})
    this.captions.reconcile()
  }
  private closePeer(id: string) {
    const remote = this.remotes.get(id)
    if (!remote) return
    this.remotes.delete(id)
    this.captions.reconcile()
    window.clearTimeout(remote.timer)
    remote.connection.onconnectionstatechange = null
    remote.connection.ontrack = null
    remote.connection.close()
    this.disposeDirectional(remote)
    remote.received = undefined
    remote.audio.pause(); remote.audio.srcObject = null; remote.control.remove()
  }
  private stop(notify: boolean) {
    const active = !!this.stream || this.joining || !!this.self
    this.generation++
    this.captions.stop()
    this.releaseTalk()
    window.clearInterval(this.mixTimer)
    this.mixTimer = undefined
    window.clearTimeout(this.joinTimer)
    this.joining = false; this.self = undefined
    this.stream?.getTracks().forEach(track => { track.enabled = false; track.stop() })
    this.stream = undefined
    for (const id of [...this.remotes.keys()]) this.closePeer(id)
    const context = this.audioContext
    this.audioContext = undefined
    if (context) void context.close().catch(() => {})
    this.roster.clear(); this.muted = false; this.peerNumber = 0
    this.speechSample = false; this.speechSampleAt = -Infinity
    this.proximity.checked = false
    this.panel.dataset.talking = 'false'
    this.talkButton.setAttribute('aria-pressed', 'false')
    if (active && notify) this.send({ type: 'voice-leave' })
    this.update()
  }
  error(code: string) { this.stop(true); this.ended = 'Voice unavailable: ' + code; this.update(this.ended) }
  receive(event: VoiceEvent | null) {
    if (!event) { this.stop(false); return }
    if (!this.stream || !this.available) return
    if (event.type === 'voice-left') {
      if (event.peerId === this.self) { this.stop(false); return }
      this.roster.delete(event.peerId); this.closePeer(event.peerId); this.update(); return
    }
    if (event.type === 'voice-roster') {
      if (this.self && this.self !== event.self) { this.error('Voice identity changed'); return }
      window.clearTimeout(this.joinTimer)
      this.self = event.self; this.joining = false
      if (this.mixTimer === undefined) this.mixTimer = window.setInterval(() => this.mix(), 250)
      this.roster = new Set(event.peers)
      for (const id of [...this.remotes.keys()]) if (!this.roster.has(id)) this.closePeer(id)
      for (const id of event.peers) {
        if (id > this.self && !this.remotes.has(id)) void this.offer(id)
      }
      this.update(); return
    }
    if (!this.self || !this.roster.has(event.from)) return
    void this.accept(event.from, event.signal)
  }
  private create(id: string) {
    if (!this.stream || !this.self || !this.roster.has(id)) throw Error('Voice consent missing')
    const connection = new RTCPeerConnection({ iceServers: [], bundlePolicy: 'max-bundle' })
    const audio = document.createElement('audio')
    const output = this.speaker.value
    audio.autoplay = true; audio.muted = this.muted || !!output; audio.hidden = true
    const control = document.createElement('div')
    const button = document.createElement('button')
    const label = 'voice peer ' + ++this.peerNumber
    button.type = 'button'
    button.textContent = 'Mute ' + label
    const caption = document.createElement('button')
    caption.type = 'button'
    caption.textContent = 'Local captions: ' + label
    caption.disabled = !browserCaptionEngine()
    caption.title = 'Use installed on-device English recognition for one received peer; no cloud or download'
    control.append(button, caption, audio)
    this.peerControls.append(control)
    const remote: Remote = { connection, audio, control, muted: false, outputReady: !output }
    this.remotes.set(id, remote)
    caption.addEventListener('click', () => {
      const track = remote.received?.getAudioTracks()[0]
      if (!track) return
      void this.captions.start(browserCaptionEngine(), { track,
        current: () => this.available && !!this.self && !document.hidden &&
          this.remotes.get(id) === remote && remote.received?.getAudioTracks()[0] === track &&
          remote.connection.connectionState === 'connected' && remote.outputReady &&
          !remote.audio.muted && !remote.audio.paused && remote.audio.volume > 0,
      }, label)
    })
    this.mix()
    button.addEventListener('click', () => {
      if (this.remotes.get(id) !== remote) return
      remote.muted = !remote.muted
      button.textContent = (remote.muted ? 'Unmute ' : 'Mute ') + label
      this.applyMute(remote)
    })
    for (const track of this.stream.getAudioTracks()) connection.addTrack(track, this.stream)
    connection.ontrack = event => {
      if (event.track.kind !== 'audio' || this.remotes.get(id) !== remote) return
      this.disposeDirectional(remote)
      remote.directionUnavailable = false
      remote.received = event.streams[0] ?? new MediaStream([event.track])
      audio.srcObject = remote.received
      this.mix()
      if (output) void this.routeOutput(id, remote, output)
      else this.applyMute(remote)
    }
    connection.onconnectionstatechange = () => {
      if (this.remotes.get(id) !== remote) return
      if (connection.connectionState === 'connected') window.clearTimeout(remote.timer)
      if (connection.connectionState === 'failed' || connection.connectionState === 'closed') {
        this.closePeer(id); this.update('Voice peer disconnected; leave and rejoin to retry')
      } else this.update()
    }
    remote.timer = window.setTimeout(() => {
      if (this.remotes.get(id) === remote && connection.connectionState !== 'connected') {
        this.closePeer(id); this.update('Voice connection unavailable; leave and rejoin to retry')
      }
    }, 25_000)
    return remote
  }
  private async routeOutput(id: string, remote: Remote, output: string) {
    // Never unmute on the default device while an explicit sink is pending.
    const audio = remote.audio as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }
    try {
      if (!audio.setSinkId) throw Error('Output selection unsupported')
      await audio.setSinkId(output)
      if (this.remotes.get(id) !== remote) return
      remote.outputReady = true
      this.applyMute(remote)
    } catch {
      if (this.remotes.get(id) !== remote) return
      remote.outputReady = false
      this.applyMute(remote)
      this.outputStatus.textContent = 'Selected output could not be opened. Audio remains muted; leave voice and select another output.'
    }
  }
  private async localSignal(id: string, remote: Remote, kind: 'offer' | 'answer') {
    const pc = remote.connection
    await pc.setLocalDescription(kind === 'offer' ? await pc.createOffer() : await pc.createAnswer())
    // Non-trickle ICE keeps bounded signaling to one offer and one answer.
    await new Promise<void>((resolve, reject) => {
      if (pc.iceGatheringState === 'complete') { resolve(); return }
      const finish = (error?: Error) => {
        window.clearTimeout(timer); pc.removeEventListener('icegatheringstatechange', change)
        if (error) reject(error); else resolve()
      }
      const change = () => { if (pc.iceGatheringState === 'complete') finish() }
      const timer = window.setTimeout(() => finish(Error('ICE timeout')), 12_000)
      pc.addEventListener('icegatheringstatechange', change)
      change()
    })
    if (this.remotes.get(id) !== remote || !this.self) return
    const sdp = pc.localDescription?.sdp
    if (!sdp || !this.send({ type: 'voice-signal', to: id, signal: { kind, sdp } }))
      throw Error('Voice signal unavailable')
  }
  private async offer(id: string) {
    try { const remote = this.create(id); await this.localSignal(id, remote, 'offer') }
    catch { if (this.roster.has(id)) { this.closePeer(id); this.update('Voice offer failed; rejoin to retry') } }
  }
  private async accept(id: string, signal: VoiceSignal) {
    try {
      if (signal.kind === 'offer') {
        if (this.remotes.has(id) || !this.self || id >= this.self) return
        const remote = this.create(id)
        await remote.connection.setRemoteDescription({ type: 'offer', sdp: signal.sdp })
        await this.localSignal(id, remote, 'answer')
      } else {
        const remote = this.remotes.get(id)
        if (!remote || remote.connection.signalingState !== 'have-local-offer') return
        await remote.connection.setRemoteDescription({ type: 'answer', sdp: signal.sdp })
      }
    } catch { this.closePeer(id); this.update('Voice negotiation failed; rejoin to retry') }
  }
}
