---
name: media
description: Must be loaded before translating, reviewing, analyzing, or modifying audio/video files (including .media files)
---

This skill provides local audio/video recognition, on-screen text recognition, dialogue verification, subtitle rendering, and audio-only bilingual video generation. The skill package is self-contained with model download, local inference, FFmpeg, and video-rendering scripts; the application provides project snapshots, the shared model directory and resource leases, and `@lg/media` package contract validation.

Stage Exception: Items already brought into conversation context (on-screen text, dialogue revised during read-through, and dialogue adopted from supplemental checking) are translated together during Import Preparation; see "Translate-on-Recognition".

Recognition targets follow three principles: no missed or fabricated lines, with timestamps tightly aligned to speech; dialogue comes from local ASR, and segments that cannot be resolved are handed to the video model for supplemental checking after user confirmation; on-screen text that viewers need to read is kept separately, located by local detection and then recognized by you from the images.

Distinguish the material branch by `video` returned from `media.inspect(source)`, not by file extension (audio containing cover art still belongs to audio-only):

| Branch | Condition | Recognition Scope | Deliverables |
|---|---|---|---|
| Video | `video !== null` | Dialogue and on-screen text | Translated ASS, bilingual ASS |
| Audio-only | `video === null` | Dialogue only; skip all visual steps | Translated ASS, bilingual ASS, MP4 with burned-in bilingual subtitles |

# Mandatory Execution Rules

Zooming in does not restore missing details and instead loses image composition and context; strictly prohibit script-based slicing or local cropping/zooming. When a sprite sheet is unclear, inspect the existing `text/<id>.jpg` directly or capture a full video frame at `at`; if still illegible, abandon it.

# Source Inspection

After preparing dependencies, first run `media.inspect(source)` to determine the branch, then process according to stream info:

- **Text subtitle streams**: When present, first confirm with the user whether to extract subtitles directly instead (direct extraction is recommended first to avoid time-consuming local recognition); once confirmed, export with `media.ffmpeg(args)` and import per `project-operation`.
- **Multiple audio tracks**: When present, list each track's index, language, and channel layout and ask the user to choose the target track; `track` is the 0-based index into `audio` returned by `inspect`.
- **Source language**: When audio tracks are present, supports Chinese, English, Japanese, Korean, Arabic, German, French, Polish, Spanish, Italian, Portuguese, and Vietnamese (12 languages) plus `ALL` auto-detection; any other language causes `prepare` to error—inform the user directly that dialogue recognition is not supported for that language.

# Import Preparation

## Environment & Device

For standard entrypoints, dynamically import sibling scripts from `base_url` returned by `read_skill`:

```js
const media = await import(new URL('scripts/media.mjs', base_url).href);
const recognize = await import(new URL('scripts/recognize.mjs', base_url).href);
```

Install shared dependencies using the pinned version manifest provided by `media.mjs` (audio-only video rendering does not require recognition models):

```js
import { npm } from '@lg/npm';
import { uv } from '@lg/uv';

const media = await import(new URL('scripts/media.mjs', base_url).href);
await npm.run(['install', '--save-exact', ...media.NPM_DEPENDENCIES]);
await uv.run(['add', ...media.PIP_DEPENDENCIES]);
await media.prepare_models();
```

- Ignore npm warnings about blocking `onnxruntime-node` install scripts; do not approve them.
- `media.missing_models()` returns an array of relative file paths for missing models; `media.prepare_models()` downloads, verifies, and supports resumable downloads under the shared `models` lease.

Preparation order:

1. Check dependencies against the manifest in a standalone call (version mismatches also count as missing); when recognition or detection is needed, also call `media.missing_models()`.
2. Fill missing dependencies in a standalone call; before preparing recognition models for the first time, inform the user that the download size is about 500 MB and can be reused afterward.
3. Call `media.inspect(source)` to determine the branch, and handle subtitle streams and audio tracks per "Source Inspection".

### Device Fallback & Rerun

At task start set `device = 'gpu'`, and pass `device` explicitly to `prepare`, `scan`, and `refine`. Dialogue recognition always runs on CPU without occupying the GPU lease, while video on-screen text detection and time refinement use GPU and acquire the shared `gpu` lease internally (non-reentrant; callers must not request it again):

- **Lease queuing**: When multiple projects use the GPU concurrently, tasks queue for the shared lease and may produce no output for an extended period. Queuing or waiting timeouts do not constitute a script hang or `DeviceFailure` and must not trigger fallback.
- **GPU fallback**: Only on the first actual caught `media.DeviceFailure`, perform fallback:
  1. Inform the user: "GPU acceleration is unavailable; this task has switched to CPU mode and processing will be slower."
  2. Set `device = 'cpu'` and rerun the failed step with the same work directory and arguments (any branch already completed by `prepare` will be reused automatically).
  3. Use CPU consistently for the remainder of the current task without repeating the notice.
- **Parallel double failure**: If both branches of `prepare` fail simultaneously, an `AggregateError` is thrown; fall back and rerun only when every item in `errors` is a `DeviceFailure`.
- **Other errors**: Handle model, input, environment, and resource-closure errors according to their actual errors; if CPU fails, report the cause directly without switching back to GPU.

| Rerun Scenario | Invocation | Notes |
|---|---|---|
| Rerun dialogue / visual detection | `media.prepare(source, workDir, { track, language, device, rerun: ['speech'] \| ['text'] })` | Omitting `rerun` reuses existing results and preserves existing `items.json` |
| Rebuild visual detection | `media.scan(workDir, { device })` | Video only; rebuilds cropped images and `text`, and new region IDs may change |
| Recalculate visual timestamps | `media.refine(workDir, rowNumbers, { device })` | Video only; refines specified `screen` rows |

## Local Recognition

Call `media.prepare(source, workDir, { track, language, device })`, taking `language` from `source_language` in `project_meta.json`:

- Local dialogue recognition and visual detection run in parallel without calling paid models; long videos or 4K footage can take several minutes—inform the user before starting.
- Resume after interruption using the same arguments; already-completed branches are reused automatically.
- When `items.json` is absent, `asr` is automatically converted to `dialogue`; an existing `items.json` is preserved as-is (including an empty array). When `asr` is `[]`, inform the user truthfully without fabricating items.

## Dialogue Verification

Shared by video and audio-only:

1. Read through `asr`, paying attention to homophone typos, katakana proper nouns, and sentence segmentation.
2. Revise dialogue: split or merge sentences using cut points from `asr[].tokens` and align tightly to speech intervals; edit line by line in context without running global regex replacements; for video, use hard-coded subtitles as secondary evidence.
3. Call `recognize.check(workDir)` to inspect clues until every clue has an explanation or no further evidence is available.
4. Summarize intervals that ASR cannot resolve (`uncovered` intervals with empty `asr` where dialogue cannot be ruled out, or segments that make no sense and cannot be corrected from existing evidence), and propose them before packaging per "Video-Model Supplemental Check".

| `recognize.check()` Field | Meaning & Inspection Focus |
|---|---|
| `invalid_rows` | Row numbers with invalid structure or timestamps; must be fixed before packaging |
| `uncovered` | Speech intervals where at least 1 second is not covered by `dialogue`, shaped `{ start, end, asr }`; non-empty `asr` usually indicates missed lines or time offsets, while empty `asr` may be singing, shouting, noisy overlap, or non-dialogue audio |
| `unsupported` | `dialogue` row numbers with no speech in their time range, possibly from fabrication, timestamp misalignment, or short lines missed by VAD |

Verification constraints:

- Rely primarily on `speech`, `asr`, and `recognize.check()`; silence or volume detection is only for auxiliary locating, as energy level alone cannot prove whether dialogue exists.
- Keep local ASR limitations in mind: homophone typos, katakana proper nouns, digits normalized by pronunciation, missed lines in multi-speaker chatter, short lines missed by VAD, 5.1/7.1 listening only to the center channel, and no speaker diarization.
- Correct obvious homophone typos only using readings already supported by ASR, hard-coded subtitles, and on-screen text; do not stretch subtitles merely to clear warnings (overlapping lines are allowed when multiple speakers talk simultaneously).
- The `items.json` index is `row_number`; when adjusting only timestamps or styling, keep the source text and order unchanged so translation inheritance is not broken.
- When revising dialogue, form and stage translations for items already in conversation context per "Translate-on-Recognition".

## On-Screen Text Recognition

Executed for video only; skipped for audio-only:

1. Call `media.sheets(workDir)` to generate sprite sheets, returning `[{ file, ids }]`; inspect them in batches of up to 10 images concurrently using `await Promise.all(batch.map(({ file }) => ws.emitImage(file)))`, judge each region, and form translations per "Translate-on-Recognition".
2. After writing `screen` items, call `media.refine(workDir, rowNumbers, { device })` to refine start/end timestamps (the window is 1 second before and after each original boundary; fix clearly offset timestamps first before refining), writing results back to `items.json`; `unresolved` items keep their original timestamps and should be checked against the original video.

Judgment scope covers titles, title cards, signs, nameplates, documents, news tickers, as well as bubbles, narration, inner monologues, onomatopoeia, and mimetic words in motion comics; judge vertical, tilted, decorative fonts, and tall narrow text boxes equally:

| Observed Content | Handling |
|---|---|
| Legible on-screen text carrying information | Write as `screen` with `box` from the region, initially using the region's start/end timestamps |
| Dialogue hard-coded subtitles, or bubbles matching the actual spoken dialogue in the same segment | Use as secondary evidence to fix `dialogue` without writing a separate `screen`; line breaks may follow it, while timestamps follow ASR |
| Bubbles containing unspoken parts, or standalone narration | Keep an independent `screen`; nearby audio is not a reason to drop it |
| Screen text and voiceover express partially different meanings | Judge separately by actual information rather than deduplicating solely on similar words or overlapping timestamps |
| Onomatopoeia and mimetic words | Visual presence is sufficient evidence—write `screen` even with no sound; never fabricate when there is sound without text |
| Channel logos, watermarks, meaningless background text, purely decorative graphics, textless action lines, false positives | Ignore |

Image-inspection and frame-capture notes:

- Determine reading order from language, bubbles, and layout; detection IDs are only for locating and OCR is only for region partitioning—take source text from the cropped image and skip false positives directly.
- Cross-check adjacent frames for text swaps and cross-region merging; do not deduplicate different occurrences of the same text (such as two occurrences of "BAM" in the same frame) solely by string matching.
- When capturing full frames, use `media.ffmpeg()` on the source file returned by `media.locate(workDir)`; when abandoning an illegible item, record its position and reason instead of guessing.
- 1 fps detection may miss text shorter than 1 second; when quick flashes, transitions, or missing narrative clues occur, capture frames locally for supplemental checking rather than scanning the entire video frame by frame.
- If image viewing is unavailable, stop inspecting images and inform the user that on-screen text was not recognized; dialogue and positioning avoidance are unaffected.
- Japanese variety-show telop (on-screen editorial captions) are often used for emphasis or summarization—judge them as `screen` rather than replacing dialogue; official hard-coded subtitles may also be abridged versions. Hard-coded subtitles in the target language are not written into `message`, though rendering will still avoid them automatically.
- Region start/end timestamps have roughly 1 second of error; for dialogue appearing only in hard-coded subtitles, start with the region timestamps and align to the nearest speech-interval boundaries.

## Video-Model Supplemental Check

The audio/video sub-model is used to re-recognize intervals that ASR cannot resolve (audio-only inputs are automatically padded with black frames and sent as video). **This step (including paid retries for empty outputs or truncated intervals) incurs model charges and must be confirmed by the user before sending requests.**

- Extend intervals to sentence boundaries, and merge nearby intervals into a single segment.
- When proposing, list each segment's time range, reason, and estimated request count in the message body first, then ask the user to confirm the supplemental check scope (keep options brief); deliver rejected intervals as Pending items.

1. `recognize.request(workDir, { prompt, ranges })`: Clips `ranges` (`[{ start, end }]` in full-media time, up to 210 seconds per segment) and writes the request manifest, returning `request_file`.
2. `batch_llm_request({ model_usage: "media", request_file })`: Submits batch recognition.
3. `recognize.read(workDir, result_file)`: Converts timestamps to full-media time and writes `candidate`, returning per-interval row counts, invalid row counts, and failed intervals.
4. After reviewing candidates, call `recognize.apply(workDir, candidate, ranges)` to replace `dialogue` within the intervals (`screen` remains unchanged); stage translations for adopted dialogue per "Translate-on-Recognition".

Baseline prompt (output format is the `read` parsing contract; language comes from `project_meta.json`, timestamps are relative seconds within the segment; when speaker distinction is needed, you may request a string field `name`):

```text
Transcribe the dialogue actually spoken in this video segment. Language: {source_language}.
Output one JSON object per line, with no code blocks or commentary:
{"start":seconds,"end":seconds,"kind":"dialogue","message":"source text"}
- start and end are seconds relative to the start of this segment, rounded to two decimal places, sorted by start.
- One sentence per line; keep each line within 7 seconds and 30 characters where possible, splitting long sentences at natural pauses.
- Transcribe faithfully without summarizing, polishing, or extrapolating. Mark unintelligible portions as [?]. Transcribe negations, numbers, and personal names verbatim as spoken.
- Output nothing if there is no speech.
```

- `succeeded` only indicates the call completed; do not pass empty outputs or truncated intervals to `apply`, and obtain user confirmation again before any paid retry.
- Black-frame videos for audio-only may produce trailing segments beyond the audio duration—check generated files if duration looks abnormal; after review completes, clean up diagnostic materials for the corresponding attempt directory while keeping evidence from other batches.

## Translate-on-Recognition

Form translations directly for items already brought into conversation context. Also translate together when the user only asks to import or recognize, unless the user explicitly requests no translation or source-only output, without asking separately.

- Before drafting translations, load `writing-guide`, read applicable terms per "Glossary" in `translation`, and take the target language from `target_language` in `project_meta.json`.
- Each translation must cover the full source text of that row; bubbles or hard-coded subtitles corrected into `dialogue` are written only when the translation covers the complete spoken line.
- Translate onomatopoeia and mimetic words in context; enter specific expressions into the Glossary per `glossary` only when stable reuse is needed.

## Packaging, Importing & Updating

Call `media.pack(workDir, 'work/media/<source-stem>.media')` to validate and package (preserving array order). Add new assets per `project-operation` on initial import, or submit updates with translation inheritance per "Updating Files" when reprocessing, checking packaged record counts against receipt item counts.

When Translate-on-Recognition produces translations, once source text is finalized, write them by final row number to `translations.json` (each entry `{ row, message, dst }`), and write them into the project after import:

1. Locate the item in the Latest Snapshot by the receipt's actual `file_path` and `row_number`, and verify `src === message`.
2. Submit `dst` to `ws.contract.changes.items.updates.path` using the current `item_id` and `fp` per `<workspace_contract>` (submit even when source and translation are identical).
3. Verify the receipt and Latest Snapshot to confirm recognized, written, Pending, and failed counts; confirm bilingual import only after both source text and translations are stored in the project.
4. When further translation is needed, hand the remaining `NONE` items of this asset in the Latest Snapshot to `translation` as a scoped target.

Recovery & inheritance: If translation submission fails or `fp` becomes invalid, keep the asset and `translations.json`, re-read the snapshot, and resume unwritten rows (re-evaluate correspondence for rows whose source text changed instead of overwriting by old row numbers); if `translations.json` is lost, rebuild evidence from source manuscripts and the original media file rather than bulk-overwriting inherited or user-revised translations.

# Source Manuscripts & Items

## Asset Package & Work Directory

`.media` is a ZIP container storing recognition evidence and subtitle source text without the original media file; all timestamps are in full-media seconds (zero point aligned with audio). Generating subtitles requires only the package, whereas generating rendered video also requires the original media file.

| Package Member | Description |
|---|---|
| `media.json` | Original file identity `source`, dialogue evidence `speech`/`asr`, video 1 fps on-screen text intervals `text`; `pack` accepts only formal manifests with all branches settled |
| `items.json` | `dialogue` or `screen` records (array index is `row_number`), with non-empty text and timestamps within duration; `screen` is video-only and may include normalized `box` |
| `render.mjs` | Optional custom rendering script pinned at the user's request |

Temporary materials inside work directory `work/media/<asset-name>/` that are not packaged: `translations.json`, `text/<id>.jpg`, `sheets/`, `recognition/`.

## Script Entrypoints & Custom Overrides

| Script | Public Entrypoints | Purpose |
|---|---|---|
| `scripts/media.mjs` | `NPM_DEPENDENCIES`, `PIP_DEPENDENCIES` | Pinned dependency manifests |
| | `missing_models`, `prepare_models` | Check and prepare recognition models |
| | `describe_package`, `unpack` | Get current package field schema; safely unpack legacy packages |
| | `inspect`, `ffmpeg` | Read media metadata; run FFmpeg tasks such as frame capture and subtitle extraction |
| | `prepare`, `scan`, `sheets`, `refine` | Local dialogue & on-screen text recognition, sprite sheets, timestamp refinement |
| | `locate`, `relink`, `pack` | Locate or relink source media, validate, and package |
| `scripts/recognize.mjs` | `check`, `request`, `read`, `apply` | Dialogue verification and video-model supplemental checks |
| `scripts/render.mjs` | `render` | Default ASS rendering |
| `scripts/visualize.mjs` | `visualize` | Audio-only: generate visualized MP4 from bilingual ASS |

- **Call Boundaries**: Import standard audio/video operations from this skill's `scripts/media.mjs` and audio-only visualization rendering from `scripts/visualize.mjs`; `@lg/media` provides only package contract validation and `describe_package()`.
- **Custom Overrides**: When overriding the `media` skill, include all sibling `.mjs` and `.py` scripts together with the background asset `assets/audio-background.webp` in the skill directory; video resolution is determined jointly by the background image, subtitle styles, and that package's `visualize.py`.
- **FFmpeg Fallback**: Prefer business entrypoints; when direct invocation is genuinely needed, use `media.ffmpeg(args)` (the built-in wrapper adds `-hide_banner` and `-nostdin` automatically). Filter diagnostic output before limiting length, and write large outputs to a file:

```js
const diagnostic = await media.ffmpeg(args);
console.log(diagnostic.split(/\r?\n/u).filter((line) => line.includes('silence_')).join('\n'));
```

## Review & Maintenance

- **Reviewing Imported Assets**: Copy from `sources/<file_path>/` into a new work directory; for video without cropped images, call `media.scan(workDir, { device })` using the same `device` to rebuild (new region IDs and boxes are valid only for this session).
- **Relinking Source Files**: When `media.locate(workDir)` errors, ask the user for the new path per system instruction "Local Sources" (do not search for same-named files on your own); once obtained, call `media.relink(workDir, newPath)` to verify duration, video dimensions, and audio tracks and update `source`. Imported assets must be repackaged and submitted per "Updating Files".
- **Normalizing Legacy Packages**: After `media.unpack(source, newWorkDir)`, use `media.describe_package()` to compare fields and rebuild `media.json` and `items.json`, then run `media.pack()`; leave fields that cannot be reliably recovered as Pending rather than guessing defaults.

# Write-Back & Verification

## Subtitle Rendering

After calling `generateFiles()`, import `render({ source, input, translated, bilingual })` from `scripts/render.mjs` to write ASS files sharing the source filename stem, staging them under `work/` first: `source` is the package directory under `sources/`, `input` is `<writeback.input_path>/<file_path>/items.json`, and `translated` and `bilingual` are output paths.

- When the package contains `render.mjs`, read and inspect its source code first before adapting it; generate subtitles solely from write-back inputs rather than rebuilding from `asr` or stale `translations.json`, and render untranslated items faithfully as-is.
- **Video Default Layout**: White text, black outline, zero drop shadow; dialogue centered at bottom (source text first in bilingual mode); on-screen text with `box` avoids the source box by placing below first and above second, or prioritizes legibility when neither side has room; on-screen text without `box` is centered at top.
- **Audio-Only Default Layout**: Laid out at 1920×1080 with dark text centered at bottom, bilingual translation on top and source text below (source text in a smaller font size), showing only one line when source and translation are identical; long lines wrap to screen width and shift upward together without overlapping.
- **Custom Styling**: Copy `render.mjs` to `work/` to modify (keep the export signature unchanged); when pinning is required, place it in the work directory, repackage, and submit per "Updating Files".

## Audio Bilingual Video Generation

For audio-only assets, after both ASS files pass deliverable verification, generate a bilingual MP4 by default (independent of the project and ASS files; if it fails, simply rerun this step):

```js
const { visualize } = await import(new URL('scripts/visualize.mjs', base_url).href);
const result = await visualize({
  source: packageDir,
  bilingual: bilingualAss,
  fonts: ws.fontsDirectory,
  output: 'work/media/<source-stem>.mp4',
});
```

- `source` is the package directory or work directory containing `media.json`.
- Inform the user of expected duration before starting long audio; render multiple assets serially one after another.
- When the original media file is missing, run `relink` in the work directory copy and retry; if still unavailable, deliver the two ASS files first and explain. Instrumental audio without dialogue can also be rendered (with empty subtitles).

# Delivery Notes

- **Directory Layout**: The monolingual directory holds translated ASS files, and the bilingual directory holds bilingual ASS files and bilingual MP4 files, preserving relative asset paths; once file generation succeeds, do not re-verify file contents again.
- **Usage Tips**: Video subtitles auto-load when placed in the same directory with the same filename stem as the source video; audio videos already have bilingual subtitles burned in, so disable external subtitles during playback to avoid overlapping text.
- **Reporting Essentials**: State the recognition sources actually used (for local ASR, note that speakers are not diarized), the scope of verification performed, and any exceptions affecting use (such as audio-only tracks converted to AAC, Pending items, or incomplete items), and advise the user to spot-check playback and report issues with timestamps.
