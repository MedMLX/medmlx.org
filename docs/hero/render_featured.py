# /// script
# requires-python = ">=3.13,<3.15"
# dependencies = [
#     "medsam2-mlx==0.2.8",
#     "numpy>=2",
#     "nibabel>=5",
#     "pillow>=12",
#     "scipy>=1.16",
# ]
# ///
"""Render the model-page images and recropped homepage film panels.

Run from the repository root:
    uv run docs/hero/render_featured.py panels
    uv run docs/hero/render_featured.py medsam --dataset <LUNA16 folder>
    uv run docs/hero/render_featured.py cards
    uv run docs/hero/render_featured.py film-panels nodule medsam lesion synthetic siam

`panels` crops the text-prompt panel of the tagged biomedparse-mlx abdomen
figure, inside its frame, flipped vertically to standard display orientation
(the figure shows posterior at the top), and the labeled axial panel of the
segresnet-mlx renal figure at a fixed commit, both with the same tone.

`medsam` runs the published medsam2-mlx runner on one LUNA16 CT, prompted with a
box drawn around the LUNA16 annotation of its 25 mm nodule, and shows the prompt
slice with the predicted mask and the box. The mask is never edited or smoothed.

`film-panels` re-crops the named homepage film panels from the figure, revision and
crop recorded for each in sources.json, with the documentation-panel tone. A
`cropped-render` source is instead one of this site's own renders cut to its subject,
with no tone change.

`cards` writes the featured-*.webp images used by the model pages, at native subject resolution on black 4:3 canvases. The MedSAM2 card is instead a window centered on
its box prompt.
"""

import argparse
import json
import platform
import urllib.request
from importlib.metadata import version
from io import BytesIO
from pathlib import Path

import nibabel as nib
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from still_frame import frame_subject

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / 'site/assets/hero'
RUN_DIR = ROOT / 'dist/medsam-slice-demo'

# The middle "Four text prompts" panel of the BiomedParse figure, inside its frame.
PROMPT_SOURCE = ('MedMLX/biomedparse-mlx', '8171ae483ac92de478e4a8409be1d28d9c0be919', 'docs/example-abdomen.png')
PROMPT_CROP = (0.337, 0.2, 0.628, 0.8)
# The middle panel of the SegResNet renal figure: one axial CT slice with its labels.
SEGRESNET_SOURCE = ('MedMLX/segresnet-mlx', '02cc3c9a535a04ca40c1d84e46f4b92c491c1637', 'docs/example.png')
SEGRESNET_CROP = (0.3535, 0.11, 0.6695, 0.869)
# Both panels of the MuscleMap figure below their headings: 3D posterior surfaces and axial hip slice.
MUSCLEMAP_SOURCE = ('MedMLX/musclemap-mlx', 'd1f5538281e411013654a27651a2bc8c510ef83b', 'docs/example.png')
MUSCLEMAP_CROP = (0.04, 0.11, 0.98, 0.94)

CASE_FILE = 'nifti/nodule_01_25mm.nii.gz'
SERIES_UID = '1.3.6.1.4.1.14519.5.2.1.6279.6001.511347030803753100045216493273'
NODULE_LPS_MM = (60.77506053, 74.1239696, -214.7823466)
NODULE_DIAMETER_MM = 25.23320204
BOX_MARGIN = 1.2  # box side as a multiple of the annotated diameter
HU_WINDOW = (-1350.0, 150.0)  # lung window for the model input
# Soft-tissue display window, as on the Detection and Segmentation cards.
DISPLAY_WINDOW = (-160.0, 240.0)
MASK_RGB, BOX_RGB, MASK_OPACITY, BOX_WIDTH = (240, 206, 120), (86, 196, 214), 0.7, 8
UPSCALE = 2


def documentation_tone(rgb, black=None):
    """The black-level subtraction and desaturation recorded in sources.json.

    A source whose figure background sits above the shared black level records its own.
    """
    video = json.loads((ASSETS / 'sources.json').read_text())['video']
    black = video['black_level_subtraction'] if black is None else black
    saturation = video['color_saturation']
    rgb = np.clip(rgb - black, 0, None) * 255 / (255 - black)
    gray = rgb.mean(axis=2, keepdims=True)
    return gray + saturation * (rgb - gray)


def tagged_figure(source, crop):
    """Download a documentation figure at a release tag or commit and crop it by fractions."""
    repository, tag, path = source
    url = f'https://raw.githubusercontent.com/{repository}/{tag}/{path}'
    with urllib.request.urlopen(url, timeout=60) as response:
        figure = Image.open(BytesIO(response.read())).convert('RGBA')
    flat = Image.new('RGB', figure.size)
    flat.paste(figure, mask=figure.split()[3])
    w, h = flat.size
    box = tuple(round(f * s) for f, s in zip(crop, (w, h, w, h)))
    print(f'{url} crop {box}')
    return flat.crop(box)


def feather(rgb, inner):
    """Fade a zoomed crop to black outside the ellipse inscribed in it.

    A zoom cuts through anatomy at its edges, which on the film's black canvas reads as
    a hard rectangle. Brightness falls from full at ``inner`` of the ellipse's radius to
    black at the panel edge.
    """
    h, w = rgb.shape[:2]
    y, x = np.ogrid[:h, :w]
    radius = np.hypot((x + 0.5) / w * 2 - 1, (y + 0.5) / h * 2 - 1)
    t = np.clip((radius - inner) / (1 - inner), 0, 1)
    return rgb * (1 - t * t * (3 - 2 * t))[:, :, None]


def save_panel(panel, name, black=None, fade_from=None):
    rgb = documentation_tone(np.asarray(panel, dtype=np.float64), black)
    if fade_from is not None:
        rgb = feather(rgb, fade_from)
    Image.fromarray(np.uint8(np.clip(np.round(rgb), 0, 255))).save(
        ASSETS / f'{name}.webp', lossless=True, method=6)


def panels(args):
    """Model-page panels cropped from tagged figures, with the documentation-panel tone.

    The BiomedParse figure shows the slice with posterior at the top (spine up,
    kidneys behind it). A vertical flip gives the standard display, anterior at the
    top, and keeps patient right on image left.
    """
    selected = set(args.names)
    if not selected or 'biomedparse-panel' in selected or 'prompt' in selected:
        save_panel(np.asarray(tagged_figure(PROMPT_SOURCE, PROMPT_CROP))[::-1], 'biomedparse-panel')
    if not selected or 'segresnet-axial' in selected or 'segresnet' in selected:
        save_panel(tagged_figure(SEGRESNET_SOURCE, SEGRESNET_CROP), 'segresnet-axial')
    if not selected or 'musclemap-panel' in selected or 'musclemap' in selected:
        save_panel(tagged_figure(MUSCLEMAP_SOURCE, MUSCLEMAP_CROP), 'musclemap-panel')


def film_panels(args):
    """Homepage film panels re-cropped from the sources.json entries named on the command line."""
    sources = {s['name']: s for s in json.loads((ASSETS / 'sources.json').read_text())['sources']}
    for name in args.names:
        source = sources[name]
        if source.get('kind') == 'cropped-render':
            image = Image.open(ASSETS / source['asset']).convert('RGB')
            image.crop(subject_box(image, source['threshold'])).save(ASSETS / f'{name}.webp', lossless=True, method=6)
            continue
        panel = np.asarray(tagged_figure((source['repository'], source['tag'], source['path']), source['crop']))
        save_panel(panel[::-1] if source.get('flip_vertical') else panel, name,
                   source.get('black_level_subtraction'), source.get('fade_from'))


def medsam(args):
    from medsam2_mlx.medmlx import run

    case = args.dataset / CASE_FILE
    image = nib.load(case)
    if nib.aff2axcodes(image.affine) != ('L', 'P', 'S'):
        raise ValueError('Expected LPS-ordered voxels')
    # The NIfTI affine is RAS; LUNA16 annotations are LPS world millimeters.
    x, y, z = NODULE_LPS_MM
    i, j, k = (np.linalg.inv(image.affine) @ np.array([-x, -y, z, 1.0]))[:3]
    half = BOX_MARGIN * NODULE_DIAMETER_MM / image.header.get_zooms()[0] / 2
    box = [round(i - half), round(j - half), round(i + half), round(j + half)]
    frame = round(k)
    result = run(image_path=str(case), output_dir=str(RUN_DIR), box_xyxy_pixels=box,
                 frame_index=frame, propagation='both', hu_window=HU_WINDOW, overwrite=True)

    hu = np.asarray(image.dataobj, dtype=np.float32)[:, :, frame].T
    mask = np.asarray(nib.load(result['outputs']['mask']).dataobj)[:, :, frame].T > 0
    labels, _ = ndimage.label(hu > -500)
    sizes = np.bincount(labels.ravel())
    sizes[0] = 0
    body = ndimage.binary_fill_holes(labels == sizes.argmax())
    gray = np.clip((hu - DISPLAY_WINDOW[0]) / (DISPLAY_WINDOW[1] - DISPLAY_WINDOW[0]), 0, 1) * 255
    gray[~body] = 0
    rgb = np.repeat(gray[:, :, None], 3, axis=2)
    rgb[mask] = (1 - MASK_OPACITY) * rgb[mask] + MASK_OPACITY * np.asarray(MASK_RGB)
    rgb[mask & ~ndimage.binary_erosion(mask)] = MASK_RGB
    picture = Image.fromarray(np.uint8(np.round(rgb)))
    picture = picture.resize((picture.width * UPSCALE, picture.height * UPSCALE), Image.LANCZOS)
    ImageDraw.Draw(picture).rectangle([v * UPSCALE for v in box], outline=BOX_RGB, width=BOX_WIDTH)
    rows, cols = np.nonzero(body)
    crop = [int(cols.min()) - 8, int(rows.min()) - 8, int(cols.max()) + 9, int(rows.max()) + 9]
    picture = picture.crop([v * UPSCALE for v in crop])
    picture.save(ASSETS / 'medsam-slice.webp', quality=88, method=6)

    details = {key: value for key, value in result['details'].items() if key != 'model_path'}
    record = {
        'schema_version': 1,
        'method': 'medsam2-mlx 0.2.8 box prompt on one LUNA16 CT, propagated through the volume',
        'runtime': {'package': 'medsam2-mlx', 'version': version('medsam2-mlx'),
                    'medmlx_core_version': version('medmlx-core'), 'mlx_version': version('mlx'),
                    'python_version': platform.python_version(),
                    'macos_version': platform.mac_ver()[0], 'entry_point': 'medsam2_mlx.medmlx.run'},
        'weights': {'repository': 'MedMLX/medsam2-ct-lesion-mlx',
                    'revision': details['weights_revision']},
        'source': {'dataset': 'LUNA16 subset0', 'dataset_record': 'Zenodo record 3723295',
                   'dataset_license': 'CC BY 4.0', 'case_file': CASE_FILE, 'series_uid': SERIES_UID,
                   'reference_nodule': {'world_lps_mm': list(NODULE_LPS_MM),
                                        'diameter_mm': NODULE_DIAMETER_MM,
                                        'source': 'LUNA16 annotations.csv consensus nodule'}},
        'prompt': {'box_xyxy': box, 'frame_idx': frame,
                   'rule': f'square box of {BOX_MARGIN} x the annotated diameter centered on the '
                           'annotation, on the slice nearest its center'},
        'inference': details,
        'display': {'renderer': 'docs/hero/render_featured.py', 'slice': frame,
                    'ct_window_hu': list(DISPLAY_WINDOW), 'mask_rgb': MASK_RGB,
                    'mask_opacity': MASK_OPACITY, 'box_rgb': BOX_RGB,
                    'body_mask': 'largest CT > -500 HU component, holes filled; black outside',
                    'crop_xyxy_px': crop, 'resampling': f'Lanczos x{UPSCALE}',
                    'orientation': 'radiological: patient right on image left, anterior at top'},
        'interpretation': 'One prompted segmentation of one public, de-identified CT for a '
                          'software visualization. Not reviewed and not a clinical result.',
    }
    (ASSETS / 'medsam-slice-run.json').write_text(json.dumps(record, indent=1) + '\n')
    print(f'box {box} on slice {frame}; mask slices {details["frames_with_mask"]}')


# Card image -> source asset. Each card image puts its subject on one 4:3 canvas at
# one fill, so wide slices and the tall 3D render appear at a consistent size.
CARDS = {'liver': 'liver', 'medsam': 'medsam-slice', 'prompt': 'biomedparse-panel',
         'segresnet': 'segresnet-axial', 'musclemap': 'musclemap-panel',
         'kidney': 'kidney', 'brain': 'brain', 'xray': 'xray', 'pet': 'pet'}
MEDGEMMA_SOURCE = ('MedMLX/med-vlm-mlx', 'b4d7a598b0efc393d3ab2860b59ee25a65618720', 'docs/example.png')
CARD_FILL = 0.86
# The MedSAM2 card shows a 4:3 window this fraction of the slice image wide, centered
# on the box prompt, so the 25 mm nodule is not lost in the whole chest.
MEDSAM_CARD_WIDTH = 0.8


def medsam_focus(image):
    """Crop medsam-slice.webp to a 4:3 window centered on its box, inside the image."""
    run = json.loads((ASSETS / 'medsam-slice-run.json').read_text())
    box, crop = run['prompt']['box_xyxy'], run['display']['crop_xyxy_px']
    cx = ((box[0] + box[2]) / 2 - crop[0]) * UPSCALE
    cy = ((box[1] + box[3]) / 2 - crop[1]) * UPSCALE
    unit = min(round(MEDSAM_CARD_WIDTH * image.width / 4), image.height // 3)
    width, height = 4 * unit, 3 * unit
    x0 = min(max(round(cx - width / 2), 0), image.width - width)
    y0 = min(max(round(cy - height / 2), 0), image.height - height)
    return image.crop((x0, y0, x0 + width, y0 + height))


def subject_box(image, threshold):
    """Bounding box of every bright region holding at least 2% of the bright pixels.

    Bright means max channel > threshold; regions merge across 6-pixel gaps. This
    leaves out stray figure marks such as table lines.
    """
    bright = np.asarray(image).max(axis=2) > threshold
    labels, _ = ndimage.label(ndimage.binary_dilation(bright, iterations=6))
    counts = np.bincount(labels[bright])
    counts[0] = 0
    keep = np.flatnonzero(counts >= 0.02 * bright.sum())
    rows, cols = np.nonzero(np.isin(labels, keep) & bright)
    return cols.min(), rows.min(), cols.max() + 1, rows.max() + 1


def cards(args):
    """Center each subject (max channel > 24) on a black 4:3 canvas, scaled to fit CARD_FILL of it."""
    selected = set(args.names)
    if not selected or 'medgemma' in selected:
        figure = tagged_figure(MEDGEMMA_SOURCE, (0, 0, 1, 1))
        # Left panel of the pinned example, including both orientation markers.
        figure.crop((24, 90, 868, 1056)).save(ASSETS / 'medgemma-chest.webp', lossless=True, method=6)
        frame_subject(figure, 0.94).save(ASSETS / 'featured-medgemma.webp', lossless=True, method=6)
    for card, source in CARDS.items():
        if selected and card not in selected:
            continue
        image = Image.open(ASSETS / f'{source}.webp').convert('RGB')
        if card == 'medsam':
            medsam_focus(image).save(
                ASSETS / 'featured-medsam.webp', lossless=True, method=6)
            continue
        subject = image.crop(subject_box(image, 24))
        frame_subject(subject, CARD_FILL).save(ASSETS / f'featured-{card}.webp', lossless=True, method=6)


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('stage', choices=['panels', 'medsam', 'film-panels', 'cards'])
    parser.add_argument('names', nargs='*', help='panel or card names to regenerate')
    parser.add_argument('--dataset', type=Path, default=Path.home() / 'Documents/datasets/LUNA16')
    args = parser.parse_args()
    {'panels': panels, 'medsam': medsam, 'film-panels': film_panels,
     'cards': cards}[args.stage](args)


if __name__ == '__main__':
    main()
