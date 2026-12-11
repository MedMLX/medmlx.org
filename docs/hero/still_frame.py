"""Frame a cropped model output at its source resolution for the website."""

from math import ceil

from PIL import Image


def frame_subject(image, fill):
    """Add black margins to a native-size subject on an exact 4:3 canvas."""
    unit = ceil(max(image.width / (4 * fill), image.height / (3 * fill)))
    canvas = Image.new('RGB', (4 * unit, 3 * unit))
    canvas.paste(image, ((canvas.width - image.width) // 2, (canvas.height - image.height) // 2))
    return canvas


def save_catalog_still(image, path):
    """Write the source-detail still and a compact version for smaller displays."""
    image.save(path, lossless=True, method=6)
    compact = image.copy()
    compact.thumbnail((432, 324), Image.LANCZOS)
    compact.save(path.with_stem(path.stem + '-compact'), lossless=True, method=6)
