# Homepage and model images

## Homepage

The homepage opens with the SynthSeg cortical surface and shows each still
for five seconds. Reduced motion or data saving keeps the first image in place.
The other views use the original [MuscleMap](#musclemap-views) and
[TotalSegmentator](#totalsegmentator-turntable) posters from autoPET-III-Lite,
the [SIAM](#siam-views) cutaway from OpenNeuro ds000001 and the
[SegResNet](#kidney-and-abdominal-turntables) kidney from CPTAC-CCRCC.

`synthseg-cortex.webp` uses the original 1499 × 1357 PNG embedded in the
SynthSeg social preview SVG as `medical-image`. SynthSeg 0.3.4 parcellated
the T1 MRI of sub-01 from [OpenNeuro ds000001](https://openneuro.org/datasets/ds000001)
(CC0). The renderer colors each smoothed hemisphere by the nearest cortical
parcel, using the same colors on both sides. The camera uses −60° azimuth,
28° elevation and 10° roll. The SHA-256 of the source PNG (`parc-2.png`) is
`bbbe0950ab28be6133862c587ae27b67e8fa87268e1dadfde3e4cb4fedfb9f9f`.

Rebuild the four posters from the saved label maps and run records, and
encode the social preview artwork losslessly from the repository root.

```sh
uv run docs/hero/render_musclemap_views.py spin --labels MUSCLE_LABELS.nii.gz --poster-only
uv run docs/hero/render_totalseg_spin.py TOTAL_LABELS.nii.gz --poster-only
uv run docs/hero/render_siam_views.py poster --labels SIAM_LABELS.nii.gz --run SIAM_RESULT.json
uv run docs/hero/render_model_spins.py segresnet KIDNEY_LABELS.nii.gz KIDNEY_RESULT.json
cwebp -lossless -m 6 parc-2.png -o site/assets/hero/synthseg-cortex.webp
```

## Paired CT comparison

`paired-spin.mp4` shows TotalSegmentator and MuscleMap on autoPET-III-Lite
case `fdg_0117d7f11f` ([image credits](credits.html)). The two cameras start
at 22° and share 780 angles over a 13-second turn at 60 fps. Each frame pairs
the center crops from the original 3D scenes. The model pages keep their
12-second turns.

From the repository root, pass the standard-mode TotalSegmentator and
MuscleMap label maps for the 1.5 mm CT to rebuild the loop and poster.

```sh
uv run docs/hero/render_paired_spin.py TOTAL_LABELS.nii.gz MUSCLE_LABELS.nii.gz
```

## Six-scene film

`outputs.mp4` is a silent, 36-second H.264 loop at 1600 × 1000 and 60 fps.
It is encoded with libx264, CRF 25, yuv420p, tagged BT.709, and faststart for
inline playback. `poster.webp` is its first frame. `docs/hero/render_film.py`
rebuilds both from `sources.json` and the panel WebPs. Most other WebP files
are cropped documentation panels, also used for the model-page and task
images. The exceptions are the computed radiomics image, the SIAM panel and
the Vision-language crop, described below.

After a scene or panel changes, run `uv run docs/hero/render_readme_hero.py`
to rebuild the GitHub animation in `docs/homepage.webp`. It uses the same six
scenes, the site wordmark and IBM Plex Sans. Add `--check` to compare the
render with the saved animation without replacing it.

The GitHub and Hugging Face profiles share a gallery of 12 catalog panels.
Set `CHROME` to the Chrome or chrome-headless-shell executable and run
`node docs/social/render_social_card.mjs "$CHROME" gallery "$OUTPUT/medmlx.jpg"`.
The [gallery](https://huggingface.co/spaces/MedMLX/README/resolve/main/showcase/medmlx.jpg)
uses the SynthSeg cortical surface from OpenNeuro ds000001 and the two
Radiomics maps from AMOS22. Keep the package’s third-party notices in sync
with `docs/social/gallery.html`.

`sources.json` records documentation source commits and crops, the computed
radiomics asset, the cropped SIAM render, and the six three-panel scenes.
Documentation figures are read at a pinned commit, not from working trees. A
source whose figure background is above the shared black level records its
own, so every panel background is true black. The MedSAM2, nodule and lesion
zooms record `fade_from`: they fade to black outside an inscribed ellipse
instead of ending in a hard rectangle.

`radiomics-texture.webp` and its lossless PNG were computed for this site.
They use mlxradiomics 0.1.0.dev5 with `voxel=True`, 10-HU bins, a five-pixel
kernel radius and 2D neighborhoods. Its source is the retained AMOS22 CT plane and
SwinUNETR liver label in `figure1.npz`, which is not included in this repository.
The ROI is the largest connected component of the predicted liver label;
the two detached components were excluded before computing radiomics.
`radiomics-run.json` records the source, that ROI selection, the actual
runtime/settings, feature-map summaries and the display transform. The CT uses a −160 to 240 HU window;
the sequential crimson palette maps the ROI's 2nd–98th entropy percentiles.
The legend reports bits. The film uses this image. The renderer is `docs/hero/render_radiomics.py`; local NIfTI
inputs and raw map outputs remain in `dist/radiomics-demo/`.

Each scene lasts six seconds, with a 1.5-second dissolve and a gentle scale
animation that returns to its starting position at the loop seam. The renderer
removes figure headings, matches backgrounds and composites at twice the film's
resolution before resampling.

## Task cards and model videos

The homepage uses [paired CT](#paired-ct-comparison) for Segmentation,
`vision-report` for Vision-language and `merlin-features` for Feature extraction.
Detection and Generation use `nodule-scroll` and `generation-grid`. Each clip
has a matching still for reduced motion and data saving. The Quantitative imaging
card and the Radiomics model page share the [Radiomics stack](#models-list-thumbnails).

Registration spans the third row with `registration-wipe`, a 2400 × 480 strip of
axial, coronal and sagittal planes through the liver from the uniGradICON
[comparison](#comparison-views) run. In each plane a line sweeps from HCC_064
before registration to HCC_064 registered to HCC_063, under the outline of
HCC_063's liver segmentation. Phones crop the strip to the coronal plane in the
middle. Rebuild it with
`uv run docs/hero/render_registration_wipe.py dist/unigradicon-demo/registered/result.json`.
The scanner table and the regions outside each scan are hidden for display only;
`registration-wipe-run.json` records the planes, timing and display settings.

Run `uv run docs/hero/render_vision_report.py` with the saved outputs from
`render_vision_attention.py infer`.
`vision-report` highlights one word at a time in a sentence from
`vision-attention`. The CT uses a −1000 to 560 HU window and the
`nodule-scroll` body mask method to hide the scanner table.

The following model page loops include an MP4, a WebP poster and a JSON run
record with inputs, settings and display parameters. Renderers live in
`docs/hero/`. Raw outputs stay in `dist/<name>-demo/`.

- `abdomen-scroll`: swin-unetr-mlx 0.4.1 organ labels on HCC-TACE-Seg case
  HCC_063, 35 axial slices, soft-tissue window, in the slice stacks' anatomy
  palette. The model labels the upper right kidney as left kidney; both kidneys
  share one color, so every kidney pixel shows correctly. Keep them one color.
- `nodule-scroll`: lung-nodule-mlx 0.2.5 on a held-out LUNA16 subset0 CT. The
  whole chest and a 98 mm lung detail show the same prediction on each of the
  eight native slices intersecting the box. The first frame is the center slice.
- `generation-grid`: mlx-generate-ctmr 0.5.2.post2 volumes generated from
  noise, three paired CTs and three MR-Brain contrasts, scrolled together. CT
  seeds and each tile's slice range were chosen by visual review; ranges stop
  where a section shrinks inside its fixed tile crop. Tiles share one width.
- `vision-attention`: mlx-reason-ct 0.3.6 writes a structured report for a
  LUNA16 subset0 CT with a 25 mm nodule; the lung-findings excerpt streams token
  by token while each token's decoder attention, averaged over the full-attention layers, is
  shown on an axial slice that follows its peak. The poster is the frame where
  "mass" is written.
- `feature-scroll`: radimagenet-mlx 0.3.3 ResNet50 features for 148 axial
  slices of a LUNA16 subset0 CT, superior to inferior (the top 4 slices, at the
  shoulder joints, are left out). The full matrix shows the 96 most variable
  pooled features, z-scored and ordered by peak slice. The cursor follows the
  CT down the stack and back. Rebuild from the saved feature vectors and input
  slices with `uv run docs/hero/render_feature_scroll.py render`.

## Model page images

SynthSeg opens with the [cortical surface](#homepage) and offers the synthetic
T1 slice in `featured-brain.webp` as a second view. Drag to turn the brain in
any direction; a flick keeps it turning until it coasts to a stop, and a tap
catches it. The arrow keys turn it and Home restores the still.
The WebGL viewer loads `synthseg-cortex.mesh` from the same sub-01 parcellation
as the still. Rebuild the compressed surface with
`uv run docs/hero/render_synthseg.py SYNTHSEG_LABELS.nii.gz`.
The catalog uses the
cortical surface rendered through `uv run docs/hero/render_catalog_thumbs.py`.

Merlin uses the rotating projections of channels 89 and 47 from the first
feature grid of TotalSegmentator CT s1366 (Jakob Wasserthal, CC BY 4.0).
From the merlin-mlx checkout, run
`uv run --script docs/render.py work/s1366.npy work/features/features.npz work/figures --movie`
with the prepared scan and matching features described in the technical notes.
Copy `merlin-features.mp4` and `merlin-features-poster.webp` here. The clip
swings through ±21 degrees over nine seconds and repeats while visible.

`make pages` uses `cwebp -q 93 -sharp_yuv -m 6` to compress catalog thumbnails, turntable
posters, the FlexibleUNet pair, the MedGemma radiograph and the FleXray image in `dist/pages/`.
The exported images keep their original dimensions. The lossless sources stay here.

Most model pages with a single still use
`featured-<card>.webp`: each subject centered at native resolution on a black 4:3 canvas at
86% fill, so wide slices and 3D renders appear at a consistent size. Their
sources are `liver.webp`; `medsam-slice.webp`, a medsam2-mlx 0.2.8 box-prompted
mask on the LUNA16 CT used by MLX-Reason-CT, recorded in
`medsam-slice-run.json`; `biomedparse-panel.webp`, the text-prompt panel of
biomedparse-mlx v0.1.5 `docs/example-abdomen.png`, flipped vertically because
that figure shows posterior at the top (the film's `prompt.webp` is flipped the
same way, as recorded in `sources.json`); `segresnet-axial.webp`, the labeled
axial panel of segresnet-mlx `docs/example.png` at commit `02cc3c9a535a`;
`musclemap-panel.webp`, the 3D surface and axial hip panels of musclemap-mlx
`v0.3.1` `docs/example.png`; and the film panels `kidney`, `brain`, `xray` and
`pet`. Figure crops carry the documentation-panel black level and saturation.
All come from `docs/hero/render_featured.py`; the film keeps its own panels.

BiomedCLIP's `featured-biomedclip.webp` and the 2:1 `biomedclip-matrix.webp` for
its README and Hugging Face examples show the probabilities biomedclip-mlx 0.1.0
gave six public images for six descriptions. Save the `biomedclip_mlx.run` result
beside its inputs and run
`uv run docs/hero/render_biomedclip.py dist/biomedclip-demo/scores/result.json`.
`biomedclip-run.json` lists each image's source and license.

nnInteractive's `nninteractive-prompts.webp` shows the click and box on axial
slice 66 of HCC-TACE-Seg HCC_063, with the two masks nninteractive-mlx 0.1.0
returned. Rebuild it with
`uv run docs/hero/render_prompt_slice.py --ct hcc_063_ct.nii.gz --run liver/result.json tumor/result.json`.

## TotalSegmentator turntable

`totalseg-spin.mp4` is a 12-second, 60 fps H.264 loop at 960 × 720: the
totalsegmentator-mlx standard-mode labels for autoPET-III-Lite case
fdg_0117d7f11f, on the model's 1.5 mm grid, drawn as marching-cubes surfaces and
rendered from 720 angles 0.5° apart, with the lights turning with the camera.
Keyframes every 20 frames let the page seek to any angle as the viewer drags.
Surfaces are clipped at the top of the hip bones and the bottom of each frame
fades to black. `docs/hero/render_totalseg_spin.py` renders it and writes
`totalseg-spin-run.json`.

## SIAM views

`siam-spin.mp4` turns the nnunet-mlx `siam()` labels for the OpenNeuro ds000001
sub-01 T1 through 1,200 angles 0.3° apart, at 60 fps (a 20-second turn): marching-cubes surfaces with
translucent scalp and skull, and one octant cut from the scalp, skull, cortex,
white matter and vessels to show the deep nuclei. `siam-slices.mp4` scrolls through
the same labels over the T1, from where the head reaches 15% of its widest section to just below the cerebellum,
and back up at 20 fps; broad tissues are filled without outlines, and no label is drawn over
the zeroed, defaced face. Both come from
`docs/hero/render_siam_views.py`, which writes `siam-spin-run.json` and
`siam-slices-run.json`. The film's `siam.webp` is the spin's first frame cropped
to the head (pixels brighter than 10) by `docs/hero/render_featured.py film-panels siam`.

`make pages` encodes a smaller copy of `siam-spin.mp4` for streaming. FFmpeg uses
libx264 at CRF 23 with the slow preset, a maximum of 30 frames between keyframes
and faststart. The exported video keeps all 1,200 frames at 960 × 720. The
render record describes the original file in this directory.

## Kidney and abdominal turntables

The two 12-second loops use 720 half-degree camera steps at 60 fps. The
renderers read NIfTI spacing in canonical RAS orientation and use a fixed
parallel projection. The run records include the SHA-256 of the original mask.

- `uv run docs/hero/render_model_spins.py vista MASK.nii.gz run_result.json`
  uses the AMOS22 `amos_0008` prediction and scene from the VISTA-3D catalog
  renderer. Both display the main aortic component.
- `uv run docs/hero/render_model_spins.py segresnet mask.nii.gz result.json`
  uses the SegResNet 0.6.1 output and return value from `segresnet_mlx.run`
  on the aligned arterial, venous and excretory CT volumes for CPTAC-CCRCC
  C3N-00380. The renderer selects the left kidney of the two largest parenchyma
  components. It displays the connected structures within 20 mm of that kidney
  after excluding fragments below 0.5 mL. The mask stays unchanged.
- `uv run docs/hero/render_model_spins.py nninteractive liver/mask.nii.gz liver/result.json tumor/mask.nii.gz tumor/result.json`
  draws the liver from one click and the tumor from one box, two nninteractive-mlx
  0.1.0 runs on HCC-TACE-Seg HCC_063.

## Slice stacks

`<stack>.mp4` for `totalseg-slices` and `medsam2-slices` scrolls
through the axial slices that hold a runtime's labels, over the source CT, and back
up, at 20 fps with keyframes every 8 frames so the model pages can seek to any slice
as the viewer drags. Labels are translucent fills with solid outlines in the shared
palette (`docs/hero/anatomy.py`); lungs, bone and muscle are filled lightly.
`docs/hero/render_slice_stacks.py` renders each from a saved label map and writes
`<stack>-run.json`. MedSAM2 shows the 11 slices with a mask in one
176 × 132 mm lung crop at quarter speed. Rebuild with
`uv run docs/hero/render_slice_stacks.py medsam2-slices --ct nodule_01_25mm.nii.gz --labels medsam2_mask.nii.gz --run site/assets/hero/medsam-slice-run.json`.
nnInteractive scrolls through the slices with the liver or tumor and opens on the
prompt slice:
`uv run docs/hero/render_slice_stacks.py nninteractive-slices --ct hcc_063_ct.nii.gz --labels liver/mask.nii.gz tumor/mask.nii.gz --run liver/result.json tumor/result.json`.

## Comparison views

`docs/hero/render_comparisons.py` renders each pair on the same display grid.

- LesionDiffusion shows the original CT and synthetic lesion side by side.
  Both show the left kidney of KiTS23 case 00141 on a 160 × 160 × 128
  RAS crop at 1 mm with origin (−353, −311, −187) mm. Version 0.4.1 drew a
  slightly lobulated lesion in a 23 × 20 × 19 mm box centered at voxel
  (66, 61, 58) with DPM-Solver++ 2M, 48 mask steps, and seed 17. It inpainted
  the mask with 80 steps and `output_region="lesion"`. Both images show axial
  slice 58 with a −160 to 240 HU window and display crop (16, 29, 144, 125).
- FlexibleUNet compares Kvasir-Instrument frame `ckcu8ty6z00003b5yzfaezbs5`
  with the saved instrument prediction. The crop excludes the scope’s
  on-screen text. The yellow fill and outline both follow the predicted mask.
- SAM 3 compares an AMOS22 abdominal CT slice against the predicted liver mask
  from `sam3-mlx/docs/showcase.png` on a shared 960 × 720 canvas.
- uniGradICON compares HCC-TACE-Seg HCC_063 with HCC_064 after unigradicon-mlx
  0.1.0 registered it to HCC_063, both coronal through the liver and outlined with
  HCC_063's liver segmentation. `docs/hero/render_registration.py` renders the pair
  and `unigradicon-moving.webp`, the unregistered HCC_064 for the README example:
  `uv run docs/hero/render_registration.py dist/unigradicon-demo/registered/result.json`.

## Models list thumbnails

`docs/hero/render_catalog_thumbs.py` crops page images, loop posters and
comparison outputs for the Models list. Each subject sits on black with a 4% margin. Photos and close-ups stay edge
to edge. MedGemma's adds a bubble with words from its answer. Rerun it after
re-rendering a source. Each renderer saves lossless WebPs at full size and up to
432 pixels wide. TotalSegmentator, SIAM, MuscleMap, Merlin and VISTA-3D also get a
672-pixel version for the taller phone crop. The TotalSegmentator, SIAM and MuscleMap
posters retain the 1920 × 1440 first frame directly from VTK.
To regenerate just the still, use `--poster-only` with the TotalSegmentator or
MuscleMap spin command, or `poster` in place of `spin` for SIAM.

Run `uv run docs/hero/render_featured.py cards medgemma` to extract
`medgemma-chest.webp` from the left panel of `med-vlm-mlx/docs/example.png`.
The page quotes the last sentence of the response below the radiograph.
The catalog uses `featured-medgemma.webp` from the same example.
The MLX-Reason-CT thumbnail uses the complete sentence from
`vision-report-poster.webp`, rendered by `docs/hero/render_vision_report.py`.
The VISTA-3D image uses the MLX-Segment-CT `segment_all` prediction on
AMOS22 case `amos_0008`. Rebuild it with
`uv run docs/hero/render_vista_thumb.py MASK.nii.gz run_result.json`.
The renderer uses the label names in the run receipt and physical voxel spacing
to draw the abdominal organs, vessels and bones in an anterior oblique view.

Run `uv run docs/hero/render_radiomics_thumb.py` after `compute_radiomics_features.py`
to draw `catalog-mlxradiomics.webp`. GLRLM run entropy and first-order entropy
sit above the same AMOS22 CT slice. Both maps use the largest connected region
above −300 HU with holes filled. Each uses its own 2nd to 98th percentile
range in the magma palette. The separate `radiomics-features` video shows
six features within the liver mask on that slice.

`docs/hero/render_medsam2_thumb.py` draws the MedSAM2 thumbnail from the
medsam2-slices CT and mask: the slice where the mask is largest, 11 cm of
lung around the nodule in a lung window, with the stack's lesion fill and
outline.

## MuscleMap views

`docs/hero/render_musclemap_views.py` draws musclemap-mlx labels for the
neck-to-thigh portion of autoPET-III-Lite case fdg_0117d7f11f on a 1.5 mm RAS
grid. The `spin` renderer draws the turntable from 720 angles 0.5° apart at
60 fps, a 12-second turn, from the `dev` a1708de mask at 75% overlap. The `hip`
renderer shows canonical axial slice 69 of the 0.3.1 mask at 90% overlap, with
the femurs, gluteus maximus and obturator internus in the turntable's palette.

See [credits.html](credits.html) for source-image attribution and terms.
Media is not covered by the website's Apache-2.0 code license.

The SegResNet catalog uses the `tumor.webp` crop of the predicted renal
surfaces from CPTAC-CCRCC case C3N-00380 (CC BY 4.0). Its source commit and
crop are recorded in `sources.json`.

## Link previews

The 1200 × 630 homepage card pairs the MedMLX wordmark with the cropped
SynthSeg cortical surface. The [image credits](credits.html#link-previews)
list the sources for the model cards. The three chest CT cards use the
nodule, MedSAM2 and attention runs above. SIAM uses the brain cutaway and
nnU-Net uses `catalog-nnunet-mlx.webp`. TotalSegmentator uses the oblique
chest view (`chest-2.png`) with “Whole-body CT and MRI segmentation.”
Use the artwork renderer that rebuilds these three cards from source.

From the workspace root, run `python "$ARTWORK/rendering/site_cards.py" . "$OUTPUT"`
with the artwork bundle and a scratch directory. Copy the 24 PNGs from
`$OUTPUT/brand/` into `site/assets/brand/` in the website repository.

BiomedCLIP, nnInteractive and uniGradICON use catalog stills and IBM Plex Sans.
Run `node docs/social/render_social_card.mjs "$CHROME" models` to render
these three cards, or replace `models` with a single catalog slug.
The other previews use the artwork above. Check all 27 with `make test`.
