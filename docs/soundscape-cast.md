# Soundscape cast: roles and evidence

`packages/resonance/castPlan.ts` is a **semantic casting plan**, not an asset manifest
and not yet wired into the renderer. It covers four staffed worlds. A role can exist as
a plan before any mesh for it is approved, placed, or visible.

| Room | Already in the source | What the plan adds |
| --- | --- | --- |
| Abyssal Symphony | Resident DJ booth and costume hooks | Four original guest ensemble roles, planned only |
| Faerie Frequency | Resident stump booth and fairy-ring dance | Four original guest ensemble roles, planned only |
| Neon Neko Underground | Resident club booth and floor dance | Four original guest ensemble roles, planned only |
| Nuclear Sunset | Resident beach desk and four procedural Kaiju | Keeps each monster's native role; does not replace rigs |
| Dream Theatre | Procedural Toy Orchestra and stage props | No resident or visiting cast marked complete; needs a distinct placement pass |
| Constellation Garden | Reactive Studio world | No cast marked complete; needs a distinct placement pass |

The existing resident DJ code determines presence, costumes, action, and the account
maturity gate. A source-backed resident is not proof of a particular imported model.
The current Sunset actors are procedural. Any independently reviewed replacement rig
must retain that actor's role and procedural fallback. An exported model, rig file or
reference image alone does not count as an approved or available room asset.

A private room can opt into one rotating ensemble slot per staffed world, with its
own scene role. Use only current room-scoped permission and approved private assets.
Never send private cast metadata with the ordinary world plan, and do not place an
unauthorized stand-in or silhouette: the slot just stays empty. Neither generic
sign-in nor possession of a file authorizes room sharing.

Future renderer integration owns anchors, collision and reachability, model and
animation budgets, and live revocation. Check actual render cost and source
entitlement before activating a slot; stop animation and release meshes, textures,
and grants on room exit or ACL change. Verify each rendered cast on both desktop
and supported headsets before claiming hardware or deployment results.
