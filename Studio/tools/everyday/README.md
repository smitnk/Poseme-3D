# Everyday animation sources

The 62 tracks and stills in open-motion.js come from Tomás Laulhé (Quaternius). Each still is an actual sampled frame of one of those tracks.

- 39 clips from [Universal Animation Library](https://quaternius.itch.io/universal-animation-library)
- 23 clips from [Universal Animation Library 2](https://quaternius.itch.io/universal-animation-library-2)

Both source packs carry the [CC0 1.0 public domain dedication](https://creativecommons.org/publicdomain/zero/1.0/). The upstream license files are in ../shared-extra.

To rebuild, obtain UAL1.glb and UAL2.glb from the URLs in ../shared-extra/assets.json and install NumPy and SciPy. From the project root run `python tools/everyday/convert.py /folder/with/glbs`. The converter verifies the source hashes, checks for tracks already used in earlier Quaternius packs, then converts joint rotations to the common character axes using ../shared-extra/extra.py.

tracks.txt lists the pack number, original track name, action title, pose title, fraction of the clip to sample for the still and optional search keywords. Rows beginning with # set a category and shared keywords. Tracks ending in _Loop repeat. Props are not included. Motions play in place. Chair height, hand contacts and prop positions may need adjustment for each character.
