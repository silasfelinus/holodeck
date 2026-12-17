# Isolated source-session bridge (t-072)

This is a transport-independent private controller, not a deployed source adapter.
The allowlist is supplied by trusted code; tests use a reserved fixture origin.
No production registry or routes are registered. No credentials, game saves,
private state or session identifiers are emitted by the UI status method.

The caller supplies current room access and the source adapter independently.
The source adapter must reauthorize every operation and enforce revision,
operation-ID idempotency and legal actions atomically at the source. The
controller's bounded duplicate guard is defense in depth, not an authoritative
game transaction. A lost action response releases focus and requires a read
of the existing source session; never replay it. Disconnect invalidates
in-flight results. Close discards the local session; it does not delete a save.

Focus is local, one input owner at a time. The eventual desktop/XR integration
must call releaseFocus on blur/back/Escape/exit, disconnect on connection loss
and close on room or account changes. No frame embedding or postMessage
transport is implemented. t-045 retains real inventory and source permission
verification, actual source adapters, UI input, fallback and playtest acceptance.
