import { medmlxInstallCommand, medmlxProjectCommand, medmlxRunCommand, medmlxServeCommand, releases } from './releases.js';

// The command line and Python API pages describe the reviewed medmlx tag.
// make release-check finds every example below in its README or docs/setup.md,
// checks each medmlx command against its CLI, and checks that the listed
// subcommands and functions exist in it.
const tag = `v${releases.medmlx.version}`;
const tagged = file => `https://github.com/${releases.medmlx.repository}/blob/${tag}/${file}`;

export const readmeSource = tagged('README.md');
export const setupSource = tagged('docs/setup.md');

/** Subcommands and their arguments, from src/medmlx/cli.py at the tag. */
export const cliCommands = [
  ['models', '--task, --family, --query, --output-label, --cohort, --modality, --available-inputs, --dicom-dir, --fits-memory, --cached, --trainable, --format', 'Lists the installed models and any discovery errors.'],
  ['recommend', 'GOAL, --task, --modality, --available-inputs, --dicom-dir, --fits-memory, --cached-only, --limit, --format', 'Ranks installed models for a clinical imaging goal.'],
  ['describe', 'MODEL_ID', 'Shows the arguments a model takes and how to use them.'],
  ['readiness', 'MODEL_ID…', 'Checks that models are installed and that Metal works on this Mac.'],
  ['check', 'MODEL_ID, KEY=VALUE…, --arguments, --root', 'Checks one run’s arguments, input paths and weights, without running it or downloading anything.'],
  ['run', 'MODEL_ID, KEY=VALUE…, --arguments, --root', 'Runs a model and waits for it to finish.'],
  ['cohort', 'MODEL_ID, --cases, --preparation, --batch-size, --checkpoint-dir, --resume, --retry-failed, --csv, --progress, --root', 'Runs a case list in ordered batches with one model load.'],
  ['train', 'MODEL_ID, --arguments, --root, --resume', 'Trains a model from JSON arguments; Ctrl-C requests a checkpointed stop.'],
  ['setup', 'MODEL_ID, --all, --refresh, --plan, --progress, --format', 'Downloads weights ahead of time, for working offline.'],
  ['serve', '--root, --restrict-root, --http, --port', 'Starts the MCP server over stdio or loopback HTTP (`127.0.0.1`). Needs the `mcp` extra.'],
  ['memory', '--format', 'Reports host memory and active MedMLX model runs on this Mac.'],
  ['dicom-series', 'DIRECTORY, --root', 'Lists DICOM series in a directory with modality and acquisition metadata.'],
  ['convert-dicom', 'DIRECTORY, OUTPUT_PATH, --series-uid, --root', 'Converts one DICOM image series to NIfTI (`.nii` or `.nii.gz`).'],
  ['discover-cohort', 'MODEL_ID, DIRECTORY, --root', 'Inspects nested DICOM studies for missing inputs, ambiguous series and grid mismatches.'],
  ['prepare-cohort', 'MODEL_ID, DIRECTORY, OUTPUT_DIR, --root', 'Converts eligible DICOM studies into a new folder and writes the cohort case list.'],
  ['qc-cohort', '--cases, --output-dir, --job, --role, --channel, --rules, --allow-empty, --root', 'Reviews 3D segmentation masks and saves measurements and flagged overlays.'],
  ['summarize', 'PATH, --image, --model-id, --frame, --root', 'Reports NIfTI geometry, intensities and label volumes, or PNG mask pixel counts.'],
  ['preview', 'PATH, --output, --image, --model-id, --axis, --slice-index, --montage, --window, --focus-label, --grid-overlay, --frame, --overwrite, --root', 'Renders a NIfTI slice, montage or orthoview PNG (or PNG mask) and prints its summary.'],
  ['checkpoints', 'MODEL_ID, --format', 'Lists where model checkpoints come from. Downloads nothing.'],
  ['packages', '--format', 'Lists the model families and which runtimes are installed.'],
  ['runtime', '', 'Checks MLX and Metal on this Mac.'],
];

export const cliExamples = {
  install: medmlxInstallCommand,
  run: medmlxRunCommand,
  setup: 'medmlx setup --all --progress\nmedmlx setup mlx-segment-ct --progress',
  plan: 'medmlx setup --all --plan',
  refresh: 'medmlx setup MODEL_ID --refresh',
  serve: medmlxServeCommand,
};

/** Public functions and their signatures, from src/medmlx at the tag. */
export const pythonFunctions = [
  ['run', '(model_id, *, root=None, **arguments)', 'Runs a model and waits for it to finish. If you interrupt it, the model stops.'],
  ['start', '(model_id, *, root=None, **arguments)', 'Starts a model in a supervised worker and returns its `ModelRun` handle immediately.'],
  ['start_cohort', '(model_id, *, preparation=None, cases, batch_size=256, checkpoint_dir=None, resume=False, retry_failed=False, csv_path=None, root=None)', 'Runs ordered case batches with one model load, optional checkpoints and CSV export.'],
  ['open_session', '(model_id, *, preparation=None, root=None, idle_timeout_seconds=None)', 'Loads a cohort-capable model once and accepts named steps until close or idle timeout.'],
  ['start_training', '(model_id, arguments, *, root=None)', 'Starts a model’s declared trainer in a supervised worker and returns a `TrainingRun`.'],
  ['describe_model', '(model_id)', 'Shows the arguments a model takes and how to use them.'],
  ['model_readiness', '(model_ids=None)', 'Checks that models are installed and that Metal works on this Mac.'],
  ['check_run', '(model_id, *, root=None, **arguments)', 'Checks one run without running it: the argument names, the input paths and the weights.'],
  ['list_models', '(task=None, family=None, *, query=None, output_label=None, cohort=None, modality=None, available_inputs=None, dicom_series=None, fits_memory=None, cached=None, trainable=None)', 'Lists the installed models filtered by task, query, label, scan inputs or memory, and any discovery errors.'],
  ['recommend_models', '(goal, *, modality=None, available_inputs=None, dicom_series=None, task=None, fits_memory=False, cached_only=False, limit=5)', 'Ranks installed models for a clinical goal using synonyms, inputs and memory.'],
  ['list_packages', '()', 'Lists the model families, which runtimes are installed and the models each one provides.'],
  ['list_checkpoints', '(model_id=None)', 'Lists where model checkpoints come from. Downloads nothing.'],
  ['runtime_info', '()', 'Reports this Mac’s platform and what MLX sees, including whether Metal is available.'],
  ['memory_status', '()', 'Reports host memory and every active MedMLX model run on this Mac.'],
  ['setup_model', '(model_id, *, progress=None, refresh=False, download_progress=None)', 'Downloads one model’s weights ahead of time.'],
  ['setup_all', '(*, progress=None, refresh=False, download_progress=None)', 'Downloads weights for every installed model. One failure doesn’t stop the rest.'],
  ['setup_plan', '(model_id)', 'Shows what would download for one model, without downloading it.'],
  ['list_setup_plans', '()', 'Shows what would download for every installed model.'],
  ['summarize_output', '(path, *, model_id=None, root=None, labels=None, frame=0, image_path=None)', 'Reports NIfTI geometry, intensities and label volumes, or PNG mask pixel counts.'],
  ['preview_output', '(path, *, model_id=None, image_path=None, root=None, labels=None, frame=0, axis="axial", slice_index=None, montage=None, window=None, focus_label=None, grid_overlay=False)', 'Renders NIfTI slices or a PNG mask as PNG bytes with a label legend.'],
  ['list_dicom_series', '(directory, *, root=None)', 'Lists DICOM series in a folder with modality and acquisition metadata.'],
  ['convert_dicom', '(directory, output_path, *, series_uid=None, root=None)', 'Converts one DICOM image series to NIfTI with its geometry and rescaled values.'],
  ['discover_cohort', '(model_id, directory, *, root=None)', 'Groups nested DICOM studies and checks required scans and geometry without writing files.'],
  ['prepare_cohort', '(model_id, directory, output_dir, *, root=None)', 'Converts unambiguous studies into a new directory and writes the cohort case list.'],
  ['qc_cohort', '(cases, output_dir, *, job=None, role="mask", channel=None, rules=(), allow_empty=False, root=None)', 'Reviews 3D segmentation masks and saves `qc.csv`, `qc.json` and flagged PNG overlays.'],
  ['nifti_shape', '(path)', 'Reads a NIfTI-1 or NIfTI-2 image’s dimensions from its header alone.'],
];

export const pythonExamples = {
  install: medmlxProjectCommand,
  run: [
    'import medmlx',
    '',
    'result = medmlx.run(',
    '    "mlx-segment-ct",',
    '    image_path="ct.nii.gz",',
    '    output_dir="segment-ct",',
    '    root="/path/to/medmlx-work",',
    ')',
  ].join('\n'),
};

/** Every example, with the release document that contains it. */
export const developerExamples = [
  ...[cliExamples.install, cliExamples.run, cliExamples.serve, pythonExamples.install, pythonExamples.run]
    .map(command => ({ distribution: 'medmlx', path: 'README.md', command })),
  ...[cliExamples.setup, cliExamples.plan, cliExamples.refresh]
    .map(command => ({ distribution: 'medmlx', path: 'docs/setup.md', command })),
];

/** Names the release check finds in the tag's CLI and package exports. */
export const developerReference = {
  commands: cliCommands.map(([name]) => name),
  functions: pythonFunctions.map(([name]) => name),
};
