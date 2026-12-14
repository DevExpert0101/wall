"""Build the wall's stone faces from photographic rock scans.

Sources: CC0 rock textures from Poly Haven (https://polyhaven.com, licence CC0),
2K colour (Diffuse), normal (OpenGL) and ambient-occlusion maps. They are not
committed; download them with --fetch, or point --src at a folder holding
<id>_Diffuse.jpg, <id>_nor_gl.jpg and <id>_AO.jpg for each id below.

Every face is relit by one grazing light from the upper left (wiki/wall-design.md)
and written as a seamless 1200 px Daylight WebP. Moonlight is a color grade of
that exact image, preserving the position and detail of every feature.

    python scripts/build-stone-faces.py --fetch --src <tmp folder>
    python scripts/build-stone-faces.py --src <tmp folder>
    python scripts/build-stone-faces.py --recolor
"""
import argparse
import json
import os
import urllib.request

import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), "..", "public")
SIZE = 1200

# face file suffix -> (Poly Haven id, how much relief to keep, crop note)
FACES = {
    "": ("rock_face_03", 1.0),      # faceted, cracked: the wall's main stone
    "-1": ("rock_05", 0.8),         # calm: reading pages, forms, the modal
    "-2": ("rock_08", 0.85),        # pale, granular
    "-3": ("quarry_wall_02", 0.9),  # darker, tool-striated
}

# upper-left grazing light (OpenGL normal maps: +y is up)
LIGHT = np.array([-0.62, 0.55, 0.56])
LIGHT = LIGHT / np.linalg.norm(LIGHT)

LUMA = np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)


def fetch(src: str) -> None:
    os.makedirs(src, exist_ok=True)
    for pid, _ in FACES.values():
        files = json.load(urllib.request.urlopen(f"https://api.polyhaven.com/files/{pid}"))
        for key in ("Diffuse", "nor_gl", "AO"):
            path = os.path.join(src, f"{pid}_{key}.jpg")
            if not os.path.exists(path):
                urllib.request.urlretrieve(files[key]["2k"]["jpg"]["url"], path)


def load(path: str, mode: str = "RGB") -> np.ndarray:
    im = Image.open(path).convert(mode).resize((SIZE, SIZE), Image.LANCZOS)
    return np.asarray(im, np.float32) / 255.0


def daylight_face(src: str, pid: str, relief: float) -> Image.Image:
    albedo = load(os.path.join(src, f"{pid}_Diffuse.jpg"))
    normal = load(os.path.join(src, f"{pid}_nor_gl.jpg")) * 2 - 1
    ao = load(os.path.join(src, f"{pid}_AO.jpg"), "L")

    # soften the normals by `relief`, then light them
    n = normal.copy()
    n[..., 0:2] *= relief
    n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-6
    lambert = np.clip((n * LIGHT).sum(-1), 0, 1)
    flat = float(LIGHT[2])  # what a flat face would get
    light = lambert / flat  # 1.0 on a flat face, brighter on facets facing the light

    # the scan's own tone (mineral variation), as luminance around its mean
    lum = albedo @ LUMA
    tone = (lum - lum.mean()) / (lum.std() + 1e-6)

    tint = np.array((0.80, 0.72, 0.62), dtype=np.float32)
    shade = np.array((0.34, 0.27, 0.21), dtype=np.float32)
    level = 0.76
    keep = 0.5
    # value: base level, the scan's tone, the grazing light and occlusion
    v = level + 0.75 * 0.16 * tone
    v = v * (0.62 + 0.38 * light) * (0.55 + 0.45 * ao)
    # Compress only the deepest shadows to hold legibility across the stone.
    lo = level * 0.92
    v = np.where(v < lo, lo - (lo - v) * 0.35, v)
    v = np.clip(v, 0, 1)[..., None]
    # colour: between umber shadow and the light tint, keeping some of the scan's own hue
    graded = shade + (tint - shade) * v / level * 0.95
    own = albedo / (albedo.mean(axis=(0, 1), keepdims=True) + 1e-6) * graded.mean(axis=(0, 1), keepdims=True)
    rgb = graded * (1 - keep) + own * v / level * keep
    return Image.fromarray(np.clip(rgb * 255, 0, 255).astype(np.uint8), "RGB")


def moonlight_face(daylight: Image.Image) -> Image.Image:
    rgb = np.asarray(daylight.convert("RGB"), dtype=np.float32)
    luma = rgb @ LUMA
    # A single pointwise grade preserves the crop, relief and grain of every face.
    moonlight = 0.61 * luma - 32
    tinted = moonlight[..., None] + np.array((0, 1, 7), dtype=np.float32)
    return Image.fromarray(np.clip(np.rint(tinted), 0, 255).astype(np.uint8), "RGB")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--src")
    ap.add_argument("--fetch", action="store_true")
    ap.add_argument("--recolor", action="store_true", help="Regrade the existing Daylight WebPs for Moonlight")
    args = ap.parse_args()
    if args.recolor and (args.src or args.fetch):
        ap.error("--recolor uses the existing Daylight WebPs and takes no source options")
    if not args.recolor and not args.src:
        ap.error("provide --src to build from scans or --recolor to use the existing WebPs")
    if args.fetch:
        fetch(args.src)
    for suffix, (pid, relief) in FACES.items():
        day_path = os.path.join(OUT, f"stone-face-sun{suffix}.webp")
        moon_path = os.path.join(OUT, f"stone-face-moon{suffix}.webp")
        if not args.recolor:
            daylight_face(args.src, pid, relief).save(day_path, "WEBP", quality=82, method=6)
            print(os.path.basename(day_path), os.path.getsize(day_path) // 1024, "KB")
        with Image.open(day_path) as daylight:
            moonlight_face(daylight).save(moon_path, "WEBP", quality=90, method=6)
        print(os.path.basename(moon_path), os.path.getsize(moon_path) // 1024, "KB")


if __name__ == "__main__":
    main()
