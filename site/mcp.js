import { releases } from './releases.js';

// The MCP guide page copies docs/mcp.md from the reviewed medmlx tag. make
// release-check finds every command and JSON example below in that document.
const tag = `v${releases.medmlx.version}`;

/** Link to a medmlx docs page at the reviewed tag. */
export function medmlxDoc(file) {
  return `https://github.com/${releases.medmlx.repository}/blob/${tag}/docs/${file}`;
}

export const mcpGuideSource = medmlxDoc('mcp.md');

export const mcpCommands = {
  install: [
    'git clone https://github.com/MedMLX/medmlx.git',
    'cd medmlx',
    'uv sync --locked --no-dev --extra segment --extra mcp',
  ].join('\n'),
  check: '.venv/bin/medmlx models\n.venv/bin/medmlx runtime',
  codex: [
    'mkdir -p "$HOME/medmlx-work"',
    'codex mcp add medmlx -- "$PWD/.venv/bin/medmlx" serve --root "$HOME/medmlx-work"',
  ].join('\n'),
};

const totalSegmentatorArguments = [
  '  "arguments": {',
  '    "weights_path": "models/total",',
  '    "image_path": "inputs/ct.nii.gz",',
  '    "output_dir": "results/ct-total"',
  '  }',
];

/** JSON arguments for each tool call in the TotalSegmentator example. */
export const mcpCalls = [
  ['describe_model', '{"model_id": "totalsegmentator"}'],
  ['check_run', ['{', '  "model_id": "totalsegmentator",', ...totalSegmentatorArguments, '}'].join('\n')],
  ['run_model', ['{', '  "model_id": "totalsegmentator",', ...totalSegmentatorArguments, '}'].join('\n')],
  ['get_job', '{"job_id": "RETURNED_JOB_ID", "wait_seconds": 30}'],
];

// Tool names and arguments match the released MCP server.
export const mcpTools = [
  ['runtime_info', 'None', 'Check the server folder, software versions and Metal support.'],
  ['list_packages', 'None', 'Check which packages are installed and which failed to load.'],
  ['list_models', 'Optional `task`, `family`, `query`, `output_label`, `cohort`, `modality`, `available_inputs`, `dicom_dir`, `fits_memory`, `cached`, `trainable`, `limit`, `offset`, `verbose`', 'Search model descriptions or filter by anatomy, available scans, memory and cached weights.'],
  ['recommend_models', '`goal`, optional `modality`, `available_inputs`, `dicom_dir`, `task`, `fits_memory`, `cached_only`, `limit`', 'Rank installed models by goal, available scans and resource requirements. Supply either `available_inputs` or `dicom_dir`.'],
  ['list_checkpoints', 'Optional `model_id`', 'Look up checkpoint sources and channel order.'],
  ['describe_model', '`model_id`', 'Check inputs, labels, examples and estimated memory for a model.'],
  ['model_readiness', 'Optional `model_ids`', 'Check installation and Metal support for one or more models.'],
  ['check_run', '`model_id`, `arguments`', 'Validate arguments, paths, weights and NIfTI headers before starting a run.'],
  ['setup_model', '`model_id`', 'Download the model weights and return a job ID.'],
  ['run_model', '`model_id`, `arguments`', 'Start a supervised worker and return its job record.'],
  ['run_cohort', '`model_id`, `cases`, optional `preparation`, `batch_size`, `checkpoint_dir`, `resume`, `retry_failed`, `csv_path`', 'Run a batch of cases with one model load. You can resume from a checkpoint.'],
  ['open_session', '`model_id`, optional `preparation`, `idle_timeout_seconds`', 'Load a model for repeated calls and return a session ID. The idle timeout defaults to 300 seconds.'],
  ['session_step', '`session_id`, optional `method`, `arguments`', 'Call a method on the loaded model. The default method is `run`.'],
  ['close_session', '`session_id`', 'Unload the model and free its GPU memory.'],
  ['get_job', '`job_id`, optional `wait_seconds`', 'Read progress, logs and results for a job.'],
  ['list_jobs', 'None', 'List jobs in the current server session.'],
  ['cancel_job', '`job_id`', 'Stop a running job and its child processes.'],
  ['memory_status', 'None', 'Check available memory and see which runs are using it.'],
  ['list_dicom_series', '`directory`', 'List series with modality, description, file count, acquisition metadata and review notes.'],
  ['convert_dicom', '`directory`, `output_path`, optional `series_uid`', 'Convert one DICOM image series to a new NIfTI file.'],
  ['discover_cohort', '`model_id`, `directory`', 'Check nested DICOM studies for missing scans, ambiguous series and grid mismatches.'],
  ['prepare_cohort', '`model_id`, `directory`, `output_dir`', 'Convert eligible DICOM studies and save the model inputs in a new folder.'],
  ['qc_cohort', '`cases`, `output_dir`, optional `job_id`, `role`, `channel`, `rules`, `allow_empty`', 'Review segmentation measurements and overlays for flagged cases.'],
  ['summarize_output', '`path`, optional `model_id`, `job_id`, `frame`, `image_path`', 'Report geometry, intensities or label volumes for NIfTI files and pixel counts for PNG masks.'],
  ['preview_output', '`path`, optional `image_path`, `model_id`, `job_id`, `frame`, `axis`, `slice_index`, `montage`, `window`, `focus_label`, `grid_overlay`', 'Return a PNG and the output summary. Select a slice, a montage or a label to inspect.'],
];

/** Every command and JSON example the page shows, with the release document that contains it. */
export const mcpExamples = [
  ...Object.values(mcpCommands).map(command => ({ distribution: 'medmlx', path: 'docs/mcp.md', command })),
  ...mcpCalls.map(([, command]) => ({ distribution: 'medmlx', path: 'docs/mcp.md', command, kind: 'json' })),
];
