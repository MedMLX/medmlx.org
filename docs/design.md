# Design

medmlx.org is often a reader's first look at MedMLX. Write and design for someone
with no software background, and let the images carry the page. Sources and render
commands for each image are in `site/assets/hero/README.md`.

## Words

- Use plain words. Each card or catalog row gets one plain sentence.
- Describe only what the published models do. A line that stretches the catalog
  (MRI where few models read MRI) comes out.
- Skip what the reader already knows: that the site is for Macs, and that the
  models run on their machine.
- No slogans or taglines. The hero is "Medical imaging. Native on Mac." over
  "Published medical imaging models for Apple Silicon."
- Keep established labels, such as "MCP guide", until the owner renames them.

## Layout

- Images get the most room on every page. The hero film is wider than its text
  column, and the hero fills a laptop's first screen.
- Change one thing at a time and keep the current page structure.
- On phones, content stays centered and the hero fits one screen. The install
  command shows wherever it fits on one line.
- Media plays without controls: no arrows, pause buttons or captions inside the frame.

## Images

- Show real outputs of published MedMLX runtimes on public scans, with display
  transforms only. When a model makes a visible mistake on a case, choose another case.
- Every image sits on true black. Panels have no gray tiles behind them, and crops
  trim to the subject or fade to black at the edges. Scanner tables and defaced
  regions render as background.
- The model's output is the subject: large, vivid and readable. Rework a panel where
  the output is a sliver, a 3D view hides the labels, or the window blows out the heart.
- The 3D renders (TotalSegmentator, SIAM and MuscleMap turntables, the VISTA anatomy)
  are the site's signature images. Keep and feature them.
- Organ labels use the shared palette in `docs/hero/anatomy.py`, as translucent fills
  without solid outlines on cards and loops. A single lesion or prompt target keeps a
  thin outline in its own color.
- Feature maps use a bright sequential palette (magma) and may cover the whole body;
  a showcase image can show more than the ROI a figure reports.
- Bold looks are welcome when they read at a glance. Between two options, choose the
  cleaner one.
- Lighten grids and labels laid over a scan until the anatomy leads.

## Loops

- Loops are seamless, with no blank or flickering frames. The highlighted finding
  stays on screen long enough to see.
- Show the whole body part, and add a zoom when the finding is small.

## Models list thumbnails

- One subject per thumbnail, centered on black and trimmed to fill its 192 × 144 px
  frame with a 4% margin. No text, legends or multi-panel layouts. Photos and
  close-ups run edge to edge.
- Judge each thumbnail at 192 × 144 px beside its neighbors. A finding smaller than
  about 15 px there gets a close-up.
- A thumbnail shows what the model does at a glance. MedGemma shows its radiograph
  with a short answer bubble; Radiomics stacks feature maps above the CT they came from.
- `docs/hero/render_catalog_thumbs.py` builds them. Rerun it after re-rendering a source.
