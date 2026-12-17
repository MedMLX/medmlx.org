# /// script
# requires-python = ">=3.13"
# dependencies = ["imageio-ffmpeg>=0.6", "nibabel>=5", "numpy>=2", "pillow>=12", "scipy>=1.16"]
# ///
"""Render the homepage Registration card: the moving CT flowing onto the fixed CT under a tissue grid.

    uv run docs/hero/render_registration_morph.py dist/unigradicon-demo/registered/result.json

Reads the same saved uniGradICON run as render_registration.py. Axial, coronal and sagittal
planes through the fixed liver sit side by side; coronal is in the middle, where the phone
layout crops the strip. Frame t samples the moving CT at fixed point + t × displacement, so
t = 0 is the moving scan where the scanner put it and t = 1 reproduces warped_moving (checked
below). The frames in between scale the model's displacement for display; they are not model
outputs. A faint grid drawn at fixed millimeters in the moving scan's own coordinates rides
with the tissue, so it starts square and bends as the scan deforms. The fixed CT's liver outline
stays put on top. Writes registration-morph.mp4, its poster (the registered frame) and
registration-morph-run.json.
"""

import argparse
import json
import os
import subprocess
import tempfile
from pathlib import Path

import imageio_ffmpeg
import nibabel as nib
import numpy as np
from PIL import Image
from render_registration import BODY_HU, WINDOW, blend, canonical, gray, signed_distance
from scipy import ndimage

ASSETS = Path(__file__).resolve().parents[2] / 'site/assets/hero'
NAME = 'registration-morph'
PANEL = (640, 480)
# The strip is 2400 × 480, the 5:1 of a full homepage row. Panel centers sit under the three
# card columns of the 1200 px container (40 px gaps), at twice the display size.
GAP, MARGIN = 187, 53
SIZE = (3 * PANEL[0] + 2 * GAP + 2 * MARGIN, PANEL[1])
FIELD_MM = (340.0, 255.0)  # 4:3 around the fixed liver: the whole liver and its neighbors
DISPLAY_MM = FIELD_MM[0] / PANEL[0] / 2  # render at twice the panel, then downsample
EDGE_PX = 44  # panel edges fade to black over this many panel pixels
PIECE_FRACTION = 0.02  # body pieces under this share of the largest are the scanner table
TABLE_MM = 1.5  # opening radius: the warp can join the thin table to the back
PADDING_HU = -1500  # below any tissue or air: the scanner's padding outside its reconstruction circle
PLANES = ('axial', 'coronal', 'sagittal')
AXIS = {'axial': 2, 'coronal': 1, 'sagittal': 0}
# (row, column) canonical axes of each displayed plane, and its in-plane grid axes.
PLANE_AXES = {'axial': (1, 0), 'coronal': (2, 0), 'sagittal': (2, 1)}
ACCENT = np.array((255, 102, 125), dtype=np.float64)  # --action-accent in site/styles.css
WHITE = np.array((255, 255, 255), dtype=np.float64)
GRID_MM, GRID_PX, GRID_ALPHA = 22.0, 1.6, 0.32
OUTLINE_PX = 5.0
FPS = 30
HOLD_MOVING, MORPH, HOLD_REGISTERED, MORPH_BACK = 0.7, 2.2, 1.6, 1.3  # seconds
MAX_T1_ERROR_HU = 0.5  # t = 1 must reproduce the saved warped_moving
CRF = 22
COLOR_FILTER = ('scale=out_color_matrix=bt709:out_range=tv,'
                'setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv')


def orient(values):
    """A canonical RAS plane (first index, second index) to radiological display rows and columns.

    Axial: anterior at top, patient right on image left. Coronal: superior at top, patient
    right on image left. Sagittal: superior at top, anterior on image left.
    """
    return values.swapaxes(0, 1)[::-1, ::-1]


def to_display(values, kind, spacing):
    """Resample an oriented plane (and any trailing channels) to square display pixels."""
    rows, cols = PLANE_AXES[kind]
    zoom = (spacing[rows] / DISPLAY_MM, spacing[cols] / DISPLAY_MM) + (1,) * (values.ndim - 2)
    return ndimage.zoom(values, zoom, order=1)


def crop(values, center):
    """Cut FIELD_MM around center (row, col) in display pixels, NaN outside the plane."""
    height, width = round(FIELD_MM[1] / DISPLAY_MM), round(FIELD_MM[0] / DISPLAY_MM)
    top, left = round(center[0] - height / 2), round(center[1] - width / 2)
    out = np.full((height, width) + values.shape[2:], np.nan, dtype=np.float32)
    r0, c0 = max(top, 0), max(left, 0)
    r1, c1 = min(top + height, values.shape[0]), min(left + width, values.shape[1])
    out[r0 - top:r1 - top, c0 - left:c1 - left] = values[r0:r1, c0:c1]
    return out


def body(ct):
    """Pieces above BODY_HU, holes filled, without the thin scanner table."""
    solid = ndimage.binary_opening(ct > BODY_HU, iterations=round(TABLE_MM / DISPLAY_MM))
    labels, count = ndimage.label(solid)
    if count == 0:
        return solid
    sizes = ndimage.sum_labels(np.ones_like(labels), labels, index=np.arange(1, count + 1))
    keep = np.flatnonzero(sizes >= PIECE_FRACTION * sizes.max()) + 1
    return ndimage.binary_fill_holes(np.isin(labels, keep))


def body_only(ct):
    """Air outside the body, for display; the saved images are not changed."""
    return np.where(body(ct) | np.isnan(ct), ct, -1000.0).astype(np.float32)


def grid_alpha(coords, axes):
    """Antialiased lines where a moving-space coordinate (mm) is a multiple of GRID_MM."""
    alpha = np.zeros(coords.shape[:2], np.float32)
    for axis in axes:
        values = np.nan_to_num(coords[..., axis])
        offset = np.abs(values / GRID_MM - np.round(values / GRID_MM)) * GRID_MM
        mm_per_px = np.hypot(*np.gradient(values))
        line = np.clip(GRID_PX - offset / (mm_per_px + 1e-6), 0, 1) * (mm_per_px > 0.05 * DISPLAY_MM)
        alpha = np.maximum(alpha, line)
    return alpha


def outline(distance_mm):
    """An antialiased line about OUTLINE_PX display pixels wide where the signed distance is zero."""
    smooth = ndimage.gaussian_filter(np.nan_to_num(distance_mm, nan=-20.0), 1.5)
    pixels = np.abs(smooth) / (np.hypot(*np.gradient(smooth)) + 1e-6)
    return np.clip(OUTLINE_PX - pixels, 0, 1)


def edge_fade():
    height, width = PANEL[1], PANEL[0]
    rows = np.minimum(np.arange(height), height - 1 - np.arange(height))[:, None]
    cols = np.minimum(np.arange(width), width - 1 - np.arange(width))[None, :]
    t = np.clip(np.minimum(rows, cols) / EDGE_PX, 0, 1)
    return (t * t * (3 - 2 * t))[..., None]


def downsample(rgb):
    image = Image.fromarray(np.uint8(np.round(np.clip(rgb, 0, 255))))
    return np.asarray(image.resize(PANEL, Image.Resampling.LANCZOS), dtype=np.float32)


def timeline():
    """Morph amount t per frame: hold the moving scan, ease to registered, hold, ease back."""
    def ease(n):
        t = (np.arange(n) + 0.5) / n
        return 0.5 - 0.5 * np.cos(np.pi * t)
    hold_m, morph, hold_r, back = (round(s * FPS) for s in (HOLD_MOVING, MORPH, HOLD_REGISTERED, MORPH_BACK))
    return np.concatenate([np.zeros(hold_m), ease(morph), np.ones(hold_r), 1 - ease(back)])


class Plane:
    """One displayed plane of the fixed grid, with the displacement needed to sample the moving CT."""

    def __init__(self, kind, index, fixed, field, moving, moving_ct, distance, liver):
        self.kind, self.index = kind, index
        self.spacing = np.array(fixed.header.get_zooms()[:3])
        shape = fixed.shape
        sl = [slice(None)] * 3
        sl[AXIS[kind]] = index
        self.sl = tuple(sl)
        grid = np.meshgrid(*(np.arange(n) if i != AXIS[kind] else [index] for i, n in enumerate(shape)),
                           indexing='ij')
        ijk = np.stack([g.squeeze(AXIS[kind]) for g in grid], -1).astype(np.float64)
        self.points = ijk @ fixed.affine[:3, :3].T + fixed.affine[:3, 3]  # fixed RAS mm
        self.vectors = field[self.sl].astype(np.float64)  # fixed point -> moving point, RAS mm
        self.to_moving = np.linalg.inv(moving.affine)
        self.moving = moving_ct
        liver_plane = to_display(orient(liver[self.sl].astype(np.float32)), kind, self.spacing)
        rows, cols = np.nonzero(liver_plane > 0.5)
        self.center = rows.mean(), cols.mean()
        self.outline = outline(crop(to_display(orient(distance[self.sl]), kind, self.spacing), self.center))
        self.grid_axes = PLANE_AXES[kind][::-1]

    def sample(self, t):
        """The moving CT at fixed point + t × displacement, NaN outside the moving scan."""
        world = self.points + t * self.vectors
        voxels = world @ self.to_moving[:3, :3].T + self.to_moving[:3, 3]
        values = ndimage.map_coordinates(self.moving, np.moveaxis(voxels, -1, 0), order=1,
                                         mode='constant', cval=np.nan)
        return values.astype(np.float32), world

    def render(self, t):
        values, world = self.sample(t)
        values = orient(values)
        values[values < PADDING_HU] = np.nan
        ct = crop(body_only(to_display(values, self.kind, self.spacing)), self.center)
        coords = crop(to_display(orient(world).astype(np.float32), self.kind, self.spacing), self.center)
        inside = ndimage.binary_dilation(np.nan_to_num(ct, nan=-1000.0) > BODY_HU, iterations=4)
        lines = GRID_ALPHA * grid_alpha(coords, self.grid_axes) * ndimage.gaussian_filter(inside.astype(np.float32), 3)
        rgb = blend(gray(ct), lines, WHITE)
        return blend(rgb, 0.95 * self.outline, ACCENT)


def compose(planes, t, fade):
    canvas = np.zeros((SIZE[1], SIZE[0], 3), dtype=np.float32)
    for n, plane in enumerate(planes):
        left = MARGIN + n * (PANEL[0] + GAP)
        canvas[:, left:left + PANEL[0]] = downsample(plane.render(t)) * fade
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
    fixed_source = nib.load(root / arguments['fixed_path'])
    fixed, moving = canonical(root / arguments['fixed_path']), nib.load(root / arguments['moving_path'])
    warped = canonical(root / outputs['warped_moving'])
    liver = np.asarray(canonical(root / arguments['fixed_path'].replace('_ct.', '_liver.')).dataobj) > 0
    if warped.shape != fixed.shape or not np.allclose(warped.affine, fixed.affine, atol=1e-4):
        raise ValueError('The registered image must lie on the target grid')

    # The field is (X, Y, Z, 1, 3) on the fixed grid with LPS components in mm (unigradicon-mlx README).
    field_image = nib.load(root / outputs['displacement_field'])
    if field_image.shape[:3] != fixed_source.shape or not np.allclose(field_image.affine, fixed_source.affine, atol=1e-4):
        raise ValueError('The displacement field must lie on the target grid')
    ornt = nib.io_orientation(fixed_source.affine)
    raw = np.asarray(field_image.dataobj, dtype=np.float32)[..., 0, :]
    field = np.stack([nib.orientations.apply_orientation(raw[..., c], ornt) for c in range(3)], -1)
    field *= np.array([-1, -1, 1], dtype=np.float32)  # LPS to RAS components
    del raw

    spacing = np.array(fixed.header.get_zooms()[:3])
    moving_ct, warped_ct = (np.asarray(v.dataobj, dtype=np.float32) for v in (moving, warped))
    distance = signed_distance(liver, spacing)
    center = np.argwhere(liver).mean(axis=0).round().astype(int)
    planes = [Plane(kind, int(center[AXIS[kind]]), fixed, field, moving, moving_ct, distance, liver)
              for kind in PLANES]

    check = {}
    for plane in planes:
        values, _ = plane.sample(1.0)
        saved = warped_ct[plane.sl]
        known = np.isfinite(values) & (saved != 0)  # 0 marks fixed voxels outside the moving scan
        error = float(np.abs(values[known] - saved[known]).max())
        if error > MAX_T1_ERROR_HU:
            raise ValueError(f'{plane.kind}: t = 1 differs from warped_moving by {error:.3f} HU')
        check[plane.kind] = round(error, 4)

    fade = edge_fade()
    positions = timeline()
    video, poster = ASSETS / f'{NAME}.mp4', ASSETS / f'{NAME}-poster.webp'
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    encode = ['-c:v', 'libx264', '-preset', 'veryslow', '-crf', str(CRF), '-pix_fmt', 'yuv420p',
              '-vf', COLOR_FILTER, '-movflags', '+faststart', '-an', '-map_metadata', '-1']
    frames = {}
    with tempfile.TemporaryDirectory() as scratch:
        process = subprocess.Popen(
            [ffmpeg, '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24',
             '-s', f'{SIZE[0]}x{SIZE[1]}', '-r', str(FPS), '-i', '-', *encode,
             str(Path(scratch) / 'out.mp4')], stdin=subprocess.PIPE)
        assert process.stdin is not None
        for t in positions:
            key = round(float(t), 5)  # the holds repeat one frame
            if key not in frames:
                frames = {key: compose(planes, t, fade).tobytes()}
            process.stdin.write(frames[key])
        process.stdin.close()
        if process.wait() != 0:
            raise RuntimeError('ffmpeg failed')
        os.replace(Path(scratch) / 'out.mp4', video)
    compose(planes, 1.0, fade).save(poster, lossless=True, method=6)

    record = {
        'source': {'dataset': 'HCC-TACE-Seg', 'license': 'CC BY 4.0',
                   'moving': arguments['moving_path'], 'target': arguments['fixed_path']},
        'run': run,
        'display': {
            'renderer': 'docs/hero/render_registration_morph.py',
            'planes': list(PLANES), 'canonical_indices': {p.kind: p.index for p in planes},
            'plane_rule': 'through the center of the fixed liver label, on the fixed grid',
            'framing': 'each plane centered on the fixed liver in that plane, at one physical scale',
            'morph': 'frame t samples the moving CT at fixed point + t x displacement; t = 0 is the '
                     'moving scan in scanner coordinates, t = 1 reproduces warped_moving, and the '
                     'frames in between scale the displacement for display only',
            't1_max_abs_difference_hu': check,
            'grid': {'spacing_mm': GRID_MM, 'opacity': GRID_ALPHA,
                     'rule': 'lines at multiples of GRID_MM in the moving scan\'s in-plane RAS '
                             'coordinates, shown inside the body only'},
            'body_mask': f'display only: above {BODY_HU} HU, opened by {TABLE_MM} mm; pieces under '
                         f'{PIECE_FRACTION:.0%} of the largest (the scanner table) shown as air',
            'field_mm': list(FIELD_MM), 'ct_window_hu': list(WINDOW),
            'outline': 'zero level of the fixed liver label\'s in-plane signed distance, '
                       f'color {ACCENT.astype(int).tolist()}',
            'timing_s': {'hold_moving': HOLD_MOVING, 'morph': MORPH,
                         'hold_registered': HOLD_REGISTERED, 'morph_back': MORPH_BACK},
            'easing': 'half cosine',
            'layout': {'size_px': list(SIZE), 'panel_px': list(PANEL), 'gap_px': GAP, 'margin_px': MARGIN,
                       'edge_fade_px': EDGE_PX},
            'orientation': 'radiological: patient right on image left; sagittal anterior on image left',
        },
        'encode': {'codec': 'H.264 (libx264)', 'preset': 'veryslow', 'crf': CRF, 'pix_fmt': 'yuv420p',
                   'fps': FPS, 'frames': len(positions), 'bytes': video.stat().st_size},
        'outputs': {'video': f'site/assets/hero/{NAME}.mp4', 'poster': f'site/assets/hero/{NAME}-poster.webp'},
    }
    (ASSETS / f'{NAME}-run.json').write_text(json.dumps(record, indent=1) + '\n')


if __name__ == '__main__':
    main()
