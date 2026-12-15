# Cinemai asset factory: inventory pilot

Source: owner-reported E:\\UE\\cinemai\\CinemAI.uproject, UE 5.6; installed editor
5.7. Keep original project and Fab downloads untouched. Do not upload packages,
textures, models or actual GLBs to GitHub.

## One host preflight

From the Holodeck checkout on Ferngrotto, with Node 24 and the local UE 5.7
editor installed, run the following single-line PowerShell command. Adjust only
the editor location if the standard Epic installation is elsewhere.

```powershell
node .\tools\unreal-inventory.mjs 'E:\UE\cinemai\CinemAI.uproject' 'D:\holodeck-work' 'C:\Program Files\Epic Games\UE_5.7\Engine\Binaries\Win64\UnrealEditor-Cmd.exe'
```

Workspace must exist, be disjoint from the original, and have space for an
isolated package-only copy plus 2 GiB reserve. No Config, project plugins,
Source, Python startup scripts, or original settings copied. Every attempt
uses a unique directory. The Unreal Python commandlet reads the on-disk
registry, without loading or saving project assets; no conversion, network
submission, or catalog admission occurs. A failed attempt is retained for
diagnostics, never automatically deleted or reused.

Output: inventory.json (package paths, classes, package dependencies),
candidates.json (priority pack models, animations and worlds with all license
gates unreviewed and executable false), and a concise per-pack table.
Registry dependencies are not a complete export dependency audit; null
means unavailable, not zero dependencies. Project-specific plugins are not
enabled, so missing plugin classes and virtualized payloads need further
inspection. The reports contain metadata only; review before sharing
privately. Actual mesh metrics, animation playback, export, Unreal material
baking, Blender validation and catalog registration remain subsequent steps.

## License evidence

No folder name proves entitlement. Owner screenshots identify N-Hance Studio
Stylized Fantasy Creatures Bundle under Fab Personal, and Fast Stylized
Procedural Sky under both Marketplace and Personal filters. Match actual
acquired edition, license and dependencies before enabling conversion.
NoAI restrictions, UE-only restrictions and browser-delivery rights are
separate. No AI ingestion of NoAI assets. No source-asset redistribution.
No executable import request may be produced by the inventory itself.

Priority: CuteKitten (80 package files owner-reported), CuteUnicorn (116),
AlchemistsHouse (524), StylizedCreaturesBundle (954), LittleDragons (336),
VRS_LowPolyNature (825). Counts are not mesh counts. Visual effects remain
independent Babylon implementations. Existing ArtQueue/relay and Alexandria
delivery remain the authority for future verified asset registration.

## API references

- https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/AssetRegistry?application_version=5.7
- https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/AssetRegistryDependencyOptions?application_version=5.7
- https://dev.epicgames.com/documentation/en-us/unreal-engine/scripting-the-unreal-editor-using-python
