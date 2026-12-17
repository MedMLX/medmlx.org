// Page markup, routes and page metadata. This module has no DOM access, so the
// exporter can prerender every route and app.js can render the same markup.
import { additionalRuntimes, runCommand, runExamples } from './models.js';
import { modelCards } from './model-cards.js';
import { registeredModels } from './model-index.js';
import {
  medmlxInstallCommand, medmlxProjectCommand, medmlxServeCommand, medmlxSetupCommand,
  macosVersion, platformRequirement, pythonVersion, releases, uvInstallCommand,
  claudeConnectCommand, codexConnectCommand, jsonConnectConfig, sampleCtCommand, sampleCtPath, sampleCtRunCommand,
} from './releases.js';
import { mcpCalls, mcpCommands, mcpGuideSource, mcpTools, medmlxDoc } from './mcp.js';
import { cliCommands, cliExamples, pythonExamples, pythonFunctions, readmeSource, setupSource } from './developer.js';

const communityRepository = 'https://github.com/MedMLX/.github';
const modelRequestUrl = `${communityRepository}/issues/new?template=model-request.yml`;
const modelRequestsUrl = `${communityRepository}/issues?q=is%3Aissue%20label%3Amodel-request`;

// Links on the About page.
const developerLinks = [
  ['GitHub', 'https://github.com/MedMLX'],
  ['PyPI', 'https://pypi.org/project/medmlx/'],
  ['Hugging Face', 'https://huggingface.co/MedMLX'],
  ['MCP guide', '/mcp/'],
];
const labUrl = 'https://ai-ir.org/';
export const articleUrl = 'https://www.medrxiv.org/content/10.64898/2026.10.28.26366762v1';
export const article = {
  title: 'MedMLX: On-Device Medical Imaging AI for Apple Silicon',
  authors: ['Joseph Sandoval', 'Alfredo Sandoval Jr.', 'Arsalan Saleem'],
  published: '2026-10-29',
  doi: '10.64898/2026.10.28.26366762',
};
export const citation = 'Sandoval J, Sandoval A Jr, Saleem A. MedMLX: On-Device Medical Imaging AI for Apple Silicon. medRxiv. 2026.';
export const bibtex = `@article{sandoval2026medmlx,
  title   = {MedMLX: On-Device Medical Imaging AI for Apple Silicon},
  author  = {Sandoval, Joseph and Sandoval, Jr., Alfredo and Saleem, Arsalan},
  journal = {medRxiv},
  year    = {2026},
  doi     = {${article.doi}},
  url     = {${articleUrl}}
}`;

// The maintainers and their lab, with the identifiers their own sites publish,
// so search engines and agents connect MedMLX to the same people.
const labData = {
  '@type': 'ResearchOrganization',
  '@id': 'https://ai-ir.org/#organization',
  name: 'AI in Interventional Radiology Research Group',
  alternateName: 'AI-IR',
  url: 'https://ai-ir.org/',
  parentOrganization: { '@type': 'CollegeOrUniversity', name: 'University of Texas Medical Branch', url: 'https://www.utmb.edu/' },
};
export const maintainers = [
  {
    '@type': 'Person', '@id': 'https://josephsandoval.org/#person', name: 'Joseph Sandoval', url: 'https://josephsandoval.org/',
    sameAs: [
      'https://orcid.org/0009-0008-9971-7103', 'https://scholar.google.com/citations?user=DB6AKw8AAAAJ',
      'https://www.linkedin.com/in/joseph-s-182387319/', 'https://github.com/sandovaljoseph',
      'https://huggingface.co/josand', 'https://x.com/sandoval_io',
    ],
    affiliation: { '@id': labData['@id'] },
  },
  {
    '@type': 'Person', '@id': 'https://alfredo-sandoval.com/#person', name: 'Alfredo Sandoval Jr.', alternateName: 'Alfredo Sandoval',
    url: 'https://alfredo-sandoval.com/',
    sameAs: [
      'https://orcid.org/0000-0002-7230-8325', 'https://scholar.google.com/citations?user=vKKZksgAAAAJ',
      'https://www.ncbi.nlm.nih.gov/myncbi/alfredo.sandoval.3/bibliography/public/', 'https://github.com/Alfredo-Sandoval',
      'https://x.com/AlfSandoval_',
    ],
    affiliation: { '@id': labData['@id'] },
  },
];
export const siteUrl = 'https://medmlx.org';
const siteTitle = 'MedMLX — On-device medical imaging AI for Apple Silicon';
export const siteDescription = 'On-device medical imaging AI for Apple Silicon. MedMLX reimplements published medical imaging models in MLX, and all inference runs on your Mac.';

// Interpolated values are escaped recursively, except nested html`` results.
// Only markup constructed by this module should be passed as a Markup value.
class Markup {
  /** Hold markup constructed by this module so nested templates stay escaped. */
  constructor(text) { this.text = text; }
  /** Supply the trusted markup when assigned to the DOM. */
  toString() { return this.text; }
}

/** Build a markup fragment, escaping interpolated values unless already trusted. */
function html(strings, ...values) {
  return new Markup(strings.reduce((out, string, i) => out + markup(values[i - 1]) + string));
}

/** Escape text recursively; nested Markup fragments are already trusted. */
function markup(value) {
  if (value instanceof Markup) return value.text;
  if (Array.isArray(value)) return value.map(markup).join('');
  if (value === undefined || value === null || value === false) return '';
  return String(value).replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);
}

// Components

// Decorative macOS window controls for command panels.
const windowDots = html`<span class="window-dots" aria-hidden="true"><i></i><i></i><i></i></span>`;

/** Render term/value rows as a semantic description list. */
function specList(rows) {
  return html`
    <dl class="specs">
      ${rows.map(([term, value]) => html`<div><dt>${term}</dt><dd>${value}</dd></div>`)}
    </dl>`;
}

/** Render the small inline Markdown subset used by model-card summaries. */
function cardText(text) {
  return text.split(/(\[[^\]]+\]\(https:\/\/[^\s)]+\)|`[^`]+`|\*\*[^*]+\*\*)/g).map(part => {
    const link = part.match(/^\[([^\]]+)\]\((https:\/\/[^\s)]+)\)$/);
    if (link) return html`<a href="${link[2]}">${link[1]}</a>`;
    if (part.startsWith('`') && part.endsWith('`')) return html`<code>${part.slice(1, -1)}</code>`;
    if (part.startsWith('**') && part.endsWith('**')) return html`<strong>${part.slice(2, -2)}</strong>`;
    return part;
  });
}

/** Show release-sourced facts, limits and measurement context for a runtime. */
function runtimeCard(item) {
  const card = modelCards[item.slug];
  return html`
    <div class="detail-grid model-card" id="model-card">
      <section class="detail-section">
        <h2>Model card</h2>
        ${specList([...card.rows.map(([label, fact]) => [label, cardText(fact.text)]), ['Runs on', platformRequirement]])}
      </section>
      <section class="detail-section">
        ${item.upstream ? html`<h2>Cite the original work</h2>
          <p>${item.upstream.citation} <a href="${item.upstream.paper}">Paper</a> · <a href="${item.upstream.repository}">Original repository</a></p>` : ''}
        <h2>License and terms</h2>
        <p>${cardText(card.terms.text)}</p>
        <p class="note"><a href="${item.source}">Developer documentation on GitHub</a></p>
      </section>
    </div>
    ${memorySection(card)}`;
}

const sizeUnits = { MB: 1e6, GB: 1e9, GiB: 2 ** 30 };

function parseSize(label) {
  const match = label.match(/^(about )?([\d.]+) (MB|GB|GiB)$/);
  if (!match) throw new Error(`Unrecognized size: ${label}`);
  return { label, approximate: Boolean(match[1]), value: match[2], unit: match[3], bytes: Number(match[2]) * sizeUnits[match[3]] };
}

/** Keep the README units and precision in the labels, scaling each measure independently. */
function comparisonBars(rows, metric) {
  const sizes = rows.map(row => row[metric] === '—' || row[metric] === 'None' ? null : parseSize(row[metric]).bytes);
  const max = Math.max(...sizes);
  return html`<ul class="metric-list" id="compare-${metric}" aria-label="${metric === 'peak' ? 'Peak memory' : 'Download'}">
    ${rows.map((row, i) => html`<li>
      <strong>${row.model}</strong>
      <span class="metric-value">${metric === 'download' && row.url
        ? html`<a href="${row.url}">${row.download} <span aria-hidden="true">↗</span></a>`
        : row[metric]}</span>
      ${sizes[i] !== null ? html`<svg aria-hidden="true" class="metric-bar"><rect width="${100 * sizes[i] / max}%" height="100%"/></svg>` : ''}
      ${row.input !== '—' ? html`<span class="metric-input">${row.input}</span>` : ''}
    </li>`)}
  </ul>`;
}

/** A shared set of weights is one download, even when several runs measured it. */
function memoryComparison(rows) {
  const shared = rows.every(row => row.url === rows[0].url && row.download === rows[0].download);
  return html`
    <div class="view-switch metric-switch" role="group" aria-label="Compare">
      <label><input class="sr-only" type="radio" name="metric" value="peak" aria-controls="compare-peak" checked>Peak memory</label>
      <label><input class="sr-only" type="radio" name="metric" value="download" aria-controls="compare-download">Download</label>
    </div>
    ${comparisonBars(rows, 'peak')}
    ${shared ? html`<p id="compare-download">Shared download for all rows · <a href="${rows[0].url}">${rows[0].download} ↗</a></p>`
      : comparisonBars(rows, 'download')}`;
}

function memorySection(card) {
  const fact = card.measurements.find(other => other.table);
  if (!fact) return '';
  const rows = fact.table.map(row => {
    const weight = row.weight === null ? null : card.weights[row.weight];
    return {
      ...row,
      url: weight?.revision ? `${weight.url}/tree/${weight.revision}` : weight?.url,
      // Some models download just one file from the weight repository.
      download: row.download ?? weight?.size ?? 'None',
    };
  });
  const [row] = rows;
  return html`
    <section class="detail-section" id="downloads">
      <h2>Downloads and memory</h2>
      ${rows.length > 1 ? memoryComparison(rows) : html`<div class="table-scroll">
        <table class="memory-table">
          <thead><tr><th scope="col">Model</th><th scope="col">Download</th><th scope="col">Peak memory</th><th scope="col">Measured on</th></tr></thead>
          <tbody><tr>
            <th scope="row">${row.model}</th>
            <td>${row.url ? html`<a href="${row.url}">${row.download}</a>` : row.download}</td>
            <td>${row.peak === '—' ? row.peak : html`<strong>${row.peak}</strong>`}</td>
            <td>${row.input.split('×').map((part, at) => at ? html`×<wbr>${part}` : part)}</td>
          </tr></tbody>
        </table>
      </div>`}
      ${card.measurements.filter(other => other !== fact).map(other => html`<p class="note">${cardText(other.text)}</p>`)}
    </section>`;
}

/** Join README sizes such as '0.8 GB' or 'about 16 GB' into one size or a smallest-to-largest range. */
function sizeRange(labels) {
  const sizes = [...new Set(labels)].map(parseSize).sort((a, b) => a.bytes - b.bytes);
  if (!sizes.length) return '';
  const [low, high] = [sizes[0], sizes.at(-1)];
  if (low === high) return low.label;
  return low.unit === high.unit && !low.approximate && !high.approximate
    ? `${low.value}–${high.value} ${high.unit}`
    : `${low.label} to ${high.label}`;
}

/**
 * Summarize a runtime's memory table for its catalog row: the download and measured peak,
 * as a range when the package holds several models. Unmeasured peaks ('—') are left out.
 */
function catalogFacts(card) {
  const rows = card.measurements.find(fact => fact.table)?.table ?? [];
  const downloads = rows.length
    ? rows.filter(row => row.weight !== null).map(row => row.download ?? card.weights[row.weight].size)
    : card.weights.map(weight => weight.size);
  const facts = [
    ['Download', sizeRange(downloads) || 'None'],
    ['Peak memory', sizeRange(rows.map(row => row.peak).filter(peak => peak !== '—'))],
  ].filter(([, value]) => value);
  return html`<dl class="catalog-facts">${facts.map(([term, value]) => html`<div><dt>${term}</dt><dd>${value}</dd></div>`)}</dl>`;
}

/** Render a button linked to the id of the command it copies. */
function copyButton(target, label) {
  return html`<button class="copy-button" type="button" data-copy="${target}" aria-label="Copy ${label}">Copy</button>`;
}

/** Render a labeled, copyable shell command without executing it. */
function terminal(id, label, command, copyLabel = `${label.toLowerCase()} command`) {
  return html`
    <div class="terminal">
      <div class="terminal-bar">
        ${windowDots}
        <span class="terminal-label">${label}</span>
        ${copyButton(id, copyLabel)}
      </div>
      <pre><code id="${id}">${command}</code></pre>
    </div>`;
}

/** Render a one-line command with an inline copy button. */
function commandLine(id, command, copyLabel, kind = '') {
  return html`
    <div class="command-line${kind ? ` ${kind}` : ''}">
      <code id="${id}">${command}</code>
      ${copyButton(id, copyLabel)}
    </div>`;
}

/** Render the one-command MedMLX install with its requirements. */
function installAll(id) {
  return html`
    <div class="install-all">
      ${commandLine(id, medmlxInstallCommand, 'MedMLX install command')}
      <p class="meta">Installs the <code>medmlx</code> command, its MCP server and every model family. <a href="/models/med-vlm-mlx/" data-route>MedGemma</a> installs on its own.
        Needs ${platformRequirement} and <a href="/get-started/" data-route>uv</a>.</p>
    </div>`;
}

// The setup guide features a short list across several tasks.
const featuredNames = ['TotalSegmentator', 'Radiomics', 'SIAM', 'MLX-Reason-CT'];
export const catalog = additionalRuntimes.map(item => {
  const { repository, version } = releases[item.distribution];
  return {
    slug: item.distribution, ...item, version, href: `/models/${item.slug || item.distribution}/`, internal: true,
    source: `https://github.com/${repository}/tree/v${version}`,
    // GitHub resolves this to the newest release, so the link never goes stale.
    latest: `https://github.com/${repository}/releases/latest`,
  };
}).sort((a, b) => {
  const rank = item => featuredNames.includes(item.name) ? featuredNames.indexOf(item.name) : featuredNames.length;
  return rank(a) - rank(b);
});

// New task names still appear in the catalog even before they are ordered here.
const taskOrder = ['Segmentation', 'Detection', 'Registration', 'Generation', 'Vision-language', 'Quantitative imaging', 'Feature extraction'];
export const tasks = [...new Set(catalog.map(item => item.task))].sort((a, b) => {
  const rank = task => taskOrder.indexOf(task) < 0 ? taskOrder.length : taskOrder.indexOf(task);
  return rank(a) - rank(b) || a.localeCompare(b);
});

// Model pages lead with saved outputs or panels from their documentation.
// Sources are on the credits page.
export const modelMedia = {
  'nnunet-mlx': {
    gallery: 'CT, MRI and PET/CT',
    previewTask: 'Liver and pancreas segmentation on CT',
    image: 'featured-liver', caption: 'Liver and tumor labels on CT',
  },
  'totalsegmentator-mlx': {
    gallery: '117 structures on CT',
    previewTask: 'Whole-body CT and MRI segmentation',
    portrait: true, spin: 'totalseg-spin', dataset: 'autoPET-III-Lite', slices: 'totalseg-slices',
  },
  'musclemap-mlx': {
    gallery: '113 muscles and bones',
    previewTask: 'Muscle and bone segmentation',
    portrait: true, spin: 'musclemap-spin', dataset: 'autoPET-III-Lite', hip: 'musclemap-hip', resumeAfterScrub: true,
  },
  'mlx-segment-ct': {
    gallery: 'Auto or prompted CT',
    previewTask: 'CT segmentation with VISTA-3D',
    portrait: true, spin: 'vista-spin', dataset: 'AMOS22 CT',
  },
  'medsam2-mlx': {
    gallery: 'Lesions and organs',
    previewTask: 'Prompted lesion segmentation',
    slices: 'medsam2-slices', rate: 0.25, caption: 'Lung nodule mask on LUNA16 CT',
  },
  'nninteractive-mlx': {
    gallery: 'Clicks and boxes in 3D',
    previewTask: 'Prompted 3D segmentation',
    spin: 'nninteractive-spin', dataset: 'HCC-TACE-Seg CT', slices: 'nninteractive-slices',
  },
  'biomedparse-mlx': {
    gallery: '3D masks from text',
    previewTask: '3D segmentation from text prompts',
    image: 'featured-prompt', caption: 'Organs selected by text prompts on CT',
  },
  'sam3-mlx': {
    gallery: 'Text, boxes or points',
    previewTask: 'Segmentation from text, boxes or points',
    comparison: {
      original: 'Abdominal CT',
      output: 'Prompt: “liver”',
      originalAlt: 'Axial abdominal CT slice from AMOS22',
      outputAlt: 'The same CT slice with the SAM 3 predicted liver mask',
    },
  },
  'segresnet-mlx': {
    spin: 'segresnet-spin', dataset: 'CPTAC-CCRCC kidney CT', preview: 'segresnet',
    gallery: 'Kidney vessels & tissue',
    previewTask: 'Kidney tumors and vessels on multiphase CT',
  },
  'unest-mlx': {
    gallery: 'Kidney substructures',
    previewTask: 'Renal structures on contrast CT',
    image: 'featured-kidney', caption: 'Kidney tissue on contrast-enhanced CT',
  },
  'swin-unetr-mlx': {
    gallery: 'Abdominal organs on CT',
    previewTask: 'Organ segmentation on abdominal CT',
    loop: 'abdomen-scroll', caption: 'Abdominal organs on HCC-TACE-Seg CT',
  },
  'synthseg-mlx': {
    gallery: 'Brain regions on MRI',
    previewTask: 'Brain segmentation on MRI and CT',
    image: 'synthseg-cortex', caption: 'Cortical regions on T1 MRI',
    slice: 'featured-brain', sliceCaption: 'Brain regions on synthetic T1 MRI',
  },
  'flexray-mlx': {
    gallery: 'Chest X-rays',
    previewTask: 'Chest X-ray segmentation',
    image: 'featured-xray', caption: 'Rib labels on a chest radiograph',
  },
  'lung-nodule-mlx': {
    gallery: 'Lung nodules on CT',
    previewTask: 'Lung nodule detection on CT',
    loop: 'nodule-scroll', caption: 'Predicted nodule location on LUNA16 CT',
  },
  'flexible-unet-mlx': {
    gallery: 'Endoscopy instruments',
    previewTask: 'Instrument segmentation in endoscopy',
    comparison: {
      original: 'Endoscopy frame',
      output: 'Instrument mask',
      originalAlt: 'Endoscopy frame with a surgical instrument',
      outputAlt: 'The same frame with the predicted instrument mask in yellow',
    },
  },
  'lesiondiffusion-mlx': {
    previewTask: 'Synthetic lesions on CT',
    comparison: {
      sideBySide: true,
      original: 'Original CT',
      output: 'Synthetic lesion',
      originalAlt: 'Original axial CT slice',
      outputAlt: 'The same CT slice with a synthetic lesion in the left kidney',
    },
  },
  'fdg-pet-ct-mlx': {
    previewTask: 'Synthetic FDG PET from CT',
    image: 'featured-pet', caption: 'Synthetic FDG PET over abdominal CT',
  },
  'mlx-generate-ctmr': {
    previewTask: 'Synthetic 3D CT and MRI',
    loop: 'generation-grid', caption: 'Synthetic CT and brain MRI',
  },
  'mlx-reason-ct': {
    gallery: 'CT reports and answers',
    previewTask: 'CT reports and question answering',
    loop: 'vision-attention', caption: 'Generated findings for a LUNA16 chest CT',
  },
  'med-vlm-mlx': {
    gallery: 'Medical image Q&A',
    previewTask: 'Questions about medical images',
    image: 'medgemma-chest', alt: 'Posteroanterior chest radiograph',
    answer: 'Overall, this is a normal chest radiograph.', model: 'MedGemma 1.5 4B',
  },
  'biomedclip-mlx': {
    gallery: 'Images matched to text',
    previewTask: 'Zero-shot image classification',
    image: 'featured-biomedclip', caption: 'BiomedCLIP probabilities for six images and six descriptions',
  },
  'unigradicon-mlx': {
    gallery: 'CT and MRI registration',
    previewTask: 'Deformable 3D registration',
    comparison: {
      original: 'Fixed CT',
      output: 'Registered CT',
      originalAlt: 'Coronal abdominal CT of one patient with the liver outlined',
      outputAlt: 'A second patient’s CT registered to the first, with the same liver outline',
    },
  },
  'merlin-mlx': {
    previewTask: '3D features from CT scans', portrait: true,
    autoplayLoop: 'merlin-features', caption: 'Two spatial feature channels from a TotalSegmentator CT',
  },
  'radimagenet-mlx': {
    previewTask: 'Features from radiology images',
    loop: 'feature-scroll', caption: 'The marker tracks the CT slice across 96 features',
  },
  mlxradiomics: {
    gallery: 'Texture and shape',
    previewName: 'MLX Radiomics', previewTask: 'Intensity and texture maps',
    image: 'catalog-mlxradiomics', caption: 'Entropy maps on AMOS22 CT',
    alt: 'First-order entropy and run entropy maps above the abdominal CT slice they came from.',
  },
  siam: {
    gallery: 'Head MRI or CT',
    previewTask: 'Head segmentation on MRI and CT',
    portrait: true, squareSpin: true, spin: 'siam-spin', streamSpin: true, dataset: 'OpenNeuro ds000001', slices: 'siam-slices',
  },
};

/** Render a model page's output panel, or nothing for a model without one. */
function pageMedia({ slug, name }) {
  const media = modelMedia[slug];
  if (!media) return '';
  if (media.slice) {
    return html`<figure class="page-media">
      <div class="cortex" data-still-view="surface">
        <img class="page-media-visual" src="/assets/hero/${media.image}.webp" width="1499" height="1357" alt="${media.caption}" draggable="false">
        <canvas class="scrub" data-src="/assets/hero/${media.image}.mesh" hidden tabindex="0" role="img"
          aria-label="${media.caption}. Drag or use the arrow keys to rotate. Flick to spin, tap to stop. Home resets the view."></canvas>
      </div>
      <div data-still-view="slice" hidden>
        <img class="page-media-visual" src="/assets/hero/${media.slice}.webp" width="960" height="720" alt="${media.sliceCaption}" loading="lazy">
      </div>
      <figcaption>
        <span class="view-switch" role="group" aria-label="View">
          <button type="button" data-view="surface" aria-pressed="true">3D</button>
          <button type="button" data-view="slice" aria-pressed="false">MRI slice</button>
        </span>
        <span class="cortex-guidance">Drag to rotate · Flick to spin</span>
      </figcaption>
    </figure>`;
  }
  if (media.answer) {
    return html`<figure class="page-media model-answer">
      <img src="/assets/hero/${media.image}.webp" alt="${media.alt}" width="844" height="966" decoding="async">
      <figcaption>
        <q>${media.answer}</q>
        <span>${media.model} · <a href="/assets/hero/credits.html">Image credits</a></span>
      </figcaption>
    </figure>`;
  }
  if (media.comparison) {
    const { original, output, originalAlt, outputAlt } = media.comparison;
    if (media.comparison.sideBySide) {
      return html`<figure class="page-media">
        <div class="page-media-visual comparison-pair">
          <div>${original}<img src="/assets/hero/${slug}-original.webp" alt="${originalAlt}" width="960" height="720"></div>
          <div>${output}<img src="/assets/hero/${slug}-output.webp" alt="${outputAlt}" width="960" height="720"></div>
        </div>
      </figure>`;
    }
    return html`<figure class="page-media page-comparison">
      <div class="comparison-labels" aria-hidden="true"><span>${original}</span><span>${output}</span></div>
      <div class="comparison-stage">
        <img src="/assets/hero/${slug}-output.webp" alt="${outputAlt}" width="960" height="720">
        <img class="comparison-original" src="/assets/hero/${slug}-original.webp" alt="${originalAlt}" width="960" height="720">
        <span class="comparison-divider" aria-hidden="true"></span>
        <input type="range" class="comparison-slider" data-comparison-slider min="0" max="100" value="50"
          aria-label="Compare ${original} and ${output}">
      </div>
      <figcaption>Drag to compare</figcaption>
    </figure>`;
  }
  // Interactive views: a turntable that dragging turns, and a slice stack that dragging
  // scrolls. Each is a video whose frames are angles or slices.
  const scrub = (mode, asset, hidden) => html`
      <div class="page-media-visual scrub${media.squareSpin && mode === 'turn' ? ' square-spin' : ''}" data-scrub="${mode}" data-fps="${mode === 'turn' ? media.spinFps ?? 60 : 20}"
        data-rate="${mode === 'slices' && media.rate ? media.rate : 1}" tabindex="0" role="img"
        ${mode === 'turn' && media.resumeAfterScrub ? html`data-resume-after-scrub` : ''}
        ${hidden ? html`hidden` : ''}
        aria-label="${name} ${mode === 'turn' ? 'surfaces from a real segmentation. Drag, or use the arrow keys, to rotate.'
          : 'output over its scan, slice by slice. Drag up or down, or use the arrow keys, to move through the slices.'}">
        <video muted loop playsinline preload="metadata" width="960" height="720" disablepictureinpicture
          ${mode === 'turn' && media.streamSpin ? html`data-stream` : ''}
          poster="/assets/hero/${asset}-poster.webp" data-src="/assets/hero/${asset}.mp4"></video>
      </div>`;
  if (media.spin || media.slices) {
    const secondView = media.hip ? 'hip' : media.slices ? 'slices' : '';
    return html`<figure class="page-media${media.portrait ? ' portrait' : ''}">
      <div class="viewer-heading">
        <strong id="viewer-title">${name}</strong>
        <button type="button" class="circle-button viewer-close" aria-label="Close expanded view">
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M6 18 18 6"/></svg>
        </button>
      </div>
      ${media.spin ? scrub('turn', media.spin, false) : ''}
      ${media.slices ? scrub('slices', media.slices, Boolean(media.spin)) : ''}
      ${media.hip ? html`<div data-still-view="hip" hidden>
        <img class="page-media-visual" src="/assets/hero/${media.hip}.webp" loading="lazy" width="960" height="720" alt="Axial hip CT with MuscleMap labels over both femurs and pelvic muscles">
        <ul class="hip-key" aria-label="Hip CT labels">
          <li class="hip-femur">Femur</li>
          <li class="hip-gluteus">Gluteus maximus</li>
          <li class="hip-obturator">Obturator internus</li>
        </ul>
      </div>` : ''}
      <figcaption>
        ${media.spin && secondView ? html`<span class="view-switch" role="group" aria-label="View">
          <button type="button" data-view="turn" aria-pressed="true">3D</button>
          <button type="button" data-view="${secondView}" aria-pressed="false">${media.hip ? 'Hip CT' : 'Slices'}</button>
        </span>` : ''}
        ${media.spin ? html`<span class="turn-guidance">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12h20M6 8l-4 4 4 4m12-8 4 4-4 4"/></svg>
          Drag to rotate</span>` : ''}
        ${media.slices ? html`<span class="slice-guidance">Drag up or down</span>` : ''}
        ${media.hip ? html`<span class="hip-guidance">Hip CT</span>` : ''}
        <button type="button" class="circle-button viewer-expand" aria-label="Expand view" aria-haspopup="dialog">
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10V4h6m4 0h6v6M4 14v6h6m4 0h6v-6"/></svg>
        </button>
      </figcaption>
    </figure>`;
  }
  if (media.autoplayLoop) {
    return html`<figure class="page-media" data-autoplay-loop>
      <video class="page-media-visual" muted loop playsinline preload="none" width="800" height="520"
        aria-label="${media.caption}" poster="/assets/hero/${media.autoplayLoop}-poster.webp"
        data-src="/assets/hero/${media.autoplayLoop}.mp4"></video>
    </figure>`;
  }
  return html`<figure class="page-media">
    ${media.loop ? html`
      <div class="page-media-visual scrub" data-scrub="loop" data-fps="20" tabindex="0" role="img"
        aria-label="${name} output. Drag or use the arrow keys to move through the animation.">
        <video muted loop playsinline preload="metadata" width="800" height="520"
          poster="/assets/hero/${media.loop}-poster.webp" data-src="/assets/hero/${media.loop}.mp4"></video>
      </div>` : html`
      <img class="page-media-visual" src="/assets/hero/${media.image}.webp" alt="${media.alt ?? media.caption}" width="960" height="720" decoding="async">`}
    ${media.loop ? html`<figcaption>Drag to scrub</figcaption>` : ''}
  </figure>`;
}

// Each preview has a still. The radiomics planes stay registered to their CT.
const homeTasks = [
  ['Segmentation', { loop: 'paired-spin' }, 'Outline organs, bones and tumors.'],
  ['Vision-language', { loop: 'vision-report' }, 'Ask about a scan or generate a report.'],
  ['Feature extraction', { loop: 'merlin-features' }, 'Map patterns in 3D CT scans with Merlin.'],
  ['Detection', { loop: 'nodule-scroll' }, 'Find lung nodules on chest CT.'],
  ['Generation', { loop: 'generation-grid' }, 'Create synthetic CT, MRI and PET scans.'],
  ['Quantitative imaging', modelMedia.mlxradiomics, 'Measure intensity, texture and shape.'],
  // Registration spans the third row on desktop; phones crop its strip to the coronal plane.
  ['Registration', { loop: 'registration-morph', wide: true }, 'Align two CT or MRI scans voxel by voxel.'],
];

/** Render links to catalog groups, each with a plain summary of the task. */
function taskCards() {
  return html`<ul class="task-grid">
    ${homeTasks.map(([task, { loop, image, wide }, summary]) => html`
      <li class="task-item${wide ? ' task-wide' : ''}"><a class="task-card" href="/models/?task=${encodeURIComponent(task)}" data-route>
        <span class="task-media" aria-hidden="true">
          <img class="task-image" src="/assets/hero/${image || `${loop}-poster`}.webp" alt="" loading="lazy" decoding="async">
          ${loop ? html`<video muted loop playsinline preload="none" disablepictureinpicture data-src="/assets/hero/${loop}.mp4"></video>` : ''}
        </span>
        <h3>${task}</h3>
        <p>${summary}</p>
      </a></li>`)}
  </ul>`;
}

/** Render several commands in one panel, chosen with tabs; each tab carries its text. */
function tabbedTerminal(id, label, steps) {
  return html`
    <div class="terminal">
      <div class="terminal-bar">
        ${windowDots}
        <div class="terminal-tabs" role="tablist" aria-label="${label}">
          ${steps.map(([key, name, command], i) => html`
            <button type="button" role="tab" id="${id}-tab-${key}" data-step="${key}" data-command="${command}" aria-controls="${id}-panel"
              aria-selected="${String(i === 0)}" tabindex="${i === 0 ? 0 : -1}">${name}</button>`)}
        </div>
        ${copyButton(`${id}-command`, label.toLowerCase())}
      </div>
      <pre id="${id}-panel" role="tabpanel" aria-labelledby="${id}-tab-${steps[0][0]}"><code id="${id}-command">${steps[0][2]}</code></pre>
    </div>`;
}

// Keep the opening gallery rows in the same order as the homepage stills.
const heroViews = [
  ['synthseg-mlx', 'cortex', 1499, 1357, '3D view of cortical regions from T1 MRI'],
  ['totalsegmentator-mlx', 'torso', 1920, 1440, 'Rib cage, heart and abdominal organs in 3D from CT'],
  ['siam', 'head', 1920, 1440, '3D cutaway of brain structures on T1 MRI'],
  ['musclemap-mlx', 'torso', 1920, 1440, 'Back and hip muscles in 3D from CT'],
  ['segresnet-mlx', 'kidney', 1440, 1080, 'Left kidney and vessels in 3D from three-phase CT'],
];
const galleryOrder = [...heroViews.map(([slug]) => slug), 'unest-mlx'];
const galleryRank = item => {
  const index = galleryOrder.indexOf(item.slug);
  return index < 0 ? galleryOrder.length : index;
};

// Pages

/** Render the landing page and its task links. */
function homePage() {
  const views = heroViews.map(([slug, view, width, height, description]) => {
    const model = catalog.find(item => item.slug === slug);
    const { image, spin } = modelMedia[slug];
    const still = image ?? `${spin}-poster`;
    return html`<a class="hero-${view}" href="${model.href}" data-route>
      <img src="/assets/hero/${still}.webp" width="${width}" height="${height}" fetchpriority="high"
        alt="${model.name} — ${description}">
    </a>`;
  });
  return html`
    <section class="hero" aria-labelledby="hero-title">
      <div class="container hero-layout">
        <div class="hero-inner">
          <div class="hero-copy">
            <h1 id="hero-title">Medical imaging.<br><span>Native on Mac.</span></h1>
          </div>
          <div class="actions">
            <a class="button" href="/models/" data-route>Browse models</a>
            <a class="hero-article" href="${articleUrl}">Read the article <span aria-hidden="true">↗</span></a>
          </div>
          <div class="install-all">${commandLine('hero-install', medmlxInstallCommand, 'MedMLX install command')}</div>
        </div>
        <div class="hero-media">
          <template id="hero-views">${views}</template>
          <noscript>${views[0]}</noscript>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="explore-heading">
          <h2 class="section-title">Models by task</h2>
          <p class="link-row"><a href="/community/#request-model" data-route>Request a model</a></p>
        </div>
        ${taskCards()}
      </div>
    </section>
`;
}

/** Keep links visible on desktop and inside the install disclosure on phones. */
function catalogMeta(item) {
  return html`<div class="catalog-meta">
    <code class="catalog-version">${item.distribution} ${item.version}</code>
    <span class="catalog-links">
      <a href="${item.package}" aria-label="${item.name} on PyPI">PyPI\u00a0<span aria-hidden="true">↗</span></a>
      <a href="${item.source}" aria-label="${item.name} source on GitHub">GitHub\u00a0<span aria-hidden="true">↗</span></a>
    </span>
  </div>`;
}

// Terms visitors use that are absent from the short catalog descriptions.
const searchAliases = {
  'mlx-segment-ct': 'vista3d MRI abdominal organs',
  'synthseg-mlx': 'MRI T1',
  'medsam2-mlx': 'MedSAM 2 CT lung nodule',
  'nninteractive-mlx': 'interactive prompt click box point MRI PET microscopy liver tumor',
  'biomedclip-mlx': 'CLIP zero-shot classification embeddings retrieval chest xray x-ray radiograph',
  'unigradicon-mlx': 'deformable alignment MRI displacement field',
  'biomedparse-mlx': 'CT abdominal organs',
  'swin-unetr-mlx': 'swinunetr',
  'unest-mlx': 'renal',
  'lung-nodule-mlx': 'pulmonary',
  'lesiondiffusion-mlx': 'kidney',
  'flexray-mlx': 'chest xray x-ray ribs',
  'med-vlm-mlx': 'chest xray x-ray radiograph VQA',
};

// Reuse the preview text where it already fits on a gallery card.
function galleryCaption(slug) {
  const media = modelMedia[slug];
  return media.gallery ?? media.previewTask;
}

/**
 * The registered models a catalog card covers, as [id, label, summary, search words] rows.
 * A page inside a shared package (SIAM in nnunet-mlx) takes its own ID and `<slug>-` IDs;
 * the package's card keeps the rest.
 */
export function cardModels(item) {
  const owns = slug => ([id]) => id === slug || id.startsWith(`${slug}-`);
  const rows = registeredModels[item.distribution];
  if (item.slug !== item.distribution) return rows.filter(owns(item.slug));
  const pages = catalog.filter(other => other.distribution === item.distribution && other.slug !== item.slug);
  return rows.filter(row => !pages.some(page => owns(page.slug)(row)));
}

/** The model a card is named for: its only model, or the one with the card's own ID. */
function mainModel(item) {
  const models = cardModels(item);
  return models.length === 1 ? models[0]
    : models.find(([id]) => id === item.slug || id === item.distribution.replace(/-mlx$/, ''));
}

/** The card's own text includes its main model's words; its other models are searched apart. */
function searchIndex(item) {
  return [item.name, item.task, item.distribution, item.description, galleryCaption(item.slug),
    searchAliases[item.slug], mainModel(item)?.[3]]
    .join(' ').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/**
 * The card's other models, by name without the family prefix ("VEELA" for "nnU-Net VEELA").
 * A search that misses the card's own text but finds some of them names them in one line.
 */
function catalogModels(item) {
  const main = mainModel(item);
  const models = cardModels(item).filter(model => model !== main);
  if (!models.length) return '';
  const name = label => {
    const short = label.startsWith(`${item.name} `) ? label.slice(item.name.length + 1) : label;
    return short[0].toUpperCase() + short.slice(1);
  };
  return html`<p class="catalog-matches" hidden></p>
    <ul class="catalog-models" hidden>
      ${models.map(([, label, , words]) => html`<li data-model="${words}">${name(label)}</li>`)}
    </ul>`;
}

/** Search in any word order. Short modality codes must match whole words. */
export function matchesModel(index, query) {
  const words = index.split(' ');
  const terms = query.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  // Preserve the order of compound runtime IDs such as mlx-segment-ct.
  if (/^[a-z0-9]+([-_][a-z0-9]+){2,}$/i.test(query)) return index.includes(terms.join(' '));
  return terms.every(term =>
    ['ct', 'mr', 'mri', 'pet'].includes(term) ? words.includes(term === 'mr' ? 'mri' : term)
      : words.some(word => word.startsWith(term)));
}

/** For object-fit: cover, the visible height determines the required 4:3 source width. */
export function portraitSizes(list) {
  return list ? 'calc((100vw - 40px) * 0.34 * 1.12 * 4 / 3)' : 'calc((100vw - 52px) / 2)';
}

function catalogThumbnail(slug, portrait, list) {
  const base = `/assets/hero/catalog-${slug}`;
  return html`<picture>
    ${portrait ? html`<source media="(max-width: 580px)"
      sizes="${portraitSizes(list)}"
      srcset="${base}-compact.webp 432w, ${base}-portrait.webp 672w">` : ''}
    <source media="(max-width: 580px), (max-resolution: 2.25dppx)" srcset="${base}-compact.webp">
    <img src="${base}.webp" alt="" width="432" height="324" loading="lazy" decoding="async">
  </picture>`;
}

/** Render the catalog with its search text and recognized task from the URL. */
function modelsPage(search = '') {
  const parameters = new URLSearchParams(search);
  const list = parameters.get('view') === 'list';
  const requestedTask = parameters.get('task');
  const selectedTask = tasks.includes(requestedTask) ? requestedTask : '';
  // Start in the first heading so the phone gallery stays put while filters initialize.
  const picker = html`<select id="catalog-task" form="catalog-controls" aria-label="Filter by task">
    <option value="">All tasks</option>
    ${tasks.map(task => html`<option value="${task}" ${task === selectedTask ? html`selected` : ''}>${task}</option>`)}
  </select>`;
  const choice = (value, label) => html`<label class="task-chip"><input type="radio" name="task" value="${value}"
    ${value === selectedTask ? html`checked` : ''}><span>${label}</span></label>`;
  return html`
    <section class="container page-body model-catalog">
      <form class="catalog-controls" id="catalog-controls" role="search">
        <h1>Models</h1>
        <div class="field catalog-search">
          <label for="model-search" class="sr-only">Search models</label>
          <input id="model-search" type="search" value="${parameters.get('q') || ''}" placeholder="Search by model, scan or anatomy" autocomplete="off">
        </div>
        <fieldset class="view-options catalog-view">
          <legend class="sr-only">Catalog view</legend>
          <label><input type="radio" name="view" value="gallery" ${!list ? html`checked` : ''}><span>Gallery</span></label>
          <span aria-hidden="true">/</span>
          <label title="List with memory, downloads and installation">
            <input type="radio" name="view" value="list" ${list ? html`checked` : ''}><span>List</span>
          </label>
        </fieldset>
        <fieldset class="task-chips">
          <legend class="sr-only">Task</legend>
          ${choice('', 'All')}
          ${tasks.map(task => choice(task, task))}
        </fieldset>
        <p id="catalog-status" class="sr-only" role="status" aria-live="polite"></p>
      </form>
      <p id="catalog-empty" class="catalog-empty" hidden>No models match. Try another search or choose All.</p>
      <div class="catalog-groups">
        ${tasks.map((task, index) => html`<section class="catalog-group" data-task="${task}">
          <h2><span class="catalog-task-name">${task}${index === 0 && picker}</span><span class="catalog-count"></span></h2>
          <ul class="catalog-list">
            ${catalog.filter(item => item.task === task).sort((a, b) => galleryRank(a) - galleryRank(b)).map(item => html`
              <li class="catalog-item" data-package="${item.distribution}" data-search="${searchIndex(item)}">
                ${modelMedia[item.slug] ? html`<a class="catalog-thumb${modelMedia[item.slug].portrait ? ' portrait' : ''}" href="${item.href}" ${item.internal ? html`data-route` : ''} tabindex="-1" aria-hidden="true">
                  ${catalogThumbnail(item.slug, modelMedia[item.slug].portrait, list)}
                </a>` : ''}
                <div class="catalog-body">
                  <h3>${item.internal
                    ? html`<a href="${item.href}" data-route>${item.name}</a>`
                    : html`<a href="${item.href}">${item.name}</a>`}</h3>
                  <p class="gallery-caption">${galleryCaption(item.slug)}</p>
                  <p class="list-description">${item.slug === 'siam' ? 'Segment brain tissue, vessels, skull and scalp in head MRI or CT.' : item.description}</p>
                  ${catalogFacts(modelCards[item.slug])}
                  ${catalogModels(item)}
                </div>
                ${catalogMeta(item)}
                <details class="install-details">
                  <summary><span>Install on its own</span><span>Install and links</span></summary>
                  ${catalogMeta(item)}
                  ${terminal(`install-${item.slug}`, 'New environment', item.install, `${item.name} install command`)}
                </details>
              </li>`)}
          </ul>
        </section>`)}
      </div>
      <p class="link-row catalog-links-below"><a href="#install-every-model">Install all models</a> <a href="#request-model">Missing a model? Request a port</a></p>
      <section id="install-every-model" class="catalog-install" aria-labelledby="install-every-model-title" tabindex="-1">
        <h2 id="install-every-model-title">Install all models</h2>
        ${installAll('models-install')}
      </section>
      <section id="request-model" class="model-request" aria-labelledby="request-model-title" tabindex="-1">
        <div>
          <h2 id="request-model-title">Request a model</h2>
          <p>Have a medical imaging model you’d like to run on your Mac? Suggest it for a MedMLX port.</p>
          <p>Share the model’s repository or paper and what you’d use it for. Links to weights and license details help us assess a port.</p>
        </div>
        <div>
          <div class="actions">
            <a class="button" href="${modelRequestUrl}">Request on GitHub <span aria-hidden="true">&nbsp;↗</span></a>
            <a href="${modelRequestsUrl}">Browse requests <span aria-hidden="true">↗</span></a>
          </div>
          <p class="note">Requests are public and need a GitHub account. If a model is already requested, add your use case to its thread.</p>
        </div>
      </section>
      <p class="link-row community-link"><a href="/community/" data-route>Questions, bug reports and community discussions</a></p>
    </section>`;
}

const siam = catalog.find(item => item.slug === 'siam');

/** Direct visitors to the shared community and the package that owns a bug. */
function communityPage() {
  return html`
    <section class="container page-head guide-head">
      <h1>Community</h1>
      <p class="lead">Ask a question, request a model or share your work.</p>
    </section>
    <div class="container page-body community-body">
      <section id="request-model" class="community-request" aria-labelledby="community-request-title" tabindex="-1">
        <div>
          <h2 id="community-request-title">Request a model</h2>
          <p>Share the paper or repository and tell us how you’d use the model.</p>
          <div class="actions">
            <a class="button" href="${modelRequestUrl}">Request a model <span aria-hidden="true">&nbsp;↗</span></a>
            <a href="${modelRequestsUrl}">Browse requests <span aria-hidden="true">↗</span></a>
          </div>
          <p class="note">Already requested? Add your use case to the thread.</p>
        </div>
        <a class="community-example" href="${siam.href}" data-route>
          <img src="/assets/hero/siam-slices-poster.webp" width="432" height="432" alt="SIAM on a brain MRI slice">
          <img src="/assets/hero/siam-spin-poster.webp" width="432" height="432" alt="3D view of the segmentation">
          <span><small>Requested by the community</small>SIAM <span aria-hidden="true">›</span></span>
        </a>
      </section>
      <section class="community-row" aria-labelledby="community-help-title">
        <h2 id="community-help-title">Ask a question</h2>
        <div>
          <p>Need help with installation, choosing a model or running it on your Mac? Ask in Q&A so others can find the answer too.</p>
          <p class="link-row"><a href="${communityRepository}/discussions/categories/q-a">Ask in Q&A</a></p>
        </div>
      </section>
      <section class="community-row" aria-labelledby="community-bugs-title">
        <h2 id="community-bugs-title">Report a bug</h2>
        <div>
          <p>Tell us what happened, what you expected and how to reproduce it. Include the package version, your Mac and the error message.</p>
          <p class="link-row"><a href="https://github.com/MedMLX/medmlx/issues/new/choose">Report a MedMLX API, CLI or MCP bug</a></p>
          <details class="community-packages">
            <summary>Model runtimes and website</summary>
            <ul>
              ${catalog.map(item => html`<li><a href="https://github.com/${releases[item.distribution].repository}/issues/new/choose">${item.name}</a></li>`)}
              <li><a href="https://github.com/MedMLX/medmlx.org/issues/new/choose">MedMLX website</a></li>
            </ul>
          </details>
        </div>
      </section>
      <section class="community-row" aria-labelledby="community-share-title">
        <h2 id="community-share-title">Share your work</h2>
        <div>
          <p>Using MedMLX in a research project, tool or workflow? Share a link and tell us what you’re doing with it.</p>
          <p class="link-row"><a href="${communityRepository}/discussions/categories/show-and-tell">Post in Show and tell</a></p>
        </div>
      </section>
      <p class="community-note"><a href="${communityRepository}/discussions/1">Start here on GitHub</a> · <a href="${communityRepository}/discussions/categories/announcements">Announcements</a></p>
      <p class="note">A GitHub account is needed to post. Requests, issues and discussions are public.</p>
    </div>`;
}

// Both setup and model pages have the same pair of copyable run methods.
const runModes = html`<fieldset class="view-options run-modes">
  <legend class="sr-only">Run method</legend>
  <label><input type="radio" name="method" value="terminal" aria-controls="run-terminal" checked>
    <span><svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path d="m4 5 7 7-7 7M13 19h8"/></svg>Terminal</span>
  </label>
  <label><input type="radio" name="method" value="agent" aria-controls="run-agent">
    <span><svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16a1.5 1.5 0 0 1 1.5 1.5v11A1.5 1.5 0 0 1 20 18H9l-6 4V5.5A1.5 1.5 0 0 1 4 4Z M7 9h10M7 13h6"/></svg>Agent</span>
  </label>
</fieldset>`;

/** Render a single install command without changing the copied shell text. */
function installStep(id, title, description, command, note) {
  return html`<li>
    <h2>${title}</h2>
    <p>${description}</p>
    <div class="terminal">
      <div class="terminal-bar">
        <span class="terminal-label">Terminal</span>
        ${copyButton(id, title)}
      </div>
      <pre><code id="${id}">${shellLines(command)}</code></pre>
    </div>
    ${note}
  </li>`;
}

/** Render the general setup guide and links to runtime instructions. */
function gettingStartedPage() {
  return html`
    <section class="container page-head guide-head setup-head">
      <h1>Get started</h1>
      <p class="lead">macOS ${macosVersion}+ on Apple Silicon</p>
      <a class="choose-link" href="#choose-model">Choose a model <span aria-hidden="true">↓</span></a>
    </section>

    <div class="container page-body">
      <ol class="steps">
        ${installStep('uv-install-command', 'Install uv', html`Skip this step if <code>uv --version</code> already works.`,
          uvInstallCommand, html`<p class="note">Open a new terminal window after installation.</p>`)}
        ${installStep('medmlx-install-command', 'Install MedMLX', html`Installs the MCP server and every model family. <a href="/models/med-vlm-mlx/" data-route>MedGemma</a> installs on its own.`,
          medmlxInstallCommand, html`<details>
            <summary>Smaller installs and troubleshooting</summary>
            <p>To install <a href="https://docs.astral.sh/uv/">uv</a> with Homebrew, use <code>brew install uv</code>. MedMLX uses uv to install Python ${pythonVersion} and its packages.</p>
            <p>For a smaller install, use <code>segment</code>, <code>generate</code> or <code>vision</code> instead of <code>all</code>.
              For a Python project, use <code>${medmlxProjectCommand}</code>.</p>
            <p>If your shell cannot find <code>medmlx</code>, run <code>uv tool update-shell</code> and open a new terminal window.</p>
          </details>`)}
      </ol>
      <section class="detail-section setup-run" id="connect-agent" tabindex="-1">
        <h2>Run a model</h2>
        <p>Download a small sample abdominal CT to <code>${sampleCtPath}</code> in your MedMLX work folder.</p>
        ${terminal('sample-ct-command', 'Sample CT', sampleCtCommand)}
        ${runModes}
        <div id="run-terminal">
          <p>From that folder, <code>describe</code> lists the arguments a model takes, <code>check</code> checks a run without downloading anything, and <code>run</code> downloads the weights the first time, then runs it:</p>
          ${terminal('medmlx-run-command', 'Run', sampleCtRunCommand)}
          <p>To download weights ahead of time for offline use:</p>
          ${terminal('medmlx-setup-command', 'Download weights', medmlxSetupCommand)}
          <p class="link-row"><a href="/cli/" data-route>Command line</a><a href="/python/" data-route>Python API</a></p>
        </div>
        <div id="run-agent">
          <h3>Connect your AI agent</h3>
          <p>Your agent can then find, check and run models for you. For Claude Code:</p>
          ${terminal('claude-connect-command', 'Connect Claude Code', claudeConnectCommand)}
          <p>For Codex, run the first two lines above, then:</p>
          ${commandLine('codex-connect-command', codexConnectCommand, 'Codex command')}
          <p>Claude Desktop, Cursor and other clients take JSON. <code>uv tool dir --bin</code> prints the folder that holds <code>medmlx</code>:</p>
          ${terminal('json-connect-config', 'Other clients', jsonConnectConfig, 'client configuration')}
          <p>Then ask your agent something like <em>“List the MedMLX models, then segment ${sampleCtPath} in my work folder with TotalSegmentator.”</em></p>
          <p class="link-row"><a href="/mcp/" data-route>MCP guide</a></p>
        </div>
      </section>

      <section class="detail-section guide-single">
        <h2 id="choose-model">Choose a model</h2>
        <p>Each model card explains its inputs, outputs, downloads and practical requirements.</p>
        <ul class="guide-models">
          ${catalog.filter(item => featuredNames.includes(item.name)).map(item => html`
            <li><a href="${item.href}" ${item.internal ? html`data-route` : ''}>${item.name}</a><span>${item.description}</span></li>`)}
        </ul>
        <p class="link-row"><a href="/models/" data-route>Browse all models and tools</a></p>
      </section>
    </div>`;
}

/** Render text with `backticked` spans as inline code, escaping the rest. */
function inlineCode(text) {
  return text.split('`').map((part, i) => i % 2 ? html`<code>${part}</code>` : part);
}

/** Render the MCP guide, copied from docs/mcp.md at the reviewed medmlx tag. */
function mcpPage() {
  const totalSegmentator = catalog.find(item => item.slug === 'totalsegmentator-mlx');
  const sections = [
    ['connect', 'Connect a client'], ['run', 'Run a model'], ['tools', 'Tools'],
    ['jobs', 'Readiness and jobs'], ['source', 'Install from source'], ['files', 'Files and permissions'],
  ];
  const example = tabbedTerminal('mcp-example', 'TotalSegmentator example', mcpCalls.map(([tool, json]) => [tool.replace(/_/g, '-'), tool, json]));
  return html`
    <section class="container page-head mcp-example">
      <div>
        <h1>MCP guide</h1>
        <p class="lead">Let your AI agent find, check and run models on your Mac.</p>
        <blockquote>“Segment ct.nii.gz in my work folder with TotalSegmentator.”</blockquote>
        <dl>
          <dt>Model</dt><dd>${totalSegmentator.name}</dd>
          <dt>Input</dt><dd>3D CT</dd>
          <dt>Output</dt><dd>Label mask</dd>
        </dl>
        <div class="actions">
          <a class="button" href="#connect">Connect a client</a>
          <a href="#tools">Browse tools</a>
        </div>
      </div>
      <figure>
        <a href="${totalSegmentator.href}" data-route>
          <img src="/assets/hero/totalseg-spin-poster.webp" width="1920" height="1440"
            alt="TotalSegmentator’s 3D segmentation of organs, vessels and bones on CT">
        </a>
        <figcaption>Example segmentation <a href="/assets/hero/credits.html">autoPET-III-Lite</a></figcaption>
      </figure>
    </section>

    <div class="container page-body doc-layout">
      <nav class="doc-toc" aria-label="On this page">
        <details class="mcp-sections">
          <summary>On this page</summary>
          <ul>${sections.map(([id, title]) => html`<li><a href="#${id}">${title}</a></li>`)}</ul>
        </details>
      </nav>
      <div class="doc-body">
        <section class="guide-section" id="connect" aria-labelledby="connect-title">
          <h2 id="connect-title">Connect a client</h2>
          <ol class="flow" aria-label="How the server connects">
            <li>
              <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><path d="M7 5h18a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3h-9l-7 6v-6H7a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3Z"/><path d="m10 11 3 3-3 3m7 0h5"/></svg>
              <strong>MCP client</strong><span>Your agent starts the server.</span>
            </li>
            <li>
              <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><rect x="4" y="5" width="24" height="9" rx="3"/><rect x="4" y="18" width="24" height="9" rx="3"/><path d="M9 9.5h1m-1 13h1m9-13h4m-4 13h4"/></svg>
              <strong><code>medmlx serve</code></strong><span>Each client gets a session over stdin and stdout.</span>
            </li>
            <li>
              <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><path d="m16 3 13 7-13 7-13-7 13-7ZM3 16l13 7 13-7M3 22l13 7 13-7"/></svg>
              <strong>Model runtimes</strong><span>Supervised workers run the models locally with MLX.</span>
            </li>
          </ol>
          <p class="meta">From the medmlx ${releases.medmlx.version} documentation. <a href="${mcpGuideSource}">Source on GitHub</a></p>
          <ol class="sequence">
            <li>Install MedMLX with its MCP server, as on <a href="/get-started/" data-route>Get started</a>:
              ${terminal('mcp-medmlx-install', 'Install MedMLX', medmlxInstallCommand)}</li>
            <li>Give this command to your client as the server to start. The folder must already exist:
              ${terminal('mcp-serve', 'MCP server', medmlxServeCommand)}</li>
          </ol>
          <p>When the client disconnects, its running jobs stop. Installing MedMLX doesn't add it to your client. You register it in the client's settings.</p>
        </section>

        <section class="guide-section" id="run" aria-labelledby="run-title">
          <h2 id="run-title">Run a model</h2>
          <p>A run usually goes like this:</p>
          <ol class="sequence">
            <li>Call <code>runtime_info</code> and <code>list_models</code> to see what this Mac supports and which models are installed.</li>
            <li>Call <code>describe_model</code> for the model you want. <code>parameters</code> lists its arguments, and <code>instructions</code> is the model author's own documentation. Follow it for inputs, weights, units and outputs.</li>
            <li>Call <code>check_run</code> with the model ID and the arguments you plan to use, and fix anything it reports.</li>
            <li>Call <code>run_model</code>, keep the <code>job_id</code> it returns, and call <code>get_job</code> until the job finishes. Then read the result or error and open the output files.</li>
          </ol>
          <h3>Example: TotalSegmentator</h3>
          <p>With a converted TotalSegmentator model and a CT image in NIfTI format in place, a client can call these tools with these arguments. Paths are relative to the server's folder; replace them with your own. The <a href="https://github.com/MedMLX/totalsegmentator-mlx/tree/v${releases['totalsegmentator-mlx'].version}">TotalSegmentator runtime</a> documents its model folders, modes and input requirements.</p>
          ${example}
          <p>Call <code>get_job</code> again while the state is <code>running</code>. A short job may already be done the first time you check. TotalSegmentator writes <code>mask.nii.gz</code> to the output folder and doesn't overwrite an existing mask by default. When the run succeeds, the job result lists the output files.</p>
          <p>To try a full MCP session without model weights, follow the <a href="${medmlxDoc('mcp-smoke.md')}">FDG smoke walkthrough</a>. It creates its own test inputs.</p>
        </section>

        <section class="guide-section" id="tools" aria-labelledby="tools-title">
          <h2 id="tools-title">Tools</h2>
          <p>Your client may show these tools to you, or let the agent call them for you.</p>
          <ul class="tool-grid">
            ${mcpTools.map(([tool, args, purpose]) => html`
              <li><code class="tool-name">${tool}</code><span class="tool-args">${args === 'None' ? 'No arguments' : inlineCode(args)}</span><p>${inlineCode(purpose)}</p></li>`)}
          </ul>
          <p>If a model is missing, check that its family is installed and look at <code>discovery_errors</code>. If a run is blocked, check <code>runtime_info</code>, the reason and hint from <code>check_run</code>, and the job's error and log. <code>list_checkpoints</code> shows where checkpoints come from. It doesn't mean they're installed or tested.</p>
        </section>

        <section class="guide-section" id="jobs" aria-labelledby="jobs-title">
          <h2 id="jobs-title">Readiness and jobs</h2>
          <p><code>model_readiness</code> reports <code>runtime_ready</code>: the model's package loads and Metal works. It doesn't check a run. <code>check_run</code> checks one run of one model. Its <code>run_ready</code> is <code>false</code> when there's a known problem, <code>true</code> when every check passed, and <code>null</code> when none was found but something couldn't be checked, such as weights the run would download first.</p>
          <p>The check confirms the argument names, that required arguments are present, that input and weight paths exist, that the weights are supplied or already downloaded, and that each NIfTI input has a readable header. It doesn't check that the images suit the model, that a checkpoint fits it, or whether outputs would be overwritten. <code>run_model</code> repeats the argument and Metal checks before starting. The model checks its own inputs when it runs, so a run can still fail.</p>
          <p>A job is <code>running</code>, <code>completed</code>, <code>failed</code> or <code>cancelled</code>. <code>get_job</code> can wait up to 60 seconds for a change with <code>wait_seconds</code>, which defaults to 0. It returns the end of the log and, when ready, the result or error. <code>list_jobs</code> lists this session's jobs, and <code>cancel_job</code> stops a running job and anything it started. Jobs belong to the session: when the client disconnects, running jobs stop, and a new session can't see them. Cancelling doesn't delete files a model has already written.</p>
        </section>

        <section class="guide-section" id="source" aria-labelledby="source-title">
          <h2 id="source-title">Install from source</h2>
          <p>To run from source, you need macOS on Apple Silicon, Python ${pythonVersion} and <a href="https://docs.astral.sh/uv/getting-started/installation/">uv</a>. Clone the repository and install the MCP server with the model family you need. This installs the segmentation family:</p>
          ${terminal('mcp-install-command', 'Install from source', mcpCommands.install)}
          <p>The clone starts on the main branch. To match this ${releases.medmlx.version} guide, run <code>git checkout v${releases.medmlx.version}</code> before <code>uv sync</code>. For other families, use <code>generate</code>, <code>vision</code> or <code>all</code> in place of <code>segment</code>.</p>
          <p>Most models download their weights the first time they run if you leave out <code>weights_path</code>. To work offline, run <code>medmlx setup --all</code> first, or pass your own folder as <code>weights_path</code>. Readiness never downloads anything. MedGemma needs local weights and runs through a <a href="${medmlxDoc('medvlm-bridge.md')}">bridge to a separate environment</a>.</p>
          <p>Before connecting a client, check the install. <code>models</code> lists the installed models and any that failed to load, and <code>runtime</code> checks MLX and Metal.</p>
          ${terminal('mcp-check-command', 'Check', mcpCommands.check)}
          <h3>Codex</h3>
          <p>Run this from the checkout. It makes a working folder in your home directory and registers the checkout's <code>medmlx</code> by its full path, so Codex uses the environment you just installed.</p>
          ${terminal('mcp-codex-command', 'Codex', mcpCommands.codex)}
          <p>Start a new Codex session and check its MCP servers, or type <code>/mcp</code> in the terminal. Then ask it to list the MedMLX models and report <code>runtime_info</code>. The <a href="https://developers.openai.com/codex/mcp/">Codex MCP documentation</a> covers setup and troubleshooting.</p>
          <h3>Other clients</h3>
          <p>Set the command to the full path of <code>.venv/bin/medmlx</code>, with <code>serve</code>, <code>--root</code> and the full path of your working folder as separate arguments. The folder must already exist. Without <code>--root</code>, the server uses whatever folder it starts in, which may not be the one you work in.</p>
        </section>

        <section class="guide-section" id="files" aria-labelledby="files-title">
          <h2 id="files-title">Files and permissions</h2>
          <p><code>--root</code> sets the working folder for relative paths. Models use your account's file permissions and may download weights. Results and logs are returned to the MCP client.</p>
        </section>
      </div>
    </div>`;
}

/** Render a reference page's heading, source line and "On this page" links. */
function referenceHead(title, lead, sections) {
  return {
    head: html`
      <section class="container page-head">
        <h1>${title}</h1>
        <p class="lead">${lead}</p>
        <p class="meta">From the medmlx ${releases.medmlx.version} documentation. <a href="${readmeSource}">README</a> · <a href="${setupSource}">Setup guide</a></p>
      </section>`,
    toc: html`
      <nav class="doc-toc" aria-label="On this page">
        <h2>On this page</h2>
        <ul>${sections.map(([id, title]) => html`<li><a href="#${id}">${title}</a></li>`)}</ul>
      </nav>`,
  };
}

/** Render the command line reference, copied from the README and setup guide at the reviewed tag. */
function cliPage() {
  const { head, toc } = referenceHead('Command line',
    html`The <code>medmlx</code> command finds, checks and runs models, downloads their weights and starts the MCP server.`,
    [['install', 'Install'], ['run', 'Run a model'], ['commands', 'Commands'], ['weights', 'Weights'], ['mcp', 'MCP server']]);
  return html`
    ${head}
    <div class="container page-body doc-layout">
      ${toc}
      <div class="doc-body">
        <section class="guide-section" id="install" aria-labelledby="install-title">
          <h2 id="install-title">Install</h2>
          <p>This installs the <code>medmlx</code> command and the MCP server with every model family. <a href="/models/med-vlm-mlx/" data-route>MedGemma</a> installs on its own. You need ${platformRequirement} and <a href="https://docs.astral.sh/uv/getting-started/installation/">uv</a>.</p>
          ${terminal('cli-install', 'Install MedMLX', cliExamples.install)}
          <p>For a smaller install, replace <code>all</code> with <code>segment</code>, <code>generate</code> or <code>vision</code>. Weights download the first time you run a model, and each set keeps its own license.</p>
        </section>

        <section class="guide-section" id="run" aria-labelledby="run-title">
          <h2 id="run-title">Run a model</h2>
          <p>From the folder that holds the scan:</p>
          ${terminal('cli-run', 'Run a model', cliExamples.run)}
          <p><code>describe</code> lists the arguments a model takes. <code>check</code> checks one run without running it or downloading anything. <code>run</code> runs the model and waits for it to finish. Each <code>KEY=VALUE</code> is converted to the type the model declares; give lists and other JSON values as <code>KEY:=JSON</code>, for example <code>points:='[[120, 140, 60]]'</code>. <code>--arguments FILE</code> reads the arguments from a JSON file instead. Relative paths are read from the current folder, or from <code>--root</code>.</p>
          <p>Most models download their weights the first time they run, so you can leave out <code>weights_path</code>. Later runs reuse that download, and each run records which weights it used. To use your own weights, pass a local folder as <code>weights_path</code>. MedGemma and MRSegmentator need local weights for now.</p>
        </section>

        <section class="guide-section" id="commands" aria-labelledby="commands-title">
          <h2 id="commands-title">Commands</h2>
          <ul class="tool-grid">
            ${cliCommands.map(([name, args, purpose]) => html`
              <li><code class="tool-name">medmlx ${name}</code><span class="tool-args">${args || 'No arguments'}</span><p>${purpose}</p></li>`)}
          </ul>
          <p>Every command except <code>serve</code> prints JSON. If an installed model fails to load, <code>models</code> lists it under <code>discovery_errors</code> and exits with an error.</p>
        </section>

        <section class="guide-section" id="weights" aria-labelledby="weights-title">
          <h2 id="weights-title">Weights</h2>
          <p>Models download their weights the first time they run. To work offline, download them first. The first command downloads every installed model, and the second downloads one:</p>
          ${terminal('cli-setup', 'Download weights', cliExamples.setup)}
          <p>If one model fails, the rest still download, and the command exits with an error at the end. Models that need manual setup are reported as unsupported. Downloading doesn't run or test a model.</p>
          <p>To see what would download without downloading anything, run <code>${cliExamples.plan}</code>. On its own, <code>medmlx setup</code> lists the installed models and where their weights come from. To update or repair a download, run <code>${cliExamples.refresh}</code>. Folders you pass as <code>weights_path</code> are never changed.</p>
          <p>Weights are saved as plain files in <code>~/.cache/medmlx/&lt;model_id&gt;</code>. Set <code>MEDMLX_ASSET_CACHE</code> to use another folder. Finished downloads work offline, and an interrupted download picks up where it left off.</p>
        </section>

        <section class="guide-section" id="mcp" aria-labelledby="mcp-title">
          <h2 id="mcp-title">MCP server</h2>
          ${terminal('cli-serve', 'MCP server', cliExamples.serve)}
          <p>Give this command to your MCP client as the server to start. When the client disconnects, its running jobs stop. The <a href="/mcp/" data-route>MCP guide</a> shows how to connect a client and run a model step by step.</p>
        </section>
      </div>
    </div>`;
}

/** Render the Python API reference, copied from the README, setup guide and exports at the reviewed tag. */
function pythonPage() {
  const { head, toc } = referenceHead('Python API',
    'Use MedMLX from your own Python code. Each function does the same job as a command and an MCP tool.',
    [['install', 'Install'], ['run', 'Run a model'], ['functions', 'Functions'], ['weights', 'Weights']]);
  return html`
    ${head}
    <div class="container page-body doc-layout">
      ${toc}
      <div class="doc-body">
        <section class="guide-section" id="install" aria-labelledby="install-title">
          <h2 id="install-title">Install</h2>
          <p>Add MedMLX to a Python ${pythonVersion} project with <a href="https://docs.astral.sh/uv/getting-started/installation/">uv</a>:</p>
          ${terminal('python-install', 'Add to a project', pythonExamples.install)}
          <p>For a smaller install, replace <code>all</code> with <code>segment</code>, <code>generate</code> or <code>vision</code>. Import it as <code>medmlx</code>.</p>
        </section>

        <section class="guide-section" id="run" aria-labelledby="run-title">
          <h2 id="run-title">Run a model</h2>
          ${terminal('python-run', 'Python', pythonExamples.run, 'Python example')}
          <p><code>arguments</code> is a dictionary of the model's arguments, and <code>describe_model</code> lists the ones it accepts. <code>run</code> runs the model in a separate process and waits for it to finish. If you interrupt it, that process stops. Relative paths are read from the <code>root</code> folder.</p>
        </section>

        <section class="guide-section" id="functions" aria-labelledby="functions-title">
          <h2 id="functions-title">Functions</h2>
          <ul class="tool-grid">
            ${pythonFunctions.map(([name, signature, purpose]) => html`
              <li><code class="tool-name">medmlx.${name}</code><span class="tool-args"><code>${signature}</code></span><p>${purpose}</p></li>`)}
          </ul>
        </section>

        <section class="guide-section" id="weights" aria-labelledby="weights-title">
          <h2 id="weights-title">Weights</h2>
          <p>Weights download the first time a model runs. To download them ahead of time, call <code>setup_model(model_id)</code> or <code>setup_all()</code>, which work like <a href="/cli/#weights" data-route><code>medmlx setup</code></a>. <code>setup_plan(model_id)</code> and <code>list_setup_plans()</code> show what would download without downloading it.</p>
        </section>
      </div>
    </div>`;
}

/** Render the project, licensing, and intended-use information. */
function aboutPage() {
  return html`
    <section class="container page-head about-head">
      <div>
        <h1>About MedMLX</h1>
        <p class="lead">MedMLX runs published medical imaging models on Apple Silicon. <span>Inference uses MLX without PyTorch or CUDA.</span></p>
        <p class="lab-credit">Maintained by <a href="https://josephsandoval.org/">Joseph Sandoval</a> (<a href="https://github.com/sandovaljoseph">GitHub</a>) and <a href="https://alfredo-sandoval.com/">Alfredo Sandoval Jr.</a> (<a href="https://github.com/Alfredo-Sandoval">GitHub</a>)
          in the <a href="${labUrl}">AI-IR lab</a> at the University of Texas Medical Branch.</p>
        <div class="actions">
          <a class="button" href="${articleUrl}">Read the article</a>
          <a class="hero-guide" href="https://github.com/MedMLX">Source on GitHub <span aria-hidden="true">›</span></a>
        </div>
      </div>
      <a class="about-image" href="${siam.href}" data-route>
        <img src="/assets/hero/siam-spin-poster.webp" alt="SIAM brain segmentation" width="1920" height="1440">
      </a>
    </section>
    <div class="container page-body">
      <div class="detail-grid about-grid">
        <section class="detail-section" aria-labelledby="article-title">
          <h2 id="article-title">Article</h2>
          <p>${citation}</p>
          <p class="link-row"><a href="${articleUrl}">doi:${article.doi}</a></p>
          <button type="button" class="copy-citation" data-copy="article-bibtex">Copy BibTeX</button>
          <pre id="article-bibtex">${bibtex}</pre>
        </section>
        <section class="detail-section" aria-labelledby="developers-title">
          <h2 id="developers-title">For developers</h2>
          <p>The medmlx package provides a Python API, a command-line tool and an MCP server. Each model runtime has its own weights, requirements and install instructions.</p>
          <p class="link-row">
            ${developerLinks.map(([title, href]) => href.startsWith('/')
              ? html`<a href="${href}" data-route>${title}</a>`
              : html`<a href="${href}">${title}</a>`)}
          </p>
        </section>
        <section class="detail-section" aria-labelledby="licenses-title">
          <h2 id="licenses-title">Licenses</h2>
          <p>Code and weights are licensed separately. Each package's README and third-party notices give the terms for both.</p>
          <p>Sources and licenses for the homepage images and videos are on the <a href="/assets/hero/credits.html">image credits</a> page.</p>
        </section>
      </div>
    </div>`;
}

/** Render the fallback for a path without a known client-side route. */
function notFoundPage() {
  return html`
    <section class="container page-head">
      <h1>Page not found</h1>
      <p class="lead">There is no page at this address.</p>
      <div class="actions"><a class="button" href="/" data-route>Home</a><a class="button secondary" href="/models/" data-route>Models</a></div>
    </section>`;
}

/** Leave the original newlines in textContent so Copy gets the exact shell input. */
function shellLines(command) {
  return command.split('\n').map((line, index) => {
    const space = line.indexOf(' ');
    return html`${index ? html`<span class="command-gap">${'\n'}</span>` : ''}<span class="executable">${line.slice(0, space)}</span>${line.slice(space)}`;
  });
}

const radiomicsMaskNote = html`<p>Use an image and mask on the same grid. This example uses a binary mask with the target labeled 1. For a multi-label mask, look up the target label in the segmentation’s label map and use that number instead.</p>`;

/** Each Radiomics action can be copied independently after the one-time install. */
function radiomicsSteps(run) {
  const [install, describe, measure] = runCommand(run).split('\n');
  return html`
    ${radiomicsMaskNote}
    <h3>Install once</h3>
    ${commandLine('model-install-command', install, 'Radiomics install command')}
    <h3>Inspect the arguments</h3>
    ${commandLine('model-describe-command', describe, 'Radiomics describe command')}
    <h3>Measure the region</h3>
    ${commandLine('model-run-command', measure, 'Radiomics run command')}
    <p class="measurement-output"><span>Output</span> Region measurements in JSON and CSV</p>`;
}

/** Place the reviewed constraints before either run method. */
function runRequirements({ limitations, measurements }) {
  const downloads = measurements.some(fact => fact.table);
  if (!limitations.length && !downloads) return '';
  return html`<div class="run-requirements">
    ${limitations.length ? html`<p><strong>Before you run</strong> ${cardText(limitations.map(fact => fact.text).join(' '))}</p>` : ''}
    ${downloads ? html`<a href="#downloads">Downloads and memory <span aria-hidden="true">↓</span></a>` : ''}
  </div>`;
}

/** Keep both methods available in the static page, with Terminal selected first. */
function runSection(item) {
  const run = runExamples[item.slug];
  const radiomics = item.slug === 'mlxradiomics';
  return html`
    <section class="detail-section run-it${radiomics ? ' run-steps' : ''}" id="run-it">
      <h2>Run it</h2>
      ${runRequirements(modelCards[item.slug])}
      ${runModes}
      <div id="run-terminal">
        ${radiomics ? radiomicsSteps(run) : html`
          <p>Run these commands in your working folder.${run.before ? '' : ' Weights download on the first run.'}</p>
          ${terminal('model-run-command', `Run ${item.name}`, shellLines(runCommand(run)))}
          <p class="note">${run.output ? html`${cardText(run.output)} ` : ''}${run.also ? html`${cardText(run.also)} ` : ''}<code>describe</code> lists every argument the model takes.</p>`}
      </div>
      <div id="run-agent">
        <p><a href="/get-started/#connect-agent" data-route>Connect your agent</a>, then send this prompt.</p>
        ${radiomics ? radiomicsMaskNote : ''}
        ${commandLine('agent-prompt', run.prompt, 'agent prompt', 'prompt')}
      </div>
    </section>`;
}

// Model names wider than the title column next to the model view get a smaller title, so each
// stays on one line. Widths are estimated in em from the character mix and round up.
function titleFit(name) {
  const em = [...name].reduce((sum, char) => sum + (/[A-Z0-9]/.test(char) ? 0.66 : /[a-z]/.test(char) ? 0.5 : 0.3), 0);
  return em > 8.4 ? 'title-longer' : em > 6.7 ? 'title-long' : '';
}

// Keep the nearest anatomical or task matches together when a category exceeds four previews.
const segmentationGroups = [
  ['totalsegmentator-mlx', 'mlx-segment-ct', 'nnunet-mlx', 'segresnet-mlx', 'swin-unetr-mlx'],
  ['segresnet-mlx', 'unest-mlx', 'swin-unetr-mlx', 'mlx-segment-ct', 'totalsegmentator-mlx'],
  ['siam', 'synthseg-mlx', 'nnunet-mlx', 'medsam2-mlx', 'sam3-mlx'],
  ['medsam2-mlx', 'sam3-mlx', 'biomedparse-mlx', 'mlx-segment-ct', 'flexible-unet-mlx'],
  ['musclemap-mlx', 'totalsegmentator-mlx', 'flexray-mlx', 'mlx-segment-ct', 'medsam2-mlx'],
];

/** Show up to four other models and link to the full task if there are more. */
function relatedModels(item) {
  const others = catalog.filter(other => other.task === item.task && other !== item);
  if (!others.length) return '';
  const order = segmentationGroups.find(group => group.includes(item.slug));
  const picks = order ? order.map(slug => others.find(other => other.slug === slug)).filter(Boolean) : others.slice(0, 4);
  return html`<section class="detail-section related-models">
    <h2>More ${item.task.toLowerCase()}</h2>
    ${others.length > picks.length ? html`<a class="all-models" href="/models/?task=${encodeURIComponent(item.task)}" data-route>All ${others.length + 1} models <span aria-hidden="true">›</span></a>` : ''}
    <ul>
      ${picks.map(other => html`<li><a href="${other.href}" data-route>
        <img src="/assets/hero/catalog-${other.slug}-compact.webp" width="432" height="324" loading="lazy" decoding="async" alt="">
        ${other.name}
      </a></li>`)}
    </ul>
  </section>`;
}

/** Render a published model's card, setup link and related models. */
function runtimePage(item) {
  const { weights } = modelCards[item.slug];
  const media = modelMedia[item.slug];
  const source = media?.dataset || media?.caption;
  const version = html`<p class="meta">${item.slug === item.distribution ? 'Version' : `Runs in ${item.distribution}`} <a href="${item.source}">${item.version}</a> · <a href="${item.latest}">Latest release</a> · Apple Silicon</p>`;
  const weightLink = weights.length === 1 ? weights[0].url : '#downloads';
  const fit = titleFit(item.name);
  return html`
    <section class="container page-head${media ? ' with-media showcase' : ''}">
      <nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="/models/" data-route>Models</a> <span aria-hidden="true">/</span>
        <a href="/models/?task=${encodeURIComponent(item.task)}" data-route>${item.task}</a> <span aria-hidden="true">/</span>
        <span aria-current="page">${item.name}</span>
      </nav>
      <div class="page-head-copy">
        ${item.request ? html`<a class="request-tag" href="${item.request}">User requested</a>` : ''}
        <h1${fit ? html` class="${fit}"` : ''}>${item.name}</h1>
        <p class="lead">${item.description}</p>
        ${item.upstream ? html`<p class="credit">Original model: ${item.upstream.name} by ${item.upstream.authors} ·
          <a href="${item.upstream.repository}">Repository</a> · <a href="${item.upstream.paper}">Paper</a></p>` : ''}
        <div class="actions">
          <a class="button" href="#run-it">Run it</a>
          <a class="button secondary" href="${item.source}">GitHub</a>
          ${weights.length ? html`<a class="button secondary" href="${weightLink}">Weights</a>` : ''}
        </div>
        ${version}
        ${media?.slice ? html`<p class="image-source">
          <a data-still-view="surface" href="/assets/hero/credits.html#synthseg">${media.caption} · Image credits</a>
          <a data-still-view="slice" href="/assets/hero/credits.html#synthseg" hidden>${media.sliceCaption} · Image credits</a>
        </p>` : media && !media.answer ? html`<p class="image-source"><a href="/assets/hero/credits.html">${source ? `${source} · ` : ''}Image credits</a></p>` : ''}
      </div>
      ${pageMedia(item)}
    </section>

    <div class="container page-body">
      ${runSection(item)}
      ${runtimeCard(item)}
      ${relatedModels(item)}
    </div>`;
}

// Structured data shared by every page.
const project = {
  '@type': 'SoftwareSourceCode',
  '@id': `${siteUrl}/#medmlx`,
  name: 'MedMLX',
  description: siteDescription,
  url: `${siteUrl}/`,
  image: `${siteUrl}/assets/brand/social-card.png`,
  codeRepository: `https://github.com/${releases.medmlx.repository}`,
  programmingLanguage: 'Python',
  runtimePlatform: `MLX, ${platformRequirement}`,
  version: releases.medmlx.version,
  license: 'https://www.apache.org/licenses/LICENSE-2.0',
  author: maintainers.map(person => ({ '@id': person['@id'] })),
  maintainer: maintainers.map(person => ({ '@id': person['@id'] })),
  sourceOrganization: { '@id': labData['@id'] },
  citation: { '@id': `${articleUrl}#article` },
};
const scholarlyArticle = {
  '@type': 'ScholarlyArticle',
  '@id': `${articleUrl}#article`,
  headline: article.title,
  author: [
    ...maintainers.map(person => ({ '@id': person['@id'] })),
    { '@type': 'Person', name: 'Arsalan Saleem', affiliation: labData.parentOrganization },
  ],
  datePublished: article.published,
  publisher: { '@type': 'Organization', name: 'medRxiv' },
  identifier: `https://doi.org/${article.doi}`,
  url: articleUrl,
  about: { '@id': `${siteUrl}/#medmlx` },
};

/** Breadcrumb trail from the home page to a page. */
function breadcrumbs(trail) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: [['MedMLX', '/'], ...trail].map(([name, path], index) => ({
      '@type': 'ListItem', position: index + 1, name, item: `${siteUrl}${path}`,
    })),
  };
}

/** Structured data for one published runtime. */
function runtimeData(item) {
  return {
    '@type': 'SoftwareSourceCode',
    name: item.name,
    description: item.description,
    url: `${siteUrl}${item.href}`,
    codeRepository: item.source,
    programmingLanguage: 'Python',
    runtimePlatform: `MLX, ${platformRequirement}`,
    version: item.version,
    isPartOf: { '@id': `${siteUrl}/#medmlx` },
    ...(item.upstream ? { isBasedOn: [item.upstream.repository, item.upstream.paper] } : {}),
  };
}

/** Trim to a search-result length at a word boundary. */
function summary(text, limit = 158) {
  return text.length <= limit ? text : `${text.slice(0, text.lastIndexOf(' ', limit - 1))}…`;
}

/**
 * Resolve a pathname (without its trailing slash) to the page's markup and
 * metadata, or the not-found page. Canonical URLs end in a slash to match
 * the directory indexes served by Cloudflare.
 */
export function route(path, search = '') {
  const page = (canonical, title, description, body, data = [], model) => ({
    preview: model ? {
      url: `${siteUrl}/assets/brand/${modelMedia[model.slug]?.preview ?? model.slug}.png`,
      alt: `${modelMedia[model.slug].previewName ?? model.name}. ${modelMedia[model.slug].previewTask}`,
    } : { url: `${siteUrl}/assets/brand/social-card.png`, alt: 'MedMLX. Medical imaging. Native on Mac. SynthSeg cortical labels on a brain MRI.' },
    canonical, title, fullTitle: title ? `${title} — MedMLX` : siteTitle, description: summary(description), body,
    data: { '@context': 'https://schema.org', '@graph': [project, ...maintainers, labData, scholarlyArticle, ...data] },
  });
  if (path === '/') {
    return page('/', null, siteDescription, homePage(), [{
      '@type': 'WebSite', name: 'MedMLX', url: `${siteUrl}/`, description: siteDescription,
    }]);
  }
  if (path === '/models') {
    const leading = catalog.slice(0, 4).map(item => item.name);
    return page('/models/', 'Models', `${catalog.length} medical imaging models and tools ported to MLX for Apple Silicon, including ${
      leading.slice(0, -1).join(', ')} and ${leading.at(-1)}.`, modelsPage(search),
    [breadcrumbs([['Models', '/models/']]), {
      '@type': 'ItemList', name: 'MedMLX models',
      itemListElement: catalog.map((item, index) => ({ '@type': 'ListItem', position: index + 1, url: `${siteUrl}${item.href}`, name: item.name })),
    }]);
  }
  if (path === '/get-started') {
    return page('/get-started/', 'Get started', `Install MedMLX with one command, then run medical imaging models on your Mac with Python ${pythonVersion} and uv. Includes the MCP server for AI agents.`,
      gettingStartedPage(), [breadcrumbs([['Get started', '/get-started/']])]);
  }
  if (path === '/mcp') {
    return page('/mcp/', 'MCP guide', 'Connect an AI agent to MedMLX through its MCP server: install, connect Codex or another stdio client, run models as jobs, and the tool reference.',
      mcpPage(), [breadcrumbs([['MCP guide', '/mcp/']])]);
  }
  if (path === '/cli') {
    return page('/cli/', 'Command line', 'The medmlx command lists, checks and runs medical imaging models on Apple Silicon, downloads weights ahead of time and starts the MCP server.',
      cliPage(), [breadcrumbs([['Command line', '/cli/']])]);
  }
  if (path === '/python') {
    return page('/python/', 'Python API', 'Call MedMLX from Python: run medical imaging models on Apple Silicon, describe their arguments, check readiness and download weights.',
      pythonPage(), [breadcrumbs([['Python API', '/python/']])]);
  }
  if (path === '/about') {
    return page('/about/', 'About', 'MedMLX runs published medical imaging models locally on Apple Silicon. Read the paper, find developer documentation and check code and weight licenses.',
      aboutPage(), [breadcrumbs([['About', '/about/']])]);
  }
  if (path === '/community') {
    return page('/community/', 'Community', 'Request a medical imaging model, ask questions, report bugs and share how you use MedMLX. Find the right place in the MedMLX GitHub community.',
      communityPage(), [breadcrumbs([['Community', '/community/']])]);
  }
  const item = catalog.find(entry => path === entry.href.slice(0, -1));
  if (item) {
    return page(item.href, `${item.name} on Apple Silicon`, `${item.description} Runs on device with MLX on Apple Silicon.`,
      runtimePage(item), [breadcrumbs([
        ['Models', '/models/'], [item.task, `/models/?task=${encodeURIComponent(item.task)}`], [item.name, item.href],
      ]), runtimeData(item)], item);
  }
  return { ...page(null, 'Page not found', siteDescription, notFoundPage()), noindex: true };
}

/** Every page the exporter writes, by canonical path. */
export const routes = ['/', '/models/', '/get-started/', '/mcp/', '/cli/', '/python/', '/about/', '/community/',
  ...catalog.map(item => item.href)];
