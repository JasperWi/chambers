# Glyph

A text-free, branching puzzle game built with React and Vite.

## Run locally

```sh
npm install
npm run dev
```

Open the URL printed by Vite. The debugger is at `/debug.html`.

## Build

```sh
npm run build
npm run preview
```

Deploy the contents of `dist` to GitHub Pages. Vite uses relative asset paths, including for repository subpaths.

## State and debugging

Both React pages use the same puzzle definitions and state store. Open the game and debugger in the same browser and origin to synchronize progress across tabs. The debugger shows the full decision graph, current node, path and attempts.

Progress is stored in browser local storage. There is no server or cross-device database. The debugger and answers are public if deployed alongside the game.

## Edit puzzles

Each stage is a class in `src/stages/`, registered in `src/stages/index.js`. Put links in `src/connections.js`. Use `solved` for a normal puzzle and zero-based option indices for a choice. Unconnected solved stages end the run.

Stages can override `accepts(index, memory)` and `writeMemory(memory, index)`. The latter runs on success and returns an object merged into working memory. For example, return `{ hasKey: true }` to record a key. Later stages can read `memory.hasKey`. Restart clears memory, and debugger Back restores the previous snapshot.

Edit `src/Glyph.jsx` for drawings. Answer indices start at zero.

## Extract drawings from a paper photo

Install Python dependencies and run the extractor.

```sh
python -m pip install -r scripts/requirements.txt
python scripts/extract_png.py photo.png
```

Transparent PNGs are saved to `public/assets/unkown_1.png`, `unkown_2.png`, etc. Existing files are preserved. Rename them when ready and load them in React using the asset URL, for example `${import.meta.env.BASE_URL}assets/your-name.png`.

The extractor estimates the paper color, removes white with a soft alpha fade, and separates connected drawings. For bounding boxes over 600 pixels in area, it also flood-fills near-white regions from a dense grid to remove enclosed paper. Output is cropped and reduced to at most 32 pixels per side by default.

```sh
python scripts/extract_png.py photo.png --max-size 0 --out public/assets
python scripts/extract_png.py photo.png --low 16 --solid 100 --grid 4
```

Use `--max-size 0` to retain original pixel dimensions. Increase `--low` for uneven paper or shadows. Adjust `--min-area` to filter small specks. Separate strokes produce separate files, while touching shapes may merge. Review results for strongly shadowed photos.

## Paper background

The app repeats a pre-generated 512 × 512 WebP paper tile. It uses no runtime noise generation, animation, or canvas. The tile is approximately 17 KiB.

Regenerate it with

```sh
python scripts/generate_paper.py
python scripts/generate_paper.py --seed 15 --size 768
```

The generator uses the Python dependencies listed in `scripts/requirements.txt`. Adjust the paper color and noise strengths in `scripts/generate_paper.py`, or change tile sizing in `style.css`.


JPEG photos also work, including `.jpg` and `.jpeg` files.

```sh
python scripts/extract_png.py photo.jpg
```

Outputs remain transparent PNGs.

### Color filtering

The extractor now keeps colored ink by default and rejects neutral gray and black. For photos with tinted shadows, increase the threshold.

```sh
python scripts/extract_png.py photo.jpg --min-chroma 35
```

For faint colored ink, try `--min-chroma 12`. Use `--include-neutrals` to keep black and gray drawings too.


## Labyrinth Run character sprites

The unnamed character images were renamed to `dir_character_XX_ABC_Y.png`, retaining their original numeric suffixes. Replace `XX` with `N`, `NE`, `E`, `SE`, `S`, `SW`, `W`, or `NW`. Replace `ABC` with the animation frame letter, such as `A`, `B`, or `C`.

Examples include `dir_character_NE_A_1.png` and `dir_character_NE_B_2.png`. Frames are sorted by letter and suffix. The Vite plugin discovers renamed files automatically in development and at build time. Until renamed, placeholder images cycle as a fallback.
