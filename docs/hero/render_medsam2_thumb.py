# /// script
# requires-python = ">=3.13"
# dependencies = ["numpy>=2", "nibabel>=5", "pillow>=12", "scipy>=1.16"]
# ///
"""Render the MedSAM2 thumbnail for the Models list: its nodule mask, close up, in a lung window.

    uv run docs/hero/render_medsam2_thumb.py --ct nodule_01_25mm.nii.gz --labels medsam2_mask.nii.gz

Takes the CT and mask of the medsam2-slices stack (site/assets/hero/medsam2-slices-run.json)
and shows the axial slice where the mask is largest, centered on the mask. The mask is
drawn as the stack draws it: resampled with the CT, thresholded at one half, a translucent
fill and a solid outline. Display transforms only; the mask is never edited.
"""

import argparse
from pathlib import Path

import nibabel as nib
import numpy as np
from PIL import Image
from still_frame import save_catalog_still
from scipy import ndimage

OUT = Path(__file__).resolve().parents[2] / 'site/assets/hero/catalog-medsam2-mlx.webp'
SIZE = (1296, 972)           # 432 CSS pixels at 3x pixel density
FIELD_MM = 110              # width of lung shown around the nodule
WINDOW_HU = (-1000, 200)    # lung window, so the vessels around the nodule show
LESION = (240, 206, 120)    # render_slice_stacks.py's lesion color and fill opacity
FILL = 0.42
OUTLINE_PX = 6


def display(image):
    """Canonical RAS voxels as slices [z][row, col] in radiological orientation, as render_slice_stacks.py shows them."""
    return np.asarray(image.dataobj).transpose(2, 1, 0)[::-1, ::-1, ::-1]


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('--ct', type=Path, required=True)
    parser.add_argument('--labels', type=Path, required=True, help='the medsam2-mlx mask')
    args = parser.parse_args()

    ct_image = nib.as_closest_canonical(nib.load(args.ct))
    mask_image = nib.as_closest_canonical(nib.load(args.labels))
    if ct_image.shape != mask_image.shape or not np.allclose(ct_image.affine, mask_image.affine, atol=1e-4):
        raise ValueError('CT and mask must share one voxel grid')
    col_mm, row_mm = (float(z) for z in ct_image.header.get_zooms()[:2])
    ct = display(ct_image).astype(np.float32)
    mask = display(mask_image) > 0

    k = int(mask.sum(axis=(1, 2)).argmax())
    row, col = ndimage.center_of_mass(mask[k])
    width = FIELD_MM / col_mm
    height = FIELD_MM * SIZE[1] / SIZE[0] / row_mm
    box = (col - width / 2, row - height / 2, col + width / 2, row + height / 2)

    low, high = WINDOW_HU
    gray = Image.fromarray(np.uint8(np.round(np.clip((ct[k] - low) / (high - low), 0, 1) * 255)))
    rgb = np.asarray(gray.resize(SIZE, Image.LANCZOS, box=box), dtype=np.float64)[:, :, None].repeat(3, axis=2)
    shown = np.asarray(Image.fromarray(mask[k].astype(np.float32)).resize(SIZE, Image.BILINEAR, box=box)) >= 0.5
    edge = shown & ~ndimage.binary_erosion(shown, iterations=OUTLINE_PX)
    colour = np.asarray(LESION, dtype=np.float64)
    rgb[shown] = (1 - FILL) * rgb[shown] + FILL * colour
    rgb[edge] = colour
    save_catalog_still(Image.fromarray(np.uint8(np.round(rgb))), OUT)
    print(f'wrote {OUT.name} from slice {k} ({OUT.stat().st_size} bytes)')


if __name__ == '__main__':
    main()
