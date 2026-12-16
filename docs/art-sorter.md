# Private Art Sorter handoff (t-033)

The first flat/touch fallback opens the actual Kind Robots `/butterfly-gallery`
surface at its canonical HTTPS origin instead of duplicating its archive,
Pinia state, sorting controls or actions. The destination button is hidden
until a current room member passes an authenticated human Admin check.
Launching repeats that check, leaves the shared room and navigates this tab
without passing credentials, archive IDs, file paths, messages or an opener.
The source still requires its own independent authenticated Admin session.

The room service returns only a fixed destination identifier, not a URL or
archive metadata. It rejects non-Admins, foreign origins, unknown rooms,
extra request parameters and revoked sessions. Browser tests use synthetic
identities and do not navigate to production. This is not an embedded VR
sorting room; private controller input and full fixture-based parity remain
outstanding. No change to the source site's framing, CSP or archive APIs.

## Controller-accessible private handoff

An authorized Admin sees a Leave VR / open private Art Sorter action on the
creator tablet's Comfort page. Both flat and controller launch share the same
handler. It reauthorizes, exits immersive VR if active, reauthorizes again,
and disconnects the room before opening the fixed canonical gallery. Failed
exit, revocation, or a changed connection aborts navigation. No archive data
is rendered into a shared scene or sent to another client. This is a headset
entry to the existing flat workflow, not yet native in-room sorting parity.
