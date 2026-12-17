import { packageUrl, pythonVersion, runtimeInstallCommand } from './releases.js';

// Published runtimes link to their packages. Each install command is the README block
// at the release tag; `install` holds the README's exceptions to the standard block.
// A named model with its own page inside a package sets `slug`, its page and
// model-card key (otherwise the distribution), and `upstream`, the original work
// credited at the top of that page. `request` links the public issue that asked for
// the port; the page shows it as a "User requested" tag.
export const additionalRuntimes = [
  { name: 'MLX-Reason-CT', distribution: 'mlx-reason-ct', task: 'Vision-language', description: 'Structured reports and question answering for 3D chest and abdomen CT with NVIDIA NV-Reason-CT.' },
  { name: 'FDG PET/CT', distribution: 'fdg-pet-ct-mlx', task: 'Generation', description: 'Synthetic FDG PET from CT and organ labels, with scanner blur, scatter and count noise.' },
  {
    slug: 'siam', name: 'SIAM', distribution: 'nnunet-mlx', task: 'Segmentation',
    description: 'Contrast-agnostic segmentation of the whole head from any MRI contrast or CT: brain tissues, deep nuclei, CSF, dura, vessels, skull and scalp, with an anomaly label.',
    upstream: {
      name: 'SIAM v0.3', authors: 'Valabregue et al.',
      repository: 'https://github.com/romainVala/SIAM', paper: 'https://arxiv.org/abs/2605.02737',
      citation: 'Valabregue, R., Khemir, I., Bardinet, E., Rousseau, F., Auzias, G. & Dorent, R. (2026). SIAM: Head and Brain MRI Segmentation from Few High-Quality Templates via Synthetic Training. arXiv:2605.02737.',
    },
    request: 'https://github.com/MedMLX/.github/issues/2',
  },
  { name: 'MuscleMap', distribution: 'musclemap-mlx', task: 'Segmentation', description: 'Segment 113 whole-body muscle and bone structures in MRI or CT with MuscleMap v1.4.' },
  { name: 'MLX-Segment-CT', distribution: 'mlx-segment-ct', task: 'Segmentation', description: 'Automatic and prompted 3D CT segmentation with NVIDIA NV-Segment-CT (VISTA-3D).' },
  { name: 'SegResNet', distribution: 'segresnet-mlx', task: 'Segmentation', description: 'Segmentation of renal arteries, veins, ureters, tumors and kidney tissue from three-phase CT.' },
  { name: 'UNesT', distribution: 'unest-mlx', task: 'Segmentation', description: 'Kidney cortex, medulla and collecting system segmentation in contrast-enhanced CT.' },
  { name: 'SwinUNETR', distribution: 'swin-unetr-mlx', task: 'Segmentation', description: 'Organ segmentation in abdominal CT.' },
  { name: 'nnU-Net', distribution: 'nnunet-mlx', task: 'Segmentation', description: 'Train and run nnU-Net models, including the DKFZ Model Hub models for organs, tumors, vessels and lesions in CT, MRI and PET/CT.' },
  { name: 'MedSAM2', distribution: 'medsam2-mlx', task: 'Segmentation', description: 'Lesion or organ segmentation from a box, point or mask prompt, tracked through the volume.' },
  { name: 'nnInteractive', distribution: 'nninteractive-mlx', task: 'Segmentation', description: 'Segment any object in a 3D CT, MRI, PET or microscopy volume from clicks, boxes, scribbles or lassos.' },
  { name: 'SAM 3', distribution: 'sam3-mlx', task: 'Segmentation', description: 'Segment objects in 2D images or video frames from a text, box or point prompt with Meta SAM 3.' },
  { name: 'BiomedParse', distribution: 'biomedparse-mlx', task: 'Segmentation', description: 'Text-prompted 3D segmentation with Microsoft BiomedParse v2.' },
  { name: 'TotalSegmentator', distribution: 'totalsegmentator-mlx', task: 'Segmentation', description: 'Identify 117 structures in CT and 50 in MRI, plus 25 clinical subtasks such as liver segments, lung vessels and teeth.' },
  { name: 'SynthSeg', distribution: 'synthseg-mlx', task: 'Segmentation', description: 'Brain segmentation and parcellation.' },
  { name: 'FleXray', distribution: 'flexray-mlx', task: 'Segmentation', description: 'Radiograph segmentation.' },
  { name: 'FlexibleUNet', distribution: 'flexible-unet-mlx', task: 'Segmentation', description: 'Identify surgical instruments in endoscopy images.' },
  { name: 'RetinaNet', distribution: 'lung-nodule-mlx', task: 'Detection', description: 'MONAI RetinaNet lung nodule detection in 3D chest CT.' },
  { name: 'MLX-Generate-CTMR', distribution: 'mlx-generate-ctmr', task: 'Generation', description: 'Synthetic 3D CT and MRI generation with NVIDIA NV-Generate (MAISI).' },
  { name: 'LesionDiffusion', distribution: 'lesiondiffusion-mlx', task: 'Generation', description: 'Synthetic lesions in CT, with control of organ, size, placement and phenotype.' },
  { name: 'MedGemma', distribution: 'med-vlm-mlx', task: 'Vision-language', description: 'Ask questions about medical images and receive written responses on your Mac.' },
  { name: 'BiomedCLIP', distribution: 'biomedclip-mlx', task: 'Vision-language', description: 'Match 2D medical images to text descriptions and embed both in one space.' },
  { name: 'uniGradICON', distribution: 'unigradicon-mlx', task: 'Registration', description: 'Deformable registration of 3D CT and MRI, within one modality or across CT and MRI.' },
  { name: 'Radiomics', distribution: 'mlxradiomics', task: 'Quantitative imaging', description: 'Measure intensity, texture and shape in a region, with voxel maps of intensity and texture.' },
  { name: 'Merlin', distribution: 'merlin-mlx', task: 'Feature extraction', description: 'Extract features and phenotype probabilities from a 3D CT scan, predict five-year disease risk and draft report findings.' },
  { name: 'RadImageNet', distribution: 'radimagenet-mlx', task: 'Feature extraction', description: 'Extract numerical image features for research with models trained on RadImageNet.' },
].map(({ install, ...runtime }) => ({
  slug: runtime.distribution,
  ...runtime,
  package: packageUrl(runtime.distribution),
  install: runtimeInstallCommand(runtime.distribution, install),
}));

// How to run each runtime page's model through medmlx, keyed by page slug. `extras` is the
// medmlx install its tagged README gives; `id` and the `--arg` names must appear in that
// README, which make release-check confirms. A model medmlx itself provides names that
// `package` and the `docs` page documenting it. `before` lists README setup commands that
// must run first, and `output` and `also` add one line of README or describe facts.
export const runExamples = {
  'mlx-reason-ct': {
    id: 'mlx-reason-ct', extras: 'generate,mcp',
    args: 'image_path=ct.nii.gz output_dir=report',
    prompt: 'Use MedMLX to write a structured report for ct.nii.gz in my work folder with MLX-Reason-CT.',
    output: 'The report is written to `report/report.txt`, with `report/model_response.json` and `report/run.json`.',
    also: 'Pass `anatomy_region=abdomen` for abdominal CT, or `prompt` to ask a question.',
  },
  'fdg-pet-ct-mlx': {
    id: 'fdg-pet-ct', extras: 'generate,mcp',
    args: 'image_path=ct.nii.gz label_map_path=labels.nii.gz profile_path=profiles.json output_dir=fdg-pet',
    prompt: 'Use MedMLX to make a synthetic FDG PET from ct.nii.gz, labels.nii.gz and profiles.json in my work folder.',
    output: 'The synthetic PET is written to `fdg-pet/pet.nii.gz` in SUV.',
  },
  'nnunet-mlx': {
    id: 'nnunet-liver', extras: 'segment,mcp',
    args: 'image_path=ct.nii.gz output_dir=nnunet-liver',
    prompt: 'Use MedMLX to segment the liver in ct.nii.gz in my work folder with nnU-Net.',
    also: '`nnunet-pancreas`, `nnunet-autopet` and `nnunet-brats2021` run the other nnU-Net models.',
  },
  siam: {
    id: 'siam', extras: 'segment,mcp',
    args: 'image_path=head.nii.gz output_dir=siam',
    prompt: 'Use MedMLX to segment head.nii.gz in my work folder with SIAM.',
  },
  'mlx-segment-ct': {
    id: 'mlx-segment-ct', extras: 'segment,mcp',
    args: 'image_path=ct.nii.gz output_dir=segment-ct',
    prompt: 'Use MedMLX to segment ct.nii.gz in my work folder with MLX-Segment-CT.',
    output: 'The mask is written to `segment-ct/mask.nii.gz`.',
    also: '`mlx-segment-ctmr` also takes MRI.',
  },
  'segresnet-mlx': {
    id: 'segresnet-renal-cect', extras: 'segment,mcp',
    args: `image_paths:='{"arterial": "arterial.nii.gz", "venous": "venous.nii.gz", "excretory": "excretory.nii.gz"}' output_dir=segresnet`,
    prompt: 'Use MedMLX to run segresnet-renal-cect on arterial.nii.gz, venous.nii.gz and excretory.nii.gz in my work folder.',
    output: 'The label map is written to `segresnet/mask.nii.gz`.',
  },
  'unest-mlx': {
    id: 'unest', extras: 'segment,mcp',
    args: 'image_path=ct.nii.gz output_dir=unest',
    prompt: 'Use MedMLX to segment the kidneys in ct.nii.gz in my work folder with UNesT.',
  },
  'swin-unetr-mlx': {
    id: 'swin-unetr', extras: 'segment,mcp',
    args: 'image_path=ct.nii.gz output_dir=swin-unetr',
    prompt: 'Use MedMLX to segment the organs in ct.nii.gz in my work folder with SwinUNETR.',
  },
  'medsam2-mlx': {
    id: 'medsam2', extras: 'segment,mcp',
    args: "image_path=ct.nii.gz frame_index=40 box_xyxy_pixels:='[120, 140, 180, 200]' output_dir=medsam2",
    prompt: 'Use MedMLX to segment the lesion in ct.nii.gz with MedSAM2, from the box [120, 140, 180, 200] on slice 40.',
  },
  'sam3-mlx': {
    id: 'sam3', extras: 'segment,mcp',
    args: 'image_path=image.png prompt=kidney output_dir=sam3',
    prompt: 'Use MedMLX to find the kidney in image.png in my work folder with SAM 3.',
    output: 'The masks are written to `sam3/masks.npy`, with `sam3/prediction.json`.',
  },
  'biomedparse-mlx': {
    id: 'biomedparse-v2', extras: 'segment,mcp',
    args: "image_path=ct.nii.gz modality=ct ct_site=abdomen 'prompt=Visualization of the liver in abdominal CT imaging' output_dir=biomedparse",
    prompt: 'Use MedMLX and BiomedParse to segment the liver in ct.nii.gz with the abdominal CT window.',
  },
  'totalsegmentator-mlx': {
    id: 'totalsegmentator', extras: 'segment,mcp',
    args: 'image_path=ct.nii.gz output_dir=totalseg',
    prompt: 'Use MedMLX to segment ct.nii.gz in my work folder with TotalSegmentator.',
    output: 'The mask is written to `totalseg/mask.nii.gz`.',
  },
  'musclemap-mlx': {
    id: 'musclemap', extras: 'segment,mcp',
    args: 'image_path=mri.nii.gz output_dir=musclemap',
    prompt: 'Use MedMLX to segment the muscles and bones in mri.nii.gz in my work folder with MuscleMap.',
    output: 'The mask is written to `musclemap/mask.nii.gz`.',
  },
  'synthseg-mlx': {
    id: 'synthseg', extras: 'segment,mcp',
    args: 'image_path=brain.nii.gz output_dir=synthseg',
    prompt: 'Use MedMLX to segment the brain MRI brain.nii.gz in my work folder with SynthSeg.',
  },
  'flexray-mlx': {
    id: 'flexray', extras: 'segment,mcp',
    args: 'image_path=xray.png output_dir=flexray',
    prompt: 'Use MedMLX to segment the radiograph xray.png in my work folder with FleXray.',
  },
  'flexible-unet-mlx': {
    id: 'flexible-unet', extras: 'segment,mcp',
    args: 'image_path=frame.jpg output_dir=flexible-unet',
    prompt: 'Use MedMLX to find the surgical instruments in frame.jpg in my work folder with FlexibleUNet.',
  },
  'nninteractive-mlx': {
    id: 'nninteractive', extras: 'segment,mcp',
    args: "image_path=ct.nii.gz points_voxels:='[[199, 157, 66]]' point_labels:='[1]' output_dir=nninteractive",
    prompt: 'Use MedMLX and nnInteractive to segment the object at voxel [199, 157, 66] in ct.nii.gz in my work folder.',
    output: 'The mask is written to `nninteractive/mask.nii.gz`.',
  },
  'lung-nodule-mlx': {
    id: 'lung-nodule', extras: 'vision,mcp',
    args: 'image_path=chest-ct.nii.gz output_dir=nodules',
    prompt: 'Use MedMLX to find lung nodules in chest-ct.nii.gz in my work folder.',
  },
  'mlx-generate-ctmr': {
    id: 'mlx-generate-ctmr-ct', extras: 'generate,mcp',
    args: `anatomy:='["pancreas"]' anatomy_size:='{"pancreas": 0.3}' output_dir=generated-ct`,
    prompt: 'Use MedMLX and MLX-Generate-CTMR to generate a synthetic CT and pancreas mask with the pancreas size set to 0.3.',
    also: '`mlx-generate-ctmr-mr` and `mlx-generate-ctmr-mr-brain` generate MRI.',
  },
  'lesiondiffusion-mlx': {
    id: 'lesiondiffusion', extras: 'generate,mcp',
    args: "image_path=ct.nii.gz organ_mask_path=liver.nii.gz organ=liver lesion_type=tumor bbox_size_mm:='[30, 30, 20]' placement=inside_parenchyma output_dir=lesion",
    prompt: 'Use MedMLX and LesionDiffusion to add a tumor inside the liver in ct.nii.gz using liver.nii.gz and a 30 × 30 × 20 mm bounding box.',
  },
  'med-vlm-mlx': {
    id: 'medgemma', install: 'uv tool install --python 3.13 "medmlx[mcp]" --with "med-vlm-mlx>=0.6.0"', package: 'medmlx', docs: 'docs/medvlm-bridge.md',
    before: ['uvx --from huggingface_hub hf download mlx-community/medgemma-1.5-4b-it-4bit --revision 762746b7a72b0b68dd8fa3f9aea5dc3980674d23 --local-dir medgemma'],
    args: "image_path=image.png 'prompt=Describe the image.' weights_path=medgemma output_dir=medgemma-out",
    prompt: 'Use MedMLX to ask MedGemma to describe image.png in my work folder, with the weights in the medgemma folder.',
    output: 'The answer is written to `medgemma-out/report.json`. MedGemma needs the local weights the second line downloads.',
  },
  'biomedclip-mlx': {
    id: 'biomedclip', extras: 'vision,mcp',
    args: `image_path=image.png 'texts:=["chest X-ray", "brain MRI", "ultrasound"]' output_dir=biomedclip`,
    prompt: 'Use MedMLX and BiomedCLIP to score image.png in my work folder against “chest X-ray”, “brain MRI” and “ultrasound”.',
    output: 'The probabilities are written to `biomedclip/summary.json` and the embeddings to `biomedclip/embeddings.npz`.',
  },
  'unigradicon-mlx': {
    id: 'unigradicon', extras: 'vision,mcp',
    args: 'moving_path=moving.nii.gz fixed_path=fixed.nii.gz moving_modality=ct fixed_modality=ct output_dir=registration',
    prompt: 'Use MedMLX and uniGradICON to register the CT moving.nii.gz to the CT fixed.nii.gz in my work folder.',
    output: 'The registered image and displacement field are written to `registration/`.',
    also: '`multigradicon` registers CT to MRI with the same arguments.',
  },
  mlxradiomics: {
    id: 'mlxradiomics', extras: 'vision,mcp',
    args: 'image_path=ct.nii.gz mask_path=mask.nii.gz label=1 output_dir=radiomics',
    prompt: 'Use MedMLX to measure radiomics features in ct.nii.gz for label 1 in mask.nii.gz in my work folder.',
  },
  'merlin-mlx': {
    id: 'merlin', install: 'uv tool install --python 3.13 --with "merlin-mlx>=0.2.1" "medmlx[mcp]>=0.13.1"',
    args: 'input_path=ct.nii.gz metadata_path=ct.json output_dir=features',
    prompt: 'Use MedMLX to extract Merlin features from ct.nii.gz using ct.json in my work folder.',
    output: 'Merlin writes `features.npz`, `phenotypes.csv` and `features.json` in the output directory.',
    also: 'With `output_selection=pooled`, Merlin keeps the vector and phenotype scores and skips the four feature grids. For a CT documented in HU and millimeters, save `{"Modality": "CT", "IntensityUnits": "HU", "SpatialUnits": "mm"}` in `ct.json`.',
  },
  'radimagenet-mlx': {
    id: 'radimagenet-resnet50', extras: 'vision,mcp',
    args: 'image_path=image.png output_dir=features',
    prompt: 'Use MedMLX to extract RadImageNet features from image.png in my work folder.',
    also: '`radimagenet-densenet121`, `radimagenet-inceptionv3` and `radimagenet-inceptionresnetv2` use the other backbones.',
  },
};

export function runInstall({ install, extras }) {
  return install ?? `uv tool install --python ${pythonVersion} "medmlx[${extras}]"`;
}

/** The terminal commands for a runtime page: install, any setup, describe, then run. */
export function runCommand(run) {
  const { id, before = [], args } = run;
  return [runInstall(run), ...before,
    `medmlx describe ${id}`, `medmlx run ${id} ${args}`].join('\n');
}
