"""Generate a seamless, lightweight paper texture for the app."""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi


def make_paper(size=512, seed=42):
    rng = np.random.default_rng(seed)
    grain = rng.normal(0, 1, (size, size)).astype(np.float32)
    tone = grain * 0.7
    # Periodic noise avoids seams when the tile repeats.
    for scale, strength in [(0.75, 1.05), (5, 0.45), (24, 0.18), (65, 0.10)]:
        layer = ndi.gaussian_filter(rng.normal(size=(size, size)).astype(np.float32),
                                    scale, mode="wrap")
        tone += layer / max(float(layer.std()), 1e-6) * strength

    # Short, faint fibers, wrapped across the tile edges.
    fibers = Image.new("L", (size, size), 128)
    draw = ImageDraw.Draw(fibers)
    for _ in range(size * size // 75):
        x, y = rng.uniform(0, size, 2)
        angle = rng.uniform(0, 2 * np.pi)
        length = rng.uniform(2, 7)
        dx, dy = np.cos(angle) * length, np.sin(angle) * length
        shade = int(rng.integers(108, 125))
        for ox in (-size, 0, size):
            for oy in (-size, 0, size):
                draw.line((x + ox, y + oy, x + dx + ox, y + dy + oy), fill=shade)
    fiber_tone = np.asarray(fibers, dtype=np.float32) - 128
    tone += ndi.gaussian_filter(fiber_tone, 0.3, mode="wrap") * 0.32
    # Warm neutral paper with very restrained variation.
    rgb = np.array([252, 252, 250], dtype=np.float32) + tone[..., None]
    return Image.fromarray(np.clip(np.rint(rgb), 0, 255).astype(np.uint8))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--size", type=int, default=512)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--out", type=Path, default=Path(__file__).resolve().parents[1] / "public/assets/paper.webp")
    parser.add_argument("--variants", action="store_true", help="Also generate the three Star Chasing paper layers")
    args = parser.parse_args()
    if args.size < 64:
        parser.error("--size must be at least 64")
    args.out.parent.mkdir(parents=True, exist_ok=True)
    make_paper(args.size, args.seed).save(args.out, "WEBP", quality=95, method=6)
    if args.variants:
        for i, seed in enumerate((73, 109, 211), 1):
            target = args.out.with_name(f"{args.out.stem}_{i}.webp")
            make_paper(args.size, seed).save(target, "WEBP", quality=95, method=6)
    print(f"Saved {args.out} ({args.out.stat().st_size / 1024:.1f} KiB)")


if __name__ == "__main__":
    main()

