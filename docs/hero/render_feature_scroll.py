# /// script
# requires-python = ">=3.13,<3.15"
# dependencies = [
#     "radimagenet-mlx==0.3.3",
#     "numpy>=2",
#     "nibabel>=5",
#     "pillow>=12",
#     "scipy>=1.16",
#     "imageio-ffmpeg>=0.6",
# ]
# ///
"""Render the Feature extraction card: RadImageNet ResNet50 features for every CT slice.

Two stages, run in order from the repository root:
    uv run docs/hero/render_feature_scroll.py extract --dataset <LUNA16 folder>
    uv run docs/hero/render_feature_scroll.py render

`extract` writes each axial slice of one LUNA16 CT as the 8-bit PNG shown on
the card (one soft-tissue window, one square body crop) and passes it unchanged
to the published `radimagenet_mlx.medmlx.resnet50` runner. The runner's pooled
(2048) and spatial (7 x 7 x 2048) outputs are stacked into one archive.

`render` performs display transforms only. The left panel shows the CT slice. The right panel
tracks the current slice across a fixed matrix: the 96 pooled features with the largest variance
across slices, z-scored per feature and ordered by the slice where each one
peaks. Feature values are never smoothed, interpolated between slices or
recomputed here.
"""

import argparse
import json
import platform
import subprocess
from importlib.metadata import version
from pathlib import Path

import imageio_ffmpeg
import nibabel as nib
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[2]
RUN_DIR = ROOT / 'dist/feature-scroll-demo'
ASSETS = ROOT / 'site/assets/hero'
CASE_FILE = 'nifti/nodule_02_22mm.nii.gz'
SERIES_UID = '1.3.6.1.4.1.14519.5.2.1.6279.6001.905371958588660410240398317235'
WINDOW = {'center': 40, 'width': 400}
LOW, HIGH = WINDOW['center'] - WINDOW['width'] / 2, WINDOW['center'] + WINDOW['width'] / 2
BODY_HU = -300

SIZE = (800, 520)
CT_XY, CT_SIDE = (16, 36), 448
HEAT_XY, COLUMN_PX, ROW_PX = (484, 116), 2, 3
SHOWN_FEATURES = 96
Z_RANGE = (-0.5, 3.0)
PALETTE = [(16, 12, 39), (66, 28, 111), (148, 41, 128), (226, 74, 91), (255, 158, 84), (255, 243, 167)]
TEXT_RGB = (242, 242, 247)
FPS = 20
POSTER_SLICE = 100
# Stored slices run superior to inferior, the order the card scrolls. The first 4
# (the top of the scan, at the shoulder joints) are left out.
FIRST_SHOWN = 4
CRF = 32
MAX_VIDEO_BYTES = 700_000
# BT.709 matrix for the RGB conversion, and BT.709 tags on every encoded frame.
VIDEO_FILTER = ('scale=out_color_matrix=bt709:out_range=tv,'
                'setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709')


def load_ct(path):
    """Read HU voxels whose stored axes already give a radiological axial view."""
    image = nib.load(path)
    affine = np.asarray(image.affine, dtype=np.float64)
    # i runs toward patient left and j toward posterior, so data[:, :, k].T
    # shows patient right on image left and anterior at the top.
    if nib.aff2axcodes(affine) != ('L', 'P', 'S') or len(image.shape) != 3:
        raise ValueError(f'Expected a 3D LPS-ordered CT: {path}')
    return np.asarray(image.dataobj, dtype=np.float32), image.header.get_zooms()


def square_crop(hu):
    """One square in-plane crop around the body on every slice, clipped to the grid.

    The body is the largest connected component of the in-plane projection above
    BODY_HU, which leaves out the scanner table.
    """
    labels, count = ndimage.label((hu > BODY_HU).mean(axis=2).T > 0.5)
    sizes = ndimage.sum_labels(np.ones_like(labels), labels, range(1, count + 1))
    body = labels == 1 + int(np.argmax(sizes))
    rows, cols = np.nonzero(body)
    top, bottom, left, right = rows.min(), rows.max() + 1, cols.min(), cols.max() + 1
    side = min(max(bottom - top, right - left), *body.shape)
    center_row, center_col = (top + bottom) // 2, (left + right) // 2
    top = int(np.clip(center_row - side // 2, 0, body.shape[0] - side))
    left = int(np.clip(center_col - side // 2, 0, body.shape[1] - side))
    return top, left, int(side)


def extract(args):
    from radimagenet_mlx.medmlx import resnet50

    case = args.dataset / CASE_FILE
    hu, spacing = load_ct(case)
    top, left, side = square_crop(hu)
    slices_dir, runs_dir = RUN_DIR / 'slices', RUN_DIR / 'runs'
    slices_dir.mkdir(parents=True, exist_ok=True)
    pooled, spatial, details = [], [], None
    # Superior to inferior, the order the card scrolls.
    order = list(range(hu.shape[2] - 1, -1, -1))
    for n, k in enumerate(order):
        plane = hu[:, :, k].T[top:top + side, left:left + side]
        pixels = np.round(np.clip((plane - LOW) / (HIGH - LOW), 0, 1) * 255).astype(np.uint8)
        png = slices_dir / f'{n:03d}.png'
        Image.fromarray(pixels).save(png)
        result = resnet50(image_path=str(png), output_dir=str(runs_dir / f'{n:03d}'), overwrite=True)
        pooled.append(np.load(result['outputs']['features_npy'])[0])
        spatial.append(np.load(result['outputs']['spatial_features_npy'])[0])
        details = result['details']
        print(f'{n + 1}/{len(order)}', end='\r', flush=True)
    np.savez(RUN_DIR / 'features.npz', pooled=np.stack(pooled), spatial=np.stack(spatial),
             slice_index=np.array(order))
    record = {
        'case_file': CASE_FILE, 'shape_ijk': list(hu.shape),
        'spacing_mm_ijk': [round(float(s), 6) for s in spacing],
        'crop_rows_cols_side': [top, left, side], 'window_hu': WINDOW,
        'slices': len(order), 'order': 'superior to inferior',
        'details': {key: str(value) if key == 'backbone' else value
                    for key, value in details.items() if key != 'model_path'},
        'runtime': {
            'package': 'radimagenet-mlx', 'version': version('radimagenet-mlx'),
            'medmlx_core_version': version('medmlx-core'), 'mlx_version': version('mlx'),
            'python_version': platform.python_version(), 'macos_version': platform.mac_ver()[0],
            'precision': 'float32', 'entry_point': 'radimagenet_mlx.medmlx.resnet50',
        },
    }
    (RUN_DIR / 'extract.json').write_text(json.dumps(record, indent=1) + '\n')
    print()


def ramp(values):
    """Map values in [0, 1] through the sequential palette."""
    stops = np.linspace(0, 1, len(PALETTE))
    return np.stack([np.interp(values, stops, np.asarray(PALETTE, float)[:, c]) for c in range(3)], -1)


def feature_columns(pooled):
    """Z-scores of the most variable pooled features, ordered by the slice of their peak."""
    chosen = np.argsort(pooled.var(axis=0))[::-1][:SHOWN_FEATURES]
    values = pooled[:, chosen]
    z = (values - values.mean(axis=0)) / values.std(axis=0)
    order = np.argsort(np.argmax(z, axis=0), kind='stable')
    return z[:, order], chosen[order]


def render(args):
    data = np.load(RUN_DIR / 'features.npz')
    extracted = json.loads((RUN_DIR / 'extract.json').read_text())
    pooled = data['pooled']
    if pooled.shape != (extracted['slices'], 2048):
        raise ValueError('Expected 2048 pooled features for each source slice')
    kept = np.arange(FIRST_SHOWN, len(pooled))
    pooled, count = pooled[kept], len(kept)
    z, chosen = feature_columns(pooled)
    heat = ramp(np.clip((z.T - Z_RANGE[0]) / (Z_RANGE[1] - Z_RANGE[0]), 0, 1))
    heat_w, heat_h = count * COLUMN_PX, SHOWN_FEATURES * ROW_PX
    if HEAT_XY[0] + heat_w > SIZE[0] - 8:
        raise ValueError('The feature panel does not fit the frame')
    heat_image = np.repeat(np.repeat(heat, ROW_PX, axis=0), COLUMN_PX, axis=1)
    matrix = Image.fromarray(np.uint8(np.round(heat_image)))
    font = ImageFont.truetype(str(ROOT / 'site/assets/fonts/plex-sans-semibold.woff2'), 36)

    def frame(n):
        canvas = Image.new('RGB', SIZE, 'black')
        gray = np.asarray(Image.open(RUN_DIR / 'slices' / f'{kept[n]:03d}.png'))
        # Keep the table out of the display. The extracted features still use the original PNG.
        labels, _ = ndimage.label(gray > 0)
        body = ndimage.binary_fill_holes(labels == 1 + np.argmax(np.bincount(labels.ravel())[1:]))
        panel = Image.fromarray(np.where(body, gray, 0))
        canvas.paste(panel.resize((CT_SIDE, CT_SIDE), Image.LANCZOS), CT_XY)
        draw = ImageDraw.Draw(canvas)
        x0, y0 = HEAT_XY
        canvas.paste(matrix, (x0, y0))
        # Keep the entire scan visible, marking the column without replacing its values.
        x = x0 + n * COLUMN_PX
        for y, sign in [(y0, -1), (y0 + heat_h, 1)]:
            draw.polygon([(x, y), (x - 9, y + sign * 13), (x + 9, y + sign * 13)], fill=TEXT_RGB)
        for edge in (x - 2, x + COLUMN_PX + 1):
            draw.line((edge, y0, edge, y0 + heat_h - 1), fill=TEXT_RGB)
        middle = x0 + heat_w // 2
        draw.text((middle, y0 - 47), f'{SHOWN_FEATURES} features', font=font, fill=TEXT_RGB, anchor='mm')
        draw.text((middle, y0 + heat_h + 47), f'Slice {n + 1} / {count}', font=font, fill=TEXT_RGB, anchor='mm')
        return np.asarray(canvas)

    rendered = [frame(n) for n in range(count)]
    order = list(range(count)) + list(range(count - 2, 0, -1))
    order = order[POSTER_SLICE:] + order[:POSTER_SLICE]
    sequence = [rendered[n] for n in order]
    video, poster = ASSETS / 'feature-scroll.mp4', ASSETS / 'feature-scroll-poster.webp'
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    encode = ['-c:v', 'libx264', '-preset', 'veryslow', '-crf', str(CRF), '-pix_fmt', 'yuv420p',
              '-vf', VIDEO_FILTER, '-colorspace', 'bt709', '-color_primaries', 'bt709',
              '-color_trc', 'bt709', '-color_range', 'tv', '-movflags', '+faststart', '-an',
              '-map_metadata', '-1']
    process = subprocess.Popen(
        [ffmpeg, '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24',
         '-s', f'{SIZE[0]}x{SIZE[1]}', '-r', str(FPS), '-i', '-', *encode, str(video)],
        stdin=subprocess.PIPE)
    for image in sequence:
        process.stdin.write(image.tobytes())
    process.stdin.close()
    if process.wait() != 0:
        raise RuntimeError('ffmpeg failed')
    if video.stat().st_size > MAX_VIDEO_BYTES:
        raise ValueError(f'Video exceeds {MAX_VIDEO_BYTES} bytes; raise CRF')
    Image.fromarray(rendered[POSTER_SLICE]).save(poster, lossless=True, method=6)
    ffmpeg_version = subprocess.run([ffmpeg, '-version'], capture_output=True, text=True,
                                    check=True).stdout.splitlines()[0].split(' Copyright')[0]

    record = {
        'schema_version': 1,
        'method': 'radimagenet-mlx ResNet50 pooled and spatial features for every axial slice '
                  'of one LUNA16 CT, extracted with the published runner',
        'runtime': extracted['runtime'],
        'weights': {'repository': 'MedMLX/radimagenet-mlx',
                    'file': 'RadImageNet-ResNet50_notop.safetensors',
                    'revision': extracted['details']['weights_revision']},
        'source': {
            'dataset': 'LUNA16 subset0', 'dataset_record': 'Zenodo record 3723295',
            'dataset_license': 'CC BY 4.0',
            'citations': ['Setio et al., Medical Image Analysis 42 (2017) 1-13',
                          'Armato et al., Medical Physics 38(2) (2011) 915-931 (LIDC-IDRI, TCIA)'],
            'case_file': extracted['case_file'], 'series_uid': SERIES_UID,
            'derivation': 'Local read-only copy: LUNA16 MetaImage converted to HU NIfTI. '
                          'Not copied into this repository.',
            'shape_ijk': extracted['shape_ijk'], 'spacing_mm_ijk': extracted['spacing_mm_ijk'],
        },
        'inference': {
            'input': 'one 8-bit grayscale PNG per axial slice, superior to inferior: '
                     f'window {WINDOW["center"]}/{WINDOW["width"]} HU, square body crop '
                     f'(rows, cols, side) {extracted["crop_rows_cols_side"]} px; the runner '
                     'resizes it to 224 x 224 itself',
            'slices': extracted['slices'], 'details': extracted['details'],
            'local_artifact': 'dist/feature-scroll-demo/features.npz',
        },
        'display': {
            'renderer': 'docs/hero/render_feature_scroll.py',
            'slices_shown': f'{count} of {extracted["slices"]}, superior to inferior; the '
                            f'{FIRST_SHOWN} most superior slices (shoulder joints) are not '
                            'shown, and principal components and '
                            'feature statistics use the shown slices only',
            'ct_panel': f'windowed input PNG with table hidden, Lanczos-resized to {CT_SIDE} px',
            'feature_panel': f'{SHOWN_FEATURES} of 2048 pooled features with the largest variance '
                             'across slices, z-scored per feature over the scan and clipped to '
                             f'{list(Z_RANGE)}, rows ordered by the slice where each feature peaks; '
                             'one column per slice',
            'feature_indices_top_to_bottom': chosen.tolist(),
            'color_palette_rgb': PALETTE,
            'numerical_smoothing': False,
            'frame_size_px': list(SIZE),
            'font': 'IBM Plex Sans SemiBold 36 px (SIL Open Font License)',
        },
        'animation': {'fps': FPS, 'frames_per_slice': 1, 'first_slice': POSTER_SLICE + 1,
                      'order': 'down the stack and back without repeating endpoints',
                      'cursor': 'marks the current slice on the full feature matrix'},
        'encode': {
            'video': {'codec': 'H.264 (libx264)', 'preset': 'veryslow', 'crf': CRF,
                      'pix_fmt': 'yuv420p', 'color': 'BT.709, limited range', 'fps': FPS,
                      'frames': len(sequence), 'size_px': list(SIZE), 'audio': False,
                      'movflags': '+faststart', 'ffmpeg': ffmpeg_version,
                      'bytes': video.stat().st_size},
            'poster': {'format': 'WebP', 'lossless': True, 'method': 6,
                       'slice': POSTER_SLICE + 1, 'bytes': poster.stat().st_size},
        },
        'outputs': {'video': 'site/assets/hero/feature-scroll.mp4',
                    'poster': 'site/assets/hero/feature-scroll-poster.webp'},
        'interpretation': 'Image features from one public, de-identified CT for a software '
                          'visualization. The features carry no diagnostic labels.',
    }
    (ASSETS / 'feature-scroll-run.json').write_text(json.dumps(record, indent=1) + '\n')


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('stage', choices=['extract', 'render'])
    parser.add_argument('--dataset', type=Path, default=Path.home() / 'Documents/datasets/LUNA16')
    args = parser.parse_args()
    {'extract': extract, 'render': render}[args.stage](args)


if __name__ == '__main__':
    main()
