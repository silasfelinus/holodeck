# Capture room outlines on Quest

1. In Quest Space Setup, scan or update the room first. This is not the same as a play boundary.
2. In Holodeck, enter AR. On the tablet go to **Settings → Room comfort → Start Room Scan**.
3. Check the outlines in passthrough. **Save Room** becomes available when at least one plane has a valid pose and polygon.
4. Exit AR and choose **Download room JSON**. Download before closing or reloading the page; **Discard** clears the waiting capture. No upload, camera recording, or automatic room enrollment occurs.

The file describes the outlines the browser supplied in WebXR right-handed, local-floor meters. Optional mesh access is reported as a count only; the file does not contain mesh vertices, raw depth, or imagery. No plane access and no visible planes are different; neither can be saved. Keep the download private: outlines can reveal a room layout. The JSON is an unregistered observation, not a permanent AR anchor or a precision-validated room model. Manual wall tagging, editing, and reloading a registered room are later steps.
