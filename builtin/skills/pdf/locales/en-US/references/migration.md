# Legacy Native PDF Static Migration Package Recovery Guide

Native PDF assets in legacy projects are automatically statically archived as `.generic` packages when opened, preserving raw bytes and historical page data while leaving `items.json` empty. Follow this guide to rebuild the package and backfill historical translations before continuing translation, review, or export.

## 1. Identify Legacy Archived Packages & Prepare Dependencies

A legacy archived package has all of the following under `sources/<file_path>/`:

- `legacy-pdf.json` exists.
- `items.json` is an empty array `[]`.
- `source.pdf` exists.

Before running migration, check `pdf.missingDependencies()` and install any missing npm dependencies per "Environment & Dependencies" in the main skill.

## 2. Generate the Formal Generic Package & Recovery File

Choose **non-existent** new paths for the new package (`output`) and the historical recovery copy (`recoveryPath`), then call `pdf.migrateLegacy`:

```js
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
const pdf = await import(new URL('scripts/pdf.mjs', base_url).href);

const asset = 'book.pdf.generic';
const output = 'work/migrate/book.pdf.generic';
const recoveryPath = 'work/migrate/book.legacy.json';
await mkdir(path.dirname(output), { recursive: true });

const result = await pdf.migrateLegacy({
  directory: path.join('sources', asset),
  output,
  recoveryPath,
});
console.log(result);
```

- **Normal return**: `{ output_path, pages, digest, recoveryPath, ... }`. The new package re-extracts embedded text for every page (automatically adding markers for textless or duplicate-text pages) and writes legacy `omit`, `background`, and `notes` into package-private fields; the original `legacy-pdf.json` is backed up to `recoveryPath`.
- **Returns `{ unresolved }`** (the script writes neither a new package nor an asset replacement): keep the legacy asset for inspection, explain the issue to the user by anomaly type, and verify:

| Anomaly | Meaning |
|---|---|
| `digest` | Historical document digest is missing or does not match the actual SHA-256 of `source.pdf` |
| `page_order` | Historical page count does not match `source.pdf`, or historical page numbers do not increment consecutively from `1` |
| `raw_pages` | `legacy-pdf.json` contains corrupted, unparseable historical page records |
| `disposition` | Structurally invalid historical `translation` disposition records exist |

## 3. Replace the Project Asset In Place

Because `items.json` in a legacy archived package is empty, there is no need to inherit items via file replacement. Write to `ws.contract.changes.files.replaces.path` per "Method 1: In-Place Package Replacement (`files.replaces`)" in `project-operation`:

- `file_path`: the original asset's `file_path`
- `source_path`: `result.output_path` returned in the previous step
- `inheritance_mode`: `"none"`

Call `workspace_apply` to submit and confirm a successful receipt. Once replaced, subsequent scripts will read the newly generated item snapshot.

## 4. Backfill Historical Translations & Dispositions

On the **Latest Snapshot** after replacement succeeds, call `pdf.legacyItemUpdates`, write the returned updates to `ws.contract.changes.items.updates.path`, and submit via `workspace_apply`:

```js
import { writeFile } from 'node:fs/promises';
const pdf = await import(new URL('scripts/pdf.mjs', base_url).href);

const updates = await pdf.legacyItemUpdates({
  recoveryPath: 'work/migrate/book.legacy.json',
  itemsPath: ws.contract.datasets.items.path,
  filePath: 'book.pdf.generic',
});
console.log({ pending_updates: updates.length });
await writeFile(
  ws.contract.changes.items.updates.path,
  updates.map((record) => JSON.stringify(record)).join('\n') + (updates.length ? '\n' : ''),
  'utf8',
);
```

Mapping and protection rules:

| Legacy `translation` | Backfill to Project Item | Notes |
|---|---|---|
| `kind: "translate"` | `status: "PROCESSED"`, `dst: translation.markdown` | Includes empty translations `""` used for cross-page merging |
| `kind: "keep"` | `status: "EXCLUDED"` | Keeps the original page during write-back |
| `kind: "omit"` | `status: "EXCLUDED"` | `omit: true` is already set in the package; omits the page during write-back |
| `null` | No update generated | Remains `NONE` pending processing |

- **Idempotent retries**: The script automatically skips items that already have the same disposition and translation, allowing safe reruns after partial failures.
- **Conflict protection**: If an item for a page already has a different manual disposition or non-empty `dst`, the script throws a conflict error rather than silently overwriting manual edits; inspect the reported page before proceeding.

## 5. Write-Back Verification & Wrap-Up

1. Run `generateFiles()` and the new package's `writeback.mjs` once per "Write Back PDF" in the main skill to confirm that all legacy translation syntax, formulas, and `pdf-image:` references build cleanly.
2. Spot-check rendered output for empty-translation takeovers, kept original pages, omitted original pages, and page backgrounds to confirm consistency with legacy translations.
3. Keep `recoveryPath` (or a copy of the legacy project) until submission receipts and write-back deliverables are verified, avoiding loss of historical translation evidence on interruption.
4. Legacy translations have been imported into project items, and page-level `notes` are preserved in the package's `items.json`.
