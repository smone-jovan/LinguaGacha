---
name: pdf
description: Load before translating, reviewing, analyzing, or modifying PDF files.
---

Built-in parsers do not recognize PDF files; source manuscripts enter the project packaged as `.generic` assets via `generic-package`. Always load `generic-package` alongside this skill when handling PDF Generic Packages.

Stage exception: PDF translation requires judgment based on the original page layout, charts, and images; translate in groups of about `5` pages directly in the current conversation (using the "In-Conversation Translation" branch of `translation` rather than calling `batch_item_translation`).

# Source Inspection

Determine the processing entry point based on the material form:

| Material Form | Identifying Features | Processing Entry Point |
|---|---|---|
| Raw `.pdf` file | Uploaded or local `.pdf` file outside the scope of built-in parsers | Extract pages and pack into `.generic` per "Import Preparation" |
| Formal PDF Generic Package | `.generic` asset whose unpacked directory contains `source.pdf`, `pdf.json`, `writeback.mjs`, and a non-empty `items.json` | Translate, review, modify, or write back directly under the current contract |
| Legacy static migration package | `.generic` asset whose unpacked directory contains `legacy-pdf.json` and an empty array `[]` in `items.json` | Read [Legacy PDF Migration Guide](references/migration.md) first to convert and backfill legacy translations |

After preparing dependencies, call `pdf.inspect(source)` to read the manuscript summary (`digest`), page count, page dimensions, rotation, page labels, and embedded text; when embedded text is sparse or pages appear scanned, sample representative pages with `pdf.renderPage`.

# Import Preparation

## Environment & Dependencies

PDF script entry points are dynamically imported from the `base_url` returned by `read_skill` for this skill. Before first use in any stage, call `missingDependencies()` to check for missing packages in the shared npm environment:

```js
import { npm } from '@lg/npm';
const pdf = await import(new URL('scripts/pdf.mjs', base_url).href);
const missing = pdf.missingDependencies();
if (missing.length) {
  await npm.run(['install', '--save-exact', ...missing]);
}
```

- When dependencies are missing, inform the user first that "first-time PDF processing requires downloading about 15–20 MB of npm dependencies, which will be reused across projects afterward", then run the installation.
- After installation completes, run scripts that depend on `mupdf` in the **next** `workspace_run` call (newly installed packages cannot be loaded within the same call).
- `@lg/pdf` exports only `printPdf(html)`, which lets the application host print static HTML to PDF bytes (without executing scripts or loading external resources); when low-level MuPDF objects are needed, use `import * as mupdf from 'mupdf'` directly.

## Preparation & Packaging

Call `pdf.prepareAndPack(source, output)` to read the source manuscript once, freeze `source.pdf`, generate one record per page, and pack them into a `.generic` package (containing `source.pdf`, `items.json`, `pdf.json`, `README.md`, and the write-back script):

```js
const pdf = await import(new URL('scripts/pdf.mjs', base_url).href);
const packed = await pdf.prepareAndPack('uploads/book.pdf', 'work/book.pdf.generic');
console.log(packed); // { output_path, pages, digest, ... }
```

- Normal pages save extracted text directly; the following two page types add a page marker so identical-text pages and cross-page empty translations remain distinguishable when replacing the source manuscript:
  - Pages without embedded text: `[PAGE N - NO TEXT]` (when a scanned page needs reference source text supplemented, replace the body using the original page image or OCR while keeping array order and avoiding identical body text with another page in the same document)
  - Pages whose body text duplicates another page in the same document: `[PAGE N - DUPLICATED PAGE]\n<extracted text>`
- After packaging, hand `packed.output_path` back to `project-operation` for inspection and submission.
- When replacing the underlying PDF manuscript, repackage and submit per "Updating Files"; changing the manuscript digest invalidates old `pdf-image:DIGEST/...` references.

# Source Manuscripts & Items

## Item Structure & Disposition

Formal PDF Generic Packages are unpacked under `sources/<file_path>/`, with the underlying manuscript at `sources/<file_path>/source.pdf` and the document digest in `digest` of `pdf.json`. `items.json` holds 1 record per source page in page order (`row_number === page - 1`; `page` is the 1-based source page number, while MuPDF page indices are 0-based).

- `[PAGE N - NO TEXT]` and `[PAGE N - DUPLICATED PAGE]` in source records are collision-prevention placeholder markers; **write only actual Markdown body text in translation `dst`, and neither translate nor copy these markers**.
- Source pages and output pages are independent: content attribution and coverage statistics are tracked by source page, whereas layout issues are located by output page; output page count and page numbers change with translation layout.

Four-state page disposition and write-back rules:

| Disposition | Project Item & Package Record | Write-Back Behavior |
|---|---|---|
| Output translation | `status: "PROCESSED"`, with complete final Markdown for this page in `dst` | Typeset and print at the source page's visible dimensions; adjacent translations with matching dimensions and background flow continuously, starting a new page when either changes |
| Cross-page takeover (merged page) | `status: "PROCESSED"`, `dst: ""` (empty string) | Skip printing; surrounding translations with matching dimensions and background continue flowing |
| Keep original page | `status: "EXCLUDED"` (preserve source text); unprocessed `NONE` items also keep the original page | Pass through the original page losslessly as vector content and end continuous flow |
| Omit original page | Set `omit: true` for that page in the package's `items.json`, repack and replace, and set the item to `EXCLUDED` | Do not output the page and end continuous flow |

- **Cross-page content attribution**: Paragraphs, tables, or captions spanning pages may be assigned as a whole to one page, with the remaining taken-over pages submitted as `dst: ""` and `status: "PROCESSED"`. When adjusting cross-page attribution, submit all affected items in the same batch so nothing is omitted or duplicated.
- **Modifying package-private config**: When adjusting `omit`, `background`, or `notes`, batch confirmed changes from the same stage together whenever possible and repack/replace once. Copy `sources/<file_path>/` to a new directory in `work/`, edit `items.json` (preserving `message` and array order), call `pack()` from `@lg/generic` to repack, and perform an in-place replacement via `files.replaces` (`inheritance_mode: "inherit"`) per `project-operation` so existing translations are automatically inherited.

## Grouping & Visual Translation

- Group in source page order, about `5` pages per group, keeping pages involved in cross-page paragraphs, tables, and captions in the same Work Unit.
- For multi-column layouts, tables, scanned pages, captions, formulas, or pages without embedded text, render the original pages and inspect them via `ws.emitImage`; view neighboring pages together for cross-page content.
- Each page's translation must cover body text, headings, lists, tables, numbers, units, captions, footnotes, and citations; set pages confirmed not to require translation to `EXCLUDED`, and keep items lacking decisive facts as `NONE` and record them as Pending.

## Reading Source Pages & Cropping

Choose the rendering entry point by page count, then inspect via `ws.emitImage` (region coordinates use the top-left corner of the rotated page as the origin at `scale = 1`, and `region.page` must match `page`):

- **Multi-page full-page overview**: Batch-render using `pdf.renderPages(source, requests)`, then send the batch concurrently with `Promise.all` calling `ws.emitImage`.
- **Single-page or local region crop**: Render with `pdf.renderPage(source, { page, scale, region? })`, calculating `scale` from a default long edge of `1920` and sending with default `ws.emitImage`.
- **On-demand high-resolution escalation**: Explicitly raise `maxEdge` only when extra-wide multi-region joins or ultra-dense full-page images remain illegible at the default size (render and send using the same `maxEdge`; upscaling cannot recover detail missing from the source).

```js
import { writeFile } from 'node:fs/promises';
const pdf = await import(new URL('scripts/pdf.mjs', base_url).href);
const source = 'sources/book.pdf.generic/source.pdf';

// Multi-page full-page overview: batch-render and inspect images concurrently
const info = await pdf.inspect(source);
const batch = info.pages.slice(0, 5);
const images = await pdf.renderPages(
  source,
  batch.map((page) => ({ page: page.page, scale: 1920 / Math.max(page.width, page.height) })),
);
const files = await Promise.all(
  batch.map(async (page, index) => {
    const file = `work/page-${page.page}.png`;
    await writeFile(file, images[index]);
    return file;
  }),
);
await Promise.all(files.map((file) => ws.emitImage(file)));

// Local region crop: preserve complete table rows, legends, and captions; default 1920 limit
const region = { page: 1, x: 40, y: 80, width: 400, height: 240 };
await writeFile(
  'work/detail.png',
  await pdf.renderPage(source, {
    page: region.page,
    region,
    scale: 1920 / Math.max(region.width, region.height),
  }),
);
await ws.emitImage('work/detail.png');
```

- When low-level structures such as fonts or coordinates must be extracted, use `import * as mupdf from 'mupdf'` directly, reuse the source manuscript bytes within the same script, and release `page`, structured text, and `document` in `try/finally`.
- To join multiple regions or annotate text on images, read [Region Joining & Annotation](references/image-tools.md).

## Markdown Translations & Resources

Each source page's Markdown compiles independently and supports headings, emphasis, lists, blockquotes, code, GFM table column alignment, callout blocks, KaTeX formulas, and numbered footnotes:

- **Embedded source images**: Write as `![Translated caption](pdf-image:DIGEST/PAGE/X,Y,WIDTH,HEIGHT)`. `DIGEST` must match `digest` in the package's `pdf.json`, and the region must lie within the bounds of the corresponding source page. Map, chart, and formula crops must retain necessary labels, scale bars, and legends, with translations for in-image text provided separately. Images edited in `work/` are for analysis only; formal translations accept only source-page region references.
- **Page background**: `background: { page, x, y, width, height }` recorded in the package references a clean decorative region of this source manuscript, covering the generated translation pages proportionally without taking up body space. Inspect the image first to confirm bounds before setting so residual text does not overprint body text.
- **Formulas**: Use `$...$` for inline math, standalone `$$` blocks on their own lines for display math, and `\$` for currency dollar signs. Fix formula compilation errors at the reported location; if a crop must be used instead, select a clear source region.
- **Callouts & footnotes**: Callouts support `> [!NOTE]`, `TIP`, `IMPORTANT`, `WARNING`, and `CAUTION`. Footnotes use `[^id]` and `[^id]: Content`; keep both the reference and definition within the same source page's translation, where they are output at the end of that page's translation with back-links.
- **Links & tags**: Links support `http(s)://`, `mailto:`, and in-page anchors `#heading-1`, `#heading-2` numbered in order of headings on the current source page. HTML tags and comments render literally; use Markdown syntax for line breaks.

# Post-Translation Check

After submitting translations during translation or review, call `generateFiles()` and run the source package's `writeback.mjs` to complete a full write-back (see "Write Back PDF"):

- If write-back reports errors, fix the corresponding items at the returned page number and position, resubmit, and run write-back again until it succeeds.
- Record the final generated output page count for delivery reporting.
- In translation-only workflows, verify only that write-back succeeds and check the output page count without inspecting rendered pages one by one; during review or delivery verification, inspect rendered images per "Visual Review & Common Issues".

# Write-Back & Verification

## Write Back PDF

Both preview checks and formal delivery use the source package's `writeback.mjs`, taking input from `<writeback.input_path>/<file_path>/items.json` returned by the current `generateFiles()` call:

```js
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { generateFiles } from '@lg/project';
const pdf = await import(new URL('scripts/pdf.mjs', base_url).href);

const generated = await generateFiles();
const asset = 'book.pdf.generic';
const directory = path.join('sources', asset);
const output = 'work/preview/book.pdf';
await mkdir(path.dirname(output), { recursive: true });

const { build } = await import(pathToFileURL(path.resolve(directory, 'writeback.mjs')).href);
const result = await build({
  directory,
  itemsPath: path.join(generated.writeback.input_path, asset, 'items.json'),
  output,
});
const output_pages = result.path === null ? 0 : (await pdf.inspect(result.path)).pages.length;
console.log({ output_path: result.path, output_pages });
```

- The parent directory of `output` must exist beforehand, and the output file itself must not yet exist (to prevent overwriting existing artifacts).
- Write-back checks source page numbers by position and resolves embedded images using the packaging-time `digest`; if all pages in the entire document are omitted or empty translations, it returns `{ path: null }`.
- For formal delivery filenames, strip the trailing `.generic` from the asset path (or confirm against `original_file_name` in `pdf.json`), then copy to the delivery directory per "Export & Delivery" in `project-operation`.

## Visual Review & Common Issues

During review, layout tuning, or final delivery verification, batch-render output pages with `pdf.renderPages` and call `ws.emitImage` concurrently via `Promise.all`—just as in "Reading Source Pages & Cropping"—to verify reading order and layout:

| Observed Issue | Action |
|---|---|
| Boxes, missing glyphs, or broken formulas | Check characters and formula source text, fix, and re-inspect rendering; where font or layout limits apply, record exact locations |
| Overly wide tables or clipped cells | Preserve data correspondence, split tables semantically with complete headers, and re-check pagination |
| Unclear image labels or incomplete crops | Zoom in on the source page to verify, and re-select a region containing complete legends, units, markers, and captions |
| Orphaned headings or separated captions and images | Reorganize the relevant Markdown content and re-inspect output flow |
| Background text overprinting or obscuring body text | Select a cleaner background region or remove `background`, repack and replace, then re-inspect |
| Cross-page omissions, duplicates, or misordering | Check source and taken-over items, fix all affected items in the same batch, and re-inspect the continuous flow segment |

Changes in translation length, page size, or background shift subsequent output pagination. After fixing, re-locate affected continuous flow segments and their transitions with kept original pages by source page identity, heading, or content snippet rather than reusing old output page numbers. If image viewing or the print host fails, preserve Work Materials and honestly state the unverified scope.

# Delivery Notes

- **Monolingual delivery only**: PDFs deliver monolingual results only; if the user explicitly requests a bilingual side-by-side PDF, arrange both source and translated text within the same translation during translation typesetting.
- **Preview boundary**: Do not include download links for preview PDFs generated during internal layout checks by default; provide the link only when the user explicitly asks to view or download the preview, labeled "Layout Preview".
- **Reporting points**: Formal PDFs are generated and delivered per "Export & Delivery" in `project-operation`; when reporting, state:
  - Delivery path, source page count, output page count, and counts by disposition (translated, empty-translation takeover, kept original page, omitted original page, Pending)
  - Visual review coverage and layout issues fixed
  - Remaining limitations or Pending items (e.g., uninspected page scope, missing-glyph locations, or zero output pages for the entire document)
