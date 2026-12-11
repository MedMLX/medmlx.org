# /// script
# requires-python = ">=3.13"
# dependencies = ["nibabel>=5", "numpy>=2", "pillow>=12", "scipy>=1.16", "vtk>=9.5"]
# ///
"""Render the VISTA-3D catalog still from an MLX-Segment-CT segment_all output."""

import argparse
import json
from pathlib import Path

import nibabel as nib
import numpy as np
import vtk
from anatomy import lookup
from PIL import Image
from scipy import ndimage
from still_frame import frame_subject, save_catalog_still
from vtk.util.numpy_support import numpy_to_vtk, vtk_to_numpy

OUT = Path(__file__).resolve().parents[2] / 'site/assets/hero/catalog-mlx-segment-ct.webp'
ORGANS = ('liver', 'spleen', 'pancreas', 'left kidney', 'right kidney', 'gallbladder',
          'aorta', 'inferior vena cava', 'left iliac artery', 'right iliac artery',
          'left iliac vena', 'right iliac vena')
BONES = (*(f'vertebrae T{n}' for n in range(8, 13)), *(f'vertebrae L{n}' for n in range(1, 6)),
         'sacrum', 'left hip', 'right hip', 'left femur', 'right femur',
         *(f'{side} rib {n}' for side in ('left', 'right') for n in range(8, 13)))


def surface(mask, spacing, origin):
    """Interpolate in-plane signed distances across the thick axial slices for display."""
    # The empty border closes surfaces that meet the limits of the acquired scan.
    mask = np.pad(mask, 1)
    field = np.full(mask.shape, -12, dtype=np.float32)
    for k in np.flatnonzero(mask.any(axis=(0, 1))):
        plane = mask[:, :, k]
        inside = ndimage.distance_transform_edt(plane, sampling=spacing[:2])
        outside = ndimage.distance_transform_edt(~plane, sampling=spacing[:2])
        field[:, :, k] = np.clip(inside - outside, -12, 12)
    # Sample the display surface at approximately 1 mm while preserving the physical endpoints.
    target_shape = np.rint((np.array(field.shape) - 1) * spacing).astype(int) + 1
    step = spacing * (np.array(field.shape) - 1) / (target_shape - 1)
    field = ndimage.zoom(field, target_shape / np.array(field.shape), order=1)
    field = ndimage.gaussian_filter(field, 1.4 / step)
    grid = vtk.vtkImageData()
    grid.SetDimensions(*field.shape)
    grid.SetSpacing(*step)
    grid.SetOrigin(*(origin - spacing))
    grid.GetPointData().SetScalars(numpy_to_vtk(field.ravel(order='F'), deep=True))
    contour = vtk.vtkFlyingEdges3D()
    contour.SetInputData(grid)
    contour.SetValue(0, 0)
    contour.ComputeNormalsOn()
    contour.Update()
    return contour.GetOutput()


def vista_scene(mask, run_result):
    """Use the same label surfaces, camera and lighting for the still and spin."""
    run = json.loads(run_result.read_text())
    result = run['result']
    if run['module'] != 'mlx_segment_ct.medmlx' or result['details']['mode'] != 'segment_all':
        raise ValueError('Expected an MLX-Segment-CT segment_all run')
    ids = {label['name']: label['value'] for label in result['details']['output_labels']}
    image = nib.as_closest_canonical(nib.load(mask))
    spacing = np.array(image.header.get_zooms()[:3])
    if not np.allclose(image.affine[:3, :3], np.diag(spacing), atol=1e-4):
        raise ValueError('Expected an axis-aligned RAS label map')
    data = np.asarray(image.dataobj)
    labels = data.astype(np.uint16)
    if not np.array_equal(labels, data):
        raise ValueError('The label volume contains noninteger or out-of-range values')
    boxes = ndimage.find_objects(labels)
    renderer = vtk.vtkRenderer()
    renderer.SetBackground(0, 0, 0)
    for name in (*ORGANS, *BONES):
        value = ids[name]
        box = boxes[value - 1]
        origin = nib.affines.apply_affine(image.affine, [axis.start for axis in box])
        selected = labels[box] == value
        if name == 'aorta':
            # The top of the scan includes a disconnected vessel cross-section.
            parts, _ = ndimage.label(selected)
            selected = parts == np.bincount(parts.ravel())[1:].argmax() + 1
        mesh = surface(selected, spacing, origin)
        mapper = vtk.vtkPolyDataMapper()
        mapper.SetInputData(mesh)
        mapper.ScalarVisibilityOff()
        actor = vtk.vtkActor()
        actor.SetMapper(mapper)
        prop = actor.GetProperty()
        prop.SetInterpolationToPBR()
        prop.SetColor(*((np.array(lookup(name)) / 255) ** 2.2))
        prop.SetRoughness(0.68 if name in BONES else 0.46)
        renderer.AddActor(actor)

    bounds = np.array(renderer.ComputeVisiblePropBounds()).reshape(3, 2)
    center = bounds.mean(axis=1)
    for offset, intensity in [((-550, 850, 900), 2.7), ((750, 350, 180), 0.85), ((450, -780, 700), 1.45)]:
        light = vtk.vtkLight()
        light.SetLightTypeToSceneLight()
        light.SetPosition(*(center + offset))
        light.SetFocalPoint(*center)
        light.SetIntensity(intensity)
        renderer.AddLight(light)
    camera = renderer.GetActiveCamera()
    camera.SetFocalPoint(*center)
    camera.SetPosition(*(center + (350, 1400, 110)))
    camera.SetViewUp(0, 0, 1)
    camera.ParallelProjectionOn()
    renderer.ResetCamera()
    renderer.UseFXAAOn()
    renderer.UseSSAOOn()
    renderer.SSAOBlurOn()
    renderer.SetSSAORadius(7)
    renderer.SetSSAOBias(1)
    renderer.SetSSAOKernelSize(96)
    return renderer


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mask', type=Path)
    parser.add_argument('run_result', type=Path, help='segment_all run receipt with its output label names')
    args = parser.parse_args()
    renderer = vista_scene(args.mask, args.run_result)
    window = vtk.vtkRenderWindow()
    window.SetOffScreenRendering(1)
    window.SetMultiSamples(0)
    window.SetSize(3200, 2400)
    window.AddRenderer(renderer)
    window.Render()
    grab = vtk.vtkWindowToImageFilter()
    grab.SetInput(window)
    grab.ReadFrontBufferOff()
    grab.Update()
    frame = grab.GetOutput()
    width, height, _ = frame.GetDimensions()
    pixels = vtk_to_numpy(frame.GetPointData().GetScalars()).reshape(height, width, -1)[::-1, :, :3]
    rgb = Image.fromarray(pixels)
    save_catalog_still(frame_subject(rgb.crop(rgb.getbbox()), 0.92), OUT, portrait=True)
    window.Finalize()


if __name__ == '__main__':
    main()
