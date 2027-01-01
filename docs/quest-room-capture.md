# Capture room geometry on Quest

1. In Quest Space Setup, scan or update the whole room. This is distinct from the smaller play/safety boundary.
2. In Holodeck AR, open **Settings → Room comfort → Start Room Scan** and allow scene access when offered.
3. **Save Room** accepts located browser planes or meshes, even if you get only meshes. Preview lines are samples; not every triangle is drawn.
4. Exit AR and choose **Download room JSON**. The screen reports saved plane and mesh counts, observed X/Y/Z span in metres, and whether anything was left out. Download before closing or reloading. **Discard** clears the waiting capture.

WebXR can provide only the scene subset it exposes. If the measured extent is much too small, the file is not proof of a complete room. Holodeck's AR capture does not request or export the bounded-floor safety polygon, but Quest may show its own safety or setup prompts. No camera frames, textures, protected anchors, automatic room enrollment, or upload are involved. Keep files private. Manual wall placement and cross-session registration remain separate.

Version 2 retains the local-floor right-handed metric frame, planes and indexed triangles. Extremely dense meshes are sampled to a bounded size and reported as partial; no play-boundary polygon is synthesized. Mesh API reference: https://immersive-web.github.io/real-world-meshing/
