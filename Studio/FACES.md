# Poseme Studio 3.9

This APK updates the Studio 3.8 package and uses its signing identity. Keep 3.7 installed if you have projects there. The two applications have separate local storage. Export scenes or actions from 3.7 and import them in 3.9. No signing keys or passwords are included.

## Using the editor

Choose Face, then a preset. Reset restores the source geometry. Use Original for legacy controls when available. Mix adjusts a selection, Save face stores it locally and Add frame captures it in an action. The character's left eye appears on the viewer's right in front view. The thumbnails use the actual scene renderer.

## Mesh binding

All 26 model GLBs are unchanged from 3.7. The original.js module uses the artist's morph deltas and per-region vertex ranges in face-islands.js for the 13 Expression meshes. Each instance writes its own positions and shares the original indices, skin weights, materials and UVs. The source buffers are preserved for reset. Vertex order must be rechecked if a model is re-exported. Pip, Pear, Reed, Loop, Pebble and Bento combine existing shapes for missing expressions such as Shock. Pico and Biscuit use local deformation of their existing features. Another eight Cast models use local vertex displacements around printed or sculpted details. Michelle keeps her sunglasses. The remaining 11 models retain the 3.8 facial controls.

The 139 settings are combinations, not 139 sculpted shape keys per model. Looks vary with available geometry. For example Pico retains his spirals. Accents, stylized pupils, teeth and tongues cannot always be reproduced on a mesh that lacks them. Some differences are subtle. There is no guarantee against clipping at extreme settings. MP4 captures the current view. Animated GLB export for the 15 Studio actors bakes the original facial primitives, with up to 65 distinct samples (24 for Biscuit) and editor metadata. External viewers can interpolate differently.

## Reproduction

Use the Android SDK script tools/build-local.sh with your own signing configuration. The delivered build used python3 tools/package38.py Poseme-Studio-3.7.apk followed by apksigner with the 3.8 signing identity. The script expects the original 3.7 shell. For packaged runtime tests point POSEME_WEB to the extracted assets/web and CHROMIUM to the executable. Node 24 and ImageMagick are needed for check39.mjs and export38.mjs. Playwright scripts original39.py, workshop_ui.py and workshop_video.py exercise WebGL, editor recall and video export. The 3.8 raster tests and Blender generation scripts are historical and do not validate this release.

The tests check 139 distinct vertex buffers on each of 15 actors and verify matching artist morphs by vertex. Distinct buffers do not establish visible uniqueness. Camera checks use Neutral, Happy, Livid and an oblique Wink per actor. No physical Android or emulator test was run.
