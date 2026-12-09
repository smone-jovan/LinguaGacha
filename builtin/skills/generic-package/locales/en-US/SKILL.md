---
name: generic-package
description: Load when inspecting text or binary materials outside the scope of built-in parsers, or when creating, revising, inspecting, or writing back .generic packages.
---

The backend stores source manuscripts and solidifies items; format inspection, semantic judgment, locator interpretation, and write-back are performed by the Agent. This skill defines the container contract for `.generic` Generic Packages and common methods across stages. If the task involves a specific format or game engine (or package locator notes specify one), load the corresponding format skill alongside this one.

# Source Inspection

During import, inspect all candidate sources against the completion criteria in `project-operation`; when patching gaps or revising an existing Generic Package, inspect only the affected materials.

- Combine the corresponding format or engine skill, file manifest, and consumer code to locate the files and object types containing text.
- For unhit files or object types, provide sampling evidence by type explaining why they contain no translatable text.
- Distinguish display text, resource paths, program identifiers, and control segments using consumer code, encoding, structure, and context; record evidence and gaps for content that cannot be reliably determined.
- When the same value is used for both lookup and display, keep the original value and map the translation at the final display site.

# Import Preparation

Before constructing or normalizing a `.generic` package, call `describe_package()` from `@lg/generic` to get the current field declarations.

## Package Contract

`.generic` is a ZIP container whose members have the following roles:

| Member | Requirements |
|---|---|
| `items.json` (root) | Uses a `GenericItems` array whose indices serve as stable item row numbers; `message` is body text, `name` is an optional speaker name, and any remaining JSON fields are private locators needed for write-back |
| Source manuscript & write-back materials | Contains source manuscript bytes, write-back program, dependency declarations, and locator notes; if source files use fixed entry names, place them in a subdirectory |

- **Isolation boundary**: Private locators stay inside the package only and do not enter public project items; the package must not store project translations, translation statuses, database `item_id` values, or temporary Work Materials from the current run.
- **Self-contained recovery**: `work/` belongs only to the current project and is cleared when resetting conversations or reclaiming the workspace. The package must record the names and versions of npm / Python dependencies and state the applicable format or engine skills in the locator notes so write-back remains possible solely from package materials after resetting conversations, clearing the workspace, or switching machines.
- **Safety prerequisite**: Before executing an existing write-back program inside a package, read and inspect its source code first.

## Unpacking & Splitting Principles

- **Unpacking legacy packages**: Use `@lg/generic.unpack()` to unpack an existing package into a new `work/` directory (this entry point validates only the container). Interpret legacy fields using actual materials and consumer code: reconstruct them into current materials when they map reliably, keep unmappable items Pending, and neither fill default values nor require backend compatibility.
- **Packaging granularity**: Package independent files separately so they can be replaced individually; keep materials that share indices, string tables, or cross-file offsets and must be written back together in the same package.
- **Freeze the source manuscript**: Freeze the selected source bytes before extraction so parsing strictly corresponds to that exact source inside the package.

## Packaging Flow

Use Node, `@lg/uv`, `@lg/npm`, and third-party libraries as needed to complete extraction and packaging:

1. Validate parsing, semantic judgment, and write-back methods per "Validate Methods on Representative Samples".
2. Confirm translatable fields while preserving each record's private locators and array order (private locators may express indices, fields, offsets, or other concrete coordinates interpreted by the Agent).
3. Call `read_generic_items()` from `@lg/generic` to validate the full record array.
4. Call `@lg/generic.pack()` to pack the dedicated materials directory into `.generic`.
5. Before submission, verify container structure, locator correspondence, and extraction semantics, and confirm scope per "Confirm Coverage with a Full Inventory"; an empty array only means zero records in this run and does not prove inspection is complete or no translation is needed.
6. Hand the resulting package back to `project-operation` for inspection, submission, and import wrap-up.

# Source Manuscripts & Items

- Generic Package source manuscripts are unpacked under `sources/<file_path>/`; item `row_number` maps 1-to-1 to array indices in `items.json`, and private locators remain inside the package only.
- When omissions, misextractions, locator shifts, or missing write-back materials are found, regenerate the full Generic Package and submit per "Updating Files" in `project-operation`.
- Never treat database `item_id` values as source file coordinates, and never transfer translations directly by old row numbers.

# Write-Back & Verification

In "Export & Delivery" of `project-operation`, consume the write-back input `<writeback.input_path>/<file_path>/items.json` returned by `generateFiles()` (matching the source package's record count and order, with `message` and `name` replaced by current final text and private locators taken from the source package). Monolingual output is produced by default; bilingual output is produced only when the corresponding format skill declares bilingual write-back capability.

1. Read the write-back input; the script writes back to the package's source manuscript solely via private locators.
2. Perform write-back in `work/`, handling lengths, offsets, indices, encodings, escapes, checksums, and inter-field dependencies according to the actual format.
3. Verify deliverables using the three evidence categories below; write-back inputs and un-restored source manuscripts belong to Work Materials.

Each of the three evidence categories below proves one distinct property and cannot substitute for another. When verification must be run, execute bounded checks and record uncovered paths; if missing dependencies, parse failures, or build failures occur, inspect the actual artifact, fix the issue, and resume from reliable materials.

## Validate Methods on Representative Samples

For each format or object type, validate parsing, semantic judgment, and write-back methods on representative samples first; samples must cover variable lengths, lists, optional fields, and other layout-affecting cases:

- **Lossless round-trip**: Verify round-trip without modifications; lossless regions must match byte-for-byte, and re-serialized regions must match in structure and field values.
- **Real-translation round-trip**: Write back genuinely changed translations and re-read; an unchanged source round-trip does not prove write-back works.
- **Format and boundary checks**: For text samples, check encoding, syntax, references, and control markers; for binary samples, check at least the length and index constraints touched in this run.
- **Semantic spot-checks**: Combine consumer code or domain evidence to spot-check missed extractions and false positives; spot-checking validates the method and does not replace a full inventory.

## Confirm Coverage with a Full Inventory

List all candidate files or objects, recording locators and rationale for each, and classify every entry into one of the following:

| Category | Requirements |
|---|---|
| Extracted | Record the target Generic Package and private locators |
| Excluded with evidence | Explain why it contains no translatable text or is not processed |
| Parse failed | Record the failure reason and move to separate investigation |

While any parse failures or unclassified candidates remain, do not report that the source has been fully processed; explain the remaining scope against the completion criteria in `project-operation`. Successful write-back of all extracted parts does not mean all text in the source has been handled.

## Mechanical Comparison to Confirm Write-Back

Write-back verification focuses on actual edits and potentially affected regions rather than blindly parsing unrelated files:

- **Modified and affected regions**: Re-read the actually written records and verify locators, target fields, and written values item by item; when lengths, offsets, or indices are recalculated, also verify records in the affected regions.
- **Preserved regions**: For objects, regions, or files outside the write-back scope that must remain untouched, compare bytes or hashes directly to confirm no unintended changes.
- **Independent recovery verification**: At least once, perform a real-translation write-back without relying on existing `work/` artifacts, using only materials inside the project package, to confirm independent recovery after resetting conversations, clearing the workspace, or switching machines.
