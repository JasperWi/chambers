"""Extract large, connected line drawings from paper photos."""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps
from scipy import ndimage as ndi

CONNECT = np.ones((3, 3), dtype=bool)


def extract(source, output, low=9, solid=90, min_area=12, grid=8, max_size=0, min_chroma=22, color_only=True, gap=8):
    if not 0 <= low < solid:
        raise ValueError("Require 0 <= low < solid")
    if not 0 <= min_chroma < 255:
        raise ValueError("Color threshold must be between 0 and 255")
    if grid < 1:
        raise ValueError("Grid spacing must be positive")
    if gap < 0:
        raise ValueError("Gap tolerance must be nonnegative")

    with Image.open(source) as image:
        rgb = np.asarray(ImageOps.exif_transpose(image).convert("RGB"), dtype=np.float32)

    # Estimate paper color from bright pixels in a coarse grid. Drawings
    # should occupy less than half of most grid cells.
    h, w = rgb.shape[:2]
    cell = max(16, min(h, w) // 12)
    rows, cols = max(1, (h + cell - 1) // cell), max(1, (w + cell - 1) // cell)
    small = np.empty((rows, cols, 3), dtype=np.float32)
    ys = np.linspace(0, h, rows + 1, dtype=int)
    xs = np.linspace(0, w, cols + 1, dtype=int)
    for y in range(rows):
        for x in range(cols):
            small[y, x] = np.percentile(rgb[ys[y]:ys[y+1], xs[x]:xs[x+1]], 95, axis=(0, 1))
    paper = np.stack([
        np.asarray(Image.fromarray(small[..., c]).resize((w, h), Image.Resampling.BILINEAR))
        for c in range(3)
    ], axis=2)
    difference = np.maximum(paper - rgb, 0).max(axis=2)
    alpha = np.clip((difference - low) / (solid - low), 0, 1)
    if color_only:
        # Compare channel deficits against the local paper color. Neutral
        # shadows and gray or black ink have little channel spread.
        deficits = paper - rgb
        chroma = deficits.max(axis=2) - deficits.min(axis=2)
        color_weight = np.clip((chroma - min_chroma) / 20, 0, 1)
        alpha *= color_weight
    white = difference <= low

    # Flood white paper from all four image borders.
    seeds = np.zeros_like(white)
    seeds[0, :] = white[0, :]
    seeds[-1, :] = white[-1, :]
    seeds[:, 0] = white[:, 0]
    seeds[:, -1] = white[:, -1]
    background = ndi.binary_propagation(seeds, structure=CONNECT, mask=white)
    alpha[background] = 0

    # Inspect large connected drawings for enclosed paper. Seed a dense grid
    # inside each bounding box and flood near-white pixels from those seeds.
    labels, _ = ndi.label(alpha > 0.18, structure=CONNECT)
    for box in ndi.find_objects(labels):
        if box is None:
            continue
        height = box[0].stop - box[0].start
        width = box[1].stop - box[1].start
        if width * height <= 600:
            continue
        near_white = difference[box] <= low * 1.6
        grid_seeds = np.zeros_like(near_white)
        grid_seeds[::grid, ::grid] = near_white[::grid, ::grid]
        holes = ndi.binary_propagation(grid_seeds, structure=CONNECT, mask=near_white)
        alpha[box][holes] = 0

    # Relabel after removing paper. Keep a small fringe for soft edges.
    core_mask = alpha > 0.18
    # Dilate for grouping only. The output retains the original
    # ink alpha, so paper in the gaps stays transparent.
    if gap:
        radius = max(1, (gap + 1) // 2)
        yy, xx = np.ogrid[-radius:radius+1, -radius:radius+1]
        disk = xx * xx + yy * yy <= radius * radius
        grouped = ndi.binary_dilation(core_mask, structure=disk)
    else:
        grouped = core_mask
    labels, count = ndi.label(grouped, structure=CONNECT)
    boxes = ndi.find_objects(labels)
    output.mkdir(parents=True, exist_ok=True)
    number = 1
    written = 0
    height, width = alpha.shape
    for label_id, box in enumerate(boxes, 1):
        if box is None or np.count_nonzero((labels[box] == label_id) & core_mask[box]) < min_area:
            continue
        y, x = box
        crop = (slice(max(0, y.start - 2), min(height, y.stop + 2)),
                slice(max(0, x.start - 2), min(width, x.stop + 2)))
        core = labels[crop] == label_id
        fringe = ndi.binary_dilation(core, structure=CONNECT, iterations=2)
        # Exclude neighboring components from the fringe.
        fringe &= (labels[crop] == 0) | core
        a = alpha[crop] * fringe
        # Remove the white matte so edges blend on dark backgrounds too.
        color = (rgb[crop] - (1 - a[..., None]) * paper[crop]) / np.maximum(a[..., None], 1e-6)
        rgba = np.concatenate((np.clip(color, 0, 255), (a * 255)[..., None]), axis=2)
        rgba[a == 0] = 0
        while (output / f"unkown_{number}.png").exists():
            number += 1
        path = output / f"unkown_{number}.png"
        tile = Image.fromarray(np.rint(rgba).astype(np.uint8))
        tile = tile.crop(tile.getbbox())
        if max_size > 0:
            tile.thumbnail((max_size, max_size), Image.Resampling.LANCZOS)
        tile.save(path)
        print(path)
        number += 1
        written += 1
    print(f"Saved {written} image(s).")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("image", type=Path, help="Input paper photo (PNG or JPEG)")
    parser.add_argument("--out", type=Path, default=Path(__file__).resolve().parents[1] / "public" / "assets")
    parser.add_argument("--low", type=float, default=9, help="Paper tolerance; increase for shadows")
    parser.add_argument("--solid", type=float, default=90, help="Contrast needed for opaque pixels")
    parser.add_argument("--min-area", type=int, default=12, help="Minimum component size in pixels")
    parser.add_argument("--grid", type=int, default=8, help="Grid spacing for inner white areas")
    parser.add_argument("--max-size", type=int, default=0, help="Maximum width or height; 0 keeps original size")
    parser.add_argument("--gap", type=int, default=8, help="Approximate pixel tolerance for joining broken lines")
    parser.add_argument("--min-chroma", type=float, default=22, help="Minimum color difference from neutral (higher rejects more shadows)")
    parser.add_argument("--include-neutrals", action="store_true", help="Also retain gray and black drawings")
    args = parser.parse_args()
    extract(args.image, args.out, args.low, args.solid, args.min_area, args.grid, args.max_size, args.min_chroma, not args.include_neutrals, args.gap)


if __name__ == "__main__":
    main()




