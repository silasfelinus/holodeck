# First light: local client prototype (partial t-003)

The Threshold room is a deliberately small procedural WebGL scene, not generated
art, a Kind Robots Location, or a connected multiplayer room. The same Babylon
scene is presented by a desktop UniversalCamera or an immersive WebXR session
when the browser reports support. The room renderer runs on the viewing device.
Nothing contacts Ferngrotto or the Kind Robots API.

## Run locally (Node 24)

```sh
npm --prefix apps/client install
npm --prefix apps/client run dev
```

The dev server binds loopback; this is not a deployment instruction. On a
headset use only an explicitly authorized private HTTPS origin with a trusted
certificate. Do not bypass certificate validation or expose a development
server to the internet. Desktop navigation uses WASD/arrows and pointer drag;
VR uses Babylon's default controller teleport on the floor. Verify this on
physical Quest 2 before claiming headset support. Reset returns the desktop
camera to the entrance. FPS is a local display, not benchmark evidence.

## Decision gates remaining

- Add a repeatable rendered desktop/WebXR-emulated smoke test, and capture
  frame timing and behavior under Quest 2; target 72 Hz comfortably on device.
- Verify trusted HTTPS/WSS round trip, reconnect, origin and room authentication
  strategy. No network transport or credentials are introduced here.
- Decide whether Godot/OpenXR is needed only after actual browser measurements;
  use portable GLB assets and keep the scene protocol engine-neutral.
- Commit a resolved dependency lockfile from a real install and validate
  runtime dependency security before calling the prototype complete.
- Verify physical comfort, controller input, GPU coexistence and network
  reachability before playtest. No physical measurement is implied by CI.

References: [Babylon WebXR helper](https://doc.babylonjs.com/features/featuresDeepDive/webXR/introToWebXR),
[core package](https://www.npmjs.com/package/@babylonjs/core),
[Vite releases](https://vite.dev/releases).

## Automated proof path

The browser-smoke runner uses Chromium software WebGL on loopback HTTPS. It
creates a one-day throwaway certificate and isolated Chromium trust database,
checks rendered frames, movement/reset and the unavailable-XR fallback, and
exercises a bounded WSS echo probe twice plus foreign-origin rejection. It does
not expose a public listener, reuse a production certificate, bypass TLS trust,
or implement a room membership protocol. Run on Linux CI with OpenSSL,
`libnss3-tools`, and Playwright Chromium installed:

```sh
npm --prefix apps/client install
npm --prefix apps/client run build
npm --prefix apps/client run test:browser
```

The probe measures connectivity only, not XR simulation or Quest performance.
Browser-first remains the implementation direction; native fallback stays
conditional on actual device evidence. The production server will require
short-lived room membership tickets and authenticated ordered state messages.
