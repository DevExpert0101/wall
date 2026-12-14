# Stone face sources

The wall's stone faces (`public/stone-face-{sun,moon}[-1,-2,-3].webp`) are built by
`scripts/build-stone-faces.py` from these CC0 (public domain) scans on Poly Haven,
using each scan's 2K colour, OpenGL normal and ambient-occlusion maps. Every
Daylight face is relit from the upper left. Its Moonlight counterpart is graded
from the pixels of the same Daylight WebP. Run `python scripts/build-stone-faces.py --recolor`
to refresh the Moonlight grades from the existing files.

| File suffix | Poly Haven asset | Licence |
| --- | --- | --- |
| (none) | [rock_face_03](https://polyhaven.com/a/rock_face_03) | CC0 |
| `-1` | [rock_05](https://polyhaven.com/a/rock_05) | CC0 |
| `-2` | [rock_08](https://polyhaven.com/a/rock_08) | CC0 |
| `-3` | [quarry_wall_02](https://polyhaven.com/a/quarry_wall_02) | CC0 |

Downloaded 2026-12-06. The source maps are not committed; `--fetch` downloads them again.
