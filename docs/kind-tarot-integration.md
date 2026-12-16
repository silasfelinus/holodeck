# Private Kind Tarot room — t-048 preparation

Waiting on t-045. This proposal preserves source-owned reading and account
state. It does not implement a room, authorize shared reading data, or
assert native card interaction parity. Holodeck base 4743b3e9b7fa2aebb32b945228270c132a3e5a8b.

## Source mapping

Kind Robots `pages/play/tarot.vue` provides welcome, readings, horoscope,
chart, deck, collection, achievements, settings and quests views. It uses
`stores/tarotReaderStore.ts` and existing oracle/astrology utilities;
buildReading/composeReading, dailyTarotSeed and deck preferences stay in
that store. Do not reimplement draws, readings, interpretation or natal
chart calculation in the runtime.

Source uses localStorage and optional account sync through
/api/tarot/account-save. The PUT handler requires human API auth and an
expectedRevision, so it is a save operation, not a command endpoint.
Never use it to force a second draw or overwrite source preferences.

The store loads deck records from /api/tarot/reader and interface art
from /api/tarot/interface-art. Deck availability and art derive from
these authorized source responses. Preserve the user's actual deck,
reversal setting, reading state, quests and collectible/achievement
semantics. Do not hardcode a deck list as an authorization boundary.

## Proposed experience

A private reading nook with comfortable seated viewpoint, a readable
spread table, and a discreet source-controlled console; use approved
Kind Tarot scene and deck art through existing asset references. A
separate observatory view may use the original source interface.
First playable slice starts the real source reading and retains its
draw/state, supported controls and private flat fallback. Only advance
native reveal/flip/table input when source actions are confirmed.

Treat birth date/time/place, profile, reading notes, selected reader,
card identities and seeds as private. Do not put them in shared room
scene state, presence, chat, replay, logs, or another user's view.
Even two FAMILY members in the same Holodeck room must not receive one
another's reading or chart. No casting the private source session onto
a shared screen. Private room membership alone is insufficient to grant
access to another account's source data.

## Acceptance

- Launch actual Kind Tarot page from authorized user gesture. Verify
  private session and source sign-in; no URL credentials.
- Exercise actual daily reading and one manual draw with synthetic
  accounts; verify same seed/result across source views and reconnect,
  reversal preference and selected deck preserved.
- On two simultaneous users, prove that readings, birth profile,
  account saves and collectible state do not cross viewer boundaries.
- Deny stale revisions and unauthorized access. Reconnect does not
  reroll, duplicate reward or overwrite a different device's save.
- Controller focus acquire/release, comfortable readable card
  inspection, accessible desktop/touch fallback and simulated XR;
  physical headset validation is separate.
- No implicit horoscope/reading sharing or production profile writes
  in tests; use synthetic profiles only.

Implement after t-045 is complete and t-048 is claimed.
