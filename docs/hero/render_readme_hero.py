# /// script
# requires-python = ">=3.13"
# dependencies = ["numpy>=2", "pillow>=12", "imageio-ffmpeg>=0.6", "resvg-py", "fonttools[woff]"]
# ///
"""Build the GitHub animation from the homepage panels, wordmark and type.

    uv run docs/hero/render_readme_hero.py
    uv run docs/hero/render_readme_hero.py --check

Hold the camera still between dissolves to keep the README download small.
"""

import argparse
import io
import json

import numpy as np
import render_film as film
import resvg_py
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

OUTPUT = film.ROOT / 'docs/homepage.webp'
ASSETS = film.HERO.parent
SIZE = (1280, 800)
HOLD_MS, FADE_FRAMES, FADE_MS = 2500, 10, 50
QUALITY = 84


def heading():
    """Use the space reserved for the headline in the homepage composition."""
    svg = ASSETS / 'brand/wordmark-dark.svg'
    logo = Image.open(io.BytesIO(resvg_py.svg_to_bytes(svg_path=str(svg), width=248)))
    # FreeType needs the uncompressed version of the site's web font.
    face = TTFont(ASSETS / 'fonts/plex-sans-semibold.woff2')
    face.flavor = None
    ttf = io.BytesIO()
    face.save(ttf)
    ttf.seek(0)
    font = ImageFont.truetype(ttf, 54)
    layer = Image.new('RGBA', SIZE)
    layer.alpha_composite(logo, (47, 291))
    draw = ImageDraw.Draw(layer)
    draw.multiline_text((52, 373), 'Medical imaging.\nNative on Mac.', font=font, fill='white', spacing=3)
    return layer


def scene_image(scene, size, title):
    rgb = film.view(film.composite(scene, size), 1.0, size)
    picture = Image.fromarray(np.uint8(np.clip(np.rint(rgb), 0, 255))).resize(SIZE, Image.Resampling.LANCZOS)
    picture.paste(title, mask=title)
    return picture


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Verify the tracked animation without writing it')
    args = parser.parse_args()
    sources = json.loads((film.HERO / 'sources.json').read_text())
    film.validate(sources)
    title = heading()
    scenes = [scene_image(scene, tuple(sources['video']['size']), title) for scene in film.LAYOUT]
    images, durations = [], []
    for index, current in enumerate(scenes):
        following = scenes[(index + 1) % len(scenes)]
        images.append(current)
        durations.append(HOLD_MS)
        for step in range(1, FADE_FRAMES + 1):
            t = film.smoothstep(step / (FADE_FRAMES + 1))
            images.append(Image.blend(current, following, t))
            durations.append(FADE_MS)
    data = io.BytesIO()
    images[0].save(data, format='WEBP', save_all=True, append_images=images[1:], duration=durations,
                   loop=0, quality=QUALITY, method=5)
    if args.check:
        if data.getvalue() != OUTPUT.read_bytes():
            parser.error('Rebuild docs/homepage.webp with uv run docs/hero/render_readme_hero.py')
    else:
        OUTPUT.write_bytes(data.getvalue())
    print(f'{OUTPUT.relative_to(film.ROOT)}: {len(images)} frames, {OUTPUT.stat().st_size} bytes')


if __name__ == '__main__':
    main()
