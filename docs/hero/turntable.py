"""Render the CT turntables at a requested camera angle, in degrees."""

import numpy as np
import vtk
from PIL import Image
from spin_poster import save_spin_poster


def turntable(renderer, lights, size, supersample, fade_fraction, *, light_origin):
    """Keep each model's projection and studio lighting as its camera turns."""
    camera = renderer.GetActiveCamera()
    x, y, z = camera.GetFocalPoint()
    window = vtk.vtkRenderWindow()
    window.SetOffScreenRendering(1)
    window.SetMultiSamples(0)
    window.AddRenderer(renderer)
    window.SetSize(size[0] * supersample, size[1] * supersample)
    grab = vtk.vtkWindowToImageFilter()
    grab.SetInput(window)
    grab.ReadFrontBufferOff()
    grab.ShouldRerenderOff()

    rows = int(fade_fraction * size[1])
    t = np.linspace(0, 1, rows)
    fade = 1 - t * t * (3 - 2 * t)

    def draw(azimuth, poster=None):
        """Render one view, saving a native-resolution poster when requested."""
        turn = np.radians(azimuth)
        camera.SetPosition(x - 2000 * np.sin(turn), y + 2000 * np.cos(turn), z)
        # The two models specify light offsets at different camera azimuths.
        delta = turn - np.radians(light_origin)
        c, s = np.cos(delta), np.sin(delta)
        for light, (dx, dy, dz) in lights:
            light.SetPosition(x + c * dx - s * dy, y + s * dx + c * dy, z + dz)
        renderer.ResetCameraClippingRange()
        window.Render()
        grab.Modified()
        grab.Update()
        data = grab.GetOutput()
        width, height, _ = data.GetDimensions()
        pixels = np.frombuffer(data.GetPointData().GetScalars(), dtype=np.uint8)
        pixels = pixels.reshape(height, width, -1)[::-1, :, :3]
        if poster is not None:
            save_spin_poster(pixels, fade_fraction, poster)
        frame = Image.fromarray(np.ascontiguousarray(pixels)).resize(size, Image.LANCZOS)
        rgb = np.array(frame)
        rgb[-rows:] = np.rint(rgb[-rows:] * fade[:, None, None]).astype(np.uint8)
        return Image.fromarray(rgb)

    return draw
