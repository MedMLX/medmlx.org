# /// script
# requires-python = ">=3.13,<3.15"
# dependencies = [
#     "totalsegmentator-mlx==0.1.6",
#     "vtk>=9.5",
#     "nibabel>=5",
#     "numpy>=2",
#     "pillow>=12",
#     "scipy>=1.16",
#     "imageio-ffmpeg>=0.6",
# ]
# ///
"""Render the homepage comparison from the two original autoPET-III-Lite masks."""

import argparse
import subprocess
from pathlib import Path

import imageio_ffmpeg
from PIL import Image
from render_musclemap_views import spin_scene as musclemap_scene
from render_totalseg_spin import ASSETS, FRAME, START_AZIMUTH
from render_totalseg_spin import spin_scene as totalseg_scene

FPS = 60
FRAMES = 13 * FPS


def render(total_mask: Path, muscle_mask: Path, output: Path) -> None:
    """Sample both cameras at the same angle and stream one frame per step."""
    total, _, _ = totalseg_scene(total_mask)
    muscle, _ = musclemap_scene(muscle_mask)
    width, height = FRAME
    # The center half of each camera frame contains its full turn.
    crop = (width // 4, 0, 3 * width // 4, height)
    frame = Image.new('RGB', FRAME)
    output.mkdir(parents=True, exist_ok=True)
    command = [
        imageio_ffmpeg.get_ffmpeg_exe(), '-loglevel', 'error', '-y',
        '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{width}x{height}', '-r', str(FPS), '-i', '-',
        '-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-g', str(2 * FPS),
        '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-pix_fmt', 'yuv420p',
        '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
        '-color_range', 'tv', '-movflags', '+faststart', '-an', str(output / 'paired-spin.mp4'),
    ]
    with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
        assert encoder.stdin is not None
        for index in range(FRAMES):
            angle = START_AZIMUTH + 360.0 * index / FRAMES
            frame.paste(total(angle).crop(crop), (0, 0))
            frame.paste(muscle(angle).crop(crop), (width // 2, 0))
            if index == 0:
                frame.save(output / 'paired-spin-poster.webp', quality=95, method=6)
            encoder.stdin.write(frame.tobytes())
            if (index + 1) % FPS == 0:
                print(f'{index + 1}/{FRAMES}', flush=True)
    if encoder.returncode:
        raise subprocess.CalledProcessError(encoder.returncode, command)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('total_mask', type=Path)
    parser.add_argument('muscle_mask', type=Path)
    parser.add_argument('--output', type=Path, default=ASSETS)
    args = parser.parse_args()
    render(args.total_mask, args.muscle_mask, args.output)
