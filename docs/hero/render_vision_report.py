# /// script
# requires-python = ">=3.13"
# dependencies = ["imageio-ffmpeg>=0.6", "nibabel>=5", "numpy>=2", "pillow>=12", "scipy>=1.16"]
# ///
"""Render the homepage Vision-language example from the saved MLX-Reason-CT run.

    uv run docs/hero/render_vision_report.py
"""

import json
from contextlib import closing

import imageio_ffmpeg
import numpy as np
import render_vision_attention as vision
from PIL import Image, ImageDraw, ImageFont


def report():
    """Keep one sentence still as each token's attention moves over the CT."""
    record = json.loads((vision.RUN_DIR / 'inference.json').read_text())
    with np.load(vision.RUN_DIR / 'attention.npz') as data:
        _, _, schedule, scans = vision.attention_sequence(record, data, window=(-220, 1560), mask_body=True)
    sentence = vision.EXCERPT.partition(': ')[2].partition('.')[0] + '.'
    pieces = record['pieces']
    start = ''.join(pieces).index(sentence)
    offsets = np.cumsum([len(p) for p in pieces]) - start
    font = ImageFont.truetype(str(vision.ROOT / 'site/assets/fonts/plex-sans-regular.woff2'), 38)
    quote = f'“{sentence}”'
    x = (vision.SIZE[0] - font.getlength(quote)) / 2
    if x < 12:
        raise ValueError('Report excerpt exceeds the frame')
    first = None
    for (_, token, _, _), rgb in zip(schedule, scans, strict=True):
        if token is None or offsets[token] <= 0:
            continue
        if offsets[token] >= len(sentence):
            break
        end = int(offsets[token])
        left = sentence.rfind(' ', 0, end) + 1
        right = (sentence + ' ').index(' ', end)
        frame = Image.new('RGB', vision.SIZE)
        scan = Image.fromarray(rgb)
        scan = scan.resize((round(440 * scan.width / scan.height), 440), Image.Resampling.LANCZOS)
        frame.paste(scan, ((frame.width - scan.width) // 2, 0))
        draw = ImageDraw.Draw(frame)
        for a, b, color in ((0, left + 1, '#d2d2d7'), (left + 1, right + 1, '#ffb440'),
                            (right + 1, len(quote), '#d2d2d7')):
            draw.text((x + font.getlength(quote[:a]), 450), quote[a:b], font=font, fill=color)
        if first is None:
            first = frame
        yield frame
    for _ in range(vision.FPS):
        yield frame
    for i in range(1, vision.FADE_FRAMES):
        yield Image.blend(frame, first, i / vision.FADE_FRAMES)


def main():
    video = vision.ASSETS / 'vision-report.mp4'
    output = ['-preset', 'slow', '-crf', '22', '-vf', vision.COLOR_FILTER, '-movflags', '+faststart', '-an']
    with closing(imageio_ffmpeg.write_frames(str(video), vision.SIZE, fps=vision.FPS, codec='libx264',
                                            macro_block_size=1, quality=None, output_params=output)) as movie:
        next(movie)
        for i, frame in enumerate(report()):
            if i == 7 * vision.FRAMES_PER_TOKEN:  # The token “mass”
                frame.save(video.with_name(f'{video.stem}-poster.webp'), quality=92, method=6)
            movie.send(frame.tobytes())
    print(f'{video.name}: {i + 1} frames at {vision.FPS} fps, {video.stat().st_size} bytes')


if __name__ == '__main__':
    main()
