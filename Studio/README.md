# Poseme Studio 4.1

Offline Android posing and animation. See [Guides, live rig and facial animation](UPDATE41.md) for this release and [hair and speech](UPDATE40.md) for the previous release.

## Android release

The Studio project lives in this directory. Run all build commands from here. Keep the package ID `com.smitnk.poseme.studio40` for all updates and increase the version code above 23. The Studio 3.8 and 3.9 package uses a different identity.

The signed 4.1 APK has SHA-256 `465da5930b84ba1b934da090aa812785eb65197903fcf3a152307ea638b033b4`.

The expected SHA-256 signing certificate fingerprint is `d639352f83120250b0208d480764307381c2caaee6dc070d148b9854268a9811`. The encrypted recovery bundle in tools/ holds the original PKCS12 and password. The decryption key is held privately outside Git. See [recovery](UPDATE41.md#recovery). Recover the existing keystore before building an update. Never generate a replacement to publish under the same application ID.

For a full source build use JDK 17 and the Android SDK as described by `tools/build-local.sh`. Set `STUDIO_KEY` to the path of the recovered keystore. Optionally set `STUDIO_PASSWORD_FILE` to a private local password file. Without it apksigner prompts for the password.

```sh
bash tools/build-local.sh
```

Alternatively run `./gradlew assembleStudio` and then `tools/sign40.sh input-unsigned.apk output.apk` with apksigner on PATH. The signing script checks the certificate before releasing the output. Studio builds do not use a debug certificate.

The supplied build uses the unchanged native shell from Studio 4.0. To reproduce its packaging with that APK and Python 3, run the following commands.

```sh
python3 tools/package41.py Poseme-Studio-4.0.apk
bash tools/sign40.sh Poseme-4.1-unsigned.apk Poseme-Studio-4.1.apk
```

## Historical notes

# Poseme Studio 3.9

See [original facial geometry](FACES.md) for the final build, installation and test notes.

# Poseme Studio 3.8

Open [Face editor](FACES.md) for current features, compatibility, package identity, and regeneration. The sections below document earlier releases.

# Poseme Studio 3.7

See [Face editor and asset guide](FACES.md) for the new controls and export behavior. Earlier version notes follow.

# Poseme Studio 3.6

Open Cast and choose Aria, Iris or Puff. Each has a complete set of joint markers. Use the eye button to hide them. Choose Joints → Original bones for small or overlapping joints. On Aria, Pony01 through Pony04 control the ponytail from its base to its tip. Body presets leave a manually posed ponytail in place. Reset returns it to rest.

The Face panel starts with the nine supplied expressions. Select one to keep it while using body actions, or turn off Keep face in actions to follow the action's expression cues. Add frame captures the body and face together. All three models include seven embedded animations in Actions.

The project includes all assets for offline use. Build with JDK 17 and the Android SDK using tools/build-local.sh. Set STUDIO_KEY to your own key for signed builds. The distributed APK shares its signing identity with the supplied version 3.5. The source archive excludes private keys.

# Poseme Studio 3.5

Mallow-Mittens, Mochi and their female variants use the four updated GLBs in their original Cast slots. Choose Face to find Neutral, Happy, Surprised, Angry, Sad, Wink, Laugh, Thinking and Shock first. The names and asset paths used in scene files remain stable.

Picking a face enables **Keep face in actions** for that character. Disable it to follow facial cues in library actions. Use **Add frame** to record the current face together with the pose. The nine supplied expressions and their corrective shapes are local morphs, so GLB exports can play them offline. Reset returns the character to Neutral and restores automatic facial cues. Older named expressions are mapped to available controls. Old bone-driven face edits can look different on the new geometry.

Use the Android SDK setup in tools/build-local.sh to build with JDK 17. The signing key is excluded. See QA.md for tests.

# Poseme Studio 3.4

Open Cast and choose Pip, Pear, Reed, Pebble, Loop or Bento. The eye button hides the full set of joint markers. Pose Pad controls the selected body part. Edit rig opens the existing bone controls, keeping the skin intact. The Face panel uses the supplied shapes. The seven embedded clips appear separately from the Studio action presets.

The new characters share the Studio bone names after the usual GLTFLoader name cleanup. The six.js profiles account for arm clearance, finger curl planes, stance and leg length. Loop keeps its extra bend bones. The GLBs share cached source geometry across instances and retain two materials per character. Pose and action thumbnails are generated at build time.

To repeat the asset work, put the six original numbered files into a separate originals directory. Run these commands from the source root with Blender, Python with NumPy and SciPy, Node 24 and ImageMagick installed. Keep a copy of the original files outside the output directory.

```sh
blender -b -t 4 -P tools/inspect-six-blender.py -- "$PWD/originals"
python3 tools/repair-six.py originals app/src/main/assets/web/models
python3 tests/six_assets.py originals
python3 tools/build-ground-anchors.py
node tests/six.mjs --render
bash tools/build-local.sh
```

See QA.md for verification and limitations. Previous release notes follow.

# Poseme Studio 3.3

Install over the supplied Studio 3.2 build. In Cast choose Import model and select the character option. An existing GLB armature keeps its original skin and opens with all its joint markers. The eye button hides or shows the markers. Choose Joints → Original bones to reach small or overlapping controls by their source names. Unnamed and repeated bones have distinct picker labels. On a skinned import, Edit rig now opens native joint controls. Closing them leaves the pose alone. Map bones is for assigning optional preset roles. Template generation remains available for auto-rigged meshes.

The following sections document earlier releases.

# Poseme Studio 3.2

Install over the supplied Studio 3.1 APK. The direct Pose Pad and Touch shortcuts are disabled for imported characters. Built-in characters retain their original controls.

## Pose a stick figure

- Select an unlocked character and choose **Pose skeleton** from the toolbar or Joints. This opens a separate 17-joint figure. Red indicates its left side and blue its right. Select a handle, then drag it or use the sticks. Use Idle for a fresh starting pose.
- Tap **Apply** to transfer the pose to the selected character and remember it on the device. Use the cross or Android Back to cancel. Use Undo to reverse a transfer.
- To pose before choosing a target, use **Cast → Pose skeleton → Save**. Select a character and tap **Apply saved pose**. Each save or apply from the skeleton editor replaces the single stored pose. The editor starts with that pose the next time.
- This is a body pose. It leaves scene position, group orientation, scale and facial expression alone. Pelvis rotations and lift are part of the pose. Body proportions and available joints affect the result. Check **Joints → Map bones** for incomplete imports. Pico approximates leg motion through its roller. Props and unrigged meshes need a humanoid rig before transfer.
- The temporary figure stays out of scene saves and exports. To animate several poses, apply each one to a character and use **Actions → Create** to add keys.

## Earlier Studio 3.1 features

Select a character in Cast, then choose Poses or Actions. The 19 additional bundled models and mapped imports use the shared humanoid library with 364 poses and 348 actions. The thumbnail reference is Mallow. The pose is applied to your selected actor. Blink and wink clips require compatible eyes.

## Bringing in characters

Choose **Cast → Import model → Character**. Static humanoid meshes use the existing automatic skinning tool. For best results use an upright T- or A-pose. For animated GLBs you can also choose **Import animated GLB**. The original clips remain accessible on imported models under **Actions → Presets** alongside Studio actions.

Studio recognizes common Mixamo, Blender, Poseme and numbered limb names. For other skeletons, open **Joints → Map bones**. Select the pelvis as Root when there is only one pelvis joint. Assign upper arm, forearm and hand on each side for wrist reach, and thigh, shin and foot for ankle reach. Use the character's own left and right. Apply resets the actor pose. The mapping is saved on the device for that model. Reopen other copies of that model to use the change. If a mesh lacks a usable skeleton, fit one using the existing skeleton editor.

The original six keep their dedicated controls. Other rigs use their available joints and approximate ground contact. A missing finger, face rig or leg cannot perform a motion on that part. Unusual scales, bone orientations, split joints, constraints and nonhumanoid anatomy can require manual adjustments. Save action keys for the same model, export JSON or render MP4. Animated GLB action export remains specific to the original six rigs.

## Studio 3.0 cast

Open **Cast → Add character** and select **Mallow-Mittens Female** or **Mochi Female**. Both are bundled offline alongside Mallow-Mittens, Pico, Mochi and Biscuit. Each has separate previews, ground samples and a distinct saved character ID. To change an existing actor, choose **Replace selected**.

An offline Android posing studio built on Poseme 3D. The app bundles Three.js and all character assets. The Android shell uses a local WebView origin and has no internet permission. Use an up-to-date Android System WebView with WebGL 2 support. All cast assets and presets are bundled; initial setup does not download models.

## Import animated GLB in Studio 3.0

Install the supplied APK over the supplied Studio 2.4 through 3.0 builds. Choose **Import animated GLB** in **Cast** or **Actions**. Select a self-contained .glb file with embedded animation. The importer works locally and accepts files up to 128 MiB. The app checks the armature before deciding which controls to offer.

### Matching Studio rig

For a compatible Mallow-Mittens, Mochi, Biscuit or Pico animation, the editor selects the matching unlocked actor or adds one. It saves all clips in **Actions → Saved** as separate editable actions. Importing again creates new copies. **Play** opens the scrubber, speed, orientation, save and export controls. **Edit** copies the animation into the keyframe editor. Tap a key number, pose the character, then tap **Replace** and **Save action**. Existing clips remain available.

- Use **Original facing** for the authored heading. **Keep facing** aligns the performance with the current actor.
- For clips with hip, root or chassis travel, **In place** holds horizontal travel at its starting point while retaining vertical movement. Enable it to keep a walker in the shot. The playback panel's save and export buttons use the current setting. Turn it off to retain forward travel.
- The editable format samples at approximately 30 Hz, up to 601 evenly spaced samples per clip. At 30 fps the Kimodo example yields 120 samples for each of two actions. Nonlinear or irregularly timed source tracks may differ between samples. MP4 renders at 24 fps.
- Conversion requires the joint names, hierarchy and local rest transforms to match the bundled rig. The result uses that Studio character's appearance. Editable imports support joint rotations, translations and compatible stretch. Use **Cast → Import model → Character** for original artwork or native playback without conversion.

### Embedded playback on other models

Other rigs and clips with unsupported channels such as morph animation stay on the imported model. The same applies when an import exceeds the editable budget of 32 clips, 2,400 total samples, or 0.1–120 seconds per clip. Find the model under **Cast → My models**, select it and open **Actions**. Each embedded clip supports playback, speed, seeking and MP4 export. **Back to clips** restores the previous pose. These clips do not support Studio key editing or automatic retargeting. Local persistence requires available device storage. Keep the original GLB as a backup.

## Rotation and action facing in 2.8

Install the supplied APK over the supplied Studio 2.4 through 2.7 builds to retain app data.

- Drag a rotation ring with one finger. Each movement continues from the last accepted angle. When a joint reaches its stop, drag back to release it. Large pointer jumps are capped at 0.14 radians per event. The gizmo ignores secondary contacts during a drag and ends the gesture on cancellation.
- **Keep facing** starts an action at the current heading of the hips or chassis, with root and actor turns included. The camera stays under your control. Head turns and spine bends are pose details that an action can change. The character can still turn during a performance.
- Tap **Keep facing** in the playback panel to switch to **Original facing** for the orientation authored in the clip. The preference is stored locally. Switching preserves the playhead. Preview, MP4 and the playback panel's save and export controls use the current choice. The library's original data stays unchanged.

## Touch posing and volume preservation in 2.7

Install the supplied 2.7 APK over the supplied Studio 2.4, 2.5 or 2.6 build. It uses the same application ID and signing certificate. Earlier versions through 2.3 have separate storage.

### Pose directly on the model

1. Select a character and tap **Touch** beside **Pose Pad**. You can also tap **Touch** inside the pad to hide or bring back the sticks. In both layouts, drag a visible marker. Swipe the background to orbit, and pinch the background to zoom. Use the eye button to restore hidden guides.
2. Drag a wrist or ankle square in **Reach** mode. The target follows the camera plane. An elbow or knee follows automatically. Long drags stop at the limb's reach. An amber circle or **Limit reached** means you have hit a boundary. Move the shoulder, hips or camera to approach the target from another angle.
3. For a straight move, change **Free axes** to **Horizontal** or **Vertical** after selecting the marker. Choose **Depth** and pull down to bring the target closer. Switch to **Free axes** for diagonal movement. The choices follow the selected part and mode. In a single direction both thumbsticks operate that same channel.
4. Drag an elbow or knee to aim the upper part of the limb. Use **Bend** and choose **Bend** or **Swivel** in the direction menu to isolate that rotation. Drag the torso marker to lean and fold. Choose **Rotate** to control a single joint. For a roll around the length of a bone choose **Twist** and swipe vertically.
5. Keep **Limits** highlighted to stop excessive rotation. It starts enabled and remembers your choice on this device. **Fine** helps with small adjustments. Tap a limb and choose **Untwist** to clear upper and lower limb roll, including the wrist or ankle, while attempting to keep the bend. Hand orientation may change. Undo reverses the repair. Simply enabling limits does not rewrite old poses.
6. Tap **Key** for each pose. **Done** keeps your pose. Save the scene to retain world placement, or use **Actions → Create** to review and save in-place animation.

### How it works

- Manual rotation and two-bone IK on Studio characters use bind-relative swing and twist limits. These are animator-friendly stops, with independent ranges for each major joint. They do not simulate collisions or enforce every anatomical constraint. Stored clips are left untouched. Imported skeletons with arbitrary joint axes have no Studio-specific limits.
- Mallow-Mittens, Mochi and Biscuit use GPU dual-quaternion skinning for ordinary rigid bone transforms. The technique follows Kavan et al., [Skinning with Dual Quaternions](https://users.cs.utah.edu/~ladislav/dq/index.html). The implementation uses the bundled Three.js shader chunks and a private GPU copy of bone data. Pico keeps its mechanical skinning. Nonuniform stretch and shear use the original linear blend. Extreme bending can still cause bulging or intersections.
- Volume preservation is active in the editor and its image and MP4 renderer. The GLB exporter keeps the original weights and skeleton. An external player controls its own skinning and can show different deformation. Turn on a volume-preserving armature option there if available.
- See [QA.md](QA.md) for tests, including the exact offscreen renderer comparison and recording instructions.

## Pose Pad in Studio 2.6

The supplied 2.6 build uses the same package and certificate as the supplied 2.4 and 2.5 builds. Install over either one to retain local projects. Rebuilding with a different signing key creates an incompatible signature.

1. Select an unlocked character in **Cast**. Tap **Pose Pad** on the toolbar or **Joints → Open Pose Pad**. Use the eye to hide guides and the frame button to recenter the view.
2. Tap a marker on the character or select a bone in the top menu. This menu also works for joints that overlap, small finger controls and mechanical parts. Each stick label gives the horizontal and vertical controls in that order.
3. Hold a stick away from its center to move. Both sticks work together. Release to leave the pose in place. Use **Fine** for smaller adjustments. Drag the empty stage to orbit.
4. Use **Reset** to return the active control to its initial state, or undo and redo individual gestures. **Done** or Android Back keeps the result. You can undo the pad session as one edit in the main editor.
5. For an animation on Mallow-Mittens, Mochi, Biscuit or Pico, tap **Key** for each pose, starting with the opening pose. After at least two keys choose **Done → Actions → Create**, adjust duration, preview and **Save action**. **Export MP4** is available in the preview. Save before leaving the app. Keys append to the current draft for that character type and remain there even if you undo a pose.

| Selection | Left stick | Right stick |
| --- | --- | --- |
| Hand or foot in Reach | Move in the camera plane | Swivel the elbow or knee and adjust depth |
| Upper limb or elbow or knee in Bend | Swing and lift | Swivel and bend |
| Torso in Bend | Lean and fold through the spine | Twist and arch the upper spine |
| Hips in Shift | Slide and change height | Turn and change depth |
| Body in Move | Slide and lift | Turn and change depth |
| Rotate | Roll and pitch | Turn and twist |

**Hips** preserves each foot position and angle while the leg can reach. The feet can slide when the legs fully extend. **Floor** brings the character back to the ground. **Grip** changes the selected hand shape on supported rigs. Pico uses a body pivot and roller. Available bones and modes vary with the rig. Free rotation allows exaggerated poses, including intersections. Whole-character positioning and orientation belong to the scene. Save a scene to keep those transforms. The in-place action stores joint rotations and the Studio rig's vertical offset.

## Studio 2.5 history

The supplied 2.5 APK has the same package ID and signing certificate as the supplied 2.4 APK. Install over 2.4 to keep local work. Earlier versions through 2.3 use separate storage.

### Close-up posing

Rotation rings grow as the camera moves closer, with a limit so they stay usable on a small screen. The touch targets grow with them. Joint dots stop growing at about 20 CSS pixels across. The four-corner button still hides and restores the UI.

### Export an action to MP4

Choose a preset in **Actions**, tap **Play** on a saved action or **Preview** on a custom clip. Set the camera, speed and name, then tap **Export MP4**. The export uses the current canvas framing, other visible characters, props, floor and background. It hides editing handles, dots and the grid. Only the selected actor moves. The result is a silent H.264 video at 24 fps with a 1280-pixel long edge. The exporter renders one full pass, even if playback is paused midway. Frame counts are rounded to the nearest frame with a minimum of two.

Keep the app open until it reports completion. Rendering time depends on the device and scene. **Cancel export** or Android Back cancels rendering. The previous playback state is restored. On Android 10+ check Downloads. Android 7–9 uses the application’s external Downloads folder. Save editable action JSON separately.

### Dialogue

Use **New in 2.5** or **Dialogue** in either library. The 54 new action and pose pairs include 9 seated performances. Each uses a distinct sequence of arm, wrist and hand instructions over samples from one of ten existing CC0 Quaternius tracks. The editable module is in [dialogue.js](app/src/main/assets/web/dialogue.js). Its CC0 dedication applies to the new gesture module only. The original motion names, changes and licensing are in [Sources](app/src/main/assets/web/motion-credits.txt). This is gesture animation without audio or lip sync.

Mallow-Mittens, Mochi and Biscuit now each have 364 poses and 350 actions. Pico has 369 poses and 358 actions.

Run `node tests/dialogue.test.mjs` to check hand sequences and stills. The browser tests `tests/video_test.py` and `tests/movie_bridge_test.py` exercise both export paths using Chromium and a simulated Android file receiver. The offline worker bundles [h264-mp4-encoder 1.0.12](https://github.com/TrevorSundberg/h264-mp4-encoder) under its [MIT license](app/src/main/assets/web/lib/h264-LICENSE.txt).

## Studio 2.4 history

Tap the four corners at the upper right of the canvas to hide the header, side or bottom panel, and toolbars. Tap the same corner or press Android Back to restore them. The canvas stays interactive. Select a joint in **Joints** first to keep the rotation rings visible. The button also works in portrait. Android can temporarily show navigation bars when you swipe at the screen edge.

Under **Poses** or **Actions** select **New in 2.4** for 104 new paired presets per featured character, with previews of the selected rig. Search for sitting, sleeping, running, angry, laughing or talking. Each pose is one frame from the associated action.

- 62 retargeted CC0 tracks from Quaternius, including seated conversation, running, footwork and chores. [Credits and conversion](tools/everyday/README.md)
- 42 original acting sequences include gestures, finger shapes, seated reactions, sleep and character runs. These apply an expression and grip as part of the pose. Change the face or hands afterward to customize it.
- Mallow, Mochi and Biscuit each have 310 poses and 296 actions. Pico has 315 poses and 304 actions. Pico uses its body and roller for leg movement. Biscuit uses its eyelids and thumbs. Props and furniture are separate, so adjust seat height and hand contacts manually.

**Installation** uses a separate Android package. Leave 2.3 installed while transferring scenes via Scene → Export JSON and Import JSON. Use Actions → Saved to export individual actions and import each on its matching character. Imported models may need to be added again.

## Studio 2.3 history

- **16 more shared poses and 16 actions** for Biscuit, Mallow-Mittens, Mochi and Pico. Find them under **New in 2.3** in both libraries, with a thumbnail of the actual pose for the selected character. They include staged slips, guarded lunges, parries, impact reactions, landing and slide recoveries, a nervous look-around, triumph and excitement.
- The motion set adapts 14 unused tracks from [Quaternius UAL 1 & 2](https://quaternius.com/packs/universalanimationlibrary.html) (CC0) and two excerpts from [Ian Mason’s 100STYLE](https://www.ianxmason.com/100style/) (CC BY 4.0). A named pose is a still from its source clip. See [rebuild notes](tools/reactions/README.md) and **Sources** in the app.
- **Grounding:** presets and sampled action keys use points on each skinned mesh rather than only its ankles, reducing clipping on falls, crouches and slides. Pico’s partial roller rocks rather than flipping into the shell. Eight short legacy leg actions also check intermediate frames for floor dips. Intentional airtime remains; this is not a physics solver.
- **Blink and selection:** Blink twice and Wink and wave reopen the eyes even if they start closed, without replacing the user-selected expression. Pose and Face selections no longer show an applied state after the underlying channels change, and independent actors do not inherit each other’s selection highlight.
- **Playback speed** skips settings that would put the clip outside the supported 0.1–120 second range, so preview, saved actions and exports agree on duration.
- **Android exports** are published only after they finish writing. On Android 7–9 an export with the same name saves a new file rather than replacing the older file.

## Cast and catalogue

- **Biscuit** joins Mallow-Mittens, Mochi and Pico. The included Biscuit GLB uses the original 24-joint skeleton, skin weights and T-pose; no separate shoulders or boots were added. Its eye controls are separate from its fixed smile.
- **324 shared pose/action pairs** include 228 sourced performances, 42 original acting clips and 54 dialogue adaptations. Pico has ten additional robot-specific pairs. Studio classics are also available.
- **Face** adds 100 presets adapted from open expression sources for Mallow, Mochi and Pico. Biscuit has 23 eye shapes, including 13 adapted looks, while keeping its fixed smile.
- Search or filter poses and actions by category. Try **Extended punch**, **Front kick**, **Stomach hit reaction**, **Limp on the left**, **Frustration at the counter**, **Cry** or **Cheer aloud**.
- **Scene fixes:** restoring a scene preserves joint stretch on the featured rigs. Scene import rejects invalid stretches and rotations rather than leaving the rig broken.
- **Camera** saves and recalls framing in numbered views and can lock touch camera gestures while posing. Camera bookmarks are saved on this device, separately from scene JSON.
- Sources and license information are available through **Sources** in the library and in the bundled [motion credits](app/src/main/assets/web/motion-credits.txt) and [face credits](app/src/main/assets/web/face-credits.txt).

### Featured rigs

| Model | Bones | Paired library poses | Paired library actions |
| --- | ---: | ---: | ---: |
| Mallow-Mittens | 57 | 324 | 324 |
| Mochi (finger version) | 58 | 324 | 324 |
| Pico | 33 | 334 | 334 |
| Biscuit | 24 | 324 | 324 |

Tap **Cast** and choose **Replace selected** to change the current character in place. **Add character** keeps existing characters. Switch between characters by tapping their bodies or choosing them in **Scene**.

- **Poses** applies a body preset. **Mirror** swaps sides. **Reset** restores the bind pose.
- **Face** adjusts the eye opening, angles and other controls available on each rig. Expressions include left and right winks, a blink, curiosity, anger, surprise and laughter. Face changes can be combined with body and hand poses.
- **Actions → Presets** previews a loop on the selected character. Pause or drag the timeline, then use **Keep pose** to commit the frame. **Cancel** or closing the panel restores the previous pose. Clips play in place. Scene files store the pose and PNG export captures a still image.
- **Joints** shows major body handles. Pick any bone from the drop-down lists to rotate it with the sliders or the on-canvas rings. With IK enabled, pick a wrist or ankle and drag the arrows. Pico uses wrist IK only. Use Mechanics for its panel, roller, receivers and pistons.
- **Hands** applies one of seven grips to the left, right or both hands. The character's own mesh determines the silhouette. Mallow's fingers share a mitten surface. Mochi has separate fingers. Pico has two fingers and a thumb per gripper.
- Swipe the horizontal strip for more tools, including color, stretch, duplicate, lock and delete. Tap the framing icon to center the cast. Rotate the camera with one finger and use two fingers to pan or zoom.
- **Scene** saves, reopens and exports scenes. Scenes reference imported models by local ID and omit background photos. Back up your assets separately. An old Poseme installation can export scenes to JSON for import here. Models imported into another installation may need to be added again.

The featured models retain their original GLB skins and bind transforms. The app adapts poses to the local bone axes. The same motion can look different across body types. Pico has no humanoid feet; its motion is adapted to the mechanical rig. These presets play in place and do not simulate ground or character collisions, so close-contact poses may need manual adjustment.

## Saving and editing actions

1. Select a featured character. In **Actions → Presets**, try **Wink and wave** or **Double take**. Mallow and Mochi can also skate and do jumping jacks. Pico can fly up, check the radio and run a self test.
2. To keep the whole clip, set the speed, give it a name and tap **Save action**. Speed changes are stored in the duration. To start a custom clip, go to **Actions → Create** and tap **Add frame**. Change the pose, face, hands or joints and add another frame. Use 2 to 601 keyframes.
3. Tap a frame number to load it, then use **Replace** to update that frame. The arrows change the order. Set the duration and choose smooth or linear motion. **Play once** and **Loop** toggle between modes. Keyframes are spaced evenly. A loop includes a return to the starting pose.
4. **Preview** lets you scrub the action. **Save action** adds a new copy under **Saved** on this phone. Select the matching character to play or edit a saved clip. Confirm **Replace draft** to load a copy over an unsaved draft. Drafts are temporary until you save.
5. Use **Export JSON** to back up an editable action, then **Saved → Import action** to restore it. **Animated GLB** exports the original rigged character with one animation track set. Smooth easing is approximated with additional samples. Playback repetition depends on the player. On Android 10 and newer files go to Downloads. Older versions use the app's external files folder. 100STYLE preset actions keep their source credit in the action JSON and the animated GLB metadata.

Actions store joint rotations, finger and facial motion, joint stretch, vertical movement and imported bone translations. Character placement, overall scale, color, props, camera and lighting belong to the scene. Scene JSON and action JSON are separate. Back up both before clearing app data or uninstalling.

## Other characters and tools

- **Poseme character** built from the model sheet: big round head, cream body, cartoon gloves and boots, rig joints matching the sheet's joint map.
- **Joint posing**: tap a coloured dot (red = left, blue = right, green = centre) and drag the rotate gizmo. Tap the body to move the character.
- **Squash & stretch**: stretch or squash any single joint (volume-preserving), plus whole-body squash.
- **Rubber hose limbs**: switch arms and legs to smooth bendy hoses, with a bend slider to exaggerate the curve.
- **Expressions** from the sheet (smile, neutral, surprised, sad) plus angry, wink and laugh.
- **Hand poses**: open, relaxed, fist, point, peace, thumbs up.
- **Original family presets** include T, A, idle, wave, run, jump, sit, think, kick, cheer, sad. Mirror and reset.
- **Poseme family** (full features on the same rig): Poseme (sheet, rebuilt with img2threejs), Blob Buddy (from its turnaround sheet, with open-mouth expressions), Poseme Girl, Chibi, Mannequin, Stick Bot, Square Stick Bot. Black cartoon outlines (toggle in Light panel).
- **Chibi Girl** from the clay render (img2threejs), with flared legs and block boots.
- **Import your own models**: FBX, GLB/GLTF (single file) and OBJ. Rigged models keep their bones; models without bones get an automatic Poseme rig (T-pose works best), so presets and mirror work on them.
- **Rig engine**: joints are read from the mesh shape (feet, crotch, neck, hand tips), so T-pose, A-pose and arms-down models rig correctly; skin weights are scaled by each bone's thickness and kept to the correct side. A-pose models are stored with an arms-out zero pose, so presets and mirror work like on T-pose models.
- **Skeleton editor** (Edit rig on an auto-rigged character): metarig templates (Basic 17 bones, Human + fingers and toes, + Tail), fitted to the mesh by Auto-detect / T-pose / A-pose; finger-drag joints with bone lines shown; Extrude bone and Delete bone (mirrored); Generate rig skins the mesh to any skeleton and saves it with the model.
- **IK limbs**: drag a hand or foot and the arm or leg bends to follow (two-bone IK, keeps the elbow/knee bend direction).
- **2D cel shading** (Scene or Lighting): flat colour with one hard shadow band, for 2D animation reference.
- **Android-3D-Model-Forge characters**: Clay Chibi, Forge Kid, Gorilla, Round Buddy, Snow Buddy (from smitnk/Android-3D-Model-Forge), re-skinned with smooth weights on their own joints.
- **Cast picture cards**, and imported models are saved on the phone (My models; ✕ removes one).
- **Additional rigged models**: X Bot, Soldier, Michelle, Robot (three.js repo), Cesium Man and Rigged Figure (Khronos glTF-Sample-Assets). Add several characters, duplicate, recolour, lock, hide joints, delete.
- **Props**: box, sphere, cylinder, cone, torus, step, with move, rotate and scale.
- **Scene**: light direction/height/intensity with arrows and shadows, background colour or photo, grid/floor toggles, camera FOV and front/back/side/top views.
- **Undo/redo**, saved scenes, JSON export/import, PNG screenshots saved to Pictures/Poseme.

## Build and verify

Use JDK 17 and Android SDK 35. Run `./gradlew assembleStudio` to build the side-by-side package `com.smitnk.poseme.studio24`. A locally rebuilt APK uses your own debug signing key unless configured otherwise; it cannot replace an APK signed by another key. The original package ID is available with `./gradlew assembleDebug`. Configure a private release key before shipping through an app store.

Run `python3 tests/fullscreen_test.py` for the canvas controls. Run `node tests/pack.test.mjs` with Node 22+ to verify the 334 distinct pose/action pairs and original Biscuit checksum. Use `python3 tests/android_export_bridge_test.py` to exercise Android export publication and failure cleanup in a host harness. Run `POSEME_ALL_NEW_GLB=1 python3 tests/catalogue_test.py` for offline catalogue, expression, four-rig playback and new animated-GLB round-trip tests. Use `python3 tests/library_reactions_test.py` and `python3 tests/reaction_cards_test.py` to verify new presets and their thumbnails at phone sizes, and `python3 tests/grounding_test.py` for mesh contact and airtime. To run the browser tests, install Python Playwright and its Chromium runtime, then run `python3 tests/browser_test.py`. The test starts a local HTTP server, checks the poses, clips and expressions, reopens animated GLBs, compares joint transforms, and exercises saving, reloading, editing and importing actions with touch controls. Set the CHROMIUM environment variable to use a specific executable. Set POSEME_WEB to the extracted APK's assets/web folder to test packaged assets. These tests cover the editor in Chromium and do not exercise Android's WebView or MediaStore bridge.

## Credits

- Biscuit, Mallow-Mittens, Pico and Mochi-Fingers come from the owner's character library. Check redistribution rights before publishing this package.
- Poseme and Blob Buddy body shapes generated with the img2threejs skill (Apache-2.0): https://github.com/img2threejs/img2threejs. Its SDF polygonizer is vendored in `lib/sdf.js`.
- Robot Expressive by Tomás Laulhé (Quaternius), CC0.
- Cesium Man and Rigged Figure from KhronosGroup/glTF-Sample-Assets, CC-BY 4.0 (Cesium Man © Cesium; Rigged Figure © Khronos).
three.js (MIT), including OrbitControls, TransformControls, GLTFLoader, SkeletonUtils and the X Bot / Soldier / Michelle example models: https://github.com/mrdoob/three.js. The models are Mixamo-derived; check Mixamo's terms before using them commercially.
