"""Frame a cropped model output at its source resolution for the website."""

from math import ceil

from PIL import Image


def frame_subject(image, fill):
    """Add black margins to a native-size subject on an exact 4:3 canvas."""
    unit = ceil(max(image.width / (4 * fill), image.height / (3 * fill)))
    canvas = Image.new('RGB', (4 * unit, 3 * unit))
    canvas.paste(image, ((canvas.width - image.width) // 2, (canvas.height - image.height) // 2))
    return canvas


def save_catalog_sizes(image, path, *, portrait=False):
    """Downsample from the original 4:3 still for each display size."""
    sizes = {'compact': 432}
    if portrait:
        sizes['portrait'] = 672
    for suffix, width in sizes.items():
        scaled = image.copy()
        scaled.thumbnail((width, width * 3 // 4), Image.LANCZOS)
        scaled.save(path.with_stem(f'{path.stem}-{suffix}'), lossless=True, method=6)


def save_catalog_still(image, path, *, portrait=False):
    """Write the source-detail still and its responsive variants."""
    image.save(path, lossless=True, method=6)
    save_catalog_sizes(image, path, portrait=portrait)
