# /// script
# requires-python = ">=3.13,<3.15"
# dependencies = [
#     "vtk>=9.5",
#     "nibabel>=5",
#     "numpy>=2",
#     "pillow>=12",
#     "scipy>=1.16",
#     "imageio-ffmpeg>=0.6",
# ]
# ///
"""Render the drag-to-rotate 3D and slice views on the MuscleMap model page.

    uv run docs/hero/render_musclemap_views.py spin --labels MASK.nii.gz --run RESULT.json
    uv run docs/hero/render_musclemap_views.py slices --ct CT.nii.gz --labels MASK.nii.gz --run RESULT.json
    uv run docs/hero/render_musclemap_views.py hip --ct CT.nii.gz --labels MASK.nii.gz --index INDEX

MASK is the label map that musclemap-mlx wrote for the autoPET-III-Lite CT
fdg_0117d7f11f resampled to 1.5 mm, and RESULT the runner's returned result
saved as JSON. Nothing is segmented here, and the labels are never edited.

spin: each drawn label becomes a marching-cubes surface of the lightly smoothed
label with a per-tissue PBR material (matte ivory bones, satin-sheen muscles
with symmetric left/right colors). The camera turns a full circle about the
vertical axis in FRAMES one-degree steps from a 3/4 posterior view; the lights
turn with it, and the lowest edge where the scan ends fades softly to black.

slices: the axial CT slices holding MuscleMap labels, in radiological
orientation, with every label a translucent fill and a solid 2 px outline in the
same palette. The video runs down the stack and back up for a seamless loop.

hip: one axial plane picked on the canonical RAS grid, with the structures
listed in the model page's legend.
"""

import argparse
import json
import platform
import subprocess
import sys
from importlib.metadata import version
from pathlib import Path

import imageio_ffmpeg
import nibabel as nib
import numpy as np
import vtk
from PIL import Image
from spin_poster import save_spin_poster
from scipy import ndimage
from scipy.ndimage import gaussian_filter, zoom
from vtk.util.numpy_support import numpy_to_vtk

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / 'site/assets/hero'
RUN_DIR = ROOT / 'dist/musclemap-views-demo'
FRAME = (960, 720)
SOURCE = {
    'dataset': 'autoPET-III-Lite (subset of the autoPET III challenge data)',
    'case': 'fdg_0117d7f11f',
    'license': 'CC BY-NC 4.0',
    'segmentation': 'musclemap-mlx dev a1708de (chunk_size=8, overlap_percent=75, source-fp32) on 1.5 mm CT',
}

# Exact 113 anatomical IDs from musclemap_mlx.labels.
LABELS: tuple[tuple[int, str, str, str], ...] = (
    (1101, 'neck', 'levator scapulae', 'left'),
    (1102, 'neck', 'levator scapulae', 'right'),
    (1111, 'neck', 'semispinalis cervicis and multifidus', 'left'),
    (1112, 'neck', 'semispinalis cervicis and multifidus', 'right'),
    (1121, 'neck', 'semispinalis capitis', 'left'),
    (1122, 'neck', 'semispinalis capitis', 'right'),
    (1131, 'neck', 'splenius capitis', 'left'),
    (1132, 'neck', 'splenius capitis', 'right'),
    (1141, 'neck', 'sternocleidomastoid', 'left'),
    (1142, 'neck', 'sternocleidomastoid', 'right'),
    (1151, 'neck', 'longus colli', 'left'),
    (1152, 'neck', 'longus colli', 'right'),
    (1161, 'neck', 'trapezius', 'left'),
    (1162, 'neck', 'trapezius', 'right'),
    (2101, 'shoulder', 'supraspinatus', 'left'),
    (2102, 'shoulder', 'supraspinatus', 'right'),
    (2111, 'shoulder', 'subscapularis', 'left'),
    (2112, 'shoulder', 'subscapularis', 'right'),
    (2121, 'shoulder', 'infraspinatus', 'left'),
    (2122, 'shoulder', 'infraspinatus', 'right'),
    (2141, 'shoulder', 'deltoid', 'left'),
    (2142, 'shoulder', 'deltoid', 'right'),
    (4101, 'thorax', 'rhomboid', 'left'),
    (4102, 'thorax', 'rhomboid', 'right'),
    (5101, 'abdomen', 'thoracolumbar multifidus', 'left'),
    (5102, 'abdomen', 'thoracolumbar multifidus', 'right'),
    (5111, 'abdomen', 'erector spinae', 'left'),
    (5112, 'abdomen', 'erector spinae', 'right'),
    (5121, 'abdomen', 'psoas major', 'left'),
    (5122, 'abdomen', 'psoas major', 'right'),
    (5131, 'abdomen', 'quadratus lumborum', 'left'),
    (5132, 'abdomen', 'quadratus lumborum', 'right'),
    (5141, 'abdomen', 'latissimus dorsi', 'left'),
    (5142, 'abdomen', 'latissimus dorsi', 'right'),
    (6101, 'pelvis', 'gluteus minimus', 'left'),
    (6102, 'pelvis', 'gluteus minimus', 'right'),
    (6111, 'pelvis', 'gluteus medius', 'left'),
    (6112, 'pelvis', 'gluteus medius', 'right'),
    (6121, 'pelvis', 'gluteus maximus', 'left'),
    (6122, 'pelvis', 'gluteus maximus', 'right'),
    (6131, 'pelvis', 'tensor fasciae latae', 'left'),
    (6132, 'pelvis', 'tensor fasciae latae', 'right'),
    (6141, 'pelvis', 'iliacus', 'left'),
    (6142, 'pelvis', 'iliacus', 'right'),
    (6151, 'pelvis', 'ilium', 'left'),
    (6152, 'pelvis', 'ilium', 'right'),
    (6160, 'pelvis', 'sacrum', 'no side'),
    (6171, 'pelvis', 'femur', 'left'),
    (6172, 'pelvis', 'femur', 'right'),
    (6181, 'pelvis', 'piriformis', 'left'),
    (6182, 'pelvis', 'piriformis', 'right'),
    (6191, 'pelvis', 'pectineus', 'left'),
    (6192, 'pelvis', 'pectineus', 'right'),
    (6201, 'pelvis', 'obturator internus', 'left'),
    (6202, 'pelvis', 'obturator internus', 'right'),
    (6211, 'pelvis', 'obturator externus', 'left'),
    (6212, 'pelvis', 'obturator externus', 'right'),
    (6221, 'pelvis', 'gemelli and quadratus femoris', 'left'),
    (6222, 'pelvis', 'gemelli and quadratus femoris', 'right'),
    (7101, 'thigh', 'vastus lateralis', 'left'),
    (7102, 'thigh', 'vastus lateralis', 'right'),
    (7111, 'thigh', 'vastus intermedius', 'left'),
    (7112, 'thigh', 'vastus intermedius', 'right'),
    (7121, 'thigh', 'vastus medialis', 'left'),
    (7122, 'thigh', 'vastus medialis', 'right'),
    (7131, 'thigh', 'rectus femoris', 'left'),
    (7132, 'thigh', 'rectus femoris', 'right'),
    (7141, 'thigh', 'sartorius', 'left'),
    (7142, 'thigh', 'sartorius', 'right'),
    (7151, 'thigh', 'gracilis', 'left'),
    (7152, 'thigh', 'gracilis', 'right'),
    (7161, 'thigh', 'semimembranosus', 'left'),
    (7162, 'thigh', 'semimembranosus', 'right'),
    (7171, 'thigh', 'semitendinosus', 'left'),
    (7172, 'thigh', 'semitendinosus', 'right'),
    (7181, 'thigh', 'biceps femoris long head', 'left'),
    (7182, 'thigh', 'biceps femoris long head', 'right'),
    (7191, 'thigh', 'biceps femoris short head', 'left'),
    (7192, 'thigh', 'biceps femoris short head', 'right'),
    (7201, 'thigh', 'adductor magnus', 'left'),
    (7202, 'thigh', 'adductor magnus', 'right'),
    (7211, 'thigh', 'adductor longus', 'left'),
    (7212, 'thigh', 'adductor longus', 'right'),
    (7221, 'thigh', 'adductor brevis', 'left'),
    (7222, 'thigh', 'adductor brevis', 'right'),
    (7231, 'thigh', 'patella', 'left'),
    (7232, 'thigh', 'patella', 'right'),
    (8101, 'leg', 'tibialis anterior', 'left'),
    (8102, 'leg', 'tibialis anterior', 'right'),
    (8111, 'leg', 'tibialis posterior', 'left'),
    (8112, 'leg', 'tibialis posterior', 'right'),
    (8121, 'leg', 'peroneus longus', 'left'),
    (8122, 'leg', 'peroneus longus', 'right'),
    (8131, 'leg', 'soleus', 'left'),
    (8132, 'leg', 'soleus', 'right'),
    (8141, 'leg', 'medial gastrocnemius', 'left'),
    (8142, 'leg', 'medial gastrocnemius', 'right'),
    (8151, 'leg', 'lateral gastrocnemius', 'left'),
    (8152, 'leg', 'lateral gastrocnemius', 'right'),
    (8161, 'leg', 'tibia', 'left'),
    (8162, 'leg', 'tibia', 'right'),
    (8171, 'leg', 'fibula', 'left'),
    (8172, 'leg', 'fibula', 'right'),
    (8181, 'leg', 'flexor hallucis longus', 'left'),
    (8182, 'leg', 'flexor hallucis longus', 'right'),
    (8191, 'leg', 'extensor digitorum / hallucis longus', 'left'),
    (8192, 'leg', 'extensor digitorum / hallucis longus', 'right'),
    (8201, 'leg', 'flexor digitorum longus', 'left'),
    (8202, 'leg', 'flexor digitorum longus', 'right'),
    (8211, 'leg', 'popliteus', 'left'),
    (8212, 'leg', 'popliteus', 'right'),
    (8221, 'leg', 'plantaris', 'left'),
    (8222, 'leg', 'plantaris', 'right'),
)

BONES = {'ilium', 'sacrum', 'femur', 'patella', 'tibia', 'fibula'}
BONE_RGB = (232, 218, 186)

# Symmetric left/right palette tuned for clear adjacent contrast in 3D and on CT.
PALETTE_BY_NAME: dict[str, tuple[int, int, int]] = {
    # Neck
    'trapezius': (86, 184, 178),
    'levator scapulae': (212, 138, 92),
    'splenius capitis': (134, 142, 214),
    'semispinalis capitis': (218, 178, 86),
    'semispinalis cervicis and multifidus': (196, 98, 126),
    'sternocleidomastoid': (112, 188, 128),
    'longus colli': (176, 120, 198),
    # Shoulder
    'deltoid': (204, 152, 118),
    'supraspinatus': (96, 168, 212),
    'infraspinatus': (124, 128, 204),
    'subscapularis': (216, 118, 108),
    # Thorax
    'rhomboid': (118, 178, 162),
    # Abdomen
    'latissimus dorsi': (168, 118, 178),
    'erector spinae': (94, 152, 206),
    'thoracolumbar multifidus': (208, 108, 96),
    'psoas major': (116, 186, 138),
    'quadratus lumborum': (222, 184, 96),
    # Pelvis
    'gluteus maximus': (202, 114, 152),
    'gluteus medius': (86, 174, 178),
    'gluteus minimus': (142, 168, 104),
    'tensor fasciae latae': (218, 168, 96),
    'iliacus': (114, 176, 136),
    'piriformis': (156, 126, 204),
    'pectineus': (214, 146, 98),
    'obturator internus': (98, 148, 202),
    'obturator externus': (196, 172, 92),
    'gemelli and quadratus femoris': (186, 108, 112),
    # Thigh
    'rectus femoris': (204, 112, 102),
    'vastus lateralis': (92, 164, 198),
    'vastus intermedius': (158, 132, 198),
    'vastus medialis': (108, 182, 142),
    'sartorius': (224, 182, 92),
    'gracilis': (194, 118, 166),
    'adductor magnus': (122, 142, 206),
    'adductor longus': (206, 148, 108),
    'adductor brevis': (94, 182, 172),
    'semimembranosus': (184, 106, 132),
    'semitendinosus': (148, 176, 102),
    'biceps femoris long head': (114, 168, 214),
    'biceps femoris short head': (212, 132, 162),
    # Leg
    'tibialis anterior': (204, 116, 104),
    'tibialis posterior': (96, 166, 196),
    'peroneus longus': (218, 176, 96),
    'soleus': (166, 124, 194),
    'medial gastrocnemius': (196, 114, 148),
    'lateral gastrocnemius': (98, 180, 168),
    'flexor hallucis longus': (132, 174, 112),
    'extensor digitorum / hallucis longus': (118, 142, 204),
    'flexor digitorum longus': (210, 146, 104),
    'popliteus': (182, 112, 122),
    'plantaris': (148, 168, 196),
    # Bones
    **{bone: BONE_RGB for bone in BONES},
}

ID_TO_INFO: dict[int, tuple[str, str, str]] = {
    lid: (region, name, side) for lid, region, name, side in LABELS
}

# Half-degree steps at 60 fps: a 12-second turn.
SPIN_FRAMES, SPIN_FPS, SPIN_KEYFRAMES, SPIN_CRF = 720, 60, 20, 20
START_AZIMUTH = 202.0  # 3/4 posterior view, showing back, shoulder and gluteal anatomy
FADE = 0.08
SUPERSAMPLE = 2
SMOOTHING_ITERATIONS = 60
SMOOTHING_PASS_BAND = 0.005
SIGMA = 0.85
DECIMATION = 0.3
ALBEDO_GAMMA = 2.2
SSAO_RADIUS, SSAO_BIAS, SSAO_KERNEL = 8.0, 2.0, 128
# Camera-relative studio lights (camera sits along +Y at azimuth 0).
LIGHTS = (
    ((-900.0, 1100.0, 1100.0), 2.8),
    ((1100.0, 800.0, 200.0), 0.45),
    ((500.0, -1100.0, 800.0), 1.2),
)

SLICE_FPS, SLICE_KEYFRAMES, SLICE_CRF = 24, 8, 20
SLICE_MARGIN = 0.92
CT_WINDOW = (-160.0, 240.0)
BODY_HU = -500.0
MUSCLE_FILL = 0.38
BONE_FILL = 0.28
HIP_STRUCTURES = {'gluteus maximus', 'obturator internus', 'femur'}


def runner(path: Path) -> dict[str, object]:
    """The runner's saved result, with output paths reduced to file names."""
    result = json.loads(path.read_text())
    result['outputs'] = {role: Path(value).name for role, value in result.get('outputs', {}).items()}
    return result


def label_title(region: str, name: str, side: str) -> str:
    return name if side == 'no side' else f'{name} ({side})'


def colour_for(name: str) -> tuple[int, int, int]:
    return PALETTE_BY_NAME[name]


def encode(frames: list[np.ndarray], video: Path, fps: int, keyframes: int, crf: int) -> list[str]:
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    height, width = frames[0].shape[:2]
    arguments = [
        '-c:v', 'libx264', '-preset', 'veryslow', '-crf', str(crf), '-pix_fmt', 'yuv420p',
        '-g', str(keyframes), '-vf',
        ('scale=out_color_matrix=bt709:out_range=tv,'
         'setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709'),
        '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
        '-color_range', 'tv', '-movflags', '+faststart', '-an', '-map_metadata', '-1',
    ]
    process = subprocess.Popen(
        [
            ffmpeg, '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24',
            '-s', f'{width}x{height}', '-r', str(fps), '-i', '-', *arguments, str(video),
        ],
        stdin=subprocess.PIPE,
    )
    assert process.stdin is not None
    for frame in frames:
        process.stdin.write(frame.tobytes())
    process.stdin.close()
    if process.wait() != 0:
        raise RuntimeError('ffmpeg failed')
    return arguments


def build_surface(
    mask: np.ndarray, spacing: list[float], origin: list[float], sigma: float, decimate: float, upsample: int = 2
) -> vtk.vtkPolyData:
    smooth = zoom(gaussian_filter(mask, sigma), upsample, order=1)
    image = vtk.vtkImageData()
    image.SetDimensions(*smooth.shape)
    image.SetSpacing(*(s / upsample for s in spacing))
    image.SetOrigin(*origin)
    image.GetPointData().SetScalars(
        numpy_to_vtk(np.ascontiguousarray(smooth.ravel(order='F')), deep=True)
    )
    contour = vtk.vtkFlyingEdges3D()
    contour.SetInputData(image)
    contour.SetValue(0, 0.5)
    contour.ComputeNormalsOff()
    reduce = vtk.vtkQuadricDecimation()
    reduce.SetInputConnection(contour.GetOutputPort())
    reduce.SetTargetReduction(decimate)
    smoother = vtk.vtkWindowedSincPolyDataFilter()
    smoother.SetInputConnection(reduce.GetOutputPort())
    smoother.SetNumberOfIterations(SMOOTHING_ITERATIONS)
    smoother.SetPassBand(SMOOTHING_PASS_BAND)
    smoother.NonManifoldSmoothingOn()
    smoother.NormalizeCoordinatesOn()
    normals = vtk.vtkPolyDataNormals()
    normals.SetInputConnection(smoother.GetOutputPort())
    normals.SetFeatureAngle(80)
    normals.SplittingOff()
    normals.Update()
    return normals.GetOutput()


def build_actor(poly: vtk.vtkPolyData, name: str) -> vtk.vtkActor:
    is_bone = name in BONES
    roughness, coat, coat_roughness = (0.80, 0.0, 0.20) if is_bone else (0.52, 0.14, 0.35)
    mapper = vtk.vtkPolyDataMapper()
    mapper.SetInputData(poly)
    mapper.ScalarVisibilityOff()
    item = vtk.vtkActor()
    item.SetMapper(mapper)
    prop = item.GetProperty()
    prop.SetColor(*((c / 255) ** ALBEDO_GAMMA for c in colour_for(name)))
    prop.SetInterpolationToPBR()
    prop.SetMetallic(0.0)
    prop.SetRoughness(roughness)
    prop.SetCoatStrength(coat)
    prop.SetCoatRoughness(coat_roughness)
    return item


def render_spin(args: argparse.Namespace) -> None:
    image = nib.as_closest_canonical(nib.load(args.labels))
    labels = np.asarray(image.dataobj).astype(np.int16)
    spacing = [float(z) for z in image.header.get_zooms()[:3]]
    if not np.allclose(image.affine[:3, :3], np.diag(spacing), atol=1e-4):
        raise ValueError('Surface rendering requires an axis-aligned canonical voxel grid')
    present = sorted(int(v) for v in np.unique(labels) if v)
    unknown = set(present) - set(ID_TO_INFO)
    if unknown:
        raise ValueError(f'Unknown MuscleMap label IDs: {sorted(unknown)}')

    renderer = vtk.vtkRenderer()
    renderer.SetBackground(0, 0, 0)
    for value in present:
        _, name, _ = ID_TO_INFO[value]
        where = np.argwhere(labels == value)
        lo = np.maximum(where.min(0) - 3, 0)
        hi = np.minimum(where.max(0) + 4, labels.shape)
        crop = (labels[lo[0]:hi[0], lo[1]:hi[1], lo[2]:hi[2]] == value).astype(np.float32)
        origin = [float(lo[i] * spacing[i]) for i in range(3)]
        poly = build_surface(crop, spacing, origin, SIGMA, DECIMATION)
        renderer.AddActor(build_actor(poly, name))

    inside = np.argwhere(labels[::2, ::2, :] > 0) * np.array([2, 2, 1])
    lo = np.percentile(inside, 0.2, axis=0) * np.array(spacing)
    hi = (np.percentile(inside, 99.8, axis=0) + 1) * np.array(spacing)
    centre = [float(v) for v in (lo + hi) / 2]
    extent = hi - lo
    widest = float(np.hypot(extent[0], extent[1]))
    scale = max(float(extent[2]) / 2, widest / 2 * FRAME[1] / FRAME[0]) * 1.07

    renderer.AutomaticLightCreationOff()
    lights: list[tuple[vtk.vtkLight, tuple[float, float, float]]] = []
    for offset, intensity in LIGHTS:
        light = vtk.vtkLight()
        light.SetLightTypeToSceneLight()
        light.PositionalOff()
        light.SetFocalPoint(*centre)
        light.SetIntensity(intensity)
        renderer.AddLight(light)
        lights.append((light, offset))
    renderer.UseFXAAOn()
    renderer.UseSSAOOn()
    renderer.SSAOBlurOn()
    renderer.SetSSAORadius(SSAO_RADIUS)
    renderer.SetSSAOBias(SSAO_BIAS)
    renderer.SetSSAOKernelSize(SSAO_KERNEL)
    renderer.SetUseDepthPeeling(1)
    renderer.SetMaximumNumberOfPeels(8)
    camera = renderer.GetActiveCamera()
    camera.ParallelProjectionOn()
    camera.SetFocalPoint(*centre)
    camera.SetViewUp(0, 0, 1)
    camera.SetParallelScale(scale)

    window = vtk.vtkRenderWindow()
    window.SetOffScreenRendering(1)
    window.SetMultiSamples(0)
    window.AddRenderer(renderer)
    window.SetSize(FRAME[0] * SUPERSAMPLE, FRAME[1] * SUPERSAMPLE)

    fade = np.ones(FRAME[1])
    ramp = int(FADE * FRAME[1])
    t = np.linspace(0, 1, ramp)
    fade[-ramp:] = 1 - t * t * (3 - 2 * t)

    RUN_DIR.mkdir(parents=True, exist_ok=True)
    frames: list[np.ndarray] = []
    for index in range(SPIN_FRAMES):
        turn = np.radians(START_AZIMUTH + 360.0 * index / SPIN_FRAMES)
        camera.SetPosition(
            centre[0] - 2000 * np.sin(turn), centre[1] + 2000 * np.cos(turn), centre[2]
        )
        cos, sin = float(np.cos(turn)), float(np.sin(turn))
        for light, (dx, dy, dz) in lights:
            light.SetPosition(
                centre[0] + cos * dx - sin * dy,
                centre[1] + sin * dx + cos * dy,
                centre[2] + dz,
            )
        renderer.ResetCameraClippingRange()
        window.Render()
        grab = vtk.vtkWindowToImageFilter()
        grab.SetInput(window)
        grab.ReadFrontBufferOff()
        grab.Update()
        data = grab.GetOutput()
        width, height, _ = data.GetDimensions()
        pixels = np.frombuffer(data.GetPointData().GetScalars(), dtype=np.uint8)
        pixels = pixels.reshape(height, width, -1)[::-1, :, :3]
        if index == 0:
            save_spin_poster(pixels, FADE, ASSETS / 'musclemap-spin-poster.webp')
            if args.poster_only:
                return
        frame = Image.fromarray(np.ascontiguousarray(pixels)).resize(FRAME, Image.LANCZOS)
        rgb = np.asarray(frame, dtype=np.float64) * fade[:, None, None]
        frame = Image.fromarray(np.uint8(np.round(rgb)))
        if index in (0, 90, 180, 270):
            frame.save(RUN_DIR / f'spin-check-{index}.png')
        frames.append(np.asarray(frame))
        print(f'{index + 1}/{SPIN_FRAMES}', end='\r', flush=True)

    video = ASSETS / 'musclemap-spin.mp4'
    encode_args = encode(frames, video, SPIN_FPS, SPIN_KEYFRAMES, SPIN_CRF)
    runs = [runner(args.run)] if args.run else []
    record = {
        'schema_version': 1,
        'method': f'Marching-cubes surfaces of a saved musclemap-mlx label map, rendered from {SPIN_FRAMES} camera angles about the vertical axis',
        'source': {
            **SOURCE,
            'label_grid_mm': spacing,
            'labels_present': len(present),
            'labels_drawn': [label_title(*ID_TO_INFO[v]) for v in present],
        },
        'runners': runs,
        'display': {
            'renderer': 'docs/hero/render_musclemap_views.py',
            'frames': SPIN_FRAMES,
            'step_degrees': 360 / SPIN_FRAMES,
            'start_azimuth_degrees': START_AZIMUTH,
            'frame_px': list(FRAME),
            'supersample': SUPERSAMPLE,
            'bottom_fade': FADE,
            'projection': 'parallel',
            'lights': 'turn with the camera',
        },
        'runtime': {'vtk': version('vtk'), 'python_version': platform.python_version()},
        'encode': {
            'codec': 'H.264 (libx264)', 'preset': 'veryslow', 'crf': SPIN_CRF, 'fps': SPIN_FPS,
            'keyframe_interval': SPIN_KEYFRAMES, 'pix_fmt': 'yuv420p', 'color': 'BT.709, limited range',
            'frames': SPIN_FRAMES, 'audio': False, 'movflags': '+faststart',
            'arguments': encode_args, 'bytes': video.stat().st_size,
        },
        'outputs': {
            'video': 'site/assets/hero/musclemap-spin.mp4',
            'poster': 'site/assets/hero/musclemap-spin-poster.webp',
        },
    }
    (ASSETS / 'musclemap-spin-run.json').write_text(json.dumps(record, indent=1) + '\n')
    print(f'\nspin: {SPIN_FRAMES} frames, {video.stat().st_size} bytes', file=sys.stderr)


def display_volume(volume: nib.spatialimages.SpatialImage) -> np.ndarray:
    """Canonical RAS voxels [x, y, z] as slices [z][row, col], superior first, radiological."""
    return np.asarray(volume.dataobj).transpose(2, 1, 0)[::-1, ::-1, ::-1]


def body_mask(plane: np.ndarray) -> np.ndarray:
    labels, count = ndimage.label(plane > BODY_HU)
    if not count:
        return np.zeros_like(plane, dtype=bool)
    sizes = np.bincount(labels.ravel())
    sizes[0] = 0
    return ndimage.binary_fill_holes(labels == sizes.argmax())


def render_slices(args: argparse.Namespace) -> None:
    """Render one labeled hip plane or an axial loop on the source CT grid."""
    ct_image = nib.as_closest_canonical(nib.load(args.ct))
    label_image = nib.as_closest_canonical(nib.load(args.labels))
    if ct_image.shape != label_image.shape or not np.allclose(ct_image.affine, label_image.affine, atol=1e-4):
        raise ValueError('CT and labels must share one voxel grid')
    spacing = [float(z) for z in ct_image.header.get_zooms()[:3]]
    ct = display_volume(ct_image).astype(np.float32)
    labels = display_volume(label_image).astype(np.int16)
    present = sorted(int(v) for v in np.unique(labels) if v)
    unknown = set(present) - set(ID_TO_INFO)
    if unknown:
        raise ValueError(f'Unknown MuscleMap label IDs: {sorted(unknown)}')

    held = np.flatnonzero(labels.any(axis=(1, 2)))
    first = max(0, int(held[0]) - 6)
    last = min(len(labels) - 1, int(held[-1]) + 6)
    stride = 2 if (last - first + 1) > 220 else 1
    indices = list(range(first, last + 1, stride))
    if args.mode == 'hip':
        if not 0 <= args.index < len(ct):
            raise ValueError('Hip index falls outside the canonical CT')
        # The renderer stores the axial planes superior first.
        indices = [len(ct) - 1 - args.index]
        shown = {int(value) for value in np.unique(labels[indices[0]]) if value}
        present = [value for value in present if value in shown and ID_TO_INFO[value][1] in HIP_STRUCTURES]
        if {ID_TO_INFO[value][1] for value in present} != HIP_STRUCTURES:
            raise ValueError('Choose a plane that contains all hip legend structures')

    bodies = np.stack([body_mask(ct[k]) for k in indices])
    union = bodies.any(axis=0)
    rows, cols = np.flatnonzero(union.any(axis=1)), np.flatnonzero(union.any(axis=0))
    pad_r, pad_c = round(0.03 * union.shape[0]), round(0.03 * union.shape[1])
    r0, r1 = max(int(rows[0]) - pad_r, 0), min(int(rows[-1]) + 1 + pad_r, union.shape[0])
    c0, c1 = max(int(cols[0]) - pad_c, 0), min(int(cols[-1]) + 1 + pad_c, union.shape[1])
    physical = ((c1 - c0) * spacing[0], (r1 - r0) * spacing[1])
    scale = min(FRAME[0] * SLICE_MARGIN / physical[0], FRAME[1] * SLICE_MARGIN / physical[1])
    size = (round(physical[0] * scale), round(physical[1] * scale))
    offset = ((FRAME[0] - size[0]) // 2, (FRAME[1] - size[1]) // 2)
    low, high = CT_WINDOW

    frames: list[np.ndarray] = []
    counts: list[int] = []
    for idx, k in enumerate(indices):
        gray = np.clip((ct[k, r0:r1, c0:c1] - low) / (high - low), 0, 1)
        gray[~bodies[idx][r0:r1, c0:c1]] = 0
        rgb = np.asarray(
            Image.fromarray(np.uint8(np.round(gray * 255))).resize(size, Image.LANCZOS),
            dtype=np.float64,
        )[:, :, None].repeat(3, axis=2)
        plane = labels[k, r0:r1, c0:c1]
        shown = 0
        for value in present:
            indicator = (plane == value).astype(np.float32)
            if not indicator.any():
                continue
            shown += 1
            mask = np.asarray(Image.fromarray(indicator).resize(size, Image.BILINEAR)) >= 0.5
            edge = mask & ~ndimage.binary_erosion(mask, iterations=2)
            _, name, _ = ID_TO_INFO[value]
            colour = np.asarray(colour_for(name), dtype=np.float64)
            fill = BONE_FILL if name in BONES else MUSCLE_FILL
            rgb[mask] = (1 - fill) * rgb[mask] + fill * colour
            rgb[edge] = colour
        canvas = np.zeros((FRAME[1], FRAME[0], 3), dtype=np.uint8)
        canvas[offset[1]:offset[1] + size[1], offset[0]:offset[0] + size[0]] = np.uint8(np.round(rgb))
        frames.append(canvas)
        counts.append(shown)

    if args.mode == 'hip':
        Image.fromarray(frames[0]).save(ASSETS / 'musclemap-hip.webp', quality=91, method=6)
        return

    video = ASSETS / 'musclemap-slices.mp4'
    loop_frames = [*frames, *frames[-2:0:-1]]
    encode_args = encode(loop_frames, video, SLICE_FPS, SLICE_KEYFRAMES, SLICE_CRF)
    poster_idx = int(np.argmax(counts))
    Image.fromarray(frames[poster_idx]).save(ASSETS / 'musclemap-slices-poster.webp', quality=88, method=6)
    runs = [runner(args.run)] if args.run else []
    record = {
        'schema_version': 1,
        'method': 'musclemap-mlx label map over its source CT, shown as axial slices',
        'package': 'musclemap-mlx',
        'source': SOURCE,
        'runners': runs,
        'display': {
            'renderer': 'docs/hero/render_musclemap_views.py',
            'ct_window_hu': list(CT_WINDOW),
            'slices': [first, last],
            'slice_stride': stride,
            'slice_count': len(indices),
            'order': 'superior to inferior, then back up',
            'grid_spacing_mm': spacing,
            'crop_rows_cols': [r0, r1, c0, c1],
            'canvas_px': list(FRAME),
            'slice_px': list(size),
            'muscle_fill_opacity': MUSCLE_FILL,
            'bone_fill_opacity': BONE_FILL,
            'outline_px': 2,
            'labels_shown': {
                label_title(*ID_TO_INFO[v]): list(colour_for(ID_TO_INFO[v][1])) for v in present
            },
            'mask_resampling': 'bilinear indicator, thresholded at 0.5; labels not edited',
            'poster_slice': indices[poster_idx],
            'orientation': 'radiological: patient right on image left, anterior at top',
        },
        'encode': {
            'codec': 'H.264 (libx264)', 'fps': SLICE_FPS, 'crf': SLICE_CRF,
            'keyframe_interval': SLICE_KEYFRAMES, 'frames': len(loop_frames),
            'arguments': encode_args, 'ffmpeg': imageio_ffmpeg.get_ffmpeg_version(),
            'bytes': video.stat().st_size,
        },
        'runtime': {'python_version': platform.python_version(), 'numpy': version('numpy')},
        'outputs': {
            'video': 'site/assets/hero/musclemap-slices.mp4',
            'poster': 'site/assets/hero/musclemap-slices-poster.webp',
        },
    }
    (ASSETS / 'musclemap-slices-run.json').write_text(json.dumps(record, indent=1) + '\n')
    print(f'slices: {len(indices)} unique ({len(loop_frames)} loop), {video.stat().st_size} bytes', file=sys.stderr)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    sub = parser.add_subparsers(dest='mode', required=True)
    p_spin = sub.add_parser('spin', help='Render the 360-degree 3D surface turntable.')
    p_spin.add_argument('--poster-only', action='store_true', help='Render only the native-resolution still.')
    p_spin.add_argument('--labels', type=Path, required=True)
    p_spin.add_argument('--run', type=Path, default=None)
    p_slices = sub.add_parser('slices', help='Render the axial CT slice stack.')
    p_slices.add_argument('--ct', type=Path, required=True)
    p_slices.add_argument('--labels', type=Path, required=True)
    p_slices.add_argument('--run', type=Path, default=None)
    p_hip = sub.add_parser('hip', help='Render one axial CT plane on the canonical RAS grid.')
    p_hip.add_argument('--ct', type=Path, required=True)
    p_hip.add_argument('--labels', type=Path, required=True)
    p_hip.add_argument('--index', type=int, required=True)
    args = parser.parse_args()
    if args.mode == 'spin':
        render_spin(args)
    else:
        render_slices(args)


if __name__ == '__main__':
    main()
