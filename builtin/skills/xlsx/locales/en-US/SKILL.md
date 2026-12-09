---
name: xlsx
description: Load before translating, reviewing, analyzing, modifying, or generating XLSX workbooks.
---

XLSX source manuscripts in a project are packaged as `.generic` assets via `generic-package`; load `generic-package` alongside this skill when handling XLSX Generic Packages. When handling WOLF RPG export sheets (`WOLFXLSX`), you may also load `wolfrpg` to help interpret control codes and text rules.

The workspace does not preinstall `exceljs`; install it first if missing:

```js
import { npm } from '@lg/npm';

await npm.run(['install', 'exceljs@^4.4.0']);
```

# Source Inspection

Determine the processing entry point based on the material form:

| Material Form | Identifying Features | Processing Entry Point |
|---|---|---|
| Raw `.xlsx` file | Uploaded or local `.xlsx` outside the scope of built-in parsers | Inspect structure, then pack into `.generic` per "Import Preparation" |
| Formal XLSX Generic Package | `.generic` asset whose unpacked directory contains the source workbook, write-back script, `README.md`, and `items.json` | Process or write back per package locator notes and the current contract |
| Legacy migration package | `.generic` asset whose unpacked directory contains `source.xlsx` and `items.json` records with `sheet_row` or `legacy_file_type` (identify the same way if `README.md` is missing) | Reuse existing items directly, and handle write-back per the legacy migration package rules in "Write-Back & Verification" |
| Standalone workbook outside project | User explicitly requests reading or outputting revisions without adding to the project | Proceed to "Generate Standalone XLSX" |

When inspecting workbook structure, use `exceljs` to list sheets and inspect small samples first, then confirm the following facts:

- **Sheet and column semantics**: Target sheets, header rows, source text columns, translation columns, optional character name or note columns, and sheets or rows to skip.
- **Cell value forms**: `exceljs` cells may be `null` / `undefined` (empty cell), `number`, `Date`, rich text (concatenate text from each segment of `richText`), hyperlink (read `text`, whose value may also be rich text), or formula (when reading an existing `result`, note that it is a cached value; if the cache is missing, state that the result is unknown). Worksheets may contain sparse blank rows; record true 1-based row numbers for positioning.
- **WOLF export sheet signatures**: The first sheet's `A1:D1` contain `code`, `flag`, `type`, and `info` (case-insensitive), body rows start at row 2 in columns F (column 6) / G (column 7), and source cells qualify for translation when `cell.fill?.type === 'pattern' && cell.fill.fgColor?.indexed === 9`.

# Import Preparation

Follow the `generic-package` packaging flow to prepare the following members in a dedicated directory under `work/` and pack them into `.generic`:

1. **Freeze the source manuscript**: Save the original workbook (such as `source.xlsx`) so extraction strictly corresponds to this source.
2. **Generate `items.json`**: Each record keeps `message` and optional string `name` (omit the key when there is no name rather than writing `null`), plus private locators needed for write-back, including at least the worksheet name and cell coordinates. If the translation column in the source workbook already has partial translations, choose one of two modes per the user's goal—if only continuing untranslated content, skip completed rows (leaving the source workbook untouched at write-back); if unified review or terminology checking is needed, extract everything and backfill existing translations as `dst` and `PROCESSED` on project items after asset submission.
3. **Include recovery materials in the package**: Include a reusable write-back script, the `exceljs` dependency declaration with the exact version, and `README.md` documenting applicable skills (`xlsx`, `generic-package`), target sheets, column semantics, locator fields, and write-back constraints.
4. **Validate and pack**: Confirm unmodified round-trip and real-translation write-back on representative samples per `generic-package`, validate records with `read_generic_items()` from `@lg/generic`, pack with `pack()`, and hand back to `project-operation` for inspection and submission.

# Source Manuscripts & Items

Generic Packages unpack under `sources/<file_path>/`; item `row_number` maps 1-to-1 to array indices in `items.json`, and private locators remain inside the package only.

In legacy migration packages, `sheet_row` is the 1-based worksheet row number, and the default column layout is determined by `legacy_file_type`:

| Original Asset Type | Default Column Layout |
|---|---|
| `XLSX` | First sheet, column A source text, column B translation |
| `WOLFXLSX` | First sheet, column F source text, column G translation (source cells with indexed fill color `9` qualify for translation) |
| `NONE` | No historical type recorded; inspect `source.xlsx` directly to determine sheets and column layout |

# Write-Back & Verification

## Aligning Status & Target Values

Consume `items/entries.jsonl` and the write-back input returned by `generateFiles()` (`<writeback.input_path>/<file_path>/items.json`) from the same project snapshot, matching completion status and final text by `file_path` and `row_number`:

| Item Status | Write-Back Behavior |
|---|---|
| `PROCESSED` | Write the final text from the write-back input; completed empty translations clear the target cell, and completed identical translations write back normally |
| Other unfinished states | Do not modify the target cell; preserve the original workbook's value and style |

## Workbook Write-Back & Verification

- **Execution entry point**: For formal packages, read and inspect the package's write-back script source code before executing; legacy migration packages have no built-in script, so write back directly using `source.xlsx`, `sheet_row`, and `legacy_file_type`.
- **Structural fidelity**: Start from the source workbook inside the package and assign `cell.value` individually only on target cells of completed rows (never overwrite `row.values` as a whole), preserving other worksheets, non-target cells, formulas, merged regions, font/fill styles, and assets.
- **Formula protection**: Plain translations starting with `=` must be written as text (for example, by prepending `'` or writing rich text) so spreadsheet software does not interpret them as formulas; write formula objects only when a formula is explicitly required.
- **Read-back verification**: After writing, re-read the artifact with `exceljs` and verify target values on completed rows, original values on unfinished rows, and preserved worksheets and style structures item by item.

# Delivery Notes

- **Monolingual delivery only**: XLSX assets deliver monolingual workbooks only; no bilingual directory is generated.
- **Restore format extension**: Strip the trailing `.generic` for formal packages; for packages with migration collision suffixes (such as `book.xlsx_2.generic`), restore the `.xlsx` extension based on the source manuscript member.
- **Caveat**: When a workbook contains complex charts, macros, or formula caches relying on external recalculation, remind the user at delivery to inspect it in spreadsheet software.

# Generate Standalone XLSX

Execute only when the user explicitly requests a standalone workbook outside the project; do not write into the project. Write revisions into `work/`, reuse the original workbook updating only target cells, and follow the same formula-protection and structural-fidelity constraints:

```js
import ExcelJS from 'exceljs';

const workbook = new ExcelJS.Workbook();
await workbook.xlsx.readFile('uploads/characters.xlsx');
const sheet = workbook.getWorksheet('Characters');
const text = 'Revised text';
sheet.getCell('B2').value = text.startsWith('=') ? `'${text}` : text;
await workbook.xlsx.writeFile('work/characters.xlsx');

const check = new ExcelJS.Workbook();
await check.xlsx.readFile('work/characters.xlsx');
console.log(check.getWorksheet(sheet.name).getCell('B2').value);
```

After writing, re-read and verify target cells and preserved workbook structures.
