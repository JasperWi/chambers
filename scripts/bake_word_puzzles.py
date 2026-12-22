"""Bake transparent word images from the horizontal pen-line textures."""
import argparse
import random
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageChops

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "public/assets"


def bake(word, font_path, seed):
    rng = random.Random(seed)
    size = 768, 256
    font = ImageFont.truetype(str(font_path), 210)
    mask = Image.new("L", size)
    draw = ImageDraw.Draw(mask)
    for i, char in enumerate(word):
        box = draw.textbbox((0, 0), char, font=font)
        x = (i + .5) * size[0] / len(word) - (box[0] + box[2]) / 2
        y = size[1] / 2 - (box[1] + box[3]) / 2
        draw.text((x, y), char, font=font, fill=255, stroke_width=2)
    lines = [Image.open(p).convert("RGBA") for p in sorted(ASSETS.glob("horizontal_line_*.png"))]
    if not lines:
        raise ValueError("No horizontal line textures found")
    ink = Image.new("RGBA", size)
    for y in range(0, size[1], 5):
        x = -rng.randrange(80)
        while x < size[0]:
            line = rng.choice(lines)
            width = rng.randint(55, 105)
            line = line.resize((width, rng.randint(4, 7)), Image.Resampling.LANCZOS)
            ink.alpha_composite(line, (x, y))
            x += width - 1
    # A faint pen-coloured underprint keeps the small strokes legible.
    under = Image.new("RGBA", size, (79, 87, 150, 100))
    ink = Image.alpha_composite(under, ink)
    ink.putalpha(ImageChops.multiply(ink.getchannel("A"), mask))
    return ink


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--font", type=Path, default=Path("C:/Windows/Fonts/msjhbd.ttc"))
    args = parser.parse_args()
    for name, word in (("name", "黃子瑜"), ("cute", "超可愛")):
        for variant in range(3):
            image = bake(word, args.font, 100 + variant)
            image.save(ASSETS / f"word_{name}_{variant}.webp", lossless=True, method=6)


if __name__ == "__main__":
    main()
