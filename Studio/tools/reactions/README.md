# Poseme Studio 2.3 / Fight & React

The 16 preset pairs here use **16 animation tracks not bundled in 2.2**.
Every still is a named sample from its matching motion. Nothing is looped
except the native look-around loop. Motions run in place and are intended as
cartoon posing reference, not realistic simulation; props are not bundled.

- **14 CC0 tracks** from Quaternius (Tomás Laulhé):
  [Universal Animation Library](https://quaternius.itch.io/universal-animation-library)
  and [Universal Animation Library 2](https://quaternius.itch.io/universal-animation-library-2).
  Upstream license files are in `../shared-extra`.
- **2 CC BY 4.0 excerpts** from [The 100STYLE Dataset](https://www.ianxmason.com/100style/)
  by Ian Mason. We trimmed and reoriented the BVH captures, removed horizontal
  travel, sampled the rotations and retargeted them. Their canonical
  track IDs and CC BY attribution travel with saved action JSON and GLB exports.
  [CC BY 4.0 license](https://creativecommons.org/licenses/by/4.0/).

`selection.csv` maps actions/poses to source tracks and selected still
fractions; `assets.json` pins data and provides download locations.
Put the listed files in one folder, install the NumPy/SciPy dependencies
in `../kaykit/requirements.txt` and run:

```sh
python tools/reactions/convert.py /path/to/downloads
```

The converter uses the same axis-normalized retargeter as the 2.2 source
packs. The two source suspended hit segments retain a small lift so they
do not appear as initial planted kicks. High, inverted or prolonged
ground sequences were excluded: there is no contact simulation and Pico
does not have legs.
