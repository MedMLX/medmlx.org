# /// script
# requires-python = ">=3.13"
# dependencies = ["numpy>=2", "nibabel>=5", "pillow>=12", "scipy>=1.16", "imageio-ffmpeg>=0.6"]
# ///
"""Render a slice scroll of a saved lung-nodule-mlx detection over its source CT.

Run after the detection recorded in nodule-scroll-run.json, with the folder
that holds the recorded case file (LUNA16 MetaImage converted to HU NIfTI):
    uv run docs/hero/render_nodule_scroll.py --dataset LUNA16_DIR

Only display transformations are performed here: the whole axial section in a
soft-tissue window (the same as the Segmentation card, so the solid nodule shows
inside black lung) beside a magnified inset centered on the predicted box in a
lung window, both fixed for every frame and the inset fading to black outside
an inscribed circle; uniform in-plane Lanczos resampling; the model's predicted
box drawn in both on the native slices it intersects; and H.264/WebP encoding.
The box is read from the runner's detections.json and is never edited, smoothed
or recomputed. There is no through-plane interpolation, and the LUNA16
annotation is not drawn. The renderer fills the record's display section and
raises if the saved output or geometry differ from the record.
"""

import argparse
import json
import re
import subprocess
from importlib.metadata import version
from pathlib import Path

import imageio_ffmpeg
import nibabel as nib
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[2]
FRAME = (800, 520)
WINDOW = {'center': 40, 'width': 400}
INSET_WINDOW = {'center': -600, 'width': 1500}  # lung window: parenchyma gray around the nodule
BODY_HU = -300
MARGIN_MM = 8.0
CHEST_WIDTH = 540  # output pixels; the panel height follows the body bounds
INSET_MM = 56.0  # inset field; the 20 mm box spans about a third of it
INSET_PX = 236
INSET_CENTER = (672, 260)
FADE_FROM = 0.88  # fraction of the inset radius where the fade to black starts
HALF_RANGE_MM = 15.0
HOLD = 4
BOX_HOLD = 6  # slices with the box stay on screen longer
# 20 fps divides 60 and 120 Hz displays evenly.
FPS = 20
CRF = 26
BOX_RGB = (0xff, 0x5a, 0x73)
CHEST_STROKE = 3
INSET_STROKE = 5
CONFIDENT = 0.5


def load_ct(path):
    """Read HU voxels whose stored axes already give a radiological axial view."""
    image = nib.load(path)
    if len(image.shape) != 3:
        raise ValueError(f'Expected a scalar 3D CT: {path}')
    if image.header.get_xyzt_units()[0] != 'mm':
        raise ValueError('Expected millimeter spatial units')
    affine = np.asarray(image.affine, dtype=np.float64)
    if not np.allclose(affine[:3, :3], np.diag(np.diag(affine[:3, :3]))):
        raise ValueError('This renderer requires an axis-aligned affine')
    # i runs toward patient left and j toward posterior, so data[:, :, k].T
    # shows patient right on image left and anterior at the top.
    if nib.aff2axcodes(affine) != ('L', 'P', 'S'):
        raise ValueError(f'Expected LPS voxel axes, got {nib.aff2axcodes(affine)}')
    if not np.isclose(abs(affine[0, 0]), abs(affine[1, 1])):
        raise ValueError('This asset layout requires square in-plane pixels')
    return np.asarray(image.dataobj, dtype=np.float32), affine


def box_extent(box, affine):
    """Return a cccwhd RAS-mm box as continuous voxel-center ijk bounds."""
    center, size = np.asarray(box[:3]), np.asarray(box[3:])
    corners = np.stack([center - size / 2, center + size / 2])
    voxels = (np.linalg.inv(affine) @ np.c_[corners, np.ones(2)].T)[:3].T
    return voxels.min(axis=0), voxels.max(axis=0)


def body_masks(slab):
    """Largest 3D CT > -300 HU component across the slab, holes filled per slice."""
    labels, _ = ndimage.label(slab > BODY_HU)
    areas = np.bincount(labels.ravel())
    areas[0] = 0
    body = labels == areas.argmax()
    for k in range(body.shape[2]):
        body[:, :, k] = ndimage.binary_fill_holes(body[:, :, k])
    counts = body.sum(axis=(0, 1)).astype(float)
    if np.any(counts[1:] / counts[:-1] > 1.15) or np.any(counts[1:] / counts[:-1] < 1 / 1.15):
        raise ValueError(f'Body mask area jumps between adjacent slices: {counts.tolist()}')
    return body


def chest_framing(body, spacing):
    """The body bounds of the whole slab plus MARGIN_MM, CHEST_WIDTH pixels wide.

    Returns the source crop and the panel's (left, top, width, height) in the
    frame: flush left and vertically centered.
    """
    cols, rows = np.where(body.any(axis=2))  # body axes are (i, j) = (column, row)
    margin = MARGIN_MM / spacing
    crop = np.array([cols.min() - margin, rows.min() - margin,
                     cols.max() + 1 + margin, rows.max() + 1 + margin])
    height = int(np.rint(CHEST_WIDTH * (crop[3] - crop[1]) / (crop[2] - crop[0])))
    if height > FRAME[1]:
        raise ValueError(f'The chest panel is {height} px tall; the frame is {FRAME[1]}')
    panel = (0, (FRAME[1] - height) // 2, CHEST_WIDTH, height)
    if panel[0] + panel[2] > INSET_CENTER[0] - INSET_PX / 2:
        raise ValueError('The chest panel and the inset overlap')
    return crop, panel


def inset_framing(spacing, center):
    """A square INSET_MM field centered on the predicted box."""
    half = INSET_MM / spacing / 2
    x, y = center[0] + 0.5, center[1] + 0.5
    crop = np.array([x - half, y - half, x + half, y + half])
    panel = (INSET_CENTER[0] - INSET_PX // 2, INSET_CENTER[1] - INSET_PX // 2, INSET_PX, INSET_PX)
    return crop, panel


def hu_range(window):
    return window['center'] - window['width'] / 2, window['center'] + window['width'] / 2


def render(hu, body, crop, pad, size, window):
    """Window one axial plane, black outside the body, uniform Lanczos resize."""
    low, high = hu_range(window)
    gray = np.clip((hu - low) / (high - low), 0, 1).astype(np.float32)
    gray[~body] = 0
    gray = np.pad(gray.T, pad)  # rows = j (anterior first), columns = i (patient right first)
    plane = Image.fromarray(gray).resize(
        size, Image.Resampling.LANCZOS, box=tuple(float(v) for v in crop + pad))
    value = np.uint8(np.rint(np.clip(np.asarray(plane), 0, 1) * 255))
    return np.repeat(value[:, :, None], 3, axis=2)


def fade_weight(size, inner):
    """1 inside inner x the inscribed circle's radius, smoothstep to 0 at its edge."""
    y, x = np.ogrid[:size, :size]
    radius = np.hypot((x + 0.5) / size * 2 - 1, (y + 0.5) / size * 2 - 1)
    t = np.clip((radius - inner) / (1 - inner), 0, 1)
    return 1 - t * t * (3 - 2 * t)


def to_panel(i, j, crop, panel):
    """Map continuous voxel-center coordinates to frame pixel coordinates."""
    scale = panel[2] / (crop[2] - crop[0])
    return panel[0] + (i + 0.5 - crop[0]) * scale, panel[1] + (j + 0.5 - crop[1]) * scale


def draw_box(rgb, edges, stroke, region):
    """A pixel-aligned, unsmoothed stroke centered on the predicted box edges."""
    l, t, r, b = (int(np.floor(v - stroke / 2 + 0.5)) for v in edges)
    x0, y0, x1, y1 = region
    if l < x0 or t < y0 or r + stroke > x1 or b + stroke > y1:
        raise ValueError('The predicted box must lie inside its panel')
    color = np.array(BOX_RGB, dtype=np.uint8)
    rgb[t:t + stroke, l:r + stroke] = color
    rgb[b:b + stroke, l:r + stroke] = color
    rgb[t:b + stroke, l:l + stroke] = color
    rgb[t:b + stroke, r:r + stroke] = color
    return [l, t, r + stroke, b + stroke]


def encode(ffmpeg, frames, output):
    """Silent H.264 yuv420p with BT.709 tags and faststart for inline playback.

    setparams tags primaries, transfer and matrix; this ffmpeg build leaves the
    first two unknown when they are given only as output options.
    """
    command = [
        ffmpeg, '-hide_banner', '-loglevel', 'error', '-y',
        '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{FRAME[0]}x{FRAME[1]}',
        '-framerate', str(FPS), '-i', '-',
        '-vf', ('scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,'
                'format=yuv420p,'
                'setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv'),
        '-c:v', 'libx264', '-preset', 'veryslow', '-crf', str(CRF), '-pix_fmt', 'yuv420p',
        '-movflags', '+faststart', '-an', '-map_metadata', '-1',
        '-fflags', '+bitexact', '-flags:v', '+bitexact', str(output),
    ]
    subprocess.run(command, input=b''.join(f.tobytes() for f in frames), check=True)
    return command[1:-1]


def stream_tags(ffmpeg, video):
    """Read back the stored stream description; ffprobe is not bundled."""
    # ffmpeg exits nonzero when given an input and no output; only stderr is read.
    info = subprocess.run([ffmpeg, '-hide_banner', '-i', str(video)],
                          capture_output=True, text=True, check=False).stderr
    stream = next(line.strip() for line in info.splitlines() if 'Video:' in line)
    if not re.search(r'yuv420p\(tv, bt709, progressive\)', stream) or 'Audio:' in info:
        raise ValueError(f'Expected silent yuv420p tagged BT.709 throughout: {stream}')
    return stream


def decode(ffmpeg, video):
    raw = subprocess.run([ffmpeg, '-hide_banner', '-loglevel', 'error', '-i', str(video),
                          '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, FRAME[1], FRAME[0], 3)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--record', type=Path, default=ROOT / 'site/assets/hero/nodule-scroll-run.json')
    parser.add_argument('--dataset', type=Path, required=True)
    parser.add_argument('--run-dir', type=Path, default=ROOT / 'dist/nodule-scroll-demo')
    parser.add_argument('--video', type=Path, default=ROOT / 'site/assets/hero/nodule-scroll.mp4')
    parser.add_argument('--poster', type=Path, default=ROOT / 'site/assets/hero/nodule-scroll-poster.webp')
    args = parser.parse_args()
    record = json.loads(args.record.read_text())
    source = record['source']

    ct_path = args.dataset / source['case_file']
    saved = {}
    for role in ('detections', 'bundle_detections'):
        path = ROOT / record['outputs'][role]['local_artifact']
        saved[role] = json.loads(path.read_text())
    output = saved['detections']
    if (output['schema_version'], output['coordinate_convention'], output['box_mode'],
            output['units']) != ('medmlx.detections.v1', 'nifti_ras', 'cccwhd', 'mm'):
        raise ValueError('Expected medmlx.detections.v1 cccwhd boxes in NIfTI RAS mm')
    detections = sorted(output['detections'], key=lambda d: -d['score'])
    if any(Path(d['source_image']).name != Path(source['case_file']).name for d in detections):
        raise ValueError('Detections were not produced from the recorded case')
    bundle = saved['bundle_detections'][0]
    for detection in output['detections']:
        index = bundle['label_scores'].index(detection['score'])
        lps = np.asarray(bundle['box'][index][:3]) * [-1, -1, 1]
        if not np.array_equal(lps, detection['box'][:3]) or bundle['box'][index][3:] != detection['box'][3:]:
            raise ValueError('RAS detections and LPS bundle rows disagree')
    if [d['box'] for d in detections] != [d['box_ras_cccwhd_mm'] for d in record['detections']]:
        raise ValueError('Recorded boxes differ from the saved detections')
    top = detections[0]

    hu, affine = load_ct(ct_path)
    spacing, slice_mm = abs(affine[0, 0]), affine[2, 2]
    low, high = box_extent(top['box'], affine)
    center_k = int(np.rint((top['box'][2] - affine[2, 3]) / slice_mm))
    steps = int(np.rint(HALF_RANGE_MM / slice_mm))
    first, last = center_k - steps, center_k + steps
    if first < 0 or last >= hu.shape[2]:
        raise ValueError('The scroll range must lie inside the CT')
    if np.any(low < 0) or np.any(high > np.array(hu.shape) - 1):
        raise ValueError('The predicted box must lie inside the CT')
    if not low[2] <= center_k <= high[2]:
        raise ValueError('The poster slice must intersect the predicted box')
    z = affine[2, 3] + slice_mm * np.arange(first, last + 1)

    # Never hide a confident prediction that falls inside the displayed volume.
    in_view = []
    for rank, detection in enumerate(detections[1:], start=2):
        lo, hi = box_extent(detection['box'], affine)
        if hi[2] >= first and lo[2] <= last:
            in_view.append({'rank': rank, 'score': detection['score']})
            if detection['score'] >= CONFIDENT:
                raise ValueError(f'Detection {rank} is confident and intersects the scroll range')

    slab = hu[:, :, first:last + 1]
    body = body_masks(slab)
    i, j = np.rint((low[:2] + high[:2]) / 2).astype(int)
    if not body[i, j, center_k - first]:
        raise ValueError('The predicted box center must lie inside the body mask')
    # Report, rather than hide, a body wider than the reconstructed field of view.
    truncated = bool(body[0].any() or body[-1].any())
    chest_crop, chest_panel = chest_framing(body, spacing)
    inset_crop, inset_panel = inset_framing(spacing, (low[:2] + high[:2]) / 2)
    pad = int(np.ceil(max(0, *(-c[0] for c in (chest_crop, inset_crop)),
                          *(-c[1] for c in (chest_crop, inset_crop)),
                          *(c[2] - hu.shape[0] for c in (chest_crop, inset_crop)),
                          *(c[3] - hu.shape[1] for c in (chest_crop, inset_crop)))))
    weight = fade_weight(INSET_PX, FADE_FROM)[:, :, None]

    def box_edges(crop, panel):
        left, top_y = to_panel(low[0], low[1], crop, panel)
        right, bottom = to_panel(high[0], high[1], crop, panel)
        return left, top_y, right, bottom

    def region(panel):
        return panel[0], panel[1], panel[0] + panel[2], panel[1] + panel[3]

    # The inset box must sit where the inset is not faded: every corner inside FADE_FROM.
    half = INSET_PX / 2
    corners = np.array(box_edges(inset_crop, inset_panel)) - np.tile(INSET_CENTER, 2)
    if np.hypot(*np.abs(corners).reshape(2, 2).max(axis=0)) > FADE_FROM * half:
        raise ValueError('The inset box reaches into the faded edge')

    frames_dir = args.run_dir / 'frames'
    frames_dir.mkdir(parents=True, exist_ok=True)
    for old in frames_dir.glob('slice_*.png'):
        old.unlink()
    frames, box_slices, strokes = [], [], {}
    for offset, k in enumerate(range(first, last + 1)):
        rgb = np.zeros((FRAME[1], FRAME[0], 3), np.uint8)
        x, y, w, h = chest_panel
        rgb[y:y + h, x:x + w] = render(slab[:, :, offset], body[:, :, offset], chest_crop, pad, (w, h), WINDOW)
        x, y, w, h = inset_panel
        inset = render(slab[:, :, offset], body[:, :, offset], inset_crop, pad, (w, h), INSET_WINDOW)
        rgb[y:y + h, x:x + w] = np.uint8(np.rint(inset * weight))
        if low[2] <= k <= high[2]:
            strokes = {
                'chest': draw_box(rgb, box_edges(chest_crop, chest_panel), CHEST_STROKE, region(chest_panel)),
                'inset': draw_box(rgb, box_edges(inset_crop, inset_panel), INSET_STROKE, region(inset_panel)),
            }
            box_slices.append(k)
        frames.append(rgb)
        Image.fromarray(rgb).save(frames_dir / f'slice_{k:03d}.png')

    # Ping-pong through native slices so the loop seam is one ordinary step,
    # rotated to start on the poster slice so playback begins where the poster is.
    order = list(range(len(frames))) + list(range(len(frames) - 2, 0, -1))
    start = order.index(center_k - first)
    order = order[start:] + order[:start]
    holds = [BOX_HOLD if first + index in box_slices else HOLD for index in order]
    sequence = [frames[index] for index, hold in zip(order, holds) for _ in range(hold)]
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    args.video.parent.mkdir(parents=True, exist_ok=True)
    settings = encode(ffmpeg, sequence, args.video)
    stream = stream_tags(ffmpeg, args.video)
    decoded = decode(ffmpeg, args.video)
    if len(decoded) != len(sequence):
        raise ValueError(f'Encoded {len(decoded)} frames, expected {len(sequence)}')
    outside = np.ones(FRAME[::-1], bool)
    for crop, (x, y, w, h) in ((chest_crop, chest_panel), (inset_crop, inset_panel)):
        mask = np.pad(np.uint8(~body[:, :, order[0]].T) * 255, pad, constant_values=255)
        mask = np.asarray(Image.fromarray(mask).resize(
            (w, h), Image.Resampling.NEAREST, box=tuple(float(v) for v in crop + pad))) > 127
        if crop is inset_crop:
            mask |= weight[:, :, 0] == 0
        outside[y:y + h, x:x + w] = mask
    outside = ndimage.binary_erosion(outside, iterations=6, border_value=1)
    poster = Image.fromarray(frames[center_k - first])
    poster.save(args.poster, quality=85, method=6)
    ffmpeg_version = subprocess.run([ffmpeg, '-version'], capture_output=True, text=True,
                                    check=True).stdout.splitlines()[0]

    def rounded(values, digits=3):
        return [round(float(v), digits) for v in values]

    display = {
        'renderer': 'docs/hero/render_nodule_scroll.py',
        'orientation': 'Radiological axial view: patient right on image left, anterior at top. '
                       'Stored voxel axes are LPS, so each frame is data[:, :, k].T with no flips.',
        'slices': {
            'type': 'Native acquired axial slices; no through-plane interpolation',
            'k_range': [first, last],
            'count': last - first + 1,
            'z_range_ras_mm': rounded([z[0], z[-1]]),
            'slice_spacing_mm': float(slice_mm),
            'range_about_box_center_mm': rounded([z[0] - top['box'][2], z[-1] - top['box'][2]]),
            'poster_k': center_k,
            'poster_z_ras_mm': round(float(affine[2, 3] + slice_mm * center_k), 3),
            'box_center_z_ras_mm': round(top['box'][2], 3),
        },
        'window_hu': {'chest': {**WINDOW, 'range': list(hu_range(WINDOW))},
                      'inset': {**INSET_WINDOW, 'range': list(hu_range(INSET_WINDOW))}},
        'body_mask': f'Largest 3D CT > {BODY_HU} HU component of the displayed slab, holes filled '
                     'per slice; set to true black outside. Contains the predicted box center.',
        'field_of_view': ('The body reaches the first and last image columns, so the flat left '
                          'and right body edges are the edge of the scan\'s '
                          f'{hu.shape[0] * spacing:.0f} mm reconstruction field, not a crop.'
                          if truncated else 'The body lies inside the reconstruction field.'),
        'layout': {
            'note': 'Continuous source-pixel crops (columns = i, rows = j) and frame panels '
                    '(left, top, width, height), fixed for every frame; area beyond the scan '
                    'is black padding.',
            'chest': {
                'source_crop_xyxy': rounded(chest_crop),
                'crop_rule': f'Body bounds of the displayed slab plus {MARGIN_MM:g} mm',
                'frame_panel_xywh': list(chest_panel),
                'scale_px_per_mm': round(chest_panel[2] / ((chest_crop[2] - chest_crop[0]) * spacing), 4),
            },
            'inset': {
                'source_crop_xyxy': rounded(inset_crop),
                'crop_rule': f'{INSET_MM:g} mm square centered on the predicted box',
                'frame_panel_xywh': list(inset_panel),
                'scale_px_per_mm': round(INSET_PX / INSET_MM, 4),
                'fade': f'Smoothstep to black from {FADE_FROM:g} of the inscribed circle\'s '
                        'radius to its edge; the drawn box lies inside the unfaded disk.',
            },
        },
        'display_resampling': 'uniform in-plane Lanczos on the windowed float image',
        'box': {
            'drawn_detection_ranks': [1],
            'drawn_on_k': box_slices,
            'rule': 'Drawn on native slices whose z lies within the box depth',
            'box_voxel_ijk_min': rounded(low),
            'box_voxel_ijk_max': rounded(high),
            'frame_stroke_outer_xyxy': strokes,
            'color': '#ff5a73',
            'stroke_px': {'chest': CHEST_STROKE, 'inset': INSET_STROKE},
            'style': 'Pixel-aligned rectangle centered on the box edges; no antialiasing, glow, '
                     'labels or text',
            'other_detections_in_scroll_range': in_view,
            'confident_threshold_checked': CONFIDENT,
        },
        'annotation_drawn': False,
        'prediction_edits': False,
        'sequence': {
            'pattern': 'ping-pong: first to last slice, then back, without repeating either end; '
                       'rotated to start on the poster slice',
            'first_frame_k': first + order[0],
            'hold_frames_per_slice': {'with_box': BOX_HOLD, 'without_box': HOLD},
            'fps': FPS,
            'frames': len(sequence),
            'duration_s': round(len(sequence) / FPS, 3),
        },
        'encode': {
            'codec': 'H.264 (libx264)', 'crf': CRF, 'preset': 'veryslow', 'pix_fmt': 'yuv420p',
            'color': 'BT.709 primaries, transfer and matrix; limited range', 'faststart': True,
            'audio': None, 'stream': stream,
            'ffmpeg': ffmpeg_version, 'imageio_ffmpeg_version': version('imageio-ffmpeg'),
            'ffmpeg_arguments': settings,
            'poster': 'WebP, quality 85, method 6, the slice nearest the box center',
        },
        'decoded_check': {
            'frames': len(decoded),
            'max_rgb_outside_body': int(decoded[0][outside].max()),
            'outside_body_region': 'Body exterior of the first frame in both panels, outside '
                                   'the inset circle and between panels, eroded by 6 output pixels',
        },
        'outputs': {
            'video': 'site/assets/hero/nodule-scroll.mp4',
            'video_bytes': args.video.stat().st_size,
            'poster': 'site/assets/hero/nodule-scroll-poster.webp',
            'poster_bytes': args.poster.stat().st_size,
            'size_px': list(FRAME),
            'local_frames': 'dist/nodule-scroll-demo/frames/',
        },
    }
    record['display'] = display
    args.record.write_text(json.dumps(record, indent=2) + '\n')
    (args.run_dir / 'display.json').write_text(json.dumps(display, indent=2) + '\n')
    print(json.dumps(display, indent=2))


if __name__ == '__main__':
    main()
