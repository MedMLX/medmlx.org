# /// script
# requires-python = ">=3.13"
# dependencies = ["numpy>=2", "pillow>=12"]
# ///
"""Render Models list thumbnails from page media.

    uv run docs/hero/render_catalog_thumbs.py

Each thumbnail takes an image the site already shows (one panel of it where the page
media has several), trims it to its subject and fits it on a black 4:3 canvas, so
every subject fills its frame the same way. A vision-language model's thumbnail adds
a short bubble with words from its answer. VISTA-3D, Radiomics and MedSAM2 use their own
render_*_thumb.py scripts to draw directly from model outputs. Display transforms
only. Rerun after re-rendering any source below.
"""

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from still_frame import frame_subject, save_catalog_still

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / 'site/assets/hero'
BUBBLE_SCALE = 3    # rasterize lettering for a 432 CSS-pixel card on a 3x display
MARGIN = 0.04       # share of each side left black
BLACK_LEVEL = 18    # brightest channel at or below this counts as background
SUBJECT_SHARE = 0.01  # a row or column belongs to the subject when this share of it is brighter
FULL_BLEED = 0.9    # a source lit over this share is a photo or close-up: shown edge to edge
# Model slug: (source image, panel box (x0, y0, x1, y1) in source pixels, or None for all of it).
THUMBS = {
    'totalsegmentator-mlx': ('totalseg-spin-poster.webp', None),
    'siam': ('siam-spin-poster.webp', None),
    'nnunet-mlx': ('featured-liver.webp', None),
    'segresnet-mlx': ('tumor.webp', None),
    'unest-mlx': ('featured-kidney.webp', None),
    'swin-unetr-mlx': ('abdomen-scroll-poster.webp', None),
    'sam3-mlx': ('sam3-mlx-output.webp', None),
    'biomedparse-mlx': ('featured-prompt.webp', None),
    'nninteractive-mlx': ('nninteractive-prompts.webp', None),
    'musclemap-mlx': ('musclemap-spin-poster.webp', None),
    'synthseg-mlx': ('synthseg-cortex.webp', None),
    'flexray-mlx': ('featured-xray.webp', None),
    'flexible-unet-mlx': ('flexible-unet-mlx-output.webp', None),
    'lung-nodule-mlx': ('nodule-scroll-poster.webp', (224, 185, 480, 377)),  # lung detail with the predicted box
    'fdg-pet-ct-mlx': ('featured-pet.webp', None),
    'mlx-generate-ctmr': ('generation-grid-poster.webp', None),
    'lesiondiffusion-mlx': ('lesiondiffusion-mlx-output.webp', None),
    'mlx-reason-ct': ('vision-attention-poster.webp', None),
    'med-vlm-mlx': ('featured-medgemma.webp', (84, 398, 956, 1509)),        # radiograph below its side labels
    'biomedclip-mlx': ('featured-biomedclip.webp', (260, 0, 960, 720)),       # images and scores, without the labels
    'unigradicon-mlx': ('unigradicon-mlx-output.webp', None),
    'merlin-mlx': ('merlin-features-poster.webp', (18, 0, 382, 520)),
    'radimagenet-mlx': ('feature-scroll-poster.webp', None),
}
# From MedGemma's answer in med-vlm-mlx docs/example.png: "Overall, this is a normal chest radiograph."
ANSWERS = {'med-vlm-mlx': ('Normal chest', 'radiograph.')}
BUBBLE_FONT_PX, BUBBLE_LINE_PX, BUBBLE_PAD = 32, 44, 22
BUBBLE_RGBA = (44, 44, 46, 238)  # the report card of the Vision-language loop


def subject(image):
    """The image cropped to the rows and columns that hold its subject."""
    lit = np.asarray(image).max(axis=2) > BLACK_LEVEL
    rows = np.flatnonzero(lit.mean(axis=1) > SUBJECT_SHARE)
    cols = np.flatnonzero(lit.mean(axis=0) > SUBJECT_SHARE)
    return image.crop((cols[0], rows[0], cols[-1] + 1, rows[-1] + 1))


def fit(image, size):
    """Fit the radiograph inside its allotted space beside the answer bubble."""
    scale = min(size[0] / image.width, size[1] / image.height)
    fitted = image.resize((round(image.width * scale), round(image.height * scale)), Image.LANCZOS)
    canvas = Image.new('RGB', size)
    canvas.paste(fitted, ((size[0] - fitted.width) // 2, (size[1] - fitted.height) // 2))
    return canvas


def cover(image):
    """Keep the largest centered 4:3 crop at its original resolution."""
    unit = min(image.width // 4, image.height // 3)
    width, height = 4 * unit, 3 * unit
    left, top = (image.width - width) // 2, (image.height - height) // 2
    return image.crop((left, top, left + width, top + height))


def thumbnail(source, box, answer=None):
    image = Image.open(ASSETS / source).convert('RGB')
    if box:
        image = image.crop(box)
    if (np.asarray(image).max(axis=2) > BLACK_LEVEL).mean() > FULL_BLEED:
        return cover(image)
    image = subject(image)
    if answer:
        # The image sits left of center so the bubble overlaps its lower right.
        canvas = Image.new('RGB', (432 * BUBBLE_SCALE, 324 * BUBBLE_SCALE))
        radiograph = fit(image, (260 * BUBBLE_SCALE, 300 * BUBBLE_SCALE))
        canvas.paste(radiograph, (40 * BUBBLE_SCALE, 12 * BUBBLE_SCALE))
        image = subject(bubble(canvas, answer))
    return frame_subject(image, 1 - 2 * MARGIN)


def bubble(canvas, lines):
    scale = BUBBLE_SCALE
    pad = BUBBLE_PAD * scale
    font = ImageFont.truetype(str(ROOT / 'site/assets/fonts/plex-sans-regular.woff2'), BUBBLE_FONT_PX * scale)
    width = max(font.getlength(line) for line in lines) + 2 * pad
    height = (BUBBLE_LINE_PX * len(lines) + 34) * scale
    right, top = canvas.width - 12 * scale, 186 * scale
    box = (right - width, top, right, top + height)
    layer = Image.new('RGBA', canvas.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    draw.rounded_rectangle(box, radius=22 * scale, fill=BUBBLE_RGBA)
    for n, line in enumerate(lines):
        draw.text((box[0] + pad, box[1] + pad + n * BUBBLE_LINE_PX * scale), line, font=font, fill=(235, 235, 240))
    return Image.alpha_composite(canvas.convert('RGBA'), layer).convert('RGB')


def main():
    for slug, (source, box) in THUMBS.items():
        out = ASSETS / f'catalog-{slug}.webp'
        save_catalog_still(thumbnail(source, box, ANSWERS.get(slug)), out,
                           portrait=slug in {'totalsegmentator-mlx', 'siam', 'musclemap-mlx', 'merlin-mlx'})
        print(f'{out.name} from {source}')


if __name__ == '__main__':
    main()
