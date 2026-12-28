# Studio 3.9

See tests/results39 for packaged editor logs and FACES.md for limits. Earlier results below are historical.

# Studio 3.8

See FACES.md and tests/results38 for test scope and limits. The following sections are historical.

# Studio 3.7

Tests used the assets extracted from the signed APK in desktop Chromium with software WebGL. Set POSEME_WEB to the extracted assets/web directory and CHROMIUM to the executable. Android hardware and Android WebView installation were unavailable.

- workshop_browser.py with FULL=1 loaded all 34 Cast actors. Each of 136 looks per actor produced a nonempty texture, finite transform and matching frame restore while sampling Hello. It rendered the first look and every 24th preset to WebGL and checked reset.
- workshop_matrix.py drew 11,552 distinct pairs of left and right eyes combined with mouths at default settings in Canvas2D. This tests shared artwork. Continuous slider combinations and all camera angles were not exhaustively reviewed.
- workshop_ui.py checked the 136 distinct thumbnail images, a custom mix, saved face recall, scene reload for Aria and Pico, and reset.
- workshop_export.py produced 15 animated GLBs, loaded them with GLTFLoader, checked a single visible face across five sample times and verified editable endpoint data on conversion. Blender 4.3.2 imported the 26 original GLBs, 15 animated examples and 34 modular parts.
- workshop_video.py tested cancellation and successful H.264 export with Starstruck on Mallow-Mittens. The decoded file has 58 frames at 24 fps.
- trio_browser.py checked original expressions, scene and rig behavior for Aria, Iris and Puff. trio.mjs passed 364 poses and 350 actions per character. retarget.mjs and the three Node test suites passed.

# Studio 3.6

## Character assets

Run the commands from the project root with the three original numbered GLBs in originals. Use Python with NumPy and SciPy, Blender 4.3.2, Node 24 and ImageMagick. Keep the originals separate from the bundled output.

```sh
web=app/src/main/assets/web
python3 tools/repair-trio.py originals "$web/models"
python3 tests/trio_assets.py originals
blender -b -t 4 --python-exit-code 1 -P tools/test-trio-blender.py -- "$web/models"
blender -b -t 4 --python-exit-code 1 -P tools/trio-deformation.py -- originals "$web/models"
python3 tools/build-ground-anchors.py
node tests/trio.mjs --render
node tests/trio.mjs
node tests/retarget.mjs
node --test tests/*.test.mjs
```

The GLB repair procedure preserves the authored hierarchy, rest positions, rolls, vertex coordinates, materials, textures and morph streams. It recomputes inverse binds and normalizes rotation keys with consistent signs. Body skinning uses a separate wrist falloff for each rig, reduces thigh influence above the hips and smooths weights across adjacent triangles, joining material seams at shared positions. Each vertex has at most four nonnegative influences. Head, expression and ponytail weights are normalized separately. All non-root bones have direct influence. The largest absolute discrepancy from identity in the corrected world bind and inverse bind products was below 0.00000005.

## Blender comparison

Peak edge length divided by rest length, measured in independent left-side rotations. A lower maximum indicates less localized stretching. Some average edge changes increased slightly as the bend spread over more vertices. This test cannot rule out collisions in arbitrary poses.

| Character | 45 degree wrist, original to final | 76 degree hip, original to final |
|---|---|---|
| Aria | 1.31 to 1.27 | 2.87 to 1.97 |
| Iris | 1.26 to 1.23 | 1.93 to 1.48 |
| Puff | 1.32 to 1.31 | 2.44 to 1.81 |

## Runtime

Set CHROMIUM to a Chromium executable and POSEME_WEB to the extracted APK assets/web folder. Run `python3 tests/trio_browser.py` with Playwright. It exercises Cast selection, marker counts, all seven clips, nine static and moving expressions, original joint controls, IK, FK, grip, Pose Pad, action preview, mirror, stretch, duplication and scene reload. The Node tests cover 364 pose transforms and 350 action definitions per new character plus a moving GLB export and reimport. Software WebGL testing cannot verify Android installation, hardware video export, memory use or device frame rate.

# Studio 3.5 validation

The four files are byte-for-byte copies of the new assets in the existing model paths. The two Mallow skins each have 57 joints and the two Mochi skins each have 58. Parent links, names and local rest transforms matched the previous assets. The maximum absolute difference of world bind multiplied by inverse bind from identity was below 0.000001. All mesh weights were nonnegative and summed to one within floating-point tolerance. The original armatures needed no reconstruction.

- Blender inspection uses `blender -b -t 4 -P tools/inspect-faces.py -- "$PWD/app/src/main/assets/web/models"`.
- Run `node tests/faces35.mjs` with Node 24 and ImageMagick. This tests 364 poses and 350 action definitions per replacement, then writes and reimports a GLB combining a walk with the nine expressions and checks the intermediate eyelid and mouth corrections. Use --render for rebuilding thumbnail atlases.
- Run `node tests/retarget.mjs` for Cast and imported rig checks, Pose Pad, transfer and IK. The character state test covers JSON serialization of all nine expressions plus simulated older saves with the new fields omitted. A face-only clip is validated through morph weights.
- Run `node --test tests/*.test.mjs` for the motion packs and twist guards.
- Run `python3 tests/faces_browser.py` with Playwright and CHROMIUM set to the browser binary. POSEME_WEB can point to assets/web extracted from the APK. The script exercises the Face panel, walking with a selected expression, reset, save and restore, controls and independent duplicate state. Keep Studio's shadow map configuration during testing. Changing renderer.shadowMap.enabled directly after startup can leave a stale shadow in software WebGL. Studio's lighting UI toggles the light's castShadow property instead.
- The browser tests exercise the editor with software WebGL. They do not measure Android GPU memory, MediaCodec export or installation on a phone.

# Studio 3.4 validation

- Blender 4.3.2 imported the originals and corrected assets. Five rigs have 52 joints. Loop has 60. The original joint placements and rolls were retained. Pip uses a separate finger curl plane. The repair script restores missing shoulder influence on Bento, blends neighboring surface weights, normalizes the rotations and puts successive quaternion keys on a consistent hemisphere. Maximum absolute bind product error after correction was below 0.00000006.
- Run `python3 tests/six_assets.py originals` to compare geometry, texture, material, morph and hierarchy data.
- Run `node tests/six.mjs` for all 364 poses and 350 action definitions per model and a Hello animated GLB export and reimport. The numeric checks verify finite transforms and valid frames. They cannot detect all self-intersections.
- Run `node --test tests/*.test.mjs` for pack integrity and repeated rotations in both directions on 12 limb joints per new model. Run `node tests/retarget.mjs` for existing cast and import regression coverage.
- Extract assets/web from the APK. Set POSEME_WEB to that web directory and CHROMIUM to the browser executable. Run `python3 tests/six_browser.py` with Playwright. This uses Chromium WebGL with SwiftShader to check marker counts on creation, clip sampling, hand and foot IK, rotation gizmo attachment, original bone access, grip changes, expression rendering, Pose Pad input, Idle and Hello library interaction, mirroring, stretching, duplication and scene reload.
- The Java bridge test uses a JVM simulation. Android installation, device frame rate and memory, MediaStore and hardware MP4 encoding require a phone or emulator. No physical-device results are implied.

# Studio 3.3 import regression

The original GLB controls were created before retargeting. The registration path then hid detail and unmatched roles on every show or unlock, but cancelling the template editor displayed every marker. Opening that editor also reset the pose. Native controls now follow the original cloned bones independently of the preset map. Initial display, lock changes and the eye toggle use the same visibility logic. The generated rig editor is separate from native joint editing.

- Run `node tests/retarget.mjs` under Node 24. It checks embedded playback and exact original hierarchy, transforms, skin indices, weights, bind matrices, inverse binds and per-instance skeleton references. It also exercises a partially recognized skeleton with repeated and empty names.
- Run `python3 tests/native_browser.py` with Playwright, CHROMIUM and a working fontconfig. It tests the file chooser, immediate visibility, original bone selection, slider rotation, a Wave preset, native playback when present, Edit rig and close, and hiding and showing markers.
- Run `node --test tests/*.test.mjs` for the existing regression suite.
- Runner was supplied as screenshots only. No physical Android device was used.

# Studio 3.2 checks

Run `node tests/retarget.mjs` to exercise transfer of a serialized skeleton wave to the bundled and imported rigs, lock checks, position and orientation preservation, and the existing engine checks. The Node harness calls the pad functions directly for regression testing even though imported actors cannot open them in the UI.

Run `python3 tests/skeleton_browser.py` with the Chromium setup below to test the real UI. This uses a reimported X Bot as the target, checks both import entry points, poses the separate skeleton, cancels, applies and undoes, then reuses the pose on Mochi. The portrait check uses the Cast entry. Android handset behavior was not tested.

# Studio 3.1 verification

Use Node 24. Run `node tests/retarget.mjs` to load the character builders, connect the rigs, test Pose Pad stick events, pose and animation sampling, and check the manual mapping and mesh-only import paths. This harness uses a DOM stub and skips texture decoding. Set ALL=1 to sample every retargeted action. Run `node --test tests/*.test.mjs` for the original pack, limits and dialogue tests.

With Playwright installed and CHROMIUM pointing to a Chromium executable, run `python3 tests/retarget_browser.py`. It serves only the bundled assets through route interception and exercises the real WebGL editor using a mobile-sized viewport, pointer input, pose search and action playback. A minimal DejaVu fontconfig was used for headless Chromium on the build host. No Android hardware run.

# Studio 3.0 checks

Node 24 runs the actual Three.js loader and Studio rig, pose, clip and import/export functions in tests/variants.mjs. Run node tests/variants.mjs from the project root. Add --render to regenerate both thumbnail sheets with ImageMagick and the CPU renderer. This test does not exercise WebGL or Android touch input. The browser crashed at navigation in this build environment. The following notes describe the earlier release.

# Studio 2.9 checks

Package com.smitnk.poseme.studio24, version code 11. The APK uses the same signing certificate as the supplied 2.8 build.

The tests below run with Playwright in Chromium using mobile touch emulation and software rendering. Set CHROMIUM to the browser path and POSEME_WEB to the absolute extracted APK assets/web folder. Set KIMODO_GLB to the original Mallow-Mittens-kimodo-animated.glb. The user file is external to this source archive. Run in a scratch directory.

- Run `python3 tests/kimodo_test.py` to import both actions through the file picker, reload storage, check the walking endpoint and in-place mode, write walk-export.glb, cancel, edit a key and replay a saved action. Set MOVIE to an MP4 output path to exercise the local encoder through a simulated Android Downloads receiver.
- Run `python3 tests/embedded_test.py` for a no-animation file and a deliberately mismatched skeleton. The latter is a temporary copy with one renamed joint. The test exercises both entries in the native clip list, seeking and stopping.
- These tests do not measure phone speed or exercise the Android system picker and MediaStore on physical hardware.

## Studio 2.8 checks

Package com.smitnk.poseme.studio24, version code 10. Run the browser tests with Playwright and Chromium. Set POSEME_WEB to the extracted APK assets/web folder for packaged checks.

- `python3 tests/rotation_test.py` drives long rotation drags, reversal and an abrupt pointer displacement. It previews Lose the catch on Mallow, Biscuit, Mochi and Pico with camera orbit, group rotation and hip or chassis yaw. It checks initial heading, relative motion, camera direction, cancellation and replay.
- `python3 tests/gizmo_touch_test.py` picks the rendered Y ring with mobile touch input and checks second-contact isolation and cancellation cleanup.
- Chromium uses software WebGL. Results do not measure physical Android touch response. The supplied recordings were reviewed as visual references.

## Studio 2.7 checks

Package com.smitnk.poseme.studio24, version code 9. The APK certificate matches the supplied 2.6 build. The APK passes signature, zip alignment and source asset checks. The compiled Android manifest requests no permissions.

- `node tests/limits.test.mjs` loads the bind rotations of 42 limb joints from the four bundled Studio GLBs, then tries 360 additional twists in each direction per joint. It checks the cap, quaternion length and recovery to zero twist.
- `python3 tests/touch_test.py` uses Chromium touch events on Mallow. It tests free dragging, vertical and horizontal locks with off-axis swipes, depth, the wrist twist stop, Untwist, persistence and overriding the limits. A 16 px left and 34 px up gesture moved the marker the requested distance. Both 21 px constrained drags had under 0.01 px perpendicular drift.
- `python3 tests/volume_test.py` measures the illuminated area of a square with two equally weighted bones, viewed head-on. At ±160° the protected square retained 4096 pixels. The original linear blend at +160° left 124 pixels. This is a controlled rendering regression test. Measurements are specific to this test fixture. The stretch fallback matched the reference renderer at 4864 pixels.
- Run `python3 tests/pose_pad_test.py` and `python3 tests/pad_action_test.py` for the controls and saved animation checks described below. Browser tests require Playwright with Chromium. Set POSEME_WEB to the extracted assets/web directory to test a built APK.
- Run `python3 tests/record_pad.py touch-demo`, then `python3 tests/encode_pad.py` from the source root with ffmpeg available to reproduce Touch-Pose-Demo.mp4. This captures mobile-emulated Chromium with scripted touch input, held frames and stepwise rendering. It does not measure phone performance.
- No physical Android installation, OEM gesture behavior or WebView GPU speed was tested.

## Studio 2.6 checks

The APK uses com.smitnk.poseme.studio24, version code 8. The signing certificate matches the supplied 2.5 build. No Android permissions were requested in the compiled manifest.

- Run `python3 tests/pose_pad_test.py` with Playwright and Chromium. The test uses two simultaneous touch contacts on all four featured actors. It checks torso posing, hand IK, rotation, leg targets on the three bipeds, the roller on Pico, finite joint transforms, portrait bounds, gesture history, Back and scene undo and redo.
- Run `python3 tests/pad_action_test.py` to create two Mallow keyframes, load them individually and compare arm rotations, play a preview and save to the action library. Also run `python3 tests/fullscreen_test.py` for landscape and portrait layout, immersive mode requests and state restoration.
- The latter two tests were run on the extracted APK web assets. Set POSEME_WEB to the absolute directory of extracted assets/web and CHROMIUM to a local Chromium executable to repeat them. The browser tests use software WebGL. Physical Android touch latency, installation and Android system UI behavior still need device testing.
- To reproduce the latest Mallow-Mittens UI recording, run `python3 tests/record_pad.py touch-demo` in an empty working directory with the same Playwright setup, then `python3 tests/encode_pad.py` with ffmpeg available. Automated pointer input drives the editor. Frame-stepping the renderer and holding selected frames makes the demo independent of the capture machine's speed. This video is for demonstrating controls and does not measure frame rate.

## Studio 2.5 checks

- The app uses com.smitnk.poseme.studio24 with version code 7. The 2.4 build used version code 6. Compare SHA-256 signing certificate digests using apksigner before distributing an update. Private signing keys are excluded from this source archive.
- The catalogue test exercised the packaged editor on all four featured rigs. It checks pose, gesture and action uniqueness, transforms, source links, saving, playback and selected GLB round trips. The hand sequence test compares both arm chains and grips independently from the torso. Matching poses are stills from each gesture.
- The video test checks zoom, cancellation, a complete download and playhead restoration. The bridge test selects Announce good news through the New in 2.5 filter and records the bytes sent to a simulated Android receiver. Use ffprobe to check H.264 at 24 fps and ffmpeg to decode the output.
- Tests ran in Chromium with software graphics. Neither Android installation nor physical-device WebView performance and MediaStore behavior were measured. Keep the editor open during export. No sound or lip sync is generated.
- Character motion plays in place. Hand shapes and expressions depend on available joints. Props and matching chairs must be positioned separately. Distinct hand sequences can share a base body performance.
