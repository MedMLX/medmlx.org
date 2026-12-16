# /// script
# requires-python = ">=3.13,<3.15"
# dependencies = ["nibabel>=5", "numpy>=2", "scipy>=1.16", "vtk>=9.5"]
# ///
"""Build the interactive cortical surface from the label map behind the SynthSeg still."""

import argparse
import gzip
import struct
from pathlib import Path

import nibabel as nib
import numpy as np
import vtk
from scipy import ndimage
from scipy.spatial import ConvexHull
from vtk.util.numpy_support import numpy_to_vtk, vtk_to_numpy

OUT = Path(__file__).resolve().parents[2] / 'site/assets/hero/synthseg-cortex.mesh'
# Corresponding parcels in both hemispheres share the poster's palette.
PALETTE = np.frombuffer(bytes.fromhex("""
    c46e94 eeab54 a064ef b0e28b e54a6d 46d1c1 4a7bdb f5c655 df628b
    00bfa4 fa9f43 6db5f4 ea5863 fad666 a681df 3388d9 e76847 93d884
    e372a9 8360d2 62caac 568ff5 b0db6c f38277 9e77d6 fdcc56 de5b89
    61c5cb e95747 cb73c9 f4a65c 468ae5 4ccaae ed7556 d592ee eea689
"""), dtype=np.uint8).reshape(-1, 3)


def surface(mask, sigma, minimum):
    """Match the still's component selection and smoothing on the 1 mm RAS grid."""
    parts, _ = ndimage.label(mask)
    mask &= np.bincount(parts.ravel())[parts] >= minimum
    field = ndimage.gaussian_filter(np.pad(mask, 4).astype('f'), sigma)
    image = vtk.vtkImageData()
    image.SetDimensions(*field.shape)
    image.SetOrigin(-4, -4, -4)
    image.GetPointData().SetScalars(numpy_to_vtk(field.ravel(order='F'), deep=True))
    contour = vtk.vtkFlyingEdges3D()
    contour.SetInputData(image)
    contour.SetValue(0, 0.5)
    contour.ComputeNormalsOff()
    smooth = vtk.vtkWindowedSincPolyDataFilter()
    smooth.SetInputConnection(contour.GetOutputPort())
    smooth.SetNumberOfIterations(32)
    smooth.SetPassBand(0.027)
    smooth.NormalizeCoordinatesOn()
    normals = vtk.vtkPolyDataNormals()
    normals.SetInputConnection(smooth.GetOutputPort())
    normals.SplittingOff()
    normals.Update()
    poly = normals.GetOutput()
    return (vtk_to_numpy(poly.GetPoints().GetData()),
            vtk_to_numpy(poly.GetPointData().GetNormals()),
            vtk_to_numpy(poly.GetPolys().GetConnectivityArray()))


def structures(labels):
    for side, white in [(1, 2), (2, 41)]:
        cortex = labels // 1000 == side
        if not cortex.any():
            raise ValueError('Expected a SynthSeg cortical parcellation')
        points, normals, faces = surface(cortex | (labels == white), 0.72, 800)
        nearest = ndimage.distance_transform_edt(~cortex, return_distances=False, return_indices=True)
        indices = nearest[:, *np.rint(points).astype(int).T]
        parcel = labels[tuple(indices)] % 1000
        yield points, normals, faces, (PALETTE[parcel] / 255) ** (1.48 / 2.2)
    for ids, color in [([7, 8, 46, 47], [118, 98, 188]), ([16], [231, 169, 117])]:
        points, normals, faces = surface(np.isin(labels, ids), 0.83, 400)
        yield points, normals, faces, np.broadcast_to(np.array(color) / 255, points.shape)


def build(path):
    image = nib.as_closest_canonical(nib.load(path))
    if not np.allclose(image.affine[:3, :3], np.eye(3), atol=0.001):
        raise ValueError('Expected a 1 mm axis-aligned label map')
    labels = np.asarray(image.dataobj)
    if not np.array_equal(labels, labels.astype('uint16')):
        raise ValueError('Expected integer SynthSeg labels')
    positions, normals, faces, colors = zip(*structures(labels.astype('uint16')))
    points = np.vstack(positions)
    normal = np.vstack(normals)
    offsets = np.cumsum([0] + [len(p) for p in positions[:-1]])
    indices = np.concatenate([f + offset for f, offset in zip(faces, offsets)])
    # Bake soft shadows in the folds from the fraction of nearby space occupied by tissue.
    tissue = (labels >= 1000) | np.isin(labels, [2, 41, 7, 8, 46, 47, 16])
    density = ndimage.gaussian_filter(tissue.astype('f'), 3)
    occlusion = ndimage.map_coordinates(density, (points + 3 * normal).T, order=1)
    color = np.vstack(colors) * np.clip(1.13 - occlusion[:, None], 0.32, 1)

    camera = vtk.vtkCamera()
    camera.SetPosition(0, 1, 0)
    camera.SetViewUp(0, 0, 1)
    camera.Azimuth(-60)
    camera.Elevation(28)
    camera.OrthogonalizeViewUp()
    camera.Roll(10)
    up = camera.GetViewUp()
    front = camera.GetPosition()
    basis = np.array([np.cross(up, front), up, front])
    points = (points - (points.min(0) + points.max(0)) / 2) @ basis.T
    points /= np.linalg.norm(points, axis=1).max()
    hull = points[ConvexHull(points).vertices]
    # The browser fits just the hull to the viewport. Each GPU vertex takes 12 bytes.
    vertices = np.empty(len(points), dtype=[('xyz', '<i2', 3), ('normal', 'i1', 3), ('rgb', 'u1', 3)])
    vertices['xyz'] = np.rint(points * 32767)
    vertices['normal'] = np.rint((normal @ basis.T) * 127)
    vertices['rgb'] = np.rint(color * 255)
    with gzip.GzipFile(OUT, 'wb', compresslevel=6, mtime=0) as output:
        output.write(struct.pack('<II', len(hull), len(points)))
        output.write(hull.astype('<f4').tobytes())
        output.write(vertices.tobytes())
        # Adjacent triangles share vertices. Store index differences for gzip.
        output.write(np.diff(indices, prepend=0).astype('<i4').tobytes())
    print(f'{len(points)} vertices, {len(indices) // 3} triangles, {OUT.stat().st_size} bytes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('labels', type=Path)
    build(parser.parse_args().labels)
