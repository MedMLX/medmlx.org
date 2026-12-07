# /// script
# requires-python = ">=3.13"
# dependencies = ["nibabel>=5", "numpy>=2", "pillow>=12"]
# ///
"""Render registered comparison images from saved LesionDiffusion and FlexibleUNet outputs."""

import argparse
from pathlib import Path

import nibabel as nib
import numpy as np
from PIL import Image, ImageFilter

ASSETS = Path(__file__).resolve().parents[2] / "site/assets/hero"
FRAME = (960, 720)
CT_WINDOW = (-160.0, 240.0)
# Reuse the visible field of the public Kvasir example, beyond the on-screen text.
ENDOSCOPY_CROP = (202, 135, 714, 519)


def save_pair(
    name: str, before: Image.Image, after: Image.Image, crop: tuple[int, int, int, int]
) -> None:
    """Apply one 4:3 crop to both registered views."""
    left, top, right, bottom = crop
    if before.size != after.size or not (0 <= left < right <= before.width and 0 <= top < bottom <= before.height):
        raise ValueError("Both images must cover the same crop")
    if (right - left) * 3 != (bottom - top) * 4:
        raise ValueError("The comparison crop must have a 4:3 aspect ratio")
    for view, image in (("original", before), ("output", after)):
        image.crop(crop).resize(FRAME, Image.Resampling.LANCZOS).save(
            ASSETS / f"{name}-{view}.webp", lossless=True, method=6
        )


def render_lesion(
    source: Path, generated: Path, index: int, crop: tuple[int, int, int, int]
) -> None:
    """Window and display the same radiological axial plane from both CTs."""
    before = nib.as_closest_canonical(nib.load(source))
    after = nib.as_closest_canonical(nib.load(generated))
    if (
        len(before.shape) != 3
        or before.shape != after.shape
        or not np.allclose(before.affine, after.affine, atol=1e-4, rtol=0)
    ):
        raise ValueError("Source and generated CT must share one voxel grid")
    if not 0 <= index < before.shape[2]:
        raise ValueError("Slice index falls outside the CT")
    low, high = CT_WINDOW

    def window(data: np.ndarray) -> Image.Image:
        # RAS anatomy is displayed with the patient's right on the left.
        axial = data.T[::-1, ::-1]
        scaled = np.clip((axial - low) / (high - low), 0, 1)
        return Image.fromarray(np.rint(255 * scaled).astype(np.uint8))

    save_pair(
        "lesiondiffusion-mlx",
        window(np.asarray(before.dataobj[:, :, index])),
        window(np.asarray(after.dataobj[:, :, index])),
        crop,
    )


def render_endoscopy(source: Path, prediction: Path) -> None:
    """Draw the instrument mask on its original endoscopy frame."""
    with Image.open(source) as source_image, Image.open(prediction) as prediction_image:
        before = source_image.convert("RGB")
        mask = prediction_image.convert("L")
    if before.size != mask.size or not np.array_equal(np.unique(mask), [0, 255]):
        raise ValueError("Expected a binary instrument mask on the source frame grid")
    tint = Image.new("RGB", before.size, (255, 203, 60))
    fill = mask.point(lambda value: 123 if value else 0)
    outline = np.asarray(mask) > np.asarray(mask.filter(ImageFilter.MinFilter(3)))
    alpha = np.where(outline, 255, np.asarray(fill)).astype(np.uint8)
    after = Image.composite(tint, before, Image.fromarray(alpha))
    save_pair("flexible-unet-mlx", before, after, ENDOSCOPY_CROP)


def main() -> None:
    """Select the renderer and pass the saved input and output paths."""
    parser = argparse.ArgumentParser(description=__doc__)
    models = parser.add_subparsers(dest="model", required=True)
    lesion = models.add_parser("lesion")
    lesion.add_argument("--source", type=Path, required=True)
    lesion.add_argument("--generated", type=Path, required=True)
    lesion.add_argument("--slice", type=int, required=True)
    lesion.add_argument("--crop", nargs=4, type=int, required=True)
    endoscopy = models.add_parser("endoscopy")
    endoscopy.add_argument("--source", type=Path, required=True)
    endoscopy.add_argument("--prediction", type=Path, required=True)
    args = parser.parse_args()
    if args.model == "lesion":
        render_lesion(args.source, args.generated, args.slice, tuple(args.crop))
    else:
        render_endoscopy(args.source, args.prediction)


if __name__ == "__main__":
    main()
