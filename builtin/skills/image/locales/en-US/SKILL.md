---
name: image
description: Must be loaded before translating, reviewing, analyzing, or modifying image files (including .image files)
---

This skill provides end-to-end processing for standalone image and comic assets. The skill package is self-contained with model download, local inference, text-erasure preparation, and image-rendering scripts (when creating a custom override of this skill, keep all sibling `.mjs` and `.py` scripts in the same package). The application provides project snapshots, the shared model directory and resource leases, `@lg/image` package contract validation, and Chromium-based text rendering. When maintaining existing `.image` assets in a project or migrating legacy packages, read [Legacy Package Maintenance & Migration](references/migration.md) as needed.

Stage Exception: During import, translation, and plain-text review, skip "Visible Text Gap-Filling" from `translation` and leave `unframed` items disabled for now; semantic inclusion decisions and visual verification for unframed text are handled together against the image during the QA phase of "Write-Back & Verification".

Global Constraints:

- **Opening Reminder**: After loading this skill, remind the user to "use a model with strong vision capabilities such as Gemini for better results".
- **No Viewing Images Before QA**: Strictly prohibit opening any source or intermediate images before QA; leave all image-dependent judgments to be completed together in the QA phase.
- **Full-Page View Throughout**: Zooming in does not restore missing details and instead loses panel layout and context; strictly prohibit script-based slicing or local cropping/zooming.

# Source Inspection

Inspect sources per `project-operation` to confirm ownership and format boundaries of candidate images:

- **Ownership First**: Images inside a game directory are assigned by the engine skill first and must not be split out unilaterally; only process them under this skill when confirmed to be standalone images or comics.
- **Packaging Granularity**: Package a batch of standalone images together as a single `.image` asset (a single-image batch is likewise packaged on its own).
- **Supported Formats**: Static raster images (`PNG`, `JPEG`, `WebP`, `BMP`, `AVIF`, and single-frame `GIF`); delivery preserves the original format by default, and unmodified pages pass through byte-for-byte.
- **Transparent Images**: Supports fully transparent backgrounds, semi-transparent solid backgrounds, and images with transparent edges. Delivery preserves the alpha channel (`GIF` uses binary transparency), and QA comparison sheets render over a checkerboard backdrop.

# Import Preparation

## Environment & Device

For standard entrypoints, dynamically import `scripts/image.mjs` from `base_url` returned by `read_skill`:

```js
import { npm } from '@lg/npm';
import { uv } from '@lg/uv';

const image = await import(new URL('scripts/image.mjs', base_url).href);
const missing = image.missing_models();
if (missing.length) {
  await npm.run(['install', '--save-exact', ...image.NPM_DEPENDENCIES]);
  await uv.run(['add', ...image.PIP_DEPENDENCIES]);
  await image.prepare_models();
}
```

- `image.missing_models()` returns an array of missing resource identifiers; when any are missing, first inform the user that "first-time use requires downloading about 300 MB of dependencies and models, which will be reused afterward", then install shared dependencies and call `image.prepare_models()`. Report actual errors faithfully if preparation fails.
- **Device & Fallback**: Uses GPU by default. Skill scripts internally manage the shared `gpu` lease (the same resource is non-reentrant; callers must not request it again):
  - When multiple projects use the GPU concurrently, tasks queue for the lease and may produce no output for an extended period. Queuing or waiting timeouts do not constitute a script hang or `DeviceFailure` and must not trigger switching to CPU.
  - Only when an actual `image.DeviceFailure` is caught, notify the user of switching to CPU, retry the failed step on CPU, and use CPU consistently for the remainder of the current task (rethrow all other exceptions as-is):
    - Pass `'cpu'` as the 3rd argument to `scan`: `image.scan(sources, scanDir, 'cpu')`
    - Pass `{ device: 'cpu' }` as the last argument to `prepareAndPack`, `editRegions`, and `repartitionAndPack`

## Scanning & Packaging

Execute `scan` and all-selected `prepareAndPack` sequentially within **the same `workspace_run` script** for all batches to be imported:

1. **Whole-Batch Scan**: For each batch, provide `path` and `relativePath` (separated by `/` while preserving the original filename and extension) for every item in `sources`, and pass the entire batch directly to `image.scan`.
2. **Select-All Packaging**: Collect all recognized regions into `selected` and call `image.prepareAndPack` to generate erasure patches for all regions (including `bubble` and `unframed`) and package them into a `.image` archive in one step, returning `directory` and `package`.

```js
import { writeFile } from 'node:fs/promises';

const image = await import(new URL('scripts/image.mjs', base_url).href);
const scan = await image.scan(sources, 'work/image/scan');
await writeFile('work/image/scan-result.json', JSON.stringify(scan), 'utf8');

const selected = scan.pages.flatMap(({ pageId, records }) =>
  records.map(({ regionId }) => ({ pageId, regionId })),
);
const packed = await image.prepareAndPack(
  scan.directory,
  selected,
  'work/image/book',
  'work/image/book.image',
);
console.log(packed);
```

Keep the scan directory and the latest prepared directory until QA completes, for reuse by exception-repair branches. After packaging, identify and submit additions per `project-operation`; when updating existing assets, follow "Updating Files".

# Source Manuscripts & Items

## Item Statuses & Mapping

The project imports only region items from the current layout (alternate layouts remain inside the asset package and do not require manual mutual-exclusion management); the 0-based index in the package's `items.json` is the project item's `row_number`:

| Text Category | Initial Status | Notes |
|---|---|---|
| Framed text (`bubble`) | `NONE` | Enters batch translation directly; erasure patch is pre-generated |
| Unframed text (`unframed`) | `EXCLUDED` | Erasure patch is pre-generated, held aside pending visual ruling; preserves original image while disabled, and once QA confirms it is body text, fill in the translation directly and enable it |

## Content Selection

Whether to translate depends on whether the text serves an **informational function of the work itself**, not on character count or sentence completeness:

**Should Translate**:
- Character dialogue, monologues, and inner thoughts
- Onomatopoeia and sound effects inside speech bubbles (with a clear border or standalone white background)
- In-panel narration, time/location captions, comedic commentary, and gag warning boxes
- Chapter titles, as well as dedicated full-page or volume-opening character profiles and synopses
- Signs, screens, notes, and posters essential to advancing the plot, landing a joke, or understanding the scene
- Covers, UI textures, or main text on transparent backgrounds explicitly requested by the task

**Should Exclude (`EXCLUDED`)**:
- Magazine and publishing ephemera outside panel borders: running headers with series titles, margin character profile strips, page-margin editor blurbs, merch/tankobon/media-adaptation ads, social media calls-to-action, next-issue previews, copyright notices, and fiction disclaimers
- Unframed hand-drawn onomatopoeia, mimetic words, and atmospheric stylized lettering
- Cluttered tiny background text, page numbers, watermarks, scanlation marks, isolated furigana fragments, and unrecoverable OCR garbled text

Two-Stage Division of Labor:

- **Text Stage (Translation & Plain-Text Review)**: Perform only certain subtractions and leave `unframed` items disabled for now; for `NONE` bubbles, exclude only ads, page numbers, and OCR garbled text that can be 100% confirmed from source text alone—translate all other complete sentences, warning notices, and in-bubble onomatopoeia first.
- **Visual QA Stage**: Check page-by-page against the "untranslated unframed source list" and full-page side-by-side comparison sheets to make two-way rulings—set already-translated items that belong to excluded categories back to `EXCLUDED`; for in-panel unframed narration, inner thoughts, commentary, titles, location labels, and plot short phrases, verify their position and enable/translate them directly without exception—**never sweepingly skip them merely for being "unframed"**, and never enable items by character count alone without checking the image.

## Text & Layout Rules

- **Unframed Text**: By default wraps automatically within the bounding area of the OCR group (avoiding adjacent regions); stroke-level erasure patches are pre-generated, so adjust masks only when residual characters, over-erasure, or insufficient coverage occur.
- **Line Breaks & Spaces**:
  - Do not manually insert line breaks in translations by default; let the layout engine wrap lines automatically. Use explicit `\n` only when fixed line breaking is needed for titles, promo boxes, etc. (a single `\n` moves immediately to the adjacent column while keeping top-edge alignment; a blank line `\n\n` inserts an empty column and splits the text group).
  - Preserve explicit spaces in translations rather than using spaces in place of punctuation or line breaks; whitespace-only translations are treated as empty translations, which erase original text without drawing new text during rendering.
- **Punctuation & Vertical Text Symbols**:
  - Use punctuation naturally within sentences according to the target language; if the source text ends without a period or comma, do not add one at the end of the translation either.
  - Consecutive question/exclamation marks in vertical text automatically use tate-chu-yoko (up to 3 per group occupying one character cell); write translations normally.
- **Connected Bubbles**: Read through the context following the reading flow to ensure semantic coherence.

# Write-Back & Verification

## Write-Back & Rendering

After submitting changes, call `generateFiles()` in the same `workspace_run` to obtain the full-volume write-back snapshot, then call `image.render(options)` by stage for `.image` assets in `writeback.files`:

| Field | Required | Description |
|---|---|---|
| `asset_path` | Yes | Asset path in the project ending in `.image` |
| `source` | Yes | Source manuscript projection directory, typically `sources/<asset_path>` |
| `input` | Yes | Full-volume write-back file `items.json` generated by `generateFiles` |
| `output` | Yes | Output directory for this rendering run (must not already exist) |
| `mode` | No | Output mode: `"qa"` (QA comparison sheets and report only), `"deliver"` (monolingual translated images, bilingual comparison sheets, and report only), `"all"` (default, generate all) |
| `pageIds` | No | Array of target `pageId` values; when specified, outputs only those pages; when omitted, renders the entire volume |
| `fontSizes` | No | Temporary font size overrides `[{ pageId, regionId, fontSize }]` |

Choose `mode` by stage:

- **Batch QA / Selected-Page Recheck**: Pass `mode: 'qa'`, returning `{ qa_path, report }`; after local fixes, pass the affected `pageIds` to output to a separate preview directory.
- **Final Full-Volume Delivery**: After all QA passes and final changes are submitted, omit `pageIds` and pass `mode: 'deliver'`, returning `{ output_path, bilingual_output_path, report }`.

```js
import path from 'node:path';
import { generateFiles } from '@lg/project';

const image = await import(new URL('scripts/image.mjs', base_url).href);
const generated = await generateFiles();

// Pass mode: 'qa' for batch QA; after all QA passes, switch to mode: 'deliver' and output to a separate directory for final delivery
for (const asset of generated.writeback?.files ?? []) {
  if (!/\.image$/iu.test(asset)) continue;
  await image.render({
    asset_path: asset,
    source: path.join('sources', asset),
    input: path.join(generated.writeback.input_path, asset, 'items.json'),
    output: path.resolve('work/image/qa', asset),
    mode: 'qa',
  });
}
```

`report.path` points to `report.json`. Each item in `files[].entries[]` contains `regionId`, `row` (corresponding to project item `row_number`), `kind` (`bubble`/`unframed`), `output` (`translated`/`original`), plus `fontSize` (in source-image pixels) for succeeded items and `reason` for failed items.

## Batch Visual QA

Verify group by group in **batches of no more than 10 pages** according to `files` in `report.json` and persist progress to disk (when calling `ws.emitImage`, do not lower `maxEdge` lest small text become blurry; send multiple images in the same batch concurrently with `await Promise.all(files.map((file) => ws.emitImage(file)))`):

1. **Screen the Report & Build Mapping**: Align `item_id`, `src`, `dst`, and `status` in the project snapshot by `row`, and list three required checklists:
   - Failed items with `reason`.
   - Items with abnormally small `fontSize` (noticeably below the page median font size or `<= 12`); when inspecting the image, distinguish normal small-print notes from regions squeezed by narrow frames that need translation or line-break adjustments.
   - `row`, `regionId`, and `src` source text of untranslated unframed items (`kind === "unframed"` and `output === "original"`), to avoid missing in-panel unframed body text.
2. **Full-Page Side-by-Side Inspection**: Open the full-page left-original / right-translated comparison sheet corresponding to `qa_path`, and review in order:
   - **Translation Scope (Priority)**: Cross-check "Content Selection" and the untranslated unframed list to exclude mistranslated ephemera and record in-panel unframed body text to enable and translate.
   - **Marker Boxes, Layout & Paneling**: Check yellow boxes (untranslated/pending), red boxes (erasure or layout failure), abnormal font sizes, bad line breaks, border overflows, and multi-bubble merged layouts.
   - **Erasure & OCR**: Check residual characters, screentone damage, smearing, transparent edges, and OCR errors, omissions, or cross-boundary merging.
3. **Batch Fixes & Recheck**:
   - Enabling unframed body text, excluding ephemera, and adjusting translations or line breaks are pure item changes that **do not require modifying the `.image` package**; after full-volume inspection, submit one combined `items.updates` batch, then run a `mode: 'qa'` selected-page recheck on the affected pages.
   - Enter "Exception Repair Branches" only when residual edges/characters, insufficient masks, missed detections, `erase_failed`, bubble splitting/merging, or fixed font size/text color adjustments are needed; likewise batch all edits once per asset and replace it, avoiding repeated package replacements.
   - After finishing each batch or volume recheck, update `work/image/qa-progress.json` (e.g., `{ "checked": 20 }`) so interrupted runs resume from the unchecked batch.
4. **Final Image Output**: After all assets pass review and final changes are submitted, run one full-volume render with `mode: 'deliver'` for delivery.

## QC Quick Reference

| Observed Visual Symptom | Root Cause | Action |
|---|---|---|
| Translated region belongs to an excluded category | Non-target region was translated by mistake | Set item to `EXCLUDED` to restore the original image |
| Translatable unframed body text or clue is untranslated | Placed in `EXCLUDED` on import | Fill in translation directly via `items.updates` and set to `PROCESSED`; use `editRegions` only for residual text or `erase_failed` |
| Yellow box shown and image still displays source text | Item is in untranslated state | Translate if it should be translated, or set to `EXCLUDED` if not |
| Red box keeps original image and reports `layout_no_fit` | Text does not fit in layout | Adjust line breaks, tighten translation, or test font sizes; split complex connected bubbles |
| Font size too large/small, or abnormal breaks/top misalignment | Auto-layout does not match bubble shape | Adjust line breaks, translation, or fixed font size per "Fine-Tuning Font Size, Layout & Text Color" |
| Translated text color clearly clashes with original image | Strong glow or complex background interfered with color sampling | Fix `textColor` per "Fine-Tuning Font Size, Layout & Text Color" only when clearly distorted |
| Oversized bubble clipped, residual edges/text, illustration eaten, or `erase_failed` | Incomplete mask, insufficient expansion, complex background, or un-erased legacy package | Call `inspectPage` (as needed) + `editRegions` per "Region Masks, Supplemental Erasure & Missed-Region Registration" |
| Translatable body text visible on page with no corresponding item | Missed by OCR and segmentation | Call `inspectPage` + `editRegions` (`create`) per "Region Masks, Supplemental Erasure & Missed-Region Registration" and translate |
| Multiple bubbles or cross-panel text laid out together | Region was not partitioned for layout | Split and translate per "Splitting & Merging Bubbles with Known Cell Boundaries" or "Repartitioning Cell Boundaries & Repackaging" |
| Obvious OCR errors/omissions or cross-boundary merging | OCR recognition deviation | Fix the item translation or source text; when ads merge with body text, keep body text or split/exclude as needed |

## Exception Repair Branches

### 1. Splitting & Merging Bubbles with Known Cell Boundaries

**Principle: Favor splitting**. Whenever the image clearly shows multiple bubbles while text is piled into one side, always split:

- Call `image.splitBubble(preparedDir, { pageId, regionId })` (in rare cases when merging back into a whole bubble, use `image.mergeBubble`); passing either the whole-bubble ID or any sub-cell ID as `regionId` locates the same group.
- Returns `{ status: "prepared" }`: Call `image.pack(preparedDir, 'work/image/book.image')` to repackage, submit the replacement via `files.replaces` per `project-operation` (translations are inherited automatically by physical region), fill in newly surfaced `NONE` items, and run a selected-page recheck.
- Returns `{ status: "repartition_required" }`: No preset correspondence exists; proceed to "Repartitioning Cell Boundaries & Repackaging".

### 2. Repartitioning Cell Boundaries & Repackaging

Execute when `repartition_required` is returned, existing cell partitioning is wrong, or merging back is needed without a preset whole bubble:

1. Call `image.inspectGroup(scanDir, { pageId, group }, previewPath)` to generate a full-page numbered diagram, and read the OCR box IDs from the returned `lines`.
2. Group each OCR box into exactly one group in reading order (to merge back into a whole bubble, put all into the same group), and call `image.repartitionAndPack(scanDir, { pageId, group, parts: [{ textBoxIds, translate: true }, ...] }, preparedDir, outDir, archivePath, { device })` to package in one step.
3. Submit the replacement via `files.replaces`, fill in translations, run a selected-page recheck with `mode: 'qa'`, and continue keeping `scanDir` and the latest prepared directory until QA completes.

### 3. Region Masks, Supplemental Erasure & Missed-Region Registration

Based on the existing prepared directory (does not depend on `scanDir`), supporting batch editing and packaging across multiple pages in one call:

| Repair Scenario | Core Parameters | Notes |
|---|---|---|
| Supplemental erasure or changing erasure mode | `{ pageId, regionId, erase: "auto" \| "contour" }` | Used for `erase_failed` in legacy packages or downgrading smeared complex screentones to `"contour"` ring fill (passing a whole-bubble ID automatically expands to all sub-cells) |
| Incremental mask expand/crop/replace | `{ pageId, regionId, mode, target?, polygons, erase? }` | Prefer `"add"` for `mode` (also `"remove"` / `"replace"`); `target` defaults to `"both"`, pass `"erase"` only for cleaning residual edges, or `"layout"` only for tightening layout; must pass a physical region ID (sub-cell ID for partitioned bubbles) |
| Registering a missed region | `{ pageId, create: { kind, direction, message, polygons, erase? } }` | `kind` is `"bubble" \| "unframed"`, `direction` is `"vertical-rl" \| "horizontal-tb"`; only this branch adds new items to `items.json`, and new IDs appear in the returned `created` |

- **Locate Before Plotting Points**: Switching erasure mode alone needs no preview image; when plotting polygons (`0~1000` normalized coordinates; 4 points form a rectangle), first call `image.inspectPage(preparedDir, { pageId, regionIds }, previewPath)` to output a full-page graduated outline image (green = layout, magenta = erasure), and combine the returned `regions[].boxNorm` (`[x1, y1, x2, y2]`) with the ruler ticks to refine coordinates.
- **Batch Submission**: Collect all geometric edits for this asset and call `image.editRegions(preparedDir, edits, outDir, archivePath, { device })` once to package, replace the asset via `files.replaces`, translate newly added items, and run a selected-page recheck with `mode: 'qa'`; for subsequent maintenance, use the latest returned `directory`.

```js
const edited = await image.editRegions(
  preparedDir,
  [
    { pageId, regionId: 'r0008', erase: 'contour' },
    {
      pageId,
      regionId: 'r0004',
      mode: 'add',
      target: 'both',
      polygons: [[[4, 710], [240, 710], [220, 965], [4, 965]]],
    },
  ],
  'work/image/edited',
  'work/image/edited.image',
  { device },
);
```

### 4. Fine-Tuning Font Size, Layout & Text Color

- **Layout & Font Size**: Adjust explicit line breaks or tighten translations first and run a selected-page recheck with `mode: 'qa'`; if a fixed font size is still needed, use `fontSize` from `report.json` as the baseline, pass `pageIds`, `mode: 'qa'`, and `fontSizes` (positive integer in source-image pixels `>= 4`, or `null` to restore automatic sizing) to `image.render` for batch trial rendering, and once satisfied, persist with `image.setFontSizes(preparedDir, [{ pageId, regionId, fontSize }])`.
- **Text Color Correction**: Color sampling runs automatically during preparation; only in cases of clear distortion such as strong glow causing stroke-color mis-sampling or two-state button graphics, fix using `image.setTextColors(preparedDir, [{ pageId, regionId, textColor: [r, g, b] }])`.
- After persisting modifications, call `image.pack(preparedDir, archivePath)` to repackage, replace the asset via `files.replaces`, and run a selected-page recheck.

# Delivery Notes

- **Directory Layout**: The monolingual directory holds translated versions (`output_path`), and the bilingual directory holds bilingual side-by-side sheets (`bilingual_output_path`), each preserving relative asset paths; `report.json` and QA sheets are not written into delivery directories.
- **Full-Volume Delivery**: Deliverables must come from a full-volume render on the Latest Snapshot with `mode: 'deliver'` (or `'all'`) and `pageIds` omitted.
- **Reporting Essentials**:
  - Output directory paths for monolingual and bilingual versions, total page count, and region statistics (taken from the full-volume `report.json`)
  - Page-by-page listing of untranslated, erasure-failed, or render-failed region IDs along with reported reasons
  - Visual QA coverage, translation scope adjustments (enabled and excluded item counts), and exception repairs; if rendered images could not be inspected due to environment constraints, state so truthfully
