# First light: local client prototype

The Threshold room described here was replaced on 2026-12-19 by the [Kind Robots launch hub](launch-hub.md).

The Threshold room is a deliberately small procedural WebGL scene, not generated
art, a Kind Robots Location, or a connected multiplayer room. The same Babylon
scene is presented by a desktop UniversalCamera or an immersive WebXR session
when the browser reports support. The room renderer runs on the viewing device.
Nothing contacts Ferngrotto or the Kind Robots API.

## Run locally (Node 24)

```sh
npm --prefix apps/client ci
npm --prefix apps/client run dev
```

The dev server binds loopback; this is not a deployment instruction. On a
headset use only an explicitly authorized private HTTPS origin with a trusted
certificate. Do not bypass certificate validation or expose a development
server to the internet. Desktop navigation uses WASD/arrows and pointer drag;
VR uses Babylon's default controller teleport on the floor. Verify this on
physical Quest 2 before claiming headset support. Reset returns the desktop
camera to the entrance. FPS is a local display, not benchmark evidence.

## Engine and transport decision

Proceed with Babylon.js/WebXR and WebGL desktop fallback, with glTF/GLB assets
and an engine-neutral scene manifest. Use reliable ordered WSS messages and
versioned snapshots over a trusted private HTTPS origin. The browser loopback
probe is transport evidence, not membership authentication; t-005 implements
short-lived room-scoped tickets, origin checks, reconnect and server authority.
The prototype uses built-in controller profiles and no downloaded meshes, so
a private network without external CDN access remains usable.

Keep Godot/OpenXR as the native fallback if actual Quest 2 testing fails
comfort, sustained 72 Hz (~13.9 ms per frame), memory or controller criteria.
There is no evidence justifying parallel native implementation today. Reuse
Unreal assets only with documented export rights and conversion to validated
portable GLB; Unreal is not the runtime dependency.

Physical Quest 2 frame timing, controller comfort, two-headset connectivity
and Ferngrotto reachability are explicit t-023/t-024 playtest evidence gaps.
Emulation tests lifecycle and input, not physical performance.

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
# Linux CI: use the same pinned emulator and isolated bundle.
npm pack --ignore-scripts iwer@2.9.2 --pack-destination /tmp
tar -xOf /tmp/iwer-2.9.2.tgz package/build/iwer.min.js > /tmp/iwer-test.js
HOLODECK_IWER_BUNDLE=/tmp/iwer-test.js npm --prefix apps/client run test:browser
```

A second isolated page injects the MIT-licensed
[Meta IWER runtime](https://meta-quest.github.io/immersive-web-emulation-runtime/getting-started.html)
before application code. Its Quest 2 profile tests immersive rendering,
tracked head movement, app exit, re-entry, system exit and desktop reset.
No external browser requests are allowed in that page. The pinned UMD bundle
is test-only; it is not part of the application bundle or installed on the
host. CI must produce a passing receipt before claiming this path verified.
The WSS probe and emulation do not measure physical Quest performance.

## First generated prop: the Mushroom Throne (2026-12-18)

The Threshold now places the newest approved, public mesh from Kind Robots'
3D catalog beside the central tableau (`apps/client/src/catalogProp.ts`).
Today that is the Mushroom Throne (ArtJob 84083, roadmap t-085). The local dev
server proxies only the two read-only catalog routes (`/kr-mesh` and
`/kr-mesh/:id/model` → `kindrobots.org/api/art/meshes…`) with cookies and
authorization stripped, so the GLB loads same-origin. The client checks byte
length and sha256 against the catalog before loading; any failure leaves the
room unchanged. The mesh is shape-only (Hunyuan mv-turbo) and 90k triangles,
so it gets a flat tint and is over the 10k Quest prop budget: headset
decimation and texture painting are tracked separately (t-084/t-085 notes).
Shared rooms hide it with the other local-demo geometry.

When the catalog lists a reviewed headset-budget version (`runtime`, at most
10k triangles, made on Ferngrotto by Conductor's
`ops/home-server/prepare_runtime_mesh.py` and recorded in Kind Robots), the
room loads that from `/kr-mesh/:id/runtime` instead of the original.
