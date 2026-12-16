# Kind Robots original modular starter kit (t-043)

Canonical direction: [Kind Robots 3D house style v1](https://github.com/silasfelinus/conductor/blob/main/projects/holodeck/HOUSE-STYLE.md). This CPU-only prototype generates original rounded-profile geometry and PBR colors without reference assets, textures, AI models, Blender imports or external downloads. It is not a catalog or job runner.

Run with a locally installed Python 3 in a new dedicated staging folder (the parent must exist):

```powershell
python tools/house-kit.py D:/holodeck-work/kr-house-kit-v1
```

Or use the installed Blender Python executable if Python is not on PATH. No installation is implied. Do not run against Alexandria or an existing folder. The script creates wall.glb, portal.glb, terminal.glb, assembly.glb and receipt.json; it refuses an existing directory. Keep the generated assets off Git and out of the approved catalog until the existing validation/delivery path accepts them.

The 3-meter wall/portal pitch, +Y up, +Z front and floor-centered pivot are shared conventions. The portal's central passage is approximately 1.8 by 2.4 meters; the pod terminal is 1.47 meters high. Shared opaque PBR palette and a restrained mint emissive accent require no textures. Reused wall meshes in assembly demonstrate instancing. Geometry is not collision or reach verification. Visual review and actual headset testing remain open.

Local synthetic generation measured 480/576/672 triangles for wall/portal/terminal and 2,208 instance triangles for the assembly. Independent mesh loading confirmed finite nondegenerate faces and matching instance counts. The receipt binds the generator and output SHA-256, reports separate definition/instance counts, and explicitly labels outputs candidate-only. No third-party license clearance is inferred. The canonical catalog must preserve provenance and separate approvals; see t-014/t-015/t-016.

Test: `python test/test_house_kit.py` (standard library only).
