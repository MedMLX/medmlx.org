"""Save the turntable's first frame at the native VTK render-window resolution."""

import numpy as np
from PIL import Image


def save_spin_poster(pixels, fade_fraction, path):
    """Apply the camera view's bottom fade before the video frame is downsampled."""
    rgb = pixels.copy()
    rows = round(rgb.shape[0] * fade_fraction)
    t = np.linspace(0, 1, rows)
    alpha = 1 - t * t * (3 - 2 * t)
    rgb[-rows:] = np.rint(rgb[-rows:] * alpha[:, None, None]).astype(np.uint8)
    Image.fromarray(rgb).save(path, lossless=True, method=6)
