# Holodeck

A private, greenfield shared XR world for Kind Robots, hosted on Ferngrotto. The same persistent scene is accessible on Meta Quest 2, Meta Quest 3 and ordinary screens. Quest 2 remains the performance floor (72 FPS budget). See [Quest 3 setup](docs/quest-3-setup.md) and [Holodeck Media](docs/holodeck-media.md) for the cinema and photo browser. The [Infinite Gallery](docs/infinite-gallery.md) shows your pictures and videos on up to 200 programmable screens: on a curved wall, through a museum with no end, or floating around you. The [virtual PC desktop](docs/virtual-desktop.md) puts the Ferngrotto desktop on the room's screen for a signed-in admin (off by default), and the [Steam library](docs/steam-library.md) starts the PC's installed Steam games on it from the tablet. The [Serendipity test walkthrough](docs/serendipity-walkthrough.md) steps the owner through the Serendipity features that wait on a live check and saves each answer. Friends come over by a link, without an account: see [inviting friends](docs/invites.md). Players can meet each other, talk with character-backed AI avatars, and eventually direct changes to the world through conversation.

**Status:** desktop/WebXR prototype, private room service, shared interactions and human text chat. Local desktop rendering observed on Ferngrotto on 2026-12-14; shared-room and physical headset readiness remain unverified.

- [Canonical roadmap](https://github.com/silasfelinus/conductor/blob/main/projects/holodeck/roadmap.yaml)
- [Design brief](https://github.com/silasfelinus/conductor/blob/main/projects/holodeck/DESIGN-BRIEF.md)
- [Master roadmap issue](https://github.com/silasfelinus/kind_robots/issues/7258)

## Development

Node.js 24 is the development baseline. Install the client and room-service dependencies separately.

```sh
npm --prefix apps/client ci
npm --prefix apps/room-service ci
npm test
npm --prefix apps/room-service test
npm --prefix apps/client run dev -- --port 5173 --strictPort
```

Read [AGENTS.md](AGENTS.md) and [the architecture boundaries](docs/architecture.md) before implementation. See [Ferngrotto storage](docs/ferngrotto-storage.md) for host setup and network persistence. Kind Robots Admin and API integration remain in the Kind Robots repository. Production hosting and physical headset testing are separate from this bootstrap.
