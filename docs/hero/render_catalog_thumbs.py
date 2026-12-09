# /// script
# requires-python = ">=3.13"
# dependencies = ["numpy>=2", "pillow>=12"]
# ///
"""Render the Models list thumbnail of every model with page media.

    uv run docs/hero/render_catalog_thumbs.py

Each thumbnail takes an image the site already shows (one panel of it where the page
media has several), trims it to its subject and fits it on a black 4:3 canvas, so
every subject fills its frame the same way. A vision-language model's thumbnail adds
a short bubble with words from its answer. Radiomics and MedSAM2 have their own
renderers (render_radiomics_thumb.py, render_medsam2_thumb.py). Display transforms
only. Rerun after re-rendering any source below.
"""

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / 'site/assets/hero'
SIZE = (432, 324)   # 2.25x the 192 x 144 list thumbnail
MARGIN = 0.04       # share of each side left black
BLACK_LEVEL = 18    # brightest channel at or below this counts as background
SUBJECT_SHARE = 0.01  # a row or column belongs to the subject when this share of it is brighter
FULL_BLEED = 0.9    # a source lit over this share is a photo or close-up: shown edge to edge
# Model slug: (source image, panel box (x0, y0, x1, y1) in source pixels, or None for all of it).
THUMBS = {
    'totalsegmentator-mlx': ('totalseg-spin-poster.webp', None),
    'siam': ('siam-spin-poster.webp', None),
    'nnunet-mlx': ('featured-liver.webp', None),
    'mlx-segment-ct': ('vista.webp', None),                                # 3D anatomy render
    'segresnet-mlx': ('featured-segresnet.webp', None),
    'unest-mlx': ('featured-kidney.webp', None),
    'swin-unetr-mlx': ('abdomen-scroll-poster.webp', None),
    'sam3-mlx': ('sam3-mlx-output.webp', None),
    'biomedparse-mlx': ('featured-prompt.webp', None),
    'musclemap-mlx': ('musclemap-spin-poster.webp', None),
    'synthseg-mlx': ('featured-brain.webp', None),
    'flexray-mlx': ('featured-xray.webp', None),
    'flexible-unet-mlx': ('flexible-unet-mlx-output.webp', None),
    'lung-nodule-mlx': ('nodule-scroll-poster.webp', (0, 0, 545, 520)),    # chest with the nodule box
    'fdg-pet-ct-mlx': ('featured-pet.webp', None),
    'mlx-generate-ctmr': ('generation-grid-poster.webp', None),
    'lesiondiffusion-mlx': ('lesiondiffusion-mlx-output.webp', None),
    'mlx-reason-ct': ('vision-attention-poster.webp', None),
    'med-vlm-mlx': ('featured-medgemma.webp', (40, 190, 456, 720)),        # radiograph below its side labels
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


def fit(image, size, margin):
    """Scale the image to fit inside size less the margin, centered on black."""
    room = (size[0] * (1 - 2 * margin), size[1] * (1 - 2 * margin))
    scale = min(room[0] / image.width, room[1] / image.height)
    fitted = image.resize((round(image.width * scale), round(image.height * scale)), Image.LANCZOS)
    canvas = Image.new('RGB', size)
    canvas.paste(fitted, ((size[0] - fitted.width) // 2, (size[1] - fitted.height) // 2))
    return canvas


def cover(image):
    """Crop the image's center to 4:3 and scale it to fill the frame."""
    width = min(image.width, round(image.height * SIZE[0] / SIZE[1]))
    height = round(width * SIZE[1] / SIZE[0])
    left, top = (image.width - width) // 2, (image.height - height) // 2
    return image.crop((left, top, left + width, top + height)).resize(SIZE, Image.LANCZOS)


def thumbnail(source, box, answer=None):
    image = Image.open(ASSETS / source).convert('RGB')
    if box:
        image = image.crop(box)
    if (np.asarray(image).max(axis=2) > BLACK_LEVEL).mean() > FULL_BLEED:
        return cover(image)
    image = subject(image)
    if answer:
        # The image sits left of center so the bubble overlaps its lower right.
        canvas = Image.new('RGB', SIZE)
        canvas.paste(fit(image, (260, 300), 0), (40, 12))
        image = subject(bubble(canvas, answer))
    return fit(image, SIZE, MARGIN)


def bubble(canvas, lines):
    font = ImageFont.truetype(str(ROOT / 'site/assets/fonts/plex-sans-regular.woff2'), BUBBLE_FONT_PX)
    width = max(font.getlength(line) for line in lines) + 2 * BUBBLE_PAD
    height = BUBBLE_LINE_PX * len(lines) + 34
    box = (SIZE[0] - 12 - width, 186, SIZE[0] - 12, 186 + height)
    layer = Image.new('RGBA', SIZE, (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    draw.rounded_rectangle(box, radius=22, fill=BUBBLE_RGBA)
    for n, line in enumerate(lines):
        draw.text((box[0] + BUBBLE_PAD, box[1] + BUBBLE_PAD + n * BUBBLE_LINE_PX), line, font=font, fill=(235, 235, 240))
    return Image.alpha_composite(canvas.convert('RGBA'), layer).convert('RGB')


def main():
    for slug, (source, box) in THUMBS.items():
        out = ASSETS / f'catalog-{slug}.webp'
        thumbnail(source, box, ANSWERS.get(slug)).save(out, quality=85, method=6)
        print(f'{out.name} from {source}')


if __name__ == '__main__':
    main()
