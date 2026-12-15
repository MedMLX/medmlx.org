# /// script
# requires-python = ">=3.13"
# dependencies = ["nibabel>=5", "numpy>=2", "pillow>=12", "scipy>=1.16", "imageio-ffmpeg>=0.6"]
# ///
"""Render the nnInteractive prompt slice: one click, one box and the two masks they gave.

    uv run docs/hero/render_prompt_slice.py --ct dist/nninteractive-demo/hcc_063_ct.nii.gz \\
        --run dist/nninteractive-demo/liver/result.json dist/nninteractive-demo/tumor/result.json

Each run is one nninteractive_mlx.medmlx call with its own prompt, recorded in its
result.json. The image is the axial slice that holds both prompts, framed and windowed
as the nninteractive-slices stack frames it, with each mask as a translucent fill and a
solid outline in the stack's colors. The click is a dot and the box its outline, both in
the MedSAM box color. Display transforms only; the masks are never edited.
"""

import argparse
import json
from pathlib import Path

import nibabel as nib
import numpy as np
from anatomy import lookup
from PIL import Image, ImageDraw
from render_slice_stacks import CANVAS, FILL, MARGIN, STACKS, body_mask, display
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / 'site/assets/hero'
STACK = STACKS['nninteractive-slices']
COLOURS = {'liver': lookup('liver'), 'liver tumor': STACK['colours']['liver tumor']}
PROMPT_RGB = (86, 196, 214)   # render_featured.py's MedSAM box color
DOT_RADIUS, BOX_WIDTH, SUPERSAMPLE = 9, 4, 4


def display_index(image, voxel):
    """Native voxel [i, j, k] as (slice, row, column) of display(as_closest_canonical(image))."""
    ornt = nib.orientations.io_orientation(image.affine)
    to_canonical = np.linalg.inv(nib.orientations.inv_ornt_aff(ornt, image.shape[:3]))
    x, y, z = np.rint(to_canonical @ [*voxel, 1])[:3].astype(int)
    shape = nib.orientations.apply_orientation(np.empty(image.shape[:3], dtype=bool), ornt).shape
    return shape[2] - 1 - z, shape[1] - 1 - y, shape[0] - 1 - x


def prompt_of(run):
    """The run's one prompt as ('point', voxel) or ('box', ranges)."""
    arguments = run['arguments']
    if 'points_voxels' in arguments:
        (point,), (label,) = arguments['points_voxels'], arguments['point_labels']
        if label != 1:
            raise ValueError('Expected one positive click')
        return 'point', point
    (prompt,) = arguments['prompts']
    if prompt['label'] != 1 or 'box' not in prompt:
        raise ValueError('Expected one positive box')
    return 'box', prompt['box']


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('--ct', type=Path, required=True)
    parser.add_argument('--run', type=Path, nargs=2, required=True, metavar=('LIVER', 'TUMOR'),
                        help='result.json of the click run, then of the box run')
    args = parser.parse_args()
    native = nib.load(args.ct)
    ct = display(nib.as_closest_canonical(native)).astype(np.float32)
    spacing = [float(z) for z in nib.as_closest_canonical(native).header.get_zooms()[:3]]
    runs = [json.loads(path.read_text()) for path in args.run]
    masks, prompts = [], []
    for path, run, name in zip(args.run, runs, COLOURS, strict=True):
        if run['module'] != 'nninteractive_mlx.medmlx':
            raise ValueError(f'{path} is not an nnInteractive run')
        mask = nib.load(path.parent.parent / run['result']['outputs']['mask'])
        if mask.shape != native.shape or not np.allclose(mask.affine, native.affine, atol=1e-4):
            raise ValueError(f'{name} mask and CT must share one voxel grid')
        masks.append(display(nib.as_closest_canonical(mask)) > 0)
        prompts.append(prompt_of(run))

    kind, point = prompts[0]
    k, row, col = display_index(native, point)
    corners = [display_index(native, [r[0] for r in prompts[1][1]]),
               display_index(native, [r[1] - 1 for r in prompts[1][1]])]
    if kind != 'point' or prompts[1][0] != 'box' or {c[0] for c in corners} != {k}:
        raise ValueError('Expected a click and a one-slice box on the same slice')
    rows = sorted(c[1] for c in corners)
    cols = sorted(c[2] for c in corners)

    # The stack's framing: the body on this slice, padded by 3%, at MARGIN of the canvas.
    body = body_mask(ct[k])
    r_any, c_any = np.flatnonzero(body.any(axis=1)), np.flatnonzero(body.any(axis=0))
    pad_r, pad_c = round(0.03 * body.shape[0]), round(0.03 * body.shape[1])
    r0, r1 = max(r_any[0] - pad_r, 0), min(r_any[-1] + 1 + pad_r, body.shape[0])
    c0, c1 = max(c_any[0] - pad_c, 0), min(c_any[-1] + 1 + pad_c, body.shape[1])
    physical = ((c1 - c0) * spacing[0], (r1 - r0) * spacing[1])
    scale = min(CANVAS[0] * MARGIN / physical[0], CANVAS[1] * MARGIN / physical[1])
    size = (round(physical[0] * scale), round(physical[1] * scale))
    offset = ((CANVAS[0] - size[0]) // 2, (CANVAS[1] - size[1]) // 2)
    sx, sy = size[0] / (c1 - c0), size[1] / (r1 - r0)

    low, high = STACK['window']
    gray = np.clip((ct[k, r0:r1, c0:c1] - low) / (high - low), 0, 1)
    gray[~body[r0:r1, c0:c1]] = 0
    rgb = np.asarray(Image.fromarray(np.uint8(np.round(gray * 255))).resize(size, Image.LANCZOS),
                     dtype=np.float64)[:, :, None].repeat(3, axis=2)
    for mask, colour in zip(masks, COLOURS.values(), strict=True):
        indicator = mask[k, r0:r1, c0:c1].astype(np.float32)
        shown = np.asarray(Image.fromarray(indicator).resize(size, Image.BILINEAR)) >= 0.5
        edge = shown & ~ndimage.binary_erosion(shown, iterations=2)
        rgb[shown] = (1 - FILL) * rgb[shown] + FILL * np.asarray(colour, dtype=np.float64)
        rgb[edge] = colour
    canvas = Image.new('RGB', CANVAS)
    canvas.paste(Image.fromarray(np.uint8(np.round(rgb))), offset)

    # Prompts drawn at SUPERSAMPLE x and reduced, so their edges are antialiased.
    layer = Image.new('L', (CANVAS[0] * SUPERSAMPLE, CANVAS[1] * SUPERSAMPLE))
    draw = ImageDraw.Draw(layer)
    s = SUPERSAMPLE
    cx, cy = offset[0] + (col - c0 + 0.5) * sx, offset[1] + (row - r0 + 0.5) * sy
    draw.ellipse([(cx - DOT_RADIUS) * s, (cy - DOT_RADIUS) * s, (cx + DOT_RADIUS) * s, (cy + DOT_RADIUS) * s],
                 fill=255)
    # Voxels cols[0]..cols[1] span the edges cols[0] to cols[1] + 1.
    box = [offset[0] + (cols[0] - c0) * sx, offset[1] + (rows[0] - r0) * sy,
           offset[0] + (cols[1] + 1 - c0) * sx, offset[1] + (rows[1] + 1 - r0) * sy]
    draw.rectangle([v * s for v in box], outline=255, width=BOX_WIDTH * s)
    alpha = layer.resize(CANVAS, Image.LANCZOS)
    canvas.paste(Image.new('RGB', CANVAS, PROMPT_RGB), mask=alpha)
    canvas.save(ASSETS / 'nninteractive-prompts.webp', quality=88, method=6)

    record = {
        'method': 'nninteractive-mlx: one click for the liver and one box for the tumor, '
                  'each its own run, shown on the slice that holds both prompts',
        'source': STACK['source'],
        'runs': runs,
        'display': {'renderer': 'docs/hero/render_prompt_slice.py', 'slice': int(k),
                    'native_slice': int(point[2]), 'ct_window_hu': list(STACK['window']),
                    'crop_rows_cols': [int(r0), int(r1), int(c0), int(c1)], 'canvas_px': list(CANVAS),
                    'fill_opacity': FILL, 'outline_px': 2,
                    'colours': {name: list(c) for name, c in COLOURS.items()}, 'prompt_rgb': list(PROMPT_RGB),
                    'mask_resampling': 'bilinear indicator, thresholded at 0.5; masks not edited',
                    'orientation': 'radiological: patient right on image left, anterior at top'},
    }
    (ASSETS / 'nninteractive-prompts-run.json').write_text(json.dumps(record, indent=1) + '\n')
    print(f'slice {k}: click at row {row}, col {col}; box rows {rows}, cols {cols}')


if __name__ == '__main__':
    main()
