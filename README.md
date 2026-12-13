# Holodeck

A private, greenfield shared XR world for Kind Robots, hosted on Ferngrotto. The same persistent scene is accessible on Meta Quest 2 and ordinary screens. Players can meet each other, talk with character-backed AI avatars, and eventually direct changes to the world through conversation.

**Status:** repository bootstrap only. No working renderer, room service, AI integration or deployment yet.

- [Canonical roadmap](https://github.com/silasfelinus/conductor/blob/main/projects/holodeck/roadmap.yaml)
- [Design brief](https://github.com/silasfelinus/conductor/blob/main/projects/holodeck/DESIGN-BRIEF.md)
- [Master roadmap issue](https://github.com/silasfelinus/kind_robots/issues/7258)

## Development

Node.js 24 is the proposed development baseline. This initial scaffold has no external dependencies.

```sh
npm test
```

Read [AGENTS.md](AGENTS.md) and [the architecture boundaries](docs/architecture.md) before implementation. The next runtime milestone is the WebXR/flat-client prototype after the Conductor integration audit. Kind Robots Admin and API integration remain in the Kind Robots repository. Production hosting and physical headset testing are separate from this bootstrap.
