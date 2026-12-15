# /// script
# requires-python = ">=3.13"
# dependencies = ["nibabel>=5", "numpy>=2", "pillow>=12", "scipy>=1.16", "vtk>=9.5", "imageio-ffmpeg>=0.6"]
# ///
"""Render a full turn from a saved VISTA-3D, SegResNet or nnInteractive prediction in physical space."""

import argparse
import hashlib
import json
import subprocess
from pathlib import Path

import imageio_ffmpeg
import nibabel as nib
import numpy as np
import vtk
from anatomy import lookup
from PIL import Image
from render_vista_thumb import surface, vista_scene
from scipy import ndimage

ASSETS = Path(__file__).resolve().parents[2] / 'site/assets/hero'
FRAMES, FPS = 720, 60
RENAL = {'artery': (224, 74, 72), 'vein': (64, 149, 231), 'ureter': (249, 198, 69),
         'neoplasm': (219, 80, 150), 'parenchyma': (208, 161, 130)}
SOURCES = {
    'vista': ('AMOS22 amos_0008', 'mlx-segment-ct segment_all'),
    'segresnet': ('CPTAC-CCRCC C3N-00380', 'segresnet-mlx 0.6.1'),
    'nninteractive': ('HCC-TACE-Seg HCC_063', 'nninteractive-mlx 0.1.0, one click (liver) and one box (tumor)'),
}


def renal_scene(mask, receipt):
    """Frame the left kidney on the RAS grid, retaining the prediction's label boundaries."""
    info = json.loads(receipt.read_text())['details']
    ids = {name: int(key) for key, name in info['labels'].items()}
    image = nib.as_closest_canonical(nib.load(mask))
    spacing = np.array(image.header.get_zooms()[:3])
    if not np.allclose(image.affine[:3, :3], np.diag(spacing), atol=1e-4):
        raise ValueError('Expected an axis-aligned renal label map')
    data = np.asarray(image.dataobj)
    components, _ = ndimage.label(data == ids['parenchyma'])
    # The two largest parenchyma components are the kidneys. Left is lower RAS x.
    kidneys = np.argsort(np.bincount(components.ravel())[1:])[-2:] + 1
    left = min(kidneys, key=lambda i: ndimage.center_of_mass(components == i)[0])
    roi = ndimage.distance_transform_edt(components != left, sampling=spacing) <= 20
    visible = np.zeros(data.shape, dtype=np.uint8)
    for name in RENAL:
        parts, _ = ndimage.label((data == ids[name]) & roi)
        keep = np.bincount(parts.ravel()) * np.prod(spacing) >= 500
        keep[0] = False
        visible[keep[parts]] = ids[name]
    # Exclude isolated islands from the display, leaving the saved mask intact.
    groups, _ = ndimage.label(visible != 0)
    attached = np.argmax(np.bincount(groups[components == left])[1:]) + 1
    renderer = vtk.vtkRenderer()
    for name, color in RENAL.items():
        selected = (groups == attached) & (visible == ids[name])
        if not selected.any():
            continue
        box = ndimage.find_objects(selected.astype(np.uint8))[0]
        origin = nib.affines.apply_affine(image.affine, [axis.start for axis in box])
        mapper = vtk.vtkPolyDataMapper()
        mapper.SetInputData(surface(selected[box], spacing, origin))
        mapper.ScalarVisibilityOff()
        actor = vtk.vtkActor()
        actor.SetMapper(mapper)
        prop = actor.GetProperty()
        prop.SetColor(*(np.array(color) / 255))
        prop.SetInterpolationToPhong()
        prop.SetSpecular(0.32)
        prop.SetSpecularPower(32)
        prop.SetAmbient(0.18)
        if name == 'parenchyma':
            prop.SetOpacity(0.45)
        renderer.AddActor(actor)
    renderer.UseFXAAOn()
    renderer.SetUseDepthPeeling(True)
    renderer.SetMaximumNumberOfPeels(12)
    renderer.SetOcclusionRatio(0)
    camera = renderer.GetActiveCamera()
    camera.SetPosition(0.34, 1, 0.06)
    camera.SetViewUp(0, 0, 1)
    camera.ParallelProjectionOn()
    renderer.ResetCamera()
    return renderer


def prompted_scene(masks, receipts):
    """The liver from one click, translucent, around the tumor from one box, on the RAS grid."""
    renderer = vtk.vtkRenderer()
    renderer.SetBackground(0, 0, 0)
    for mask, receipt, name in zip(masks, receipts, ('liver', 'liver tumor'), strict=True):
        run = json.loads(receipt.read_text())
        if run['module'] != 'nninteractive_mlx.medmlx' or Path(run['result']['outputs']['mask']).name != mask.name:
            raise ValueError(f'{receipt} does not record {mask}')
        image = nib.as_closest_canonical(nib.load(mask))
        spacing = np.array(image.header.get_zooms()[:3])
        if not np.allclose(image.affine[:3, :3], np.diag(spacing), atol=1e-4):
            raise ValueError('Expected an axis-aligned RAS mask')
        selected = np.asarray(image.dataobj) == 1
        box = ndimage.find_objects(selected.astype(np.uint8))[0]
        origin = nib.affines.apply_affine(image.affine, [axis.start for axis in box])
        mapper = vtk.vtkPolyDataMapper()
        mapper.SetInputData(surface(selected[box], spacing, origin))
        mapper.ScalarVisibilityOff()
        actor = vtk.vtkActor()
        actor.SetMapper(mapper)
        prop = actor.GetProperty()
        prop.SetColor(*(np.array(lookup(name)) / 255))
        prop.SetInterpolationToPhong()
        prop.SetSpecular(0.32)
        prop.SetSpecularPower(32)
        prop.SetAmbient(0.18)
        if name == 'liver':
            prop.SetOpacity(0.42)
        renderer.AddActor(actor)
    renderer.UseFXAAOn()
    renderer.SetUseDepthPeeling(True)
    renderer.SetMaximumNumberOfPeels(12)
    renderer.SetOcclusionRatio(0)
    camera = renderer.GetActiveCamera()
    camera.SetPosition(0.34, 1, 0.12)
    camera.SetViewUp(0, 0, 1)
    camera.ParallelProjectionOn()
    renderer.ResetCamera()
    return renderer


def render(kind, masks, receipts, preview):
    if kind == 'nninteractive':
        renderer = prompted_scene(masks, receipts)
    else:
        renderer = (vista_scene if kind == 'vista' else renal_scene)(masks[0], receipts[0])
    camera = renderer.GetActiveCamera()
    center = np.array(camera.GetFocalPoint())
    start = np.array(camera.GetPosition()) - center
    lights = [(light, np.array(light.GetPosition()) - center) for light in renderer.GetLights()]
    points = np.concatenate([np.asarray(actor.GetMapper().GetInput().GetPoints().GetData())
                             for actor in renderer.GetActors()]) - center
    radius = np.hypot(points[:, 0], points[:, 1])
    tilt = np.arcsin(start[2] / np.linalg.norm(start))
    height = np.abs(points[:, 2]) * np.cos(tilt) + radius * abs(np.sin(tilt))
    camera.SetParallelScale(max(height.max(), radius.max() * 0.75) / 0.93)
    renderer.SetSSAOKernelSize(32)
    window = vtk.vtkRenderWindow()
    window.SetOffScreenRendering(1)
    window.SetMultiSamples(0)
    window.SetAlphaBitPlanes(1)
    window.SetSize(1440, 1080)
    window.AddRenderer(renderer)
    grab = vtk.vtkWindowToImageFilter()
    grab.SetInput(window)
    grab.ReadFrontBufferOff()
    grab.ShouldRerenderOff()
    stem = kind + '-spin'
    video = ASSETS / (stem + '.mp4')
    if not preview:
        encoder = subprocess.Popen([
            imageio_ffmpeg.get_ffmpeg_exe(), '-loglevel', 'error', '-y', '-f', 'rawvideo',
            '-pix_fmt', 'rgb24', '-s', '960x720', '-r', str(FPS), '-i', '-', '-c:v', 'libx264',
            '-preset', 'slow', '-crf', '17', '-g', '20', '-vf', 'scale=out_color_matrix=bt709:out_range=tv',
            '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709',
            '-color_trc', 'bt709', '-movflags', '+faststart', '-an', str(video)], stdin=subprocess.PIPE)
    for i in range(0, FRAMES, FRAMES // 8 if preview else 1):
        angle = 2 * np.pi * i / FRAMES
        c, s = np.cos(angle), np.sin(angle)
        rotation = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
        camera.SetPosition(*(center + rotation @ start))
        for light, offset in lights:
            light.SetPosition(*(center + rotation @ offset))
        renderer.ResetCameraClippingRange()
        window.Render()
        grab.Modified()
        grab.Update()
        pixels = np.asarray(grab.GetOutput().GetPointData().GetScalars()).reshape(1080, 1440, 3)[::-1]
        image = Image.fromarray(pixels)
        if preview:
            image.resize((360, 270), Image.LANCZOS).save(preview / f'{stem}-{i}.png')
            continue
        if i == 0:
            image.save(ASSETS / (stem + '-poster.webp'), lossless=True)
        encoder.stdin.write(image.resize((960, 720), Image.LANCZOS).tobytes())
    window.Finalize()
    if preview:
        return
    encoder.stdin.close()
    if encoder.wait():
        raise RuntimeError('Turntable encode failed')
    record = {
        'source': SOURCES[kind][0], 'model': SOURCES[kind][1],
        # nnInteractive draws two masks, so its record lists both hashes.
        'mask_sha256': ([hashlib.sha256(mask.read_bytes()).hexdigest() for mask in masks] if len(masks) > 1
                        else hashlib.sha256(masks[0].read_bytes()).hexdigest()),
        'renderer': 'docs/hero/render_model_spins.py', 'frames': FRAMES, 'fps': FPS,
        'step_degrees': 360 / FRAMES, 'size': [960, 720], 'bytes': video.stat().st_size,
    }
    (ASSETS / (stem + '-run.json')).write_text(json.dumps(record, indent=2) + '\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('kind', choices=tuple(SOURCES))
    parser.add_argument('paths', type=Path, nargs='+', metavar='MASK RECEIPT',
                        help='a mask and its run result; nninteractive takes the liver pair, then the tumor pair')
    parser.add_argument('--preview', type=Path)
    args = parser.parse_args()
    if len(args.paths) != (4 if args.kind == 'nninteractive' else 2):
        parser.error(f'{args.kind} takes {2 if args.kind == "nninteractive" else 1} mask and receipt pairs')
    render(args.kind, args.paths[0::2], args.paths[1::2], args.preview)
