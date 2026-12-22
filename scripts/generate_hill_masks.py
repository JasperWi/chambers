"""Generate bottom-filled occlusion masks for Flyover hill drawings."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

ASSETS = Path(__file__).resolve().parents[1] / "public" / "assets"


def make_mask(image):
    alpha = np.asarray(image.convert("RGBA"))[..., 3]
    h, w = alpha.shape
    ink = alpha > 35
    columns = np.flatnonzero(ink.any(axis=0))
    if not len(columns):
        return Image.new("L", (w, h))
    # Seal small breaks and extend the lowest contour to both image edges.
    bottom = h - 1 - np.argmax(ink[::-1, columns], axis=0)
    contour = np.rint(np.interp(np.arange(w), columns, bottom)).astype(int)
    barrier = Image.new("L", (w + 4, h + 4))
    draw = ImageDraw.Draw(barrier)
    points = [(0, int(contour[0]) + 2)]
    points += [(x + 2, int(y) + 2) for x, y in enumerate(contour)]
    points.append((w + 3, int(contour[-1]) + 2))
    draw.line(points, fill=255, width=2)
    blocked = np.asarray(barrier) > 0
    seeds = np.zeros_like(blocked)
    seeds[-1, (w + 4) // 2] = True
    filled = ndi.binary_propagation(seeds, mask=~blocked)
    filled = (filled | blocked)[2:h + 2, 2:w + 2]
    return Image.fromarray((filled * 255).astype(np.uint8))


if __name__ == "__main__":
    for path in sorted(ASSETS.glob("hills_normal_*.png")):
        number = path.stem.rsplit("_", 1)[1]
        with Image.open(path) as image:
            mask = make_mask(image)
        mask.save(ASSETS / f"hill_mask_{number}.png", optimize=True)
