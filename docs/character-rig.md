# Character rig and motion contract (t-010)

Serendipity and Sabrina Casanova are the first named inhabitants, but no
Character ID or rig asset ID is assigned by this code. Kind Robots must
resolve their authorized existing identities and versioned assets first.
The scene store remains responsible for access control. The current client
continues to render explicitly marked placeholders until authorized asset
delivery is implemented.

The engine-neutral schema in packages/scene-protocol/character.ts binds
a versioned rig to an already authorized character scene object and its exact
asset revision. The producer must supply six animation clip names (idle,
listen, think, speak, walk, gesture) and eight distinct morph channels
(sil, aa, ee, ih, oh, ou, mbp, fv). These are semantic slots, not a claim
of phoneme completeness or that a specific rig contains them. Validate
actual clip/morph existence on import before a renderer uses the manifest.
No URLs, executable scripts, arbitrary scene edits or audio payloads.

The motion packet includes the same character and asset identity, a positive
monotonic sequence, state, a duration of 1–60,000 ms and at most 900 strictly
ordered viseme cues. Only speaking may contain cues. The local animator
samples against elapsed audio time, stays silent when audio is not playing,
returns idle at the end and refuses old packets after interruption. The
renderer must reset nonselected morph channels and control actual clip
blending; this module provides semantic selections only. Replace the
animator on authorized scene/asset revision change or session termination.

This is the initial deterministic runtime contract, not a shipped NPC:
room-authoritative motion events and turn-taking, gaze, navigation,
physical collision, real rigs, Serendipity speech-timing integration and
Babylon animation blending remain. No LLM or inference calls in this module.

Test: node --test test/character-motion.test.ts (Node 24 in CI).
