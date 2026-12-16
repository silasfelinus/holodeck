# Space Couch — first playable spatial voyage (t-050 preparation)

Proposed acceptance and source mapping only. Conductor t-050 waits for
t-045; t-051 additionally requires the native tabletop adapter (t-049).
No runtime room or source bridge is implemented by this draft.

Source audit: Kind Robots 62f1d4009ff611c39cd9b258283b773f83dfd2b3.

## Preserve the source game

- Stable project identity: game-of-captains; actual route
  `/play/game-of-captains`, source page `pages/play/game-of-captains.vue`.
- Classic Solo is owned by `stores/gameOfCaptainsStore.ts`. The run is
  persisted in browser storage, with an explicit account backup flow via
  GET/PUT /api/game-of-captains/voyage-save.
  PUT requires human authentication, validates the backup and guards the
  existing revision (409 on stale or competing saves). It is a save
  endpoint, not a general legal-action API. Never use it as a remote
  game-command proxy or overwrite local progress automatically.
- Local Grand Tour/Expedition is owned by
  `stores/spaceCouchExpeditionStore.ts`. It uses
  `utils/multiplayer/match`, expedition rules and local expedition
  serialization. Its `view` is player-scoped, `handoff` hides the local
  hotseat view until reveal, `play` uses the current match revision and
  command, and source code owns CPU advancement and achievements.
  Do not broadcast its record, browser save, or secret clues.
- The launcher also advertises online Grand Tour. Inspect that source
  transport and permission model before native online adaptation;
  local pass-and-play is not evidence of network multiplayer.

## Proposed room layout

A recognizable long upholstered red couch under an invisible life-support
bubble, with a fixed starfield, captain's console facing the seated player,
crew seats and small pocket-room doors behind the couch. No forced camera
movement; stars and environmental effects move instead. Primary controls
within seated reach, readable fallback at desktop and touch sizes.
Reuse authorized source ship/crew art and the approved Holodeck asset
pipeline; no new asset queue or third-party asset assumption.

| Stage | Source authority | Spatial behavior |
| --- | --- | --- |
| Launch/continue | Actual source launcher and saved mode | Private console opens original session, never resets it. |
| Classic setup | Source store captain/background/crew selection | Existing controls first; seat labels only after confirmed public selection. |
| Voyage | Source route, eligible officer and encounter decisions | Console input to supported source; animate receipt only, not new outcomes. |
| Outfit | Source costs, inventory and legal choices | Depict confirmed modules; no speculative balance or duplicate debit. |
| Save/resume | Existing local and account flows | Preserve source save semantics and revision conflict; no parallel saves. |
| Expedition | Existing player view and match commands | Separate mode, hotseat conceal/reveal, confirmed public effects only. |

## Evidence required

- Start/resume a seeded Classic voyage with a synthetic profile. Select
  captain and crew, take a legal destination/encounter action, outfit,
  save and reopen; compare source state and visible outcome.
- Test local Grand Tour separately: CPU turn, hotseat handoff, hidden
  clue isolation, legal action, save and resume. Online mode remains
  explicitly unsupported until its real transport is verified.
- Fail/retry/reconnect after a confirmed action; no duplicate reward,
  new RNG roll or stale save overwrite. Wrong viewer cannot inspect private
  clue, captain log or save.
- Verify first playable source controls in desktop, touch and XR simulation,
  including focus release, unavailable surface and private flat fallback.
  A static couch, link or video is not a completed immersive game.
- Record actual test run/commit; physical Quest evidence separate.

This is a design handoff, not a claim of parity. After t-045 is complete,
implement the smallest real source-controlled loop before embellishing
native props (t-051). Arcade and Tarot can proceed independently after the
shared bridge is ready.
