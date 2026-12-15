# /// script
# requires-python = ">=3.13"
# dependencies = ["nibabel>=5", "numpy>=2", "pillow>=12", "scipy>=1.16"]
# ///
"""Render the uniGradICON views from a saved registration of two public abdominal CTs.

    uv run docs/hero/render_registration.py dist/unigradicon-demo/registered/result.json

The result's folder holds the run's inputs and outputs (the paths in result.json are
relative to its parent). Every view is the coronal plane through the center of a
liver label, at one physical scale and in radiological orientation (patient right on
image left, superior at top), windowed for soft tissue:

- unigradicon-mlx-original.webp: the target CT with the outline of its own liver label;
- unigradicon-mlx-output.webp: the moving CT after registration, on the target's grid,
  with the same outline;
- unigradicon-moving.webp: the moving CT before registration, on its own grid.

The images are read as saved; only display resampling, hole filling of the outline
and the edge fade are applied.
"""

import argparse
import json
from pathlib import Path

import nibabel as nib
import numpy as np
from PIL import Image
from scipy import ndimage

ASSETS = Path(__file__).resolve().parents[2] / 'site/assets/hero'
FRAME = (960, 720)
FIELD_MM = (400.0, 300.0)  # 4:3, wide enough for both abdomens at one scale
DISPLAY_MM = FIELD_MM[0] / FRAME[0] / 2  # render at twice the frame, then downsample
WINDOW = (-160.0, 240.0)
OUTLINE = np.array((255, 255, 255), dtype=np.float64)
FADE_MM = 18.0  # the scan's cut edges fade to black over this distance
BODY_HU = -500


def canonical(path):
    return nib.as_closest_canonical(nib.load(path))


def coronal(volume, y):
    """Canonical RAS [x, y, z] to rows superior first, columns patient right first."""
    return np.asarray(volume[:, y, :], dtype=np.float32).T[::-1, ::-1]


def display_plane(plane, spacing, order=1):
    """Resample a coronal plane (row spacing z, column spacing x) to square display pixels."""
    return ndimage.zoom(plane, (spacing[2] / DISPLAY_MM, spacing[0] / DISPLAY_MM), order=order)


def frame(plane, center):
    """Cut FIELD_MM around center (row, col) in display pixels, padding outside the scan."""
    height, width = (round(FIELD_MM[1] / DISPLAY_MM), round(FIELD_MM[0] / DISPLAY_MM))
    top, left = round(center[0] - height / 2), round(center[1] - width / 2)
    out = np.full((height, width) + plane.shape[2:], np.nan, dtype=np.float32)
    r0, c0 = max(top, 0), max(left, 0)
    r1, c1 = min(top + height, plane.shape[0]), min(left + width, plane.shape[1])
    out[r0 - top:r1 - top, c0 - left:c1 - left] = plane[r0:r1, c0:c1]
    return out


def gray(ct):
    """Soft-tissue window, with an edge fade where the scan's field of view ends."""
    inside = np.isfinite(ct)
    fade = np.clip(ndimage.distance_transform_edt(inside) * DISPLAY_MM / FADE_MM, 0, 1)
    fade = fade * fade * (3 - 2 * fade)
    level = np.clip((np.nan_to_num(ct, nan=WINDOW[0]) - WINDOW[0]) / (WINDOW[1] - WINDOW[0]), 0, 1)
    return np.repeat((level * fade * 255)[..., None], 3, axis=2)


def signed_distance(mask, spacing):
    """In-plane signed distance (mm, positive inside) of each hole-filled axial slice.

    Interpolating it across the thick slices, as the 3D surfaces do, keeps the coronal
    outline from stepping at every slice.
    """
    field = np.full(mask.shape, -20.0, dtype=np.float32)
    for k in np.flatnonzero(mask.any(axis=(0, 1))):
        plane = ndimage.binary_fill_holes(mask[:, :, k])
        inside = ndimage.distance_transform_edt(plane, sampling=spacing[:2])
        outside = ndimage.distance_transform_edt(~plane, sampling=spacing[:2])
        field[:, :, k] = np.clip(inside - outside, -20, 20)
    return field


def outline(distance_mm):
    """An antialiased line about 2 display pixels wide where the signed distance is zero."""
    smooth = ndimage.gaussian_filter(np.nan_to_num(distance_mm, nan=-20.0), 1.5)
    pixels = np.abs(smooth) / (np.hypot(*np.gradient(smooth)) + 1e-6)
    return np.clip(1.6 - pixels, 0, 1)


def blend(rgb, alpha, colour):
    return rgb * (1 - alpha[..., None]) + colour * alpha[..., None]


def save(name, rgb):
    image = Image.fromarray(np.uint8(np.round(np.clip(rgb, 0, 255))))
    image.resize(FRAME, Image.Resampling.LANCZOS).save(ASSETS / f'{name}.webp', lossless=True, method=6)


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('result', type=Path, help='the run record written next to the registration outputs')
    args = parser.parse_args()
    run = json.loads(args.result.read_text())
    if run['module'] != 'unigradicon_mlx.medmlx' or run['result']['details']['variant'] != 'unigradicon':
        raise ValueError('Expected a uniGradICON run record')
    root = args.result.parent.parent
    arguments, outputs = run['arguments'], run['result']['outputs']
    fixed, moving = canonical(root / arguments['fixed_path']), canonical(root / arguments['moving_path'])
    warped = canonical(root / outputs['warped_moving'])
    fixed_liver = canonical(root / arguments['fixed_path'].replace('_ct.', '_liver.'))
    moving_liver = canonical(root / arguments['moving_segmentation_path'])
    if warped.shape != fixed.shape or not np.allclose(warped.affine, fixed.affine, atol=1e-4):
        raise ValueError('The registered image must lie on the target grid')

    spacing_f = np.array(fixed.header.get_zooms()[:3])
    spacing_m = np.array(moving.header.get_zooms()[:3])
    liver_f = np.asarray(fixed_liver.dataobj) > 0
    liver_m = np.asarray(moving_liver.dataobj) > 0
    y_f = round(np.argwhere(liver_f).mean(axis=0)[1])
    y_m = round(np.argwhere(liver_m).mean(axis=0)[1])

    def shown(volume, y, spacing, order=1):
        return display_plane(coronal(volume, y), spacing, order)

    target_ct = shown(np.asarray(fixed.dataobj), y_f, spacing_f)
    body = ndimage.binary_fill_holes(target_ct > BODY_HU)
    rows, cols = np.flatnonzero(body.any(axis=1)), np.flatnonzero(body.any(axis=0))
    center_f = ((rows[0] + rows[-1]) / 2, (cols[0] + cols[-1]) / 2)
    target_liver = frame(shown(signed_distance(liver_f, spacing_f), y_f, spacing_f), center_f)
    target = frame(target_ct, center_f)
    registered = frame(shown(np.asarray(warped.dataobj), y_f, spacing_f), center_f)
    line = outline(target_liver)
    save('unigradicon-mlx-original', blend(gray(target), 0.9 * line, OUTLINE))
    save('unigradicon-mlx-output', blend(gray(registered), 0.9 * line, OUTLINE))

    moving_ct = shown(np.asarray(moving.dataobj), y_m, spacing_m)
    body_m = ndimage.binary_fill_holes(moving_ct > BODY_HU)
    rows, cols = np.flatnonzero(body_m.any(axis=1)), np.flatnonzero(body_m.any(axis=0))
    save('unigradicon-moving', gray(frame(moving_ct, ((rows[0] + rows[-1]) / 2, (cols[0] + cols[-1]) / 2))))

    record = {
        'source': {'dataset': 'HCC-TACE-Seg', 'license': 'CC BY 4.0',
                   'moving': arguments['moving_path'], 'target': arguments['fixed_path']},
        'run': run,
        'display': {
            'renderer': 'docs/hero/render_registration.py', 'plane': 'coronal through each liver label center',
            'canonical_y': {'target': y_f, 'moving': y_m}, 'field_mm': list(FIELD_MM),
            'ct_window_hu': list(WINDOW),
            'outline': 'zero level of the target liver label\'s in-plane signed distance, '
                       'holes filled, interpolated across slices for display',
            'orientation': 'radiological: patient right on image left, superior at top',
        },
    }
    (ASSETS / 'unigradicon-run.json').write_text(json.dumps(record, indent=1) + '\n')


if __name__ == '__main__':
    main()
