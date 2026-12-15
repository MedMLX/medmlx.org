# /// script
# requires-python = ">=3.13"
# dependencies = ["imageio-ffmpeg>=0.6", "nibabel>=5", "numpy>=2", "pillow>=12", "scipy>=1.16"]
# ///
"""Render the homepage Registration card: a wipe from the moving CT to the registered CT.

    uv run docs/hero/render_registration_wipe.py dist/unigradicon-demo/registered/result.json

Reads the same saved uniGradICON run as render_registration.py. Axial, coronal and
sagittal planes through the liver sit side by side; coronal is in the middle, where the
phone layout crops the strip. In each plane a line sweeps across, showing the moving CT
(its own scan, through its own liver) on one side and the registered CT (on the fixed
grid, through the fixed liver) on the other, under the outline of the fixed CT's liver
label. Every plane is framed on its body at one physical scale, in radiological
orientation, with render_registration.py's window, outline and edge fade. Writes
registration-wipe.mp4, its poster (the mid-sweep frame) and registration-wipe-run.json.
"""

import argparse
import json
import os
import subprocess
import tempfile
from pathlib import Path

import imageio_ffmpeg
import numpy as np
from PIL import Image
from render_registration import (
    BODY_HU,
    OUTLINE,
    WINDOW,
    blend,
    canonical,
    gray,
    outline,
    signed_distance,
)
from scipy import ndimage

ASSETS = Path(__file__).resolve().parents[2] / 'site/assets/hero'
NAME = 'registration-wipe'
PANEL = (640, 480)
# The strip is 2400 × 480, the 5:1 of a full homepage row. Panel centers sit under the three
# card columns of the 1200 px container (40 px gaps), at twice the display size.
GAP, MARGIN = 187, 53
SIZE = (3 * PANEL[0] + 2 * GAP + 2 * MARGIN, PANEL[1])
FIELD_MM = (440.0, 330.0)  # 4:3, wide enough for the deepest abdomen in the axial plane
PIECE_FRACTION = 0.02  # body pieces under this share of the largest are the scanner table
TABLE_MM = 1.5  # opening radius: the warp can join the thin table to the back
PADDING_HU = -1500  # below any tissue or air: the scanner's padding outside its reconstruction circle
DISPLAY_MM = FIELD_MM[0] / PANEL[0] / 2  # render at twice the panel, then downsample
PLANES = ('axial', 'coronal', 'sagittal')
FPS = 30
HOLD_MOVING, SWEEP, HOLD_REGISTERED = 0.8, 1.8, 1.2  # seconds; the sweep back mirrors the first
LINE_PX = 3.0
LINE_FADE_PX = 24.0  # the line fades out as it reaches either edge
CRF = 22
COLOR_FILTER = ('scale=out_color_matrix=bt709:out_range=tv,'
                'setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv')


def plane(volume, kind, index):
    """Canonical RAS [x, y, z] to a radiological plane and its (row, column) spacing axes.

    Axial: anterior at top, patient right on image left. Coronal: superior at top, patient
    right on image left. Sagittal: superior at top, anterior on image left.
    """
    if kind == 'axial':
        return np.asarray(volume[:, :, index], dtype=np.float32).T[::-1, ::-1], (1, 0)
    if kind == 'coronal':
        return np.asarray(volume[:, index, :], dtype=np.float32).T[::-1, ::-1], (2, 0)
    return np.asarray(volume[index, :, :], dtype=np.float32).T[::-1, ::-1], (2, 1)


def outside_scan(values, *, registered):
    """Mark voxels with no scan data: scanner padding and, in the registered CT, the zeros
    uniGradICON writes where a fixed voxel maps outside the moving scan (reached from the
    plane's border). They fade like any scan edge instead of drawing a line."""
    values = values.copy()
    values[values < PADDING_HU] = np.nan
    if registered:
        labels, _ = ndimage.label(values == 0)
        border = np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))
        values[np.isin(labels, border[border > 0])] = np.nan
    return values


def shown(volume, kind, index, spacing, *, registered=False):
    """A plane resampled to square display pixels, NaN where the scan has no data."""
    values, (row_axis, col_axis) = plane(volume, kind, index)
    values = outside_scan(values, registered=registered)
    return ndimage.zoom(values, (spacing[row_axis] / DISPLAY_MM, spacing[col_axis] / DISPLAY_MM), order=1)


def frame(values, center):
    """Cut FIELD_MM around center (row, col) in display pixels, padding outside the scan."""
    height, width = round(FIELD_MM[1] / DISPLAY_MM), round(FIELD_MM[0] / DISPLAY_MM)
    top, left = round(center[0] - height / 2), round(center[1] - width / 2)
    out = np.full((height, width), np.nan, dtype=np.float32)
    r0, c0 = max(top, 0), max(left, 0)
    r1, c1 = min(top + height, values.shape[0]), min(left + width, values.shape[1])
    out[r0 - top:r1 - top, c0 - left:c1 - left] = values[r0:r1, c0:c1]
    return out


def body(ct):
    """Pieces above BODY_HU, holes filled, without the thin scanner table."""
    solid = ndimage.binary_opening(ct > BODY_HU, iterations=round(TABLE_MM / DISPLAY_MM))
    labels, count = ndimage.label(solid)
    sizes = ndimage.sum_labels(np.ones_like(labels), labels, index=np.arange(1, count + 1))
    keep = np.flatnonzero(sizes >= PIECE_FRACTION * sizes.max()) + 1
    return ndimage.binary_fill_holes(np.isin(labels, keep))


def body_only(ct):
    """Air outside the body, for display; the saved images are not changed."""
    return np.where(body(ct) | np.isnan(ct), ct, -1000.0).astype(np.float32)


def body_center(ct):
    mask = body(ct)
    rows, cols = np.flatnonzero(mask.any(axis=1)), np.flatnonzero(mask.any(axis=0))
    return (rows[0] + rows[-1]) / 2, (cols[0] + cols[-1]) / 2


def downsample(rgb):
    image = Image.fromarray(np.uint8(np.round(np.clip(rgb, 0, 255))))
    return np.asarray(image.resize(PANEL, Image.Resampling.LANCZOS), dtype=np.float32)


def sweep_positions():
    """Wipe position in [0, 1] per frame: hold, ease across, hold, ease back."""
    def ease(n):
        t = (np.arange(n) + 0.5) / n
        return 0.5 - 0.5 * np.cos(np.pi * t)
    hold_m, sweep, hold_r = (round(s * FPS) for s in (HOLD_MOVING, SWEEP, HOLD_REGISTERED))
    return np.concatenate([np.zeros(hold_m), ease(sweep), np.ones(hold_r), 1 - ease(sweep)])


def compose(panels, position):
    """The strip at one wipe position: registered left of the line, moving to its right."""
    canvas = np.zeros((SIZE[1], SIZE[0], 3), dtype=np.float32)
    width = PANEL[0]
    x = position * width
    cols = np.arange(width) + 0.5
    registered = np.clip(x - cols + 0.5, 0, 1)[None, :, None]
    line = np.clip(LINE_PX / 2 + 0.5 - np.abs(cols - x), 0, 1) * min(1.0, x / LINE_FADE_PX,
                                                                      (width - x) / LINE_FADE_PX)
    for n, (moving, warped) in enumerate(panels):
        left = MARGIN + n * (width + GAP)
        rgb = warped * registered + moving * (1 - registered)
        canvas[:, left:left + width] = blend(rgb, np.broadcast_to(line[None, :], rgb.shape[:2]) * 0.9, OUTLINE)
    return Image.fromarray(np.uint8(np.round(np.clip(canvas, 0, 255))))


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
    centers = {'fixed': np.argwhere(liver_f).mean(axis=0).round().astype(int),
               'moving': np.argwhere(np.asarray(moving_liver.dataobj) > 0).mean(axis=0).round().astype(int)}
    axis = {'axial': 2, 'coronal': 1, 'sagittal': 0}
    fixed_ct, moving_ct, warped_ct = (np.asarray(v.dataobj) for v in (fixed, moving, warped))
    distance = signed_distance(liver_f, spacing_f)

    panels, indices = [], {}
    for kind in PLANES:
        i_f, i_m = int(centers['fixed'][axis[kind]]), int(centers['moving'][axis[kind]])
        indices[kind] = {'fixed': i_f, 'moving': i_m}
        target = shown(fixed_ct, kind, i_f, spacing_f)
        center_f = body_center(target)
        line = outline(frame(shown(distance, kind, i_f, spacing_f), center_f))
        registered = frame(body_only(shown(warped_ct, kind, i_f, spacing_f, registered=True)), center_f)
        before = shown(moving_ct, kind, i_m, spacing_m)
        before = frame(body_only(before), body_center(before))
        panels.append((downsample(blend(gray(before), 0.9 * line, OUTLINE)),
                       downsample(blend(gray(registered), 0.9 * line, OUTLINE))))

    positions = sweep_positions()
    video, poster = ASSETS / f'{NAME}.mp4', ASSETS / f'{NAME}-poster.webp'
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    encode = ['-c:v', 'libx264', '-preset', 'veryslow', '-crf', str(CRF), '-pix_fmt', 'yuv420p',
              '-vf', COLOR_FILTER, '-movflags', '+faststart', '-an', '-map_metadata', '-1']
    with tempfile.TemporaryDirectory() as scratch:
        process = subprocess.Popen(
            [ffmpeg, '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24',
             '-s', f'{SIZE[0]}x{SIZE[1]}', '-r', str(FPS), '-i', '-', *encode,
             str(Path(scratch) / 'out.mp4')], stdin=subprocess.PIPE)
        assert process.stdin is not None
        for position in positions:
            process.stdin.write(compose(panels, position).tobytes())
        process.stdin.close()
        if process.wait() != 0:
            raise RuntimeError('ffmpeg failed')
        os.replace(Path(scratch) / 'out.mp4', video)
    compose(panels, 0.5).save(poster, lossless=True, method=6)

    record = {
        'source': {'dataset': 'HCC-TACE-Seg', 'license': 'CC BY 4.0',
                   'moving': arguments['moving_path'], 'target': arguments['fixed_path']},
        'run': run,
        'display': {
            'renderer': 'docs/hero/render_registration_wipe.py',
            'planes': list(PLANES), 'canonical_indices': indices,
            'plane_rule': 'through the center of each scan\'s own liver label; the registered CT '
                          'uses the fixed indices',
            'framing': 'each plane centered on the body in that plane, at one physical scale',
            'body_mask': f'display only: above {BODY_HU} HU, opened by {TABLE_MM} mm; pieces under '
                         f'{PIECE_FRACTION:.0%} of the largest (the scanner table) shown as air; scanner '
                         'padding and the registered CT\'s out-of-view zeros fade like a scan edge',
            'field_mm': list(FIELD_MM), 'ct_window_hu': list(WINDOW),
            'outline': 'zero level of the fixed liver label\'s in-plane signed distance, holes filled, '
                       'drawn over both sides of the wipe',
            'wipe': {'left_of_line': 'registered CT', 'right_of_line': 'moving CT',
                     'seconds': {'hold_moving': HOLD_MOVING, 'sweep': SWEEP,
                                 'hold_registered': HOLD_REGISTERED, 'sweep_back': SWEEP},
                     'easing': 'half cosine', 'line_px': LINE_PX},
            'layout': {'size_px': list(SIZE), 'panel_px': list(PANEL), 'gap_px': GAP, 'margin_px': MARGIN},
            'orientation': 'radiological: patient right on image left; sagittal anterior on image left',
        },
        'encode': {'codec': 'H.264 (libx264)', 'preset': 'veryslow', 'crf': CRF, 'pix_fmt': 'yuv420p',
                   'fps': FPS, 'frames': len(positions), 'bytes': video.stat().st_size},
        'outputs': {'video': f'site/assets/hero/{NAME}.mp4', 'poster': f'site/assets/hero/{NAME}-poster.webp'},
    }
    (ASSETS / f'{NAME}-run.json').write_text(json.dumps(record, indent=1) + '\n')


if __name__ == '__main__':
    main()
