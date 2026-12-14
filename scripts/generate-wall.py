"""Generate the ancient stone wall behind every page (Sunstone design).

One procedural wall of ancient ashlar (rectangular dressed stones in uneven
courses, each one a unit that could hold a sentence), lit twice:
  public/wall-sun.webp   warm sandstone in sunlight from the upper right (light theme)
  public/wall-moon.webp  cool stone in moonlight from the upper left (dark theme)
and, from the same material without joints, the faces the engraved stones are
cut from (src/components/engraved-wall.tsx):
  public/stone-face-sun.webp, public/stone-face-moon.webp

Each stone has a domed, chisel-rough face, pits, hairline cracks, weathering
that darkens towards its base and a little lichen. Joints are recessed and
shadowed (ambient occlusion). Everything is seeded, so the same wall returns.

Run: python scripts/generate-wall.py   (needs numpy, scipy, Pillow)
"""

from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

W, H = 2400, 1600
SEED = 11
OUT = Path(__file__).resolve().parent.parent / "public"


def fbm(rng: np.random.Generator, shape: tuple[int, int], base: int, octaves: int = 5) -> np.ndarray:
    """Fractal value noise in [0, 1]."""
    h, w = shape
    out = np.zeros(shape, dtype=np.float32)
    amp, total, cells = 1.0, 0.0, base
    for _ in range(octaves):
        gh, gw = max(2, h // cells + 2), max(2, w // cells + 2)
        grid = rng.random((gh, gw), dtype=np.float32)
        out += amp * ndimage.zoom(grid, (h / (gh - 1), w / (gw - 1)), order=3)[:h, :w]
        total += amp
        amp *= 0.5
        cells = max(2, cells // 2)
    out /= total
    return (out - out.min()) / (out.max() - out.min() + 1e-6)


def stone_labels(rng: np.random.Generator) -> np.ndarray:
    """Ancient ashlar: rectangular dressed stones in uneven courses, edges a little out of true."""
    img = Image.new("I", (W, H), 0)
    draw = ImageDraw.Draw(img)
    label = 1
    y = -float(rng.uniform(0, 60))
    while y < H:
        course = float(rng.uniform(170, 260))
        x = -float(rng.uniform(0, 260))
        while x < W:
            width = float(rng.uniform(300, 640))

            def j(amount: float) -> float:
                return float(rng.uniform(-amount, amount))

            x0, y0, x1, y1 = x, y, x + width, y + course
            pts = [
                (x0 + j(3), y0 + j(3)),
                (x0 + (x1 - x0) * 0.5 + j(3), y0 + j(2)),
                (x1 + j(3), y0 + j(3)),
                (x1 + j(2), y0 + (y1 - y0) * 0.5 + j(3)),
                (x1 + j(3), y1 + j(3)),
                (x0 + (x1 - x0) * 0.5 + j(3), y1 + j(2)),
                (x0 + j(3), y1 + j(3)),
                (x0 + j(2), y0 + (y1 - y0) * 0.5 + j(3)),
            ]
            draw.polygon(pts, fill=label)
            label += 1
            x += width
        y += course
    labels = np.array(img, dtype=np.int32)
    # fill any sliver the jitter left between stones from the nearest stone
    if (labels == 0).any():
        _, (iy, ix) = ndimage.distance_transform_edt(labels == 0, return_indices=True)
        labels = labels[iy, ix]
    return labels


def cracks(rng: np.random.Generator) -> np.ndarray:
    img = Image.new("L", (W, H), 0)
    draw = ImageDraw.Draw(img)
    for _ in range(46):
        x, y = rng.uniform(0, W), rng.uniform(0, H)
        angle = rng.uniform(0, np.pi)
        for _ in range(int(rng.integers(5, 14))):
            angle += rng.uniform(-0.6, 0.6)
            step = rng.uniform(8, 22)
            nx, ny = x + np.cos(angle) * step, y + np.sin(angle) * step
            draw.line([(x, y), (nx, ny)], fill=int(rng.integers(150, 255)), width=1)
            x, y = nx, ny
    return ndimage.gaussian_filter(np.asarray(img, np.float32) / 255.0, 0.7)


def build(rng: np.random.Generator):
    labels = stone_labels(rng)
    edge = np.zeros((H, W), bool)
    edge[:, 1:] |= labels[:, 1:] != labels[:, :-1]
    edge[1:, :] |= labels[1:, :] != labels[:-1, :]
    dist = ndimage.distance_transform_edt(~edge).astype(np.float32)

    joint_noise = fbm(rng, (H, W), 40, 4)
    chips = np.clip(fbm(rng, (H, W), 16, 3) - 0.68, 0, 1) * 30
    face = dist - 3.6 - (joint_noise - 0.5) * 5 - chips
    stone = face > 0

    # rampart blocks: a pitched, rock-faced boss bulging from a worn margin
    dome = 1 - np.exp(-np.clip(face, 0, None) / 12.0)
    dome += 0.55 * np.clip(face, 0, None) / (np.clip(face, 0, None) + 45.0)
    dome += 0.25 * (fbm(rng, (H, W), 60, 3) - 0.5) * np.clip(face / 30.0, 0, 1)

    rough = fbm(rng, (H, W), 22, 5)
    chisel = fbm(rng, (H, W), 5, 3)
    pits = np.clip(fbm(rng, (H, W), 9, 3) - 0.79, 0, 1) * 3.0 * (0.4 + fbm(rng, (H, W), 160, 3))
    crack = cracks(rng)

    height = dome * (1 + 0.3 * rough + 0.1 * chisel - 0.5 * pits) - 0.55 * crack * stone
    height = np.where(stone, height, 0.03 * chisel).astype(np.float32)
    return labels, stone, face, height, crack


def shade(labels, stone, face, height, crack, *, palette: dict, light: tuple[float, float, float], seed: int) -> Image.Image:
    rng = np.random.default_rng(seed)
    gy, gx = np.gradient(ndimage.gaussian_filter(height, 0.9))
    s = 11.0
    nx, ny, nz = -gx * s, -gy * s, np.ones_like(height)
    n = np.sqrt(nx * nx + ny * ny + nz * nz)
    lx, ly, lz = light
    ln = (lx * lx + ly * ly + lz * lz) ** 0.5
    ndl = (nx * lx + ny * ly + nz * lz) / (n * ln)
    diffuse = np.clip(ndl, 0, 1)
    # a little sheen on the high, smooth parts of each face
    spec = np.clip(ndl, 0, 1) ** 18 * palette["sheen"]

    # ambient occlusion: joints and the feet of stones sit in shadow
    ao = 1 - 0.45 * np.clip(ndimage.gaussian_filter(height, 9) - height, 0, 1) * 3
    ao *= np.where(stone, 1.0, 0.72)
    ao = np.clip(ao, 0.25, 1)

    # cast shadow from the stone edge into the joint, away from the light
    sx, sy = -int(np.sign(lx) * 5), -int(np.sign(ly) * 5)
    occluder = np.roll(np.roll(height, sy, axis=0), sx, axis=1)
    shadow = 1 - 0.5 * np.clip(occluder - height, 0, 1)

    count = int(labels.max()) + 1
    tone = rng.uniform(0.84, 1.1, count).astype(np.float32)
    hue = rng.uniform(-1, 1, count).astype(np.float32)
    mottle = fbm(rng, labels.shape, 70, 5)
    lichen = np.clip(fbm(rng, labels.shape, 26, 4) - 0.74, 0, 1) * 3.5 * stone

    # weathering: each stone darkens towards its base (rain runs down)
    yy = np.mgrid[0:H, 0:W][0].astype(np.float32)
    idx = np.arange(count)
    top = np.nan_to_num(np.asarray(ndimage.minimum(yy, labels, idx), np.float32))
    bottom = np.nan_to_num(np.asarray(ndimage.maximum(yy, labels, idx), np.float32))
    rel = np.clip((yy - top[labels]) / np.maximum(bottom[labels] - top[labels], 1), 0, 1)
    weather = 1 - palette["weather"] * rel**2

    base = np.array(palette["stone"], np.float32)
    warm = np.array(palette["stone_alt"], np.float32)
    mix = (hue[labels] * 0.5 + 0.5)[..., None]
    albedo = (base * (1 - mix) + warm * mix) * (tone[labels] * (0.86 + 0.26 * mottle) * weather)[..., None]
    albedo = albedo * (1 - lichen[..., None]) + np.array(palette["lichen"], np.float32) * lichen[..., None]
    albedo = albedo * (1 - 0.35 * crack[..., None])
    joint = np.array(palette["joint"], np.float32) * (0.85 + 0.3 * mottle[..., None])
    albedo = np.where(stone[..., None], albedo, joint)

    light_rgb = np.array(palette["light"], np.float32)
    ambient = np.array(palette["ambient"], np.float32)
    lit = albedo * (ambient + light_rgb * (diffuse * shadow)[..., None]) * ao[..., None] + (spec * shadow)[..., None] * light_rgb

    # the sun or moon sits off-canvas; the wall is a little brighter towards it
    yy2, xx2 = np.mgrid[0:H, 0:W].astype(np.float32)
    gx0, gy0 = palette["glow_at"]
    d2 = ((xx2 / W) - gx0) ** 2 + ((yy2 / H) - gy0) ** 2
    lit *= (1 + palette["glow"] * np.exp(-d2 / 0.3))[..., None]

    rgb = np.clip(lit * 255, 0, 255).astype(np.uint8)
    return Image.fromarray(rgb, "RGB")


SUN = {
    # weathered sandstone: ochre-tan, warm and cool beds
    "stone": (0.78, 0.66, 0.5),
    "stone_alt": (0.7, 0.6, 0.47),
    "joint": (0.4, 0.32, 0.23),
    "lichen": (0.56, 0.54, 0.38),
    "light": (0.7, 0.6, 0.46),
    "ambient": (0.44, 0.41, 0.4),
    "sheen": 0.16,
    "weather": 0.22,
    "glow_at": (0.95, -0.12),
    "glow": 0.28,
}

MOON = {
    # dark granite: neutral charcoal (the moonlight supplies the cool tint)
    "stone": (0.42, 0.42, 0.43),
    "stone_alt": (0.35, 0.35, 0.36),
    "joint": (0.07, 0.07, 0.075),
    "lichen": (0.36, 0.38, 0.35),
    "light": (0.42, 0.45, 0.52),
    "ambient": (0.1, 0.11, 0.15),
    "sheen": 0.22,
    "weather": 0.3,
    "glow_at": (0.08, -0.1),
    "glow": 0.42,
}


def face_texture(palette: dict, light: tuple[float, float, float], seed: int, size: int = 1200) -> Image.Image:
    """An ancient, weathered stone face (joint-free), for the engraved blocks.

    Centuries of weather rather than fresh-cut grain: the face is softly
    eroded, dotted with dissolution pits of many sizes, honeycombed in
    patches (tafoni), streaked where rain ran down, grimed in its hollows,
    crusted here and there with lichen, and crazed with a few old cracks.
    """
    rng = np.random.default_rng(seed)
    shape = (size, size)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)

    # broad erosion: the face is no longer flat
    erosion = fbm(rng, shape, 180, 4)
    rough = fbm(rng, shape, 26, 5)
    fine = fbm(rng, shape, 6, 3)

    # dissolution pits: sparse, round, of many sizes
    pits = np.zeros(shape, np.float32)
    for _ in range(int(palette.get("pit_count", 260))):
        cx, cy = rng.uniform(0, size), rng.uniform(0, size)
        r = rng.choice([1.2, 2.0, 3.0, 4.5, 7.0], p=[0.4, 0.3, 0.17, 0.1, 0.03])
        x0, x1 = int(max(0, cx - r * 2)), int(min(size, cx + r * 2))
        y0, y1 = int(max(0, cy - r * 2)), int(min(size, cy + r * 2))
        d = np.sqrt((xx[y0:y1, x0:x1] - cx) ** 2 + (yy[y0:y1, x0:x1] - cy) ** 2)
        pits[y0:y1, x0:x1] = np.maximum(pits[y0:y1, x0:x1], np.clip(1 - d / r, 0, 1) ** 0.7)

    # honeycomb weathering in a few patches: cellular hollows
    cells_n = 900
    pts = rng.uniform(0, size, (cells_n, 2)).astype(np.float32)
    from scipy.spatial import cKDTree

    dist, _ = cKDTree(pts).query(np.stack([xx.ravel(), yy.ravel()], 1), k=2, workers=-1)
    edge = (dist[:, 1] - dist[:, 0]).reshape(shape)
    honey = np.clip(1 - edge / 14.0, 0, 1)  # soft ridges between cells
    patch = np.clip((fbm(rng, shape, 240, 3) - 0.66) * 3, 0, 1)
    honeycomb = ndimage.gaussian_filter((1 - honey) * patch, 2.5)
    # pits are never perfect: break their rims with noise and soften them
    pits = ndimage.gaussian_filter(pits * (0.55 + 0.9 * fbm(rng, shape, 4, 2)), 0.9)

    # a few old cracks
    img = Image.new("L", (size, size), 0)
    draw = ImageDraw.Draw(img)
    for _ in range(9):
        x, y = rng.uniform(0, size), rng.uniform(0, size)
        angle = rng.uniform(0, np.pi)
        for _ in range(int(rng.integers(8, 20))):
            angle += rng.uniform(-0.45, 0.45)
            step = rng.uniform(8, 22)
            nx, ny = x + np.cos(angle) * step, y + np.sin(angle) * step
            draw.line([(x, y), (nx, ny)], fill=int(rng.integers(120, 210)), width=1)
            x, y = nx, ny
    crack = ndimage.gaussian_filter(np.asarray(img, np.float32) / 255.0, 0.7)

    # mason's tooling: patches of parallel chisel strokes at varying angles,
    # as on the pitched faces of rampart blocks
    tool = np.zeros(shape, np.float32)
    for _ in range(int(palette.get("tool_patches", 26))):
        cx, cy = rng.uniform(0, size), rng.uniform(0, size)
        r = rng.uniform(60, 170)
        ang = rng.uniform(0, np.pi)
        period = rng.uniform(7, 12)
        x0, x1 = int(max(0, cx - r)), int(min(size, cx + r))
        y0, y1 = int(max(0, cy - r)), int(min(size, cy + r))
        sx, sy = xx[y0:y1, x0:x1], yy[y0:y1, x0:x1]
        d = np.sqrt((sx - cx) ** 2 + (sy - cy) ** 2) / r
        fade = np.clip(1 - d, 0, 1) ** 1.5
        stroke = np.abs(np.sin((sx * np.cos(ang) + sy * np.sin(ang)) * (np.pi / period)))
        tool[y0:y1, x0:x1] = np.maximum(tool[y0:y1, x0:x1], (1 - stroke) ** 3 * fade)
    tool = ndimage.gaussian_filter(tool * (0.5 + fbm(rng, shape, 12, 2)), 0.8)

    # rock-faced, split stone: the face is broken into broad tilted facets
    # (planar chips at random angles), with sharp ridges where facets meet
    facets = np.zeros(shape, np.float32)
    if palette.get("facets", 0) > 0:
        from scipy.spatial import cKDTree as _Tree

        def chip_field(count: int, depth: float, curve: float) -> np.ndarray:
            seeds = rng.uniform(0, size, (count, 2)).astype(np.float32)
            # warp the edges so chips have wandering, broken outlines, not polygons
            wx = (fbm(rng, shape, 70, 3) - 0.5) * 70
            wy = (fbm(rng, shape, 70, 3) - 0.5) * 70
            qx, qy = xx + wx, yy + wy
            _, owner = _Tree(seeds).query(np.stack([qx.ravel(), qy.ravel()], 1), workers=-1)
            owner = owner.reshape(shape)
            dx = qx - seeds[owner, 0]
            dy = qy - seeds[owner, 1]
            gx_f = rng.normal(0, 1, count).astype(np.float32) * depth
            gy_f = rng.normal(0, 1, count).astype(np.float32) * depth
            c_f = rng.normal(0, 0.1, count).astype(np.float32)
            # shell-shaped (conchoidal) chips: a tilted, slightly hollowed scoop
            return c_f[owner] + gx_f[owner] * dx + gy_f[owner] * dy - curve * (dx * dx + dy * dy)

        _ = palette.get("facet_count", 220)
        facets = chip_field(70, 0.005, 0.000012) + 0.45 * chip_field(260, 0.004, 0.00003)
        facets = ndimage.gaussian_filter(facets, 2.2)

    # raised bosses and recessed hollows: the face is worn unevenly over centuries
    relief = fbm(rng, shape, 140, 3)
    relief = np.sign(relief - 0.5) * np.abs(relief - 0.5) ** 0.8
    chips = np.clip(fbm(rng, shape, 50, 3) - 0.7, 0, 1) * 3
    grit = rng.random(shape, dtype=np.float32)
    height = (
        palette.get("facets", 0) * facets
        + 0.9 * relief
        + 0.45 * erosion
        + 0.3 * rough
        + 0.12 * fine
        + 0.05 * grit
        - 0.4 * chips
        - 0.4 * pits
        - 0.18 * honeycomb
        - 0.3 * crack
        - palette.get("tooling", 0.22) * tool
    )

    gy, gx = np.gradient(ndimage.gaussian_filter(height, 0.8))
    k = 22.0
    nx_, ny_, nz_ = -gx * k, -gy * k, np.ones_like(height)
    n = np.sqrt(nx_ * nx_ + ny_ * ny_ + nz_ * nz_)
    lx, ly, lz = light
    ln = (lx * lx + ly * ly + lz * lz) ** 0.5
    diffuse = np.clip((nx_ * lx + ny_ * ly + nz_ * lz) / (n * ln), 0, 1)

    # colour: weathered patina, grime in hollows, rain streaks, lichen
    base = np.array(palette["stone"], np.float32)
    alt = np.array(palette["stone_alt"], np.float32)
    mix = fbm(rng, shape, 320, 3)[..., None]
    albedo = base * (1 - mix) + alt * mix
    albedo *= (0.9 + 0.16 * fbm(rng, shape, 90, 4))[..., None]
    # fine sand grain, the texture of the stone itself
    sand = rng.random(shape, dtype=np.float32)
    albedo *= (0.96 + 0.08 * ndimage.gaussian_filter(sand, 0.7))[..., None]
    hollow = np.clip(ndimage.gaussian_filter(height, 6) - height, 0, 1) * 5
    grime = np.clip(hollow + 0.7 * pits + 0.5 * honeycomb, 0, 1)
    albedo *= (1 - palette.get("grime", 0.32) * grime)[..., None]
    streak_src = rng.random((size // 8, size), dtype=np.float32)
    streaks = ndimage.zoom(ndimage.gaussian_filter(streak_src, (0.0, 2.5)), (8, 1), order=1)[:size, :size]
    streaks = ndimage.gaussian_filter(streaks, (40, 1.2))
    streaks = np.clip((streaks - streaks.mean()) * 9, -1, 1) * (0.5 + 0.5 * fbm(rng, shape, 200, 2))
    albedo *= (1 - palette.get("streaks", 0.07) * streaks)[..., None]
    lichen = np.clip(fbm(rng, shape, 34, 4) - 0.8, 0, 1) * 3.2
    albedo = albedo * (1 - lichen[..., None] * 0.8) + np.array(palette["lichen"], np.float32) * lichen[..., None] * 0.8
    albedo *= (1 - 0.28 * crack)[..., None]

    # raised areas catch the light, recesses hold shadow (ambient occlusion)
    occlusion = np.clip(1 - 1.6 * np.clip(ndimage.gaussian_filter(height, 14) - height, 0, 1), palette.get("occlusion_floor", 0.7), 1)
    albedo *= (0.88 + 0.24 * np.clip(relief + 0.5, 0, 1))[..., None]
    # fine noise: grains of sand and mineral catching light
    albedo *= (0.9 + 0.2 * ndimage.gaussian_filter(rng.random(shape, dtype=np.float32), 0.5))[..., None]
    coarse = ndimage.gaussian_filter(rng.random(shape, dtype=np.float32), 1.6)
    albedo *= (0.9 + 0.2 * (coarse - coarse.min()) / (np.ptp(coarse) + 1e-6))[..., None]
    # a tint of its own: iron staining, mineral veins
    if palette.get("veins", 0) > 0:
        vein = np.abs(fbm(rng, shape, 90, 4) - 0.5) < 0.012
        vein = ndimage.gaussian_filter(vein.astype(np.float32), 1.2)
        albedo = albedo * (1 - vein[..., None] * palette["veins"]) + np.array(palette.get("vein_color", (0.5, 0.3, 0.15)), np.float32) * vein[..., None] * palette["veins"]
    lit = albedo * ((palette.get("light_floor", 0.58) + (1 - palette.get("light_floor", 0.58)) * diffuse) * occlusion)[..., None]
    rgb = np.clip(lit * 255, 0, 255).astype(np.uint8)
    return Image.fromarray(rgb, "RGB")


def make_tileable(img: Image.Image, blend: int = 160) -> Image.Image:
    """Make a texture tile without seams: cross-fade each edge into the opposite one."""
    a = np.asarray(img, np.float32)
    h, w = a.shape[:2]
    out = a.copy()
    ramp = np.linspace(0, 1, blend, dtype=np.float32)
    # left/right: blend the right strip into the left so they match when tiled
    for i, t in enumerate(ramp):
        out[:, i] = a[:, i] * t + a[:, w - blend + i] * (1 - t)
    a = out.copy()
    for i, t in enumerate(ramp):
        out[i, :] = a[i, :] * t + a[h - blend + i, :] * (1 - t)
    # drop the strips that were folded in, so the tile wraps exactly
    out = out[: h - blend, : w - blend]
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGB").resize((w, h), Image.LANCZOS)


FACE_SUN = {
    **SUN,
    "facets": 1.2,
    "facet_count": 240,
    "tooling": 0.06,
    # old limestone-sandstone, warmed by centuries of sun
    "stone": (0.98, 0.76, 0.52),
    "stone_alt": (0.93, 0.7, 0.46),
    "lichen": (0.62, 0.6, 0.44),
    "grime": 0.26,
    "streaks": 0.08,
    "pit_count": 320,
    "occlusion_floor": 0.9,
    "light_floor": 0.8,
}
FACE_MOON = {
    **MOON,
    "facets": 1.2,
    "facet_count": 240,
    "tooling": 0.06,
    "stone": (0.13, 0.13, 0.135),
    "stone_alt": (0.105, 0.105, 0.11),
    "lichen": (0.17, 0.18, 0.17),
    "grime": 0.4,
    "streaks": 0.1,
    "pit_count": 320,
}


SUN_VARIANTS = [
    # pale limestone: creamier, finer, fewer pits
    {**FACE_SUN, "stone": (0.94, 0.86, 0.7), "stone_alt": (0.89, 0.8, 0.64), "pit_count": 180, "tooling": 0.3,
     "occlusion_floor": 0.9, "light_floor": 0.8},
    # rust-veined ochre stone
    {**FACE_SUN, "stone": (0.96, 0.8, 0.57), "stone_alt": (0.91, 0.73, 0.5), "veins": 0.4,
     "vein_color": (0.6, 0.33, 0.15), "pit_count": 320, "occlusion_floor": 0.9, "light_floor": 0.8},
]
MOON_VARIANTS = [
    # blue-grey slate
    {**FACE_MOON, "stone": (0.11, 0.12, 0.14), "stone_alt": (0.09, 0.1, 0.12), "pit_count": 160, "tooling": 0.3},
    # dark basalt with pale mineral veins
    {**FACE_MOON, "stone": (0.1, 0.1, 0.1), "stone_alt": (0.085, 0.085, 0.09), "veins": 0.5,
     "vein_color": (0.34, 0.34, 0.33), "pit_count": 420},
]


def main() -> None:
    rng = np.random.default_rng(SEED)
    labels, stone, face, height, crack = build(rng)
    sun = shade(labels, stone, face, height, crack, palette=SUN, light=(0.55, -0.62, 0.62), seed=SEED + 1)
    moon = shade(labels, stone, face, height, crack, palette=MOON, light=(-0.5, -0.62, 0.68), seed=SEED + 1)
    OUT.mkdir(exist_ok=True)
    sun.save(OUT / "wall-sun.webp", "WEBP", quality=74, method=6)
    moon.save(OUT / "wall-moon.webp", "WEBP", quality=74, method=6)
    # stone faces now come from photographic scans: scripts/build-stone-faces.py
    for name in ("wall-sun.webp", "wall-moon.webp"):
        print(name, (OUT / name).stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
