# Kind Arcade cabinet hall — t-047 preparation

Waiting on t-045. This is an integration proposal, not a working cabinet
or permission to bypass the source-session bridge. Holodeck base 4743b3e9b7fa2aebb32b945228270c132a3e5a8b.

## Reuse the real arcade

Kind Robots `pages/play/arcade/index.vue` renders the hall without a game
query, and a cabinet when a known game is selected via `route.query.game`.
It uses ARCADE_GAMES and findArcadeGame from utils/arcade/games, and the
existing ArcadeCabinet component. The cabinet uses the existing fixed
loop, game-specific rules, page input lock and lifecycle teardown.

Treat the live source registry as the source of playable cabinet IDs,
labels, art and availability. Never freeze a second cabinet catalog in
Holodeck or trust arbitrary query parameters supplied by a room. Use the
approved registry and encode the validated game slug in the existing
/play/arcade?game=... route; do not invent separate game engines.

Existing source endpoints cover scores, leaderboards, reviews and
saves by game. Keep source scores, save and reward semantics; private
save data never goes in room manifests. A room event is not a score
submission. The source handles whether a score or review is allowed.

## Spatial design and first slice

Build a welcoming hall of recognizable arcade cabinets with actual
source art, readable marquee, seated/standing play positions and room
exit always available. A player selects an actual available game, sees
its title/instructions, and acquires one private source session. Render
supported cabinet controls via the shared bridge; otherwise launch the
real source page in a private fallback. A link alone is not a finished
immersive cabinet. No invented licensed assets or generated meshes in git.

Source instructions advertise arrows/WASD, Enter to start, P to pause,
Space/Z for A and X/Shift for B, and gamepad support. These are source
input semantics, not permission to send synthetic global browser keys.
Adapt the supported input/focus contract with controller-friendly labels,
release focus on room exit and avoid swallowing headset navigation.

## Acceptance

- Catalog reflects additions/removals in actual source registry, unknown
  slug denied, no retired project resurrection.
- Exercise one real cabinet from launch to gameplay and confirmed score;
  compare source behavior, not a screenshot of a fake cabinet.
- Pause/resume, focus release and restart work with keyboard, pointer,
  gamepad and XR simulation. Switching cabinet disposes the prior loop.
- Preserve source save/reward rules; reconnect does not duplicate score
  or reward. A guest cannot see another player's private saved game.
- No public posting/sharing automatically triggered by room interaction.
- Record actual fixture tests and physical headset evidence separately.

Implement after t-045 is complete and t-047 is claimed.
