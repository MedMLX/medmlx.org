# /// script
# requires-python = ">=3.13"
# dependencies = ["numpy>=2", "nibabel>=5", "pillow>=12"]
# ///
"""Render the Radiomics thumbnail for the Models list: a CT plane with two feature maps above it.

Run after docs/hero/compute_radiomics_features.py:
    uv run docs/hero/render_radiomics_thumb.py

The CT plane lies at the bottom, then the GLRLM run-entropy and first-order
entropy maps computed over the body, as tilted layers. Display transforms only:
the CT window, a magma palette over each map's 2nd to 98th percentile inside
the body, resampling and the layer projection. Feature values are never edited.
"""

import json
from pathlib import Path

import nibabel as nib
import numpy as np
from PIL import Image
from still_frame import save_catalog_still

ROOT = Path(__file__).resolve().parents[2]
RUN_DIR = ROOT / 'dist/radiomics-features-demo'
OUT = ROOT / 'site/assets/hero/catalog-mlxradiomics.webp'
SIZE = (1296, 972)        # 432 CSS pixels at 3x pixel density
WINDOW_HU = (-160, 240)  # the Radiomics loop's soft-tissue window
LAYERS = ('original_glrlm_RunEntropy', 'original_firstorder_Entropy')  # bottom to top, above the CT
MAGMA = np.array([(0, 0, 4), (40, 11, 84), (101, 21, 110), (159, 42, 99), (212, 72, 66),
                  (245, 125, 21), (250, 193, 39), (252, 255, 164)], dtype=np.float64)
SHEET_PX = 1080           # layer width before the projection
LAYER_STEP_PX = 150       # vertical gap between layers
MARGIN = 0.03


def read_plane(path):
    """The stored axial plane in display orientation, as render_radiomics_features.py reads it."""
    array = np.asarray(nib.load(path).dataobj)
    if array.ndim != 3 or array.shape[2] != 1:
        raise ValueError(f'Expected one axial plane: {path}')
    return array[:, :, 0].T.astype(np.float64)


def magma(values):
    stops = np.linspace(0, 1, len(MAGMA))
    return np.stack([np.interp(values, stops, MAGMA[:, channel]) for channel in range(3)], axis=-1)


def layer(rgb):
    """Project one panel as a sheet seen from above: turned 45 degrees and flattened by half."""
    image = Image.fromarray(np.uint8(np.clip(rgb, 0, 255)))
    image = image.resize((SHEET_PX, round(SHEET_PX * image.height / image.width)), Image.LANCZOS).convert('RGBA')
    # Transparent outside the body, so each layer keeps the body's outline.
    image.putalpha(Image.fromarray(np.uint8((np.asarray(image.convert('RGB')).max(axis=2) > 3) * 255)))
    image = image.rotate(45, expand=True, resample=Image.BICUBIC)
    return image.resize((image.width, image.height // 2), Image.LANCZOS)


def main():
    compute = json.loads((RUN_DIR / 'compute.json').read_text())
    ct = read_plane(RUN_DIR / 'ct.nii.gz')
    body = read_plane(RUN_DIR / 'body.nii.gz') == 1
    rows, cols = np.nonzero(body)
    crop = (slice(rows.min() - 6, rows.max() + 7), slice(cols.min() - 6, cols.max() + 7))

    low, high = WINDOW_HU
    gray = np.repeat((np.clip((ct - low) / (high - low), 0, 1) * 255)[..., None], 3, axis=2)
    gray[~body] = 0
    panels = [gray]
    for key in LAYERS:
        values = read_plane(ROOT / compute['body_maps'][key]['local_artifact'])
        lo, hi = np.percentile(values[body], [2, 98])
        rgb = np.zeros(ct.shape + (3,))
        rgb[body] = magma(np.clip((values - lo) / (hi - lo), 0, 1))[body]
        panels.append(rgb)

    sheets = [layer(panel[crop]) for panel in panels]
    canvas = Image.new('RGBA', (sheets[0].width, sheets[0].height + (len(sheets) - 1) * LAYER_STEP_PX), (0, 0, 0, 255))
    for n, sheet in enumerate(sheets):
        canvas.alpha_composite(sheet, (0, (len(sheets) - 1 - n) * LAYER_STEP_PX))
    stack = canvas.convert('RGB')
    lit = np.asarray(stack).max(axis=2) > 8
    rows, cols = np.flatnonzero(lit.any(axis=1)), np.flatnonzero(lit.any(axis=0))
    stack = stack.crop((cols[0], rows[0], cols[-1] + 1, rows[-1] + 1))
    scale = min(SIZE[0] * (1 - 2 * MARGIN) / stack.width, SIZE[1] * (1 - 2 * MARGIN) / stack.height)
    stack = stack.resize((round(stack.width * scale), round(stack.height * scale)), Image.LANCZOS)
    thumb = Image.new('RGB', SIZE)
    thumb.paste(stack, ((SIZE[0] - stack.width) // 2, (SIZE[1] - stack.height) // 2))
    save_catalog_still(thumb, OUT)
    print(f'wrote {OUT.name} ({OUT.stat().st_size} bytes)')


if __name__ == '__main__':
    main()
