# Holodeck agent contract

Conductor is the coordination authority. Before task work, read [Conductor AGENTS.md](https://github.com/silasfelinus/conductor/blob/main/AGENTS.md), the Holodeck CONTROL block, lifecycle/priority, and exact live [roadmap](https://github.com/silasfelinus/conductor/blob/main/projects/holodeck/roadmap.yaml) task. Follow its claim, review, CI, merge and completion protocol. The sole roadmap issue is [kind_robots#7258](https://github.com/silasfelinus/kind_robots/issues/7258); never close it from one engineering PR.

## Boundaries

- Holodeck owns the browser/XR runtime, Ferngrotto room service, versioned scene protocol and runtime tooling. Kind Robots owns identity, authorization, catalog, Admin, chat, ArtJob/TextJob/Todo APIs and reusable 3D asset management. No duplicate identity, queue, catalog or roadmap.
- Owner-approved architecture: TypeScript/Babylon.js/WebXR, Blender and glTF/GLB, with Godot/OpenXR as a measured fallback. Headsets render locally; server is authoritative for persistent scene state.
- Do not implement a waiting task or assume unverified integration contracts. No arbitrary LLM execution. Allowlisted, schema-validated, authorized scene commands; immutable revisions, rollback and auditable attribution.
- Default private, LAN-first, secure transport; no new public exposure, paid fallback, deployment, secrets, DNS, destructive operations or account changes without explicit authorization. No raw voice retention by default.
- Never commit generated mesh/texture/audio/model assets, live snapshots, credentials or local runtime data. Keep assets in configured local Kind Robots storage, referenced by authorized stable IDs.
- CI stays lean: automatic checks are unit tests (`npm test`, room-service, house kit) and the PR client typecheck/build. Run **Holodeck Browser Regression** manually on the exact branch for broad desktop/Quest verification. It does not run on PR pushes or merges. Add no workflow, job or text-asserting check without Silas's approval; see [Conductor CI policy](https://github.com/silasfelinus/conductor/blob/main/docs/agents/ci-policy.md).
- PRs target main. Verify all latest-head checks and scope before merging; no force pushes. Simulated XR is not physical headset testing. Report exact evidence and limitations.
