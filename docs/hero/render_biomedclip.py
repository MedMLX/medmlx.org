# /// script
# requires-python = ">=3.13"
# dependencies = ["numpy>=2", "pillow>=12", "fonttools[woff]>=4.50"]
# ///
"""Render the BiomedCLIP match grid from a saved zero-shot run.

    uv run docs/hero/render_biomedclip.py dist/biomedclip-demo/scores/result.json

Six public images sit in a row above one cell per (description, image) pair. Each
cell's color is the probability BiomedCLIP gave that description among the six for
that image, as biomedclip_mlx.run returned it; the bright diagonal is each image
matched to its own description. The images are the run's inputs, scaled to fit their
tiles. Writes featured-biomedclip.webp (960 × 720) for the model page and
biomedclip-matrix.webp (2:1) for the README and Hugging Face examples.
"""

import argparse
import io
import json
from pathlib import Path

import numpy as np
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / 'site/assets'
# The radiomics thumbnail's sequential palette. Zero maps above black so empty cells
# still read as cells on the black canvas.
MAGMA = np.array([(0, 0, 4), (40, 11, 84), (101, 21, 110), (159, 42, 99), (212, 72, 66),
                  (245, 125, 21), (250, 193, 39), (252, 255, 164)], dtype=np.float64)
FLOOR = 0.1
LAYOUTS = {
    # name: canvas (2x the displayed size), font size, cell height
    'featured-biomedclip': {'canvas': (1920, 1440), 'font': 38, 'cell': 150, 'final': (960, 720)},
    'biomedclip-matrix': {'canvas': (2400, 1200), 'font': 40, 'cell': 108, 'final': (2400, 1200)},
}
MARGIN, GAP, TILE_GAP, LABEL_GAP = 64, 6, 26, 28
# Each input image: where it came from, its license, and the display steps that made the PNG.
CC0, CC_BY = 'CC0 1.0', 'CC BY 4.0'
SOURCES = {
    'chest_xray.png': {'origin': 'https://commons.wikimedia.org/wiki/File:Normal_posteroanterior_(PA)_chest_radiograph_(X-ray).jpg',
                       'author': 'Mikael Häggström', 'license': CC0},
    'dermoscopy.png': {'origin': 'https://api.isic-archive.com/api/v2/images/ISIC_0000000/',
                       'author': 'ISIC Archive', 'license': CC0},
    'ct_abdomen.png': {'origin': 'https://doi.org/10.7937/TCIA.5FNA-0924', 'author': 'HCC-TACE-Seg, case HCC_063',
                       'license': CC_BY, 'display': 'axial slice 52 of the canonical volume, -160 to 240 HU, '
                                                    'black outside the body'},
    'mri_brain.png': {'origin': 'https://openneuro.org/datasets/ds000001', 'author': 'OpenNeuro ds000001, sub-01 T1w',
                      'license': CC0, 'display': 'axial slice 105 of the canonical volume, black outside the head'},
    'ultrasound.png': {'origin': 'https://commons.wikimedia.org/wiki/File:Ultrasonography_of_sludge_and_gallstones.jpg',
                       'author': 'Mikael Häggström', 'license': CC0},
    'microscopy.png': {'origin': 'https://github.com/CellProfiler/examples/tree/ab40cbdb6068b04a7e02a0a3e08042b37433a97c/ExampleHuman',
                       'author': 'CellProfiler ExampleHuman, AS_09125_050116030001_D03f00d0.tif',
                       'license': CC0, 'display': 'TIFF converted to 8-bit PNG'},
}


def font(size):
    """IBM Plex Sans from the site's web font, uncompressed for FreeType."""
    face = TTFont(ASSETS / 'fonts/plex-sans-regular.woff2')
    face.flavor = None
    data = io.BytesIO()
    face.save(data)
    data.seek(0)
    return ImageFont.truetype(data, size)


def colour(probability):
    stops = np.linspace(0, 1, len(MAGMA))
    value = FLOOR + (1 - FLOOR) * probability
    return tuple(round(np.interp(value, stops, MAGMA[:, c])) for c in range(3))


def render(name, layout, images, texts, scores):
    width, height = layout['canvas']
    count = len(images)
    typeface = font(layout['font'])
    # The label column is as wide as the longest description, so it keeps the margin.
    grid_left = MARGIN + max(typeface.getlength(text) for text in texts) + LABEL_GAP
    cell_w = (width - grid_left - MARGIN - GAP * (count - 1)) / count
    tile = int(cell_w)
    cell_h = layout['cell']
    grid_h = count * cell_h + GAP * (count - 1)
    top = (height - (tile + TILE_GAP + grid_h)) // 2
    canvas = Image.new('RGB', (width, height))
    draw = ImageDraw.Draw(canvas)
    for j, image in enumerate(images):
        x = round(grid_left + j * (cell_w + GAP))
        fitted = image.convert('RGB')
        fitted.thumbnail((tile, tile), Image.Resampling.LANCZOS)
        canvas.paste(fitted, (x + (tile - fitted.width) // 2, top + (tile - fitted.height) // 2))
    grid_top = top + tile + TILE_GAP
    for i, text in enumerate(texts):
        y = grid_top + i * (cell_h + GAP)
        # Right-align each description to the grid, centered on its row.
        draw.text((grid_left - LABEL_GAP, y + cell_h / 2), text, font=typeface, fill=(236, 236, 236), anchor='rm')
        for j in range(count):
            x = grid_left + j * (cell_w + GAP)
            draw.rectangle((round(x), y, round(x + cell_w) - 1, y + cell_h - 1), fill=colour(scores[j][i]))
    final = canvas.resize(layout['final'], Image.Resampling.LANCZOS)
    final.save(ASSETS / 'hero' / f'{name}.webp', lossless=True, method=6)


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('result', type=Path, help='result.json written next to the run outputs')
    args = parser.parse_args()
    run = json.loads(args.result.read_text())
    if run['module'] != 'biomedclip_mlx.medmlx':
        raise ValueError('Expected a BiomedCLIP run record')
    root = args.result.parent.parent
    texts = run['arguments']['texts']
    paths = run['arguments']['image_paths']
    predictions = run['result']['details']['predictions']
    if [p['image'] for p in predictions] != [Path(p).name for p in paths]:
        raise ValueError('Predictions must follow the input order')
    scores = [[p['scores'][t] for t in texts] for p in predictions]
    images = [Image.open(root / p) for p in paths]
    for name, layout in LAYOUTS.items():
        render(name, layout, images, texts, scores)
    record = {
        'source': [{'image': Path(p).name, **SOURCES[Path(p).name]} for p in paths],
        'run': run,
        'display': {'renderer': 'docs/hero/render_biomedclip.py',
                    'cell_colour': 'magma of the per-image probability over the six descriptions, '
                                   f'offset by {FLOOR} so zero stays above black'},
    }
    (ASSETS / 'hero/biomedclip-run.json').write_text(json.dumps(record, indent=1) + '\n')


if __name__ == '__main__':
    main()
