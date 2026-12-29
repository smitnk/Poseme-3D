# Poseme Studio 4.1

Use Android's **Update** option with Studio 4.0 already installed. The application ID stays `com.smitnk.poseme.studio40` and the version code advances from 22 to 23. Preserve the existing installation and its app data. The project and action formats stay the same. The older 3.9 package has a different ID.

## Use the guides

Select a character and choose **Guides** on the scrolling character toolbar. Tap a measurement to enable it. **Hide guides** keeps your choices. **Clear** removes them. Opening Guides during an action keeps playback running. Return with **Playback**. The overlays and silhouette affect the viewport only. They are excluded from saved projects, GLB, PNG and MP4.

- **Line of action** follows the supporting foot or midpoint through the hip, spine and shoulder region to the head. **Silhouette** renders a flat study of the model with the joint dots hidden.
- **Pelvis tilt** and **Shoulder tilt** measure elevation from anatomical right to left. **Counterpose** compares their signs. **Counter-rotation** compares horizontal headings. **Contrapposto** marks the likely support side and the opposing shoulder. Orbit above the character for a clearer view of depth.
- **Center of mass** estimates the weighted average of body segment locations. Raise **Head mass** for a large cartoon head. **Gravity projection** drops a vertical line to the scene floor. **Support polygon** draws a convex hull around estimated heel and forefoot contacts. **Balance** tests the projected point against that hull. Jumping, running or leaning can deliberately move the point outside it. Hands, chairs, held objects and sloped surfaces are outside this foot-contact model. Pico has no mapped feet.
- **Squash & stretch** compares current torso length and group width to calibrated proportions. **Exaggeration** compares wrist reach to an extended arm. Uniform character scale cancels out of both measurements.
- Select a **Track** joint and play an action. **Motion arc** and **Spacing** show its recent path and equal-time samples. Gold dots mark every sixth sample. **Timing** reads the playhead. **Easing** compares successive speeds. The trail restarts at a loop, a backward seek or a new target.
- **Anticipation** measures reversal before the fastest stroke. **Overshoot** measures travel past the current endpoint along that stroke. **Follow-through** measures travel after peak speed while the shoulder center moves less than 22% as far. These are visual cues for an animator. They cannot identify the intended key pose or evaluate the acting. The app does not grade appeal, staging or design or force changes to a pose.

## Edit a pose

Choose **Live rig** from the character toolbar or **Joints**. **Stick only** hides the body. The projected handles follow the real joints, including existing stretches and character proportions. The **Body** menu helps select closely spaced joints. Use **FK** for rotation rings. With **IK**, choose a wrist or ankle to translate its target. Choose **Move body** or **Rotate body** for placement. **Local** follows the selected orientation and **World** follows the scene. Pick **X**, **Y** or **Z** to restrict a gizmo, or **All** to restore it. **Limits** applies the existing swing and twist stops. Unreachable targets are constrained by limb length. **Done** exits live editing.

**Save pose** records body rotations in Studio space. Select another character and choose **Apply saved pose**. The destination keeps its limb lengths and scene transform. The original **Pose skeleton** page can also start from the selected pose. **Gizmos** applies the draft and continues on the character. A standalone skeleton remains available in Cast. Unmapped bones require **Joints → Map bones**.

## Face and speech

Choose an expression and a sound, then add frames. Changing an original expression keeps the active viseme. **Rest** releases speech. The eye and mouth regions use the model's vertex assignments. Transitions begin at the current native facial weights and interrupted transitions start from the last displayed shape. Body-only takes with constant face tracks inherit a selected look. Authored facial keys take precedence. Studio GLB imports retain the original facial key times, easing and native weights.

The 4.0 character assets are unchanged. The 13 characters with full speech targets, 10 with limited original surface movement and 11 legacy characters without native speech retain their existing capabilities. GLB action export remains available for the 15 Studio rigs. No new face image assets are used.

## Recovery

Store the private recovery file separately from the repository. Never commit its contents, a decrypted keystore or a password. Keep an independent private backup. The AES-256-GCM bundle in `tools/studio40-recovery.aesgcm` authenticates the original signing certificate fingerprint. Restore to a new directory outside the checkout using Python 3, cryptography and keytool.

```sh
python3 tools/restore-signing.py /private/Poseme-Studio-recovery-41.txt /private/studio-keys
export STUDIO_KEY=/private/studio-keys/Poseme-Studio-40.p12
export STUDIO_PASSWORD_FILE=/private/studio-keys/Poseme-Studio-40-password.txt
```

Both recovery and APK signing check the certificate fingerprint listed in the README. Keep this same key and increase the version code for future updates.

## Reproduce the checks

Use Node 24, ImageMagick and Python with Playwright. Set CHROMIUM to the Chromium executable path. POSEME_WEB can point to the extracted APK assets/web directory for the viewport, face and video tests.

```sh
node tests/guides41.mjs
ALL=1 node tests/retarget.mjs
node tests/check39.mjs
node tests/styles40.mjs
node tests/limits.test.mjs
python tests/viewport41.py
python tests/overlays41.py
python tests/cast41.py
python tests/rotation_test.py
python tests/controls40.py
python tests/skeleton_browser.py
python tests/runtime40.py
python tests/movie40.py
```

The third column of the cast41 output is mean time in milliseconds to submit 20 repetitions of the guide draw, averaged per draw. This excludes WebGL rendering and display latency.
