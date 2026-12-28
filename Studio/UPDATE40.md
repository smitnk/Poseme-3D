# Poseme Studio 4.0

## Android and backups

Version 4.0 installs alongside Studio 3.9. Its Android application ID is `com.smitnk.poseme.studio40` and version code is 22. Keep 3.9 installed until you have exported every scene you need using Scene → Export JSON and verified your imports in 4.0. Keep original imported GLBs, private presets and saved actions separately. No private signing material is included here.

## Editor

Scroll the character toolbar sideways to Hair or Lip Sync. Both are also reachable from Face on supported characters. Select a cut, adjust Fit, drag on the color wheel and adjust Lightness. Original hair restores separately modeled hair. Hair is attached to Head and shared by geometry across instances. Color, cut and fit belong to the character, not to each timeline key. GLB export includes the active hairstyle as a mesh. Reimporting an action into another actor retains the destination hairstyle.

Choose an expression, select a speech sound and intensity, then use Add frame. Repeat and open Actions → Create. Rest releases the speech layer. This is manual keyframing. There is no microphone or automatic audio alignment. The original 39 expression channels remain first in the authored GLBs. Fifteen Speech_ targets move the original mouth islands. The tongue uses the original tongue vertices and the dental strips use 68 extra vertices in the same skinned primitive, sampling existing light material coordinates. The jaw effect is a lower-mouth deformation, not a new skeletal joint.

Full targets are in Aria, Iris, Puff, Pip, Pear, Reed, Pebble, Loop, Bento, Mochi, Mallow-Mittens and both female variants. Pico, Biscuit and eight legacy models have limited vertex deformation. Teeth and tongue controls require suitable anatomy. Models with no registered mouth surface do not get the panel. Only actors with the action editor can keyframe. Hair shapes are interpretations of the two reference sheets. Long locks are rigid, so they can intersect the neck or body. Integrated helmets and hair cannot always be removed independently. Some fringe styles may cover the eyes.

Mochi and Mochi Female had a head shell starting at 0.815 against shoulder geometry extending to about 0.86 in GLB units. Both head pivots moved from 0.869 to 0.942. Matching head geometry and bind changes retain the original local expression deltas. The neck stretches into the gap with normalized weights. Manually translated bones from older scenes may need adjustment.

## Rebuilding and checks

Use the 3.9 models as the input directory. Run Blender 4.3.2 in background mode with tools/speech40.py and arguments after -- of ORIGINAL_MODELS WEB. The script uses bpy shape keys on the original vertex stream and writes the GLB data directly to preserve skin, UV and animation indices. Run tools/compact40.py with Python and WEB/models to discard superseded accessors. Run Blender with tools/hair40.py and WEB after --. WEB is app/src/main/assets/web. For a separate local-file preview run tools/offline40.py with esbuild under node_modules/.bin in the working directory.

Tests in tests/results40 used Blender, Node 24 and Chromium 138 with software WebGL. runtime40.py cycles through 47 styles per Cast entry at rotated head transforms, checks attachment and finite matrices, renders samples and reloads a scene. This is not an exhaustive intersection test. styles40.py rendered all 47 styles on Mochi. styles40.mjs exercised 15 Studio actors and animated GLB round trips. check39.mjs checked the 139 presets per Studio actor. movie40.py exported 60 frames of a 2.5 s silent H.264 clip. offline40.py used an offline file URL. No physical Android device or Android emulator was used. Android installation, WebView memory use and device performance remain unverified.
