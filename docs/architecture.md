# Architecture boundaries

Owner-approved starting direction, 2026-12-12 PT. Canonical scope and task status are in Conductor, not this document.

## Planned workspace

| Path | Responsibility |
| --- | --- |
| apps/client/ | Babylon.js flat and WebXR presentation, local rendering, comfort and accessibility |
| apps/room-service/ | Node/TypeScript authoritative scene, presence, membership and persistence |
| packages/scene-protocol/ | Engine-independent versioned manifests, snapshots, ordered commands and validation |
| packages/kr-adapter/ | Narrow authenticated Kind Robots integration contracts |
| tools/ | Offline runtime asset validation and test fixtures (no production assets) |

The client, scene protocol and room service are implemented. See [scene protocol](scene-protocol.md) and [private room service](room-service.md) for the current v1 storage and transport contracts. Asset authorization remains fail-closed until its Kind Robots catalog exists.

## Trust and ownership

Clients receive authorized scene references, snapshot revisions and ordered updates. Server authenticates room membership and validates every mutation; clients never directly write durable world state. Human chat and local character conversations are distinct from explicitly directed world commands. World changes must pass schema, permission and revision checks, and remain reversible. The initial agent-Todo workflow provides asynchronous edits before live world direction.

Kind Robots keeps its existing identity and access policies, locations and characters, local text/chat integration, reusable ArtJob queue, Todo agent workflow, and 3D catalog. Ferngrotto hosts the service; offline asset artifacts live under the configured Kind Robots asset root, not this Git repository. No real endpoints, credentials, host paths or public routes are assumed here.

## Validation sequence

1. Audit actual Kind Robots contracts and Ferngrotto constraints (t-001).
2. Prototype one shared authored scene with desktop and WebXR client (t-003); record measured performance and limitations before locking renderer/transport.
3. Implement persistent room state, social presence and character conversation; build reusable 3D asset generation in Kind Robots.
4. Add Todo-driven revisions, then validated live commands and asynchronous new assets.
5. Verify security, reconnect, performance and comfort; exercise two physical Quest 2 devices plus desktop when available.

See the [canonical design brief](https://github.com/silasfelinus/conductor/blob/main/projects/holodeck/DESIGN-BRIEF.md) for details.

## Eidoverse runtime boundary

See [pinned protocol audit and adapter boundary](eidoverse-boundary.md).
Kind Robots remains the creative and identity authority; Holodeck owns private
media experiences and the application adapter. Eidoverse is a candidate world
runtime, with one mutation authority per room, not a second writer alongside
the native room service. The existing renderer and protocol are the fallback
until integration and headset verification succeed.
