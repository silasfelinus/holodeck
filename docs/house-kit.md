# Kind Robots original modular starter kit (t-043)

Canonical direction: [Kind Robots 3D house style v1](https://github.com/silasfelinus/conductor/blob/main/projects/holodeck/HOUSE-STYLE.md). This CPU-only prototype generates original rounded-profile geometry and PBR colors without reference assets, textures, AI models, Blender imports or external downloads. It is not a catalog or job runner.

Run with a locally installed Python 3 in a new dedicated staging folder (the parent must exist):

```powershell
python tools/house-kit.py D:/holodeck-work/kr-house-kit-v1
```

Or use the installed Blender Python executable if Python is not on PATH. No installation is implied. Do not run against Alexandria or an existing folder. The script creates nine individual module GLBs, assembly.glb, nexus-port.glb, nexus-lounge.glb and receipt.json; it refuses an existing directory. Keep the generated assets off Git and out of the approved catalog until the existing validation/delivery path accepts them.

The 3-meter wall/portal pitch, +Y up, +Z front and floor-centered pivot are shared conventions. The portal's central passage is approximately 1.8 by 2.4 meters; the pod terminal is 1.47 meters high. Shared opaque PBR palette and a restrained mint emissive accent require no textures. Reused wall meshes in assembly demonstrate instancing. Geometry is not collision or reach verification. Visual review and actual headset testing remain open.

Local synthetic generation measured 480/576/672 triangles for wall/portal/terminal and 2,208 instance triangles for the assembly. Independent mesh loading confirmed finite nondegenerate faces and matching instance counts. The receipt binds the generator and output SHA-256, reports separate definition/instance counts, and explicitly labels outputs candidate-only. No third-party license clearance is inferred. The canonical catalog must preserve provenance and separate approvals; see t-014/t-015/t-016.

Test: `python test/test_house_kit.py` (standard library only).

## Nexus Port architectural study

The starter kit now includes a 3 m deck tile (walking surface y=0), rounded junction post, open framed window and original petal-core floor light. These use the same palette and grid as the wall, portal and terminal. The window has no glass; emissive surfaces are materials, not actual dynamic lights. Quarter-turn node rotations keep side walls facing inward without duplicating meshes. The new 9 m x 9 m open-front Nexus Port study places nine floor tiles, rear portal, side panels, corner posts, two lamps and a terminal. The central 1.8 m by 2.4 m approach is geometrically unobstructed. No collision meshes, interactions, spawn or room-service integration are implied.

Measured local synthetic output: 23 nodes, seven mesh definitions, 3,072 definition triangles, 7,680 instance-weighted triangles, 241,192 bytes. Individual new modules: floor 96, corner 288, window 576 and light 384 triangles. Independent trimesh loading verified finite bounds, nondegenerate faces and instance-weighted counts for all nine GLBs. Original wall and terminal bytes remain unchanged. A local software depth-buffer preview exposed coplanar frame joints; the portal lintel depth and window rail widths were adjusted and a regression test added. The portal and small assembly digests therefore change intentionally. The corrected preview has no visible joint speckling at the tested viewpoint. The receipt now records instance counts. Use a new local output directory; production-renderer visual review, full Blender validation, catalog admission and physical Quest 2 testing remain distinct.

## Original organic furnishings

The separate Nexus Lounge variation adds two inward-facing pod seats and two seed planters without changing the nine previously generated GLBs. Original lathed ellipsoid geometry uses 16 segments and eight latitude bands with outward-wound faces, finite unit normals and ground pivots. The seat combines a teal seed shell, coral cushion and ivory petal back; the planter has a seed vessel, tilted mint leaves and a violet/gold bud. No external references or textures. These low-poly geometric studies are not collision-ready furniture or dynamic plants.

Measured on local CPU: pod-seat 1,344 triangles / 101,908 bytes, seed-planter 1,568 triangles / 118,680 bytes; furnished scene 27 nodes, nine mesh definitions, 13,504 instance triangles / 459,292 bytes. All previous nine GLB SHA-256 values unchanged. Five Python tests passed including outward normals, ground contact and aisle clearance; independent trimesh loading confirmed counts, finite vertices and nondegenerate faces for the three new GLBs. No physical XR, production-renderer or Alexandria delivery evidence. Scene target is 150k triangles, individual props remain under 10k.


## Private candidate handoff

For a trusted host with an installed Python interpreter and an existing
ACL-restricted private asset root, run the fixed original generator and reuse
the existing content-addressed portable GLB intake:

~~~powershell
node .\tools\house-kit-handoff.mjs (Get-Command python).Source 'D:\holodeck-work' 'PRIVATE_ROOT'
~~~

Replace PRIVATE_ROOT with the actual private Alexandria root already
preflighted under the relay's service identity. The tool generates a new
local scratch directory, verifies the exact generator receipt and all twelve
GLB hashes and definition counts, then stages candidate bytes using the
existing intake, with original-generator provenance and instance counts.
Repeated delivery reuses identical candidate content. No external references,
catalog approval, physical playtest or Blender validation is implied.
Scratch and original generator receipt are retained. No automatic installation,
production deployment or removal.
