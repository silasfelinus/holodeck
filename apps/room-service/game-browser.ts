// Kind Robots games on a surface (t-045): the hidden browser. One installed
// Chrome or Edge, started when the first game is wanted and closed when nobody
// plays, driven over its own private pipe: no debugging port is ever opened.
// Each account gets a separate private context (its own storage, thrown away
// when it is done), locked to the Kind Robots site and to its one game.
// A small script in a world the page cannot see captures the tab's picture
// and sound with the browser's own encoders.
import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Readable, Writable } from 'node:stream'
import { GAMES, GAME_CODECS, GAME_KEYS, GAME_PICTURE, gameOwnsLocation } from '../../packages/scene-protocol/games.ts'
import type { GameCodec, GameCommand, GameFrame, GameId } from '../../packages/scene-protocol/games.ts'

export type GameSink = {
  playing(): void
  video(config: { codec: string; width: number; height: number }): void
  audio(config: { sampleRate: number; channels: number }): void
  frame(frame: GameFrame): void
  dialog(message: string | null, choice: boolean): void
  /** The page or the browser is gone. */
  ended(): void
}
export type GamePage = { input(command: GameCommand): void; keyPicture(): void; close(): void }
export type GameHost = {
  open(game: GameId, bearer: string, codecs: readonly GameCodec[], sink: GameSink): Promise<GamePage>
  close(): void
}

/** Where Windows, Linux and macOS keep a browser that can do this. Chrome first, then Edge, which every Windows PC has. */
export function findGameBrowser(env: NodeJS.ProcessEnv = process.env, platform = process.platform, exists: (path: string) => boolean = existsSync): string | undefined {
  if (env.HOLODECK_GAME_BROWSER) return exists(env.HOLODECK_GAME_BROWSER) ? env.HOLODECK_GAME_BROWSER : undefined
  const found: string[] = []
  if (platform === 'win32') {
    const roots = [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA].filter((root): root is string => !!root)
    for (const own of ['\\Google\\Chrome\\Application\\chrome.exe', '\\Microsoft\\Edge\\Application\\msedge.exe']) found.push(...roots.map(root => root + own))
  } else if (platform === 'darwin') found.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge')
  else found.push('/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge')
  return found.find(exists)
}

const FLAGS = [
  '--headless=new', '--remote-debugging-pipe', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync',
  '--disable-component-update', '--disable-default-apps', '--disable-features=Translate,MediaRouter,OptimizationHints', '--password-store=basic', '--use-mock-keychain',
  // The page captures only itself, without a picker.
  '--auto-accept-this-tab-capture', '--autoplay-policy=no-user-gesture-required',
  // Nobody ever looks at this window, and it must keep running at full speed all the same.
  '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
  `--window-size=${GAME_PICTURE.width},${GAME_PICTURE.height}`,
]

type Message = { id?: number; method?: string; params?: any; result?: any; error?: { message: string }; sessionId?: string }

/** The DevTools protocol over the browser's own pipe: JSON messages, each closed by a zero byte. */
class Pipe {
  private next = 0
  private rest: Buffer[] = []
  private readonly waiting = new Map<number, { resolve(value: any): void; reject(error: Error): void }>()
  private readonly listeners = new Map<string, (method: string, params: any) => void>()
  readonly closed: Promise<void>
  private readonly out: Writable

  constructor(out: Writable, incoming: Readable) {
    this.out = out
    out.on('error', () => { /* 'close' below reports it */ })
    incoming.on('data', (chunk: Buffer) => this.read(chunk))
    this.closed = new Promise(resolve => {
      const end = () => { for (const { reject } of this.waiting.values()) reject(new Error('The game browser closed')); this.waiting.clear(); resolve() }
      incoming.on('close', end); incoming.on('error', end)
    })
  }
  private read(chunk: Buffer) {
    let from = 0
    for (let end = chunk.indexOf(0); end >= 0; end = chunk.indexOf(0, from)) {
      this.rest.push(chunk.subarray(from, end))
      const text = Buffer.concat(this.rest).toString()
      this.rest = []
      from = end + 1
      try { this.take(JSON.parse(text)) } catch { /* not a message */ }
    }
    if (from < chunk.length) this.rest.push(chunk.subarray(from))
  }
  private take(message: Message) {
    if (message.id !== undefined) {
      const waiting = this.waiting.get(message.id)
      this.waiting.delete(message.id)
      if (message.error) waiting?.reject(new Error(message.error.message))
      else waiting?.resolve(message.result)
    } else if (message.method) this.listeners.get(message.sessionId ?? '')?.(message.method, message.params)
  }
  send(method: string, params: object = {}, sessionId?: string): Promise<any> {
    const id = ++this.next
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject })
      this.out.write(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }) + '\0')
    })
  }
  listen(sessionId: string, listener: (method: string, params: any) => void) { this.listeners.set(sessionId, listener) }
  forget(sessionId: string) { this.listeners.delete(sessionId) }
}

const WORLD = 'holodeck-capture'
const OUT = 'holodeckOut'

/** Runs in the capture world of the game's page: its own tab in, encoded picture and sound out (and no sound from this PC's own speakers). */
function captureScript(codecs: readonly GameCodec[]) {
  const { width, height, fps } = GAME_PICTURE
  return `(async () => {
  const out = message => ${OUT}(JSON.stringify(message));
  const pack = chunk => { const bytes = new Uint8Array(chunk.byteLength); chunk.copyTo(bytes); let text = ''; for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(text) };
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({ preferCurrentTab: true, video: { width: ${width}, height: ${height}, frameRate: ${fps}, cursor: 'never' }, audio: { suppressLocalAudioPlayback: true, sampleRate: 48000, channelCount: 2, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const [picture] = stream.getVideoTracks(), [sound] = stream.getAudioTracks();
    picture.contentHint = 'detail';
    let encoder, wantKey = true, sinceKey = 0, broken = 0;
    const start = async () => {
      for (const codec of ${JSON.stringify(codecs.map(codec => GAME_CODECS[codec]))}) {
        const config = { codec, width: ${width}, height: ${height}, bitrate: 6000000, framerate: ${fps}, latencyMode: 'realtime', ...(codec === 'vp8' ? {} : { avc: { format: 'annexb' } }) };
        try { if (!(await VideoEncoder.isConfigSupported(config)).supported) continue } catch { continue }
        encoder = new VideoEncoder({ output: chunk => out({ k: 'v', key: chunk.type === 'key', t: Math.round(chunk.timestamp / 1000), d: pack(chunk) }), error: () => { encoder = undefined; if (++broken < 4) void start() } });
        encoder.configure(config);
        wantKey = true;
        out({ k: 'video', codec, width: ${width}, height: ${height} });
        return;
      }
      out({ k: 'failed' });
    };
    await start();
    globalThis.holodeckKey = () => { wantKey = true };
    // A still page sends no pictures of its own: keep the last one, so someone who joins late or lost one gets it.
    let last;
    const encode = frame => {
      if (!encoder || encoder.state !== 'configured' || encoder.encodeQueueSize > 2) return;
      const keyFrame = wantKey || ++sinceKey > ${fps * 6};
      if (keyFrame) { wantKey = false; sinceKey = 0 }
      encoder.encode(frame, { keyFrame });
    };
    setInterval(() => { if (wantKey && last) { const again = new VideoFrame(last, { timestamp: Math.round(performance.now() * 1000) }); encode(again); again.close() } }, 200);
    const pictures = new MediaStreamTrackProcessor({ track: picture }).readable.getReader();
    void (async () => { for (;;) { const { value, done } = await pictures.read(); if (done) break; const frame = new VideoFrame(value, { timestamp: Math.round(performance.now() * 1000) }); value.close(); encode(frame); last?.close(); last = frame } })();
    if (sound) {
      let speaker, silent = 0;
      const samples = new MediaStreamTrackProcessor({ track: sound }).readable.getReader();
      for (;;) {
        const { value, done } = await samples.read();
        if (done) break;
        // Silence is not worth sending: the headset hears nothing just as well.
        const plane = new Float32Array(value.numberOfFrames);
        value.copyTo(plane, { planeIndex: 0, format: 'f32-planar' });
        let loud = false;
        for (let i = 0; i < plane.length; i += 8) if (Math.abs(plane[i]) > 0.0004) { loud = true; break }
        silent = loud ? 0 : silent + value.numberOfFrames;
        if (!speaker && loud) {
          const config = { codec: 'opus', sampleRate: value.sampleRate, numberOfChannels: Math.min(2, value.numberOfChannels), bitrate: 96000 };
          speaker = new AudioEncoder({ output: chunk => out({ k: 'a', t: Math.round(chunk.timestamp / 1000), d: pack(chunk) }), error: () => { speaker = undefined } });
          speaker.configure(config);
          out({ k: 'audio', sampleRate: config.sampleRate, channels: config.numberOfChannels });
        }
        if (speaker && speaker.state === 'configured' && silent < value.sampleRate / 2 && speaker.encodeQueueSize < 50) speaker.encode(value);
        value.close();
      }
    }
  } catch { out({ k: 'failed' }) }
})()`
}

const BUTTONS = { left: 1, right: 2, middle: 4 } as const

class Page implements GamePage {
  private readonly held = new Set<keyof typeof BUTTONS>()
  private readonly keys = new Set<string>()
  private readonly at = { x: 0, y: 0 }
  private world?: number
  /** The page's own size, which a press is worked out from. */
  private view: [number, number] = [GAME_PICTURE.width, GAME_PICTURE.height]
  private fitting: Promise<void> = Promise.resolve()
  private dialogOpen = false
  private done = false
  private readonly start: string
  private readonly pipe: Pipe
  private readonly session: string
  private readonly target: string
  private readonly context: string
  private readonly origin: string
  private readonly game: GameId
  private readonly codecs: readonly GameCodec[]
  private readonly sink: GameSink

  constructor(pipe: Pipe, session: string, target: string, context: string, origin: string, game: GameId, codecs: readonly GameCodec[], sink: GameSink) {
    this.pipe = pipe; this.session = session; this.target = target; this.context = context
    this.origin = origin; this.game = game; this.codecs = codecs; this.sink = sink
    this.start = origin + GAMES[game].path
    pipe.listen(session, (method, params) => this.heard(method, params))
  }
  send(method: string, params: object = {}) { return this.pipe.send(method, params, this.session) }
  private quietly(method: string, params: object = {}) { if (!this.done) void this.send(method, params).catch(() => { /* the page is going, or busy */ }) }

  async prepare(bearer: string) {
    await Promise.all([this.send('Page.enable'), this.send('Runtime.enable')])
    // Nothing but Kind Robots opens as a page here, whatever a link says.
    await this.send('Fetch.enable', { patterns: [{ resourceType: 'Document', requestStage: 'Request' }] })
    await this.fit()
    await this.send('Emulation.setFocusEmulationEnabled', { enabled: true })
    await this.send('Runtime.addBinding', { name: OUT, executionContextName: WORLD })
    // The one Kind Robots sign-in: the account's own session, in the page's own
    // place for it, only on the Kind Robots site and only in this context.
    await this.send('Page.addScriptToEvaluateOnNewDocument', { worldName: WORLD, runImmediately: false,
      source: `if (location.origin === ${JSON.stringify(this.origin)}) { try { localStorage.setItem('token', ${JSON.stringify(bearer)}); localStorage.setItem('stayLoggedIn', 'true') } catch {} }` })
    await this.home()
  }
  /**
   * The capture is of the window's own view, so it is the window that is made to fit: its frame takes some of the
   * height, and takes a little more once the browser says that the page is being captured.
   */
  private fit() { return this.fitting = this.fitting.catch(() => { /* tried again now */ }).then(() => this.resize()) }
  private async resize() {
    const measure = async () => this.view = (await this.send('Runtime.evaluate', { expression: '[innerWidth, innerHeight]', returnByValue: true })).result.value as [number, number]
    let [wide, high] = await measure()
    for (let tries = 0; tries < 6 && !this.done && (wide !== GAME_PICTURE.width || high !== GAME_PICTURE.height); tries++) {
      const { windowId, bounds } = await this.pipe.send('Browser.getWindowForTarget', { targetId: this.target }), was = wide + ' ' + high
      await this.pipe.send('Browser.setWindowBounds', { windowId, bounds: { width: bounds.width + GAME_PICTURE.width - wide, height: bounds.height + GAME_PICTURE.height - high } })
      // A busy page is slow to notice: asking for the same again before it has would overshoot.
      for (let look = 0; look < 30 && wide + ' ' + high === was; look++) { await new Promise(done => setTimeout(done, 60)); [wide, high] = await measure() }
    }
  }
  private async home() { await this.send('Page.navigate', { url: this.start }) }

  private heard(method: string, params: any) {
    if (this.done) return
    if (method === 'Fetch.requestPaused') {
      const { requestId, request, frameId } = params
      let ours = false
      try { ours = new URL(request.url).origin === this.origin } catch { /* not an address */ }
      // Frames inside the page keep to the same rule: a game has no business with another site.
      if (ours && (frameId !== this.target || this.belongs(request.url))) this.quietly('Fetch.continueRequest', { requestId })
      else if (frameId !== this.target) this.quietly('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' })
      // A link out of the game leads back to its start.
      else this.quietly('Fetch.fulfillRequest', { requestId, responseCode: 302, responseHeaders: [{ name: 'Location', value: this.start }] })
    } else if (method === 'Page.navigatedWithinDocument' || method === 'Page.frameNavigated') {
      const frame = params.frame
      if (frame?.parentId) return
      const url = frame?.url ?? params.url
      if (method === 'Page.frameNavigated') this.world = undefined
      if (!this.belongs(url)) void this.home().catch(() => {})
    } else if (method === 'Page.loadEventFired') void this.capture()
    else if (method === 'Page.javascriptDialogOpening') {
      // Only a plain notice or a yes-or-no can be answered from a headset.
      const choice = params.type === 'confirm'
      if (!choice && params.type !== 'alert') { this.quietly('Page.handleJavaScriptDialog', { accept: params.type === 'beforeunload' }); return }
      this.dialogOpen = true
      this.sink.dialog(String(params.message ?? '').slice(0, 400), choice)
    } else if (method === 'Page.javascriptDialogClosed') { this.dialogOpen = false; this.sink.dialog(null, false) }
    else if (method === 'Runtime.executionContextCreated') { if (params.context.name === WORLD && params.context.auxData?.frameId === this.target) this.world = params.context.id }
    // A page that has been left can still be finishing a sentence.
    else if (method === 'Runtime.bindingCalled' && params.name === OUT && params.executionContextId === this.world) this.captured(params.payload)
    else if (method === 'Inspector.targetCrashed') this.sink.ended()
  }
  private belongs(url: string) {
    try { const { origin, pathname, search } = new URL(url); return url === 'about:blank' || (origin === this.origin && gameOwnsLocation(this.game, pathname.replace(/\/+$/, ''), search)) } catch { return false }
  }

  private async capture() {
    try {
      const contextId = this.world ??= (await this.send('Page.createIsolatedWorld', { frameId: this.target, worldName: WORLD })).executionContextId
      await this.send('Runtime.evaluate', { expression: captureScript(this.codecs), contextId, userGesture: true, awaitPromise: false })
      this.sink.playing()
      for (const wait of [400, 1500, 4000, 9000]) setTimeout(() => { if (!this.done) void this.fit().catch(() => { /* the page is going */ }) }, wait).unref()
    } catch { if (!this.done) this.sink.ended() }
  }
  private captured(payload: string) {
    let message: any
    try { message = JSON.parse(payload) } catch { return }
    if (message.k === 'v') this.sink.frame({ kind: 'video', key: message.key === true, timestamp: Number(message.t) || 0, data: Buffer.from(String(message.d), 'base64') })
    else if (message.k === 'a') this.sink.frame({ kind: 'audio', key: true, timestamp: Number(message.t) || 0, data: Buffer.from(String(message.d), 'base64') })
    else if (message.k === 'video') this.sink.video({ codec: message.codec, width: message.width, height: message.height })
    else if (message.k === 'audio') this.sink.audio({ sampleRate: message.sampleRate, channels: message.channels })
    else if (message.k === 'failed') this.sink.ended()
  }

  keyPicture() { if (this.world !== undefined) this.quietly('Runtime.evaluate', { expression: 'globalThis.holodeckKey?.()', contextId: this.world }) }

  input(command: GameCommand) {
    if (command.type === 'refresh') { this.keyPicture(); return }
    if (command.type === 'home') { void this.home().catch(() => {}); return }
    if (command.type === 'dialog') { if (this.dialogOpen) this.quietly('Page.handleJavaScriptDialog', { accept: command.accept }); return }
    // The page is stopped behind its question.
    if (this.dialogOpen) return
    if (command.type === 'move' || command.type === 'button') {
      const [width, height] = this.view
      this.at.x = Math.min(width - 1, Math.round(command.x * width)); this.at.y = Math.min(height - 1, Math.round(command.y * height))
    }
    const buttons = () => [...this.held].reduce((sum, button) => sum + BUTTONS[button], 0)
    if (command.type === 'move') this.quietly('Input.dispatchMouseEvent', { type: 'mouseMoved', ...this.at, button: [...this.held][0] ?? 'none', buttons: buttons() })
    else if (command.type === 'button') {
      if (command.down) this.held.add(command.button)
      else if (!this.held.delete(command.button)) return
      this.quietly('Input.dispatchMouseEvent', { type: command.down ? 'mousePressed' : 'mouseReleased', ...this.at, button: command.button, buttons: buttons(), clickCount: 1 })
    } else if (command.type === 'wheel') this.quietly('Input.dispatchMouseEvent', { type: 'mouseWheel', ...this.at, deltaX: command.dx * 100, deltaY: command.dy * -100 })
    else if (command.type === 'text') this.quietly('Input.insertText', { text: command.text })
    else {
      const [plain, shifted, windowsVirtualKeyCode] = GAME_KEYS[command.code]!
      if (command.down) this.keys.add(command.code)
      else if (!this.keys.delete(command.code)) return
      const shift = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'), text = shift ? shifted : plain
      this.quietly('Input.dispatchKeyEvent', { type: command.down ? (text.length === 1 ? 'keyDown' : 'rawKeyDown') : 'keyUp', code: command.code, key: text === '\r' ? 'Enter' : text,
        windowsVirtualKeyCode, modifiers: shift ? 8 : 0, ...(command.down && text.length === 1 ? { text } : {}) })
    }
  }

  close() {
    if (this.done) return
    this.done = true
    this.pipe.forget(this.session)
    // Throws away the context's storage, the session in it included.
    void this.pipe.send('Target.disposeBrowserContext', { browserContextId: this.context }).catch(() => { /* the browser has gone already */ })
  }
  gone() { if (!this.done) { this.done = true; this.sink.ended() } }
}

export type GameBrowserOptions = {
  /** Kind Robots, the only site these pages may open. */
  origin: string
  binary: string
  /** Extra command line flags, for tests and unusual hosts. */
  flags?: readonly string[]
  /** How long the browser stays open with nobody playing. */
  idleMs?: number
}

export function gameBrowser({ origin, binary, flags = [], idleMs = 60_000 }: GameBrowserOptions): GameHost {
  const site = new URL(origin).origin
  type Running = { pipe: Pipe; child: ChildProcess; profile: string; pages: Set<Page> }
  let running: Promise<Running> | undefined
  let idle: NodeJS.Timeout | undefined
  let closed = false

  async function launch(): Promise<Running> {
    const profile = await mkdtemp(join(tmpdir(), 'holodeck-games-'))
    const child = spawn(binary, [...FLAGS, ...flags, '--user-data-dir=' + profile, 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'], windowsHide: true })
    const failed = new Promise<never>((_, reject) => { child.once('error', reject); child.once('exit', () => reject(new Error('The game browser closed'))) })
    failed.catch(() => { /* reported where it is awaited */ })
    const pipe = new Pipe(child.stdio[3] as Writable, child.stdio[4] as unknown as Readable), pages = new Set<Page>()
    const clean = () => { void rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => { /* Windows can hold a file a moment longer */ }) }
    child.once('exit', () => { running = undefined; for (const page of pages) page.gone(); pages.clear(); clean() })
    child.once('error', clean)
    try { await Promise.race([pipe.send('Browser.getVersion'), failed, new Promise((_, reject) => setTimeout(() => reject(new Error('The game browser did not start')), 20_000).unref())]) }
    catch (error) { child.kill(); throw error }
    // Windows a page opens for itself are closed again, and nothing is ever downloaded.
    pipe.listen('', (method, params) => {
      if (method === 'Target.targetCreated' && params.targetInfo.type === 'page' && params.targetInfo.openerId) void pipe.send('Target.closeTarget', { targetId: params.targetInfo.targetId }).catch(() => {})
    })
    await pipe.send('Target.setDiscoverTargets', { discover: true })
    return { pipe, child, profile, pages }
  }
  function rest(browser: Running) {
    clearTimeout(idle)
    if (browser.pages.size) return
    idle = setTimeout(() => { if (!browser.pages.size) { running = undefined; stop(browser) } }, idleMs)
    idle.unref()
  }
  function stop(browser: Running) {
    void browser.pipe.send('Browser.close').catch(() => {})
    setTimeout(() => { if (browser.child.exitCode === null) browser.child.kill() }, 3000).unref()
  }

  return {
    async open(game, bearer, codecs, sink) {
      if (closed) throw new Error('The game browser is closed')
      clearTimeout(idle)
      const starting = running ??= launch()
      let browser: Running
      try { browser = await starting } catch (error) { if (running === starting) running = undefined; throw error }
      const { pipe, pages } = browser
      const { browserContextId } = await pipe.send('Target.createBrowserContext', { disposeOnDetach: true })
      try {
        await pipe.send('Browser.setDownloadBehavior', { behavior: 'deny', browserContextId })
        const { targetId } = await pipe.send('Target.createTarget', { url: 'about:blank', browserContextId, width: GAME_PICTURE.width, height: GAME_PICTURE.height })
        const { sessionId } = await pipe.send('Target.attachToTarget', { targetId, flatten: true })
        const page = new Page(pipe, sessionId, targetId, browserContextId, site, game, codecs, sink)
        pages.add(page)
        try { await page.prepare(bearer) } catch (error) { pages.delete(page); page.close(); throw error }
        return { input: command => page.input(command), keyPicture: () => page.keyPicture(), close: () => { page.close(); pages.delete(page); rest(browser) } }
      } catch (error) {
        void pipe.send('Target.disposeBrowserContext', { browserContextId }).catch(() => {})
        rest(browser)
        throw error
      }
    },
    close() {
      closed = true
      clearTimeout(idle)
      void running?.then(stop, () => {})
    },
  }
}
