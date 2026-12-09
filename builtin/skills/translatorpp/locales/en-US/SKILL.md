---
name: translatorpp
description: Must be loaded before translating, reviewing, analyzing, or modifying Translator++ (T++, .trans, .tpp) project files.
---

Translator++ source manuscripts in the project are packaged into `.generic` assets via `generic-package`; load `generic-package` as well when handling T++ Generic Packages. If `project.gameEngine` corresponds to an existing engine skill (such as `rpgmaker`, `wolfrpg`, `renpy`, `tyrano`, `kirikiri`, or `unity`), load it alongside as needed to help determine control tokens, variables, and dependencies.

Both parsing and write-back rely solely on standard Node capabilities (JSON and `ZipBuffer` from `node:zlib`), requiring no additional dependencies.

# Source Inspection

Determine the processing entry point based on the material form:

| Material Form | Identification Features | Entry Point |
|---|---|---|
| Raw `.trans` file | UTF-8 JSON containing a `project.files` map; outside the scope of built-in parsers | Inspect structure, then package as `.generic` per "Import Preparation" |
| Raw `.tpp` project package | ZIP archive containing `autosave.json` and a staging directory, with the archive comment storing `{"id":"<projectId>"}` | Extract and read `autosave.json` to inspect structure, then package as `.generic` per "Import Preparation" |
| Formal T++ Generic Package | `.generic` asset whose unpacked directory contains the base manuscript (`source.trans` or `source.tpp`), write-back script, `README.md`, and `items.json` | Process or write back according to the locating instructions inside the package |
| Legacy migration package | `.generic` asset whose unpacked directory contains `source.trans` and whose `items.json` records contain `trans_ref` or `legacy_file_type` | Reuse existing items; handle write-back per "Write-Back & Verification" |

When inspecting the project JSON (the `.trans` body or `autosave.json` inside `.tpp`), first gather the file manifest, column headers, and a few samples, then confirm the following facts:

- **Effective file scope**: Process only actual game files in `project.files`; skip reference tables where `type === "reference"`, as well as `project.references` and `project.trash`.
- **Multi-column and effective-column rules**: `keyColumn` defaults to `0` (source text column). Translator++ reads and exports translations using **rightmost non-empty column precedence**, rather than determining the active column from the legacy initialization field `project.indexTranslation`; when reading legacy fields `indexOriginal` / `indexTranslation`, fall back to `0` / `1` if not a non-negative integer. Verify `colHeaders` and the non-empty distribution across columns to determine the source of existing translations and the target column for write-back.
- **Row-level parallel sidecar data**: Within a single file, `data`, `context`, `tags`, `parameters`, `cellInfo`, and `comments` align in parallel by `row_index`.
  - `context[i]` lists all occurrence addresses of that source text within the same file, used to distinguish dialogue, menus, comments, scripts, and resource paths.
  - `tags[i]` color-tag priority and semantics: **`aqua` has the highest priority**, indicating explicit forced translation (it must not be excluded by ordinary filtering even if identical to the source text); `red` (high-risk items such as paths, labels, or script parameters) and `blue` (comments or internal names) serve as default exclusion cues; `gold` is an auto-filter hint, and mixed-context rows also frequently carry `gold` to indicate that the row contains partially filtered contexts. Color tags are cues only and must be evaluated together with `context[i]` and text semantics.
  - `parameters[i]` has two mutually exclusive structures that must be distinguished first: elements containing `contextStr` / `translation` represent "per-context translations"; elements containing `start` / `end` / `enclosure` / `lineIndent` are parser locating parameters (e.g., KAG, Ren’Py) and **must never be modified**.

# Context Filtering for Common Engines

The address patterns below are `context` path formats specific to Translator++ exports for each engine. Prioritize checking against them when filtering translatable rows and mixed contexts:

## RPG Maker (`2k` / `2k3` / `rmjdb` / `rmxp` / `rmvx` / `rmvxace` / `rmmv` / `rmmz`)

| Scope or `context` Pattern | Decision & Rationale |
|---|---|
| `.js` plugin source files | High-risk overall; skip by default (allow only after inspection confirms pure display text) |
| `MZ Plugin Command` and non-`text` fields | Mostly plugin command names or program parameters; usually only fields containing `text` are display body text |
| `filename`, `/events/\d+/name`, `Tilesets/\d+/name`, `MapInfos/\d+/name`, `Animations/\d+/name`, `CommonEvents/\d+/name` | Resource filenames or editor metadata; not player-visible body text |

## WOLF RPG (`wolf` / `wolfrpg`)

Evaluate each individual `context` address in the following order (note that the index rules for `Database` and `CommonEvent*` are reversed):

| Priority | `context` Pattern | Decision & Notes |
|---|---|---|
| 1. Display whitelist | `/Database/stringArgs/0`, `/CommonEvent/stringArgs/1+`, `/CommonEventByName/stringArgs/1+`, `/Message/stringArgs/`, `/Picture/stringArgs/`, `/Choices/stringArgs/`, `/SetString/stringArgs/`, `/StringCondition/stringArgs/` | Player-visible text candidates: for `Database`, **`0` is translatable and `1+` is excluded**; for `CommonEvent*`, **`0` is excluded and `1+` is translatable** |
| 2. Explicit blacklist | `/Database/stringArgs/1+`, `/CommonEvent/stringArgs/0`, `/CommonEventByName/stringArgs/0`, `/name$`, `/description$`, `/Comment/stringArgs/`, `/DebugMessage/stringArgs/` | Internal identifiers, command names, editor remarks, or debug messages; skip by default |
| 3. Fallback paths | `common/` paths not matching the whitelist | Skip by default; verify together with semantics |
| 4. Cross-row database key exclusion | Any source text appearing in `/Database/stringArgs/1+` | **Identical entries** in `DataBase.json/types/\d+/data/\d+/data/\d+/value` **must also preserve the source text** (events depend on by-name table lookups) |

# Import Preparation

Prepare T++-specific members per the `generic-package` packaging contract:

- **Base manuscript**: Save as-is as `source.trans` or `source.tpp`.
- **Filtering and generating `items.json`**:
  - Skip rows with empty source text, `type === "reference"`, and technical rows confirmed not to be translated based on `context`, `tags`, and the corresponding engine rules.
  - Write `message` and an optional string `name` (omit when there is no character name) for each record; in private locating fields, record at least `file_key`, `row_index`, and the write-target strategy (such as target column index).
  - **Handling existing translations**: When the original file already contains partial translations, choose one of two modes per user goal—skip completed rows when only resuming untranslated content (keeping them as-is in the base manuscript during write-back); extract all rows when unified review or terminology verification is required, and after submitting the asset, backfill existing base-manuscript translations into project items as `dst` and `PROCESSED`.
  - **Handling mixed contexts**: When the same row appears in both display addresses and technical addresses, if that row's `parameters[row_index]` is not parser locating parameters, record the context indices that need isolation so per-context translations can be written during write-back; if it is parser locating parameters, do not modify `parameters`, and conservatively preserve the source text or evaluate the whole row with caution.
- **Recovery materials**: Include a reusable write-back script and `README.md` inside the package, documenting applicable skills (`translatorpp`, `generic-package`, and applicable engine skills), base manuscript format (`.trans` / `.tpp`), target column convention, locating fields, and mixed-context strategy.

# Source Manuscripts & Items

When understanding context, you can read `context`, `tags`, `parameters`, `lineBreak`, and `project.references` for the corresponding `file_key` and `row_index` in the base manuscript.

Legacy migration packages preserve historical item progress; the locating fields have the following meanings:

| Field | Meaning & Locating Method |
|---|---|
| `trans_ref` | `{ file_key, row_index }`, directly locating `project.files[file_key].data[row_index]`; when `null`, cross-check in `source.trans` using `tag` (original file key), `legacy_row`, and the source text |
| `legacy_file_type` | Original asset type (`TRANS` or `NONE`) |
| Base-manuscript columns and color tags | Legacy migration packages were imported using `project.indexOriginal` / `project.indexTranslation` (defaulting to `0`, `1`); historical color tags such as `aqua` remain in `source.trans` for verification |

# Post-Translation Check

After translations are written, perform the following checks on the items written in this round:

- **Control tokens & line breaks**: Verify the corresponding engine's control tokens, placeholders, and line-break structure; when single-line/multi-line constraints apply, check against `lineBreak` in the base manuscript and source line breaks.
- **Technical keys & resource paths**: Using `context` in the base manuscript, re-check items suspected to be filenames, label names, script identifiers, or lookup keys to prevent mistranslation from causing in-game reinjection failures.
- **Mixed contexts**: When the same source text serves different meanings across multiple `context` entries or is mixed with technical addresses, verify whether it has been isolated per context.

# Write-Back & Verification

## Status & Target Value Alignment

Consume `items/entries.jsonl` from the same project version and the write-back input returned by `generateFiles()` (`<writeback.input_path>/<file_path>/items.json`), aligning completion status and final text by `file_path` and `row_number`:

| Item Status | Write-Back Behavior |
|---|---|
| `PROCESSED` | Write the final text from the write-back input; an empty completed translation clears the target translation slot, and a completed translation identical to source is written back normally |
| All other unfinished statuses | Do not modify the target row; preserve the original value and sidecar data in the base manuscript |

## Target Column & Mixed-Context Protocol

- **Execution entry point**: For formal packages, read and inspect the write-back script source inside the package before executing; legacy migration packages have no built-in script, so write back directly using `source.trans` and `trans_ref`.
- **Target column & preventing right-side shadowing**: Never alter the source column (`keyColumn`, default `0`) so as not to break `indexIds` and reinjection matching. Before writing, check whether non-empty old translations exist to the right of the target column—because T++ reads the rightmost non-empty column first, write to the rightmost target column as agreed, append a new column (expanding `colHeaders` and `columns` accordingly), or explicitly clear obsolete columns to the right to ensure the new translations take effect.
- **Per-context translation (`parameters[row]`)**: Use only for rows without parser locating parameters (strictly prohibit modifying rows containing `start` / `end` / `enclosure` / `lineIndent`). The primary translation is still written to `data[row][targetCol]`, and `parameters[row]` must **align one-to-one by identical index** with `context[row]`:
  - `translation: ""` means that context **inherits the primary column translation**;
  - `translation: "<source text>"` means that context **is forced to fall back to the source text** (fill in a context-specific translation if an independent rendering is required).

```json
{
  "context_row": ["common/1.json/Message/stringArgs/0", "common/1.json/name"],
  "data_row": ["Source text", "Translated text"],
  "parameters_row": [
    { "contextStr": "common/1.json/Message/stringArgs/0", "translation": "" },
    { "contextStr": "common/1.json/name", "translation": "Source text" }
  ]
}
```

## Array Padding & Package Fidelity

Preserve the original structure and array alignment of `project` metadata, `references`, `trash`, `cellInfo`, `comments`, `tags`, `context`, and `parameters`. When writing short rows or sparse arrays, pad according to the following rules:

| Target Array | Possible Form | Write-Back Padding Requirement |
|---|---|---|
| Row data `data[row]` | May contain only the source column (length less than `targetCol + 1`) | Pad missing intermediate columns with `""` (empty string); **generating `null` or sparse holes is prohibited** |
| `parameters` | May be missing or shorter than `row + 1` | Pad intervening untouched rows with `null` up to `row` before writing, keeping row numbers aligned with `data` |
| `tags` | May be missing or shorter than `row + 1` | If updating color tags, pad intervening untouched rows with `[]` up to `row` |

When writing back `.tpp`, replace `autosave.json` based on the original base manuscript's `ZipBuffer`, preserving all remaining staging members and the ZIP archive comment (T++ strictly relies on the comment to resolve the project ID):

```js
import { readFile, writeFile } from 'node:fs/promises';
import { ZipBuffer } from 'node:zlib';

const zip = new ZipBuffer(await readFile('sources/demo.tpp.generic/source.tpp'));
zip.addSync('autosave.json', Buffer.from(JSON.stringify(updatedTrans), 'utf8'));
await writeFile('work/demo.tpp', zip.toBufferSync()); // Automatically preserves the original archive comment byte-for-byte
```

**Read-back verification**: Re-parse the output artifact (`.trans` or `autosave.json` inside `.tpp`) to verify JSON validity, that completed rows resolve to the effective translation under the "rightmost non-empty column" rule, that unfinished rows and the source column remain unchanged, and that sidecar array alignment is intact; for `.tpp`, additionally verify that the output ZIP `comment` is non-empty with the original `id` preserved, and that all other staging members are undamaged.

# Delivery Notes

- **Monolingual delivery only**: Deliver only monolingual `.trans` or `.tpp` for T++ assets; do not generate a bilingual directory.
- **Restore format extension**: Strip the trailing `.generic` for formal packages; for packages with collision-avoidance suffixes (such as `game.trans_2.generic`), restore to `.trans` or `.tpp` according to the base manuscript member.
- **Usage & limitation notes**:
  - `.trans` files must be exported to the game in the original Translator++ environment that retains the corresponding staging directory (`project.cache.cachePath`), or merged via T++'s "Import Translation"; cross-machine direct export requires a full `.tpp` project package.
  - If reference tables/technical rows were skipped, or if mixed-context handling, target column adjustments, or Pending items exist, explain the coverage scope to the user upon delivery.
