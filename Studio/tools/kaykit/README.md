# KayKit motion source and rebuild

The app bundles **110 different animation tracks** by **Kay Lousberg**
([KayKit Character Animations, Free 1.1](https://kaylousberg.itch.io/kaykit-character-animations)).
The artist lists the animations as [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/).
The release includes its license at `KayKit_Character_Animations_1.1/License.txt`.
No paid Blender files, meshes, or texture assets from this release are needed.

Each action also has a named **still** that uses one sampled frame of that same clip.
These are not 110 additional animated takes or separately commissioned poses.
[clips.csv](clips.csv) maps each visible name to the original glTF animation,
source GLB, zero-based pose index, and original timestamp. The GLBs are under
`KayKit_Character_Animations_1.1/Animations/gltf/Rig_Medium/`.
The pack includes stage combat, generic hits and falls, emotes, locomotion,
floor exercises, and tool motions. Props are mimed, not included; generic hits
do not signify pain in any specific body part.

## Rebuild the generated module

The generated file is already included for offline Android use. These optional
steps are for developers only. Start in this directory using Python 3.12 in an
isolated environment. Get the **Free 1.1** ZIP from the artist's page or this
[public archive mirror](https://media.githubusercontent.com/media/MightyBubble/Ludots-Assets/main/animations/KayKit-Character-Animations-Free-1.1.zip).
The [archive manifest](https://raw.githubusercontent.com/MightyBubble/Ludots-Assets/main/manifest.animations.json)
and the converter both pin the input ZIP by SHA-256:
`65882f31f905ad2e953819648a59287cdeab8f623908d5ef701971d3758be20f`.

```sh
python -m pip install -r requirements.txt
python convert.py /path/to/KayKit-Character-Animations-Free-1.1.zip
```

The converter reads only the medium-rig GLBs, in archive order. It uses
[selection.txt](selection.txt) to select zero-based track IDs and display names.
It rewrites [clips.csv](clips.csv) and
[motion-pack.js](../../app/src/main/assets/web/motion-pack.js).
An optional `--out` path redirects just the JavaScript.
The output contains 4,664 samples. The converter checks for duplicate
track IDs, names, poses, and sequences, rejects motionless actions, and
verifies finite, approximately unit quaternions.

## Retargeting notes

Samples cover each original duration including both endpoints, at 30 Hz
for short tracks and at most 60 samples per clip. Rotations use spherical
interpolation, then world-space bind correction, alignment to a straight
T-pose, and parent-relative quaternion deltas in character space. The
coordinate frame is +Y up, +Z forward, +X the character's left. Quaternion
order is XYZW. Wrist and hand rotations fold into one hand channel.
Proportions, bone lengths, and skinning come from the destination, not KayKit.

The actions run in place. Horizontal root motion and glTF scale channels
are not copied. Airborne actions retain scaled minimum foot/toe clearance;
the app handles ground placement per character. Loop flags compare the
first and last joint rotation and height, not velocity. Individual rig
proportions and missing body parts can affect hand contact and foot planting.
A pose is selected for motion emphasis and separation from earlier poses,
with manual timestamp picks for key gestures. No new animation curves or
mirrored duplicates are used to increase the count.
