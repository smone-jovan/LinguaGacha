This document provides specialized methods for Ren'Py's standalone `tl` language pack mode during the "Write-Back & Verification" and "Delivery Notes" stages, used alongside the main skill `SKILL.md`.

# Write-Back & Verification

Standalone `tl` language packs do not modify original game files. The backend first generates a standard dialogue and string-table baseline, and you then fill in dynamic text that bypasses the standard table based on actual display paths in the source manuscripts.

## Generate Baseline and Report

1. Call `generateFiles({ renpy: { mode: "tl" } })` (pass `font: "none"` to keep original fonts), and read the returned `renpy_tl_reports`.
   - If the original game already occupies `game/tl/<language>/` or the source manuscripts already define a language of the same name, the backend rejects generation.
2. The backend generates a plain-text UTF-8 baseline in the staging directory `<output_dir>/<asset_dir>/game/`:
   - Dialogue translation blocks: `game/tl/<language>/<source_script_mirror>.rpy` (`.rpym` is written as `.rpym.rpy`).
   - String table: `game/tl/<language>/zz_lg_strings.rpy`, containing all standard string translations and pre-seeding translated static `code` (`write_mode: "text"`) into the table (standard sources take precedence on identical keys).
   - Startup bootstrap: `game/zz_lg_language.rpy`, setting `_preferences.language` on first launch and clearing any hardcoded `config.language`.
   - Font assets: When default fonts are enabled, generates `game/tl/<language>/fonts/` and `game/tl/<language>/zz_lg_font.rpy` (see "Fonts" in `SKILL.md` for details).
3. Read the workspace report `renpy_tl_report.json` pointed to by `report_path` (this file must not enter the delivery directory):

| Field | Contents | Purpose |
|---|---|---|
| `engine_version`, `python_major` | Engine version and Python major version | Determine `!i`, `renpy.translate_string`, and Python 2 syntax boundaries |
| `stats` | Counts of dialogue blocks, strings, merged `code`, conflicts, pending-wiring items, and skipped items | Assess baseline scale and gap distribution |
| `wiring_groups` | Wiring groups aggregated by `(kind, pattern)` and sorted by descending frequency, including `in_strings`, `samples`, and `files` | Prioritize display entrypoints to trace by frequency |
| `conflicts` | List of same-key multi-translations, including the `selected` fallback written to the baseline and all candidates | Review high-risk ambiguities by impact |
| `skipped_say` | Dialogue lines that could not generate translation blocks (`missing_identifier` / `unrenderable_block`) | Verify whether they go through the string table instead or remain in the original language |
| `source_items` | Detailed list of translated dynamic `f-string` source-code items (`in_strings: false`) | Filter player-visible text for targeted handling |

Interpreting `wiring_groups` and locating source manuscripts:

- Groups whose `kind` is `display_bypassed`, or whose `pattern` includes `(%)` (`%`-formatted beforehand) or `(+)` (involved in `+` or similar concatenation), will not hit the standard string table verbatim at runtime and **must not be classified as pass-through**.
- To locate source manuscripts, match `source_line` in `sources/<file_path>/<file>.reference.json` using the item's `file` and `line` (original line number), then read the corresponding `.reference.rpy` using its `line`.

## Wire by Display Path

Use **one display path** (`source value → processing or storage → location seen by the player`) as the working unit, pick representative samples from high-frequency groups in `wiring_groups`, trace them to the display consumer, and then choose a method:

- When different groups converge into the same display exit with identically shaped input values, handle them together once; when the same function accepts both raw text and pre-processed `%`/`+` text, judge them separately.
- Static `code` and `display_bypassed` translations are already pre-seeded in `zz_lg_strings.rpy` (`in_strings: true`); prefer reusing them via outer interpolation or table lookup rather than duplicating large batches of translations into a separate dictionary.
- For low-frequency dynamic text lacking a reliable shared exit, or internal errors, logs, and path-like `source_items`, keep the original text and record the location instead of writing fragile patches.

Choose the lightest-weight method in the following priority order, completing the corresponding verification as you select it:

| Priority | Method | Applicability | Approach and Verification Basis |
|---|---|---|---|
| 1 | Pass-through as-is | Passed from call site to display side without `%`, `+`, or similar processing, and the display widget does not set `substitute False` | Takes effect automatically via `zz_lg_strings.rpy` with no patch needed. Trace 1 representative call to the display widget to confirm the chain is intact |
| 2 | Change outer layer to `[var!t]` or `[var!ti]` | Variables or properties enter dialogue, menus, or screen text via `[var]` interpolation | Change to `[var!t]` in the corresponding `.rpy` translation in the staging directory; change to `[var!ti]` only when sample translations contain nested `[...]` interpolations and the engine is `7.x+`. Do not modify the `.lg` database; before batch replacement, confirm all matched locations are display reads without accidentally affecting program values |
| 3 | Direct assignment in `translate <language> python:` | Global configs or read-only static data tables (such as window titles or read-only title tables) | Assign verified translations directly without relying on runtime lookup APIs; update display fields only so they take effect with language switching |
| 4 | Thin wrapper on shared exit or minimal `screen` override | Custom display functions bypassing the string table, history-log entrypoints with `substitute False`, shared entrypoints with prior `%`/`+` processing, and confirmed visible `source_items` | Wrap the shared exit in `init 999 python:`, looking up display parameters only under the target language while preserving the original function reference, full parameter signature, and return value; for high-frequency `%` templates with fixed prefixes, try full-string lookup first, then split, look up, and concatenate on miss; perform minimal-scope `screen` overrides when necessary |

Cross-version and engine hard constraints:

- **Lookup API and syntax**: `7.x+` uses `renpy.translate_string` and supports `!i`; `6.99` does not support `!i` and does not expose `renpy.translate_string` publicly, so use `renpy.translation.translate_string` when runtime lookup is needed. When `python_major: 2`, forbid Python 3 syntax such as f-strings and prefix non-ASCII literals with `u`.
- **History-log hook point**: The history-log method belongs to the class `ADVCharacter.add_history`, whereas `Character` is a factory function rather than a class. For any other uncertain internal classes or signatures, verify their definition in the source manuscripts before hooking, or keep the original text and disclose it when unconfirmable.
- **Forbid `config.replace_text` fallback**: That callback runs on plain-text fragments after text tags are split, so whole sentences containing tags will not match, and in `6.99` it triggers only when `config.custom_text_tags` is non-empty.
- **Non-standard language lock-in**: The baseline bootstrap already clears `config.language`. Patch the corresponding logic only when source manuscripts contain `init > 999` or runtime language overrides that prevent entering the target language; by default, do not intrude on the game's original settings `screen`.

## Conflict and Skip Trade-Offs

- **`conflicts`**: Item-by-item review is not required. Prioritize reviewing keys hit during wiring in this round and high-frequency ambiguities where a shared translation could alter player comprehension; when edits are needed, modify the corresponding `.rpy` directly in the staging directory while keeping keys unique, or keep the primary translation when unsplittable. Retain `selected` for the rest and accurately report the count not reviewed item by item on delivery.
- **`skipped_say`**: Strictly forbid guessing translation IDs for `missing_identifier` and `unrenderable_block`. Verify whether they go through the string table at runtime; keep unresolvable ones in the original language and list their locations on delivery.

## Patch Constraints and Acceptance

Patch red lines:

- Concentrate all manual wiring code in `game/tl/<language>/zz_lg_extra.rpy`. Every newly created or modified `.rpy` file must preserve `# LinguaGacha RenPy generated v1` on its first line (re-import uses this to exclude generated files).
- Wrapper functions in `init 999 python:` must gate on `_preferences.language == "<language>"` for language isolation, restoring original behavior when switching back to the source language.
- Strictly forbid modifying program values involved in `==`, `!=`, `in`, or dictionary key lookups; translate display exits only.
- Forbid broad `try/except: pass` blocks that swallow hook errors and cause wiring to fail silently.

Complete the following two checks before delivery (unmodified backend baseline files do not need to be re-scanned):

1. **Self-check on modified files**: Verify that every **newly created and modified `.rpy`** has the product marker on line 1, valid quotes and Python syntax, and no misuse of `!t`/`!ti` on `6.99` or non-interpolated text; if `zz_lg_strings.rpy` was modified, confirm `old` keys remain globally unique.
2. **Representative path loop closure and directory structure**: Sample 1 representative value for each path claimed as wired, and verify that the exact `old` key entering lookup at runtime (including punctuation, spaces, and tags) exists in `zz_lg_strings.rpy` and maps to the expected translation. Confirm the delivery root directly contains `game/` (without an extra nested asset-name directory) and contains no `.reference` files or `renpy_tl_report.json`.

# Delivery Notes

In addition to the general items in "Delivery Notes" of `SKILL.md`, supplement standalone `tl` language packs with the following details, clearly distinguishing between **"verified by static checks"** and **"pending runtime verification"**:

- **Installation & uninstallation**: To install, copy and merge `game/` from the delivery directory into the original game's root directory (alongside the executable, no unpacking required); to uninstall, delete `game/tl/<language>/`, `game/zz_lg_language.rpy`, and the corresponding `.rpyc` files generated when the game ran.
- **Baseline & wiring results**: Briefly report the counts of dialogue blocks and strings, conflict handling scope (including the count not reviewed item by item), font status, and the display paths wired in this round along with the methods used.
- **Scope kept in the original language**: List unwired visible `source_items`, skipped dialogue lines, uncovered dynamic paths, and intentionally preserved program values.

## Runtime Feedback Patching

When the user points out missed translations, mistranslations, or display glitches via screenshots or source lines, attribute the cause using the project item snapshot and source manuscript projections before applying a targeted patch:

| Cause Attribution | Diagnostic Basis | Handling |
|---|---|---|
| No project item | Comes from external data files, custom statements, or locations not extracted into source manuscripts | Patch the location in `zz_lg_extra.rpy` if the display exit can be located, or package as a supplemental Generic Package per "Source Inspection" in `SKILL.md` |
| Item exists but untranslated or poor conflict choice | Item is still `RULE_SKIPPED` / untranslated, or the selected value for a same-key conflict is unsuitable | After confirming it is not a program value, submit the item modification and re-export, or adjust the staged string table |
| Translation exists but display side is unwired | Translation is already in the table but not taking effect (wrong hook target, key mismatch, missed `%`/`+` or `substitute False`, incompatible version API) | Trace along the source manuscripts to the shared display exit and patch `zz_lg_extra.rpy` or outer `!t`/`!ti` |

Wrap up after patching:

1. Re-verify a representative location on the same display path to confirm the single fix covers all similar text simultaneously.
2. If providing a single-file quick patch, also sync the fix into the full delivery package so users do not regress the issue when reinstalling the full pack.
3. Re-exporting rebuilds the staged baseline; concisely record verified wiring entrypoints and key conclusions in Project Knowledge.
