---
name: renpy
description: Must be loaded before translating, reviewing, analyzing, or modifying Ren'Py games or .rpy files
---

The built-in parser recognizes full Ren'Py game directories, importing each game as a single project asset. Standalone `.rpy` translation scripts and legacy `.rpy` migration packages are wrapped as `.generic` assets by `generic-package`; when encountering such materials, also load `generic-package` and execute each stage according to `references/rpy.md` (inheriting "Control Codes and Placeholders" from this skill). When exporting a native game as a standalone `tl` language pack, read `references/tl.md` as needed.

# Source Inspection

## Pre-Import Triage

- **Standalone `.rpy` files, `tl` directories, or `.rpy` Generic Packages (`.generic` assets)**: Load `generic-package` and process according to `references/rpy.md`.
- **Full Ren'Py game directory** (`inspectSources` identifies it as `RENPY`): When the user has not explicitly specified which dataset to import, check `game/tl/` before submission for untranslated empty `tl` skeletons (excluding the `None` language and generated files whose first line contains `# LinguaGacha RenPy generated v1`, sampling to confirm target dialogue still matches the template or is empty, and `strings` blocks consist primarily of `new ""`).
  - When such empty `tl` files are detected, **do not submit the import yet**. List the discovered `game/tl/<lang>/` directories and file overview in your message, briefly explain the differences between the two methods, and ask the user to decide:

| Import Method | Characteristics |
|---|---|
| Import native Ren'Py game (Recommended) | Built-in parsing of full compiled scripts, supporting both overlay and standalone `tl` exports (if exporting a standalone `tl` language pack of the same name later, the occupying `game/tl/<lang>/` directory in the original directory must be removed first) |
| Import existing `game/tl/<lang>/` translation files | Wrapped as a `.generic` asset per `references/rpy.md`; once translated, written back directly to that `tl` directory without modifying any other game files |

  - When there is only 1 candidate empty `tl` directory, call `ask_user` (Option 1: "Import native Ren'Py game (Recommended)"; Option 2: "Import existing `tl/<lang>` translation files"); when multiple candidate directories result in more than 3 options, ask the user to choose in regular conversation per system instructions.

## After Game Submission

Inspect materials outside the source manuscripts according to `game_files.reference.txt` (see "Source Manuscripts & Items"). The inspectable scope is `game/`, excluding `game/cache/` and `game/saves/`.

External data files such as JSON are not included in the source manuscripts; if they contain text to be translated, package them via `generic-package` as supplemental Generic Packages.

# Source Manuscripts & Items

Each game is a single project asset, and item `file_path` values point to the entire game. During import, `.rpa` archives are unpacked and active `.rpy` source files matching compiled scripts are moved out; when import preparation has not run, the game directory stays as-is and the source manuscripts contain only the members read.

In `sources/<file_path>/`, `.rpyc` and `.rpymc` compiled scripts use the same projection naming:

| File | Contents |
|---|---|
| `game_files.reference.txt` | Game directory file manifest, one relative path per line, including images, audio, fonts, and data files; files that failed to read during import remain listed |
| `__metadata__.json` | `engine_version` is the engine version; `python_major` is the Python major version; `old_substitutions` is percent-sign semantics (`null` in historical projects is treated as `true`); `common` holds common UI strings (`null` means incomplete collection); `scripts_incomplete: true` means compiled scripts have known omissions |
| `game/x.rpyc` | Compiled original file |
| `game/x.rpyc.reference.rpy` | Approximate script reconstructed by original line numbers, not compilable. Lost comments are written as blank lines, ATL as `# ATL`, 6.99 legacy screen language as `# legacy screen language`, and other unrecoverable statements as `# <class name>` |
| `game/x.rpyc.reference.json` | `{ internal_file_path, strings }`, where each item is `{ key, text, usage, write_mode, line, source_line }` |

- Records in `source_issues.jsonl` with `stage` equal to `reference` contain projection failures and extraction omissions; extraction omissions may also occur in scripts that already have projections—locate them using the key or `file:line` given in `message`.
- `strings` is generated from source manuscripts under current rules and includes writable locations that were redirected and do not produce items; only items in the actual item list can have modifications submitted.
- `write_mode`: `text` indicates decoded plain text, re-encoded by field on export; `source` indicates a Python source-code snippet (see "Source-Code Items").
- `line` and `source_line`:
  - `line` is the string's actual line in `x.rpyc.reference.rpy` and is preferred for reading context; strings inside 6.99 legacy screen language, ATL, and custom statements are absent from the approximate script and have `line: null`, so locate their enclosing statement via `source_line` instead.
  - `source_line` is the original `.rpy` line number (`null` when unknown); when multi-line statements split, `line` increases sequentially for subsequent statements; menu choices take the line above the first line of their child block, shifting earlier when blank lines or comments precede it.

# Default Status

The table below explains the default statuses of `strings[].usage` and common UI strings (located in `common` inside `__metadata__.json`):

| `usage` | Location | Default Status |
|---|---|---|
| `say` | Dialogue statements and the 2nd argument of `renpy.say` | `NONE` |
| `menu` | Menu titles and choices | `NONE` |
| `display` | Explicit display parameters in code and screens (see table below) | `NONE` |
| `paragraph` | `_p()` paragraph text | `NONE` |
| `string` | `new` in `translate None strings` (base-language string table) | `NONE` |
| `common` | Engine common UI strings not yet appearing in the base-language string table | `NONE` |
| `code` | Remaining code and screen literals, dynamically concatenated fragments, and source-code items | `RULE_SKIPPED` |

`RULE_SKIPPED` is written only during import. Submit `NONE` when releasing items for translation, and submit `PROCESSED` when submitting translations.

A literal is classified as `display` by position only when it is the complete value of the parameter or the left operand of a `%` operation; when inside a list, dictionary, or other call, or separated from the parameter by `+` or other operations, it is classified as `code` (for example, `Hello` in `_("Hello") + name` is `display`, whereas `Hello ` in `Text("Hello " + name)` is `code`):

| Location | Classification |
|---|---|
| 1st argument of `_`, `__`, `___` | `display` |
| 1st argument of `Character`, `Text`, `Notify`, `Confirm`, `renpy.notify`, `renpy.input`, `ui.text`, `ui.textbutton`, `ui.label`, or corresponding `name=`, `text=`, `message=`, `prompt=`, `label=` | `display` |
| `what=`, `tooltip=`, `alt=`, `prompt=` in any call (e.g., `narrator.add_history(what="…")`) | `display` |
| Entire value of `define config.name`, `config.window_title`, `gui.about` | `display` |
| 1st positional argument of screen `text`, `textbutton`, `label`, and `text`, `tooltip`, `alt` properties on any widget | `display` |
| 1st argument of `text`, `textbutton`, `label`, `Character`, `Text`, `_`, `__`, `___`, `_p` in 6.99 legacy screen language | `display` |
| Other call arguments (such as `who=`, `font=`, `kind=`) and literals inside assignments, lists, or dictionaries | `code` |

The following strings do not generate items:

- Non-base-language `translate` blocks and `translate <language> strings`.
- Strings inside f-string interpolations (belong to their enclosing source-code item).
- Empty strings, and locations flagged in `source_issues.jsonl` as having incomplete write-back groups or being unparseable.
- Redirected locations: when dialogue, menu, display, or paragraph text already appears as `old` in `translate None strings`, the engine displays `new` from that table, so translate the corresponding `string` item instead.

# Source-Code Items

f-strings and implicit concatenations containing f-strings produce `code` items with `write_mode` set to `source` (such as `f"Hello {name}"` or `"Hello " f"{name}"`):

- Both `src` and `dst` are complete Python source-code snippets and are written back verbatim to their original locations when exporting an overlay translation pack.
- Translate only literal text; keep prefixes, quotes, escapes, interpolation expressions, conversions such as `!r`, and format specs such as `:>10` as-is, and never alter the evaluation result or evaluation count of interpolations.
- Export does not validate source-code syntax; unclosed quotes or broken expressions will cause loading errors. Handle these items via "In-Conversation Translation."

# Control Codes and Placeholders

Preserve the following structures when translating (Text Preserve covers interpolations, text tags, and `%` format tokens by default):

- Preserve interpolations intact, e.g., `[name]`, `[a[0]]`, `[x!t]`, `[n:.2f]`; `[[` and `{{` represent literal `[` and `{`.
- Preserve text tags intact and properly paired, e.g., `{b}…{/b}`, `{color=#fff}…{/color}`, `{a=[url]}…{/a}`.
- Preserve `{#…}` disambiguation context verbatim.
- For the left operand of `%`, keep the token sequence identical to the source (including literal `%%`): `%s` and `%d` substitute positionally and must not be reordered; `%(name)s` substitutes by name and may be reordered; literal `%` is written as `%%`.
- Strings calling `.format()` preserve format fields such as `{0}` and `{name}`, with literal `{` and `}` written as `{{` and `}}`.

Export handling of `%` and NUL:

- When `old_substitutions` is `true` or `null`, export automatically escapes standalone `%` in dialogue and menus, while `%%` and `%(name)s` are written back as-is; when `false`, `%` is written back as-is.
- When NUL is found, check the source text to prevent an original NUL in the source code from causing load failures.
- Export does not validate interpolations, tags, `{#…}`, or `%` tokens; related issues are caught by Text Preserve warnings and "Post-Translation Check."

# Display vs. Program Values

Determine string usage by reading the code, and keep the following program values unchanged:

- Comparison values (both sides of `==`, `!=`, `in`), dictionary keys, and subscripts `x["…"]`.
- `persistent.*` values, `config.save_directory`, `config.version`, `build.*` (modifying `config.save_directory` prevents finding old saves).
- Program arguments to actions such as `Jump`, `Call`, `Show`, `Play`, `SetVariable`, as well as setting names like `Preference("music volume")`.
- Image tags (such as `ShowingSwitch("callum sidenormal", …)`, `Live2D(tag=…)`), conditional expression strings, asset paths, label names, and screen names.
- f-strings that only assemble paths, keys, or numbers (such as `f"images/{name}.png"`, `f"{count}"`).

Modify the source value of an interpolated variable `[var]` only when all of its reader locations are for display. Identical source text is only a search clue and cannot by itself prove a dependency or shared translation.

# Visible Text Gap-Filling

Candidates are `RULE_SKIPPED` items containing source-language text, adjudicated one by one from reader code:

1. Locate positions where `usage` is `code` in `strings[].text` using the source text, and read context in `x.rpyc.reference.rpy` by `line` (judge each occurrence separately when it appears in multiple places).
2. Trace all functions, `screen`s, `def`s, classes, interpolations, and comparison sites that read that value across all `*.rpyc.reference.rpy` files.
3. Classify based on read results:
   - Displayed in UI, dialogue, tooltips, or history log: `Display`, handled via "In-Conversation Translation."
   - Used as a program value: `Preserve`.
   - No reader code found or usage cannot be confirmed: `Pending`.

Common display clues: custom tooltips (`tt.Action("…")`), subtitle or narration arguments (`s_play(desc="…")`), text-message function arguments (`send_text` / `receive_text`), save descriptions (`renpy.save(extra_info="…")`), variable assignments displayed via `[var]`, containers in `define` displayed via subscript or loop, and arguments to `show screen x("…")`.

# Post-Translation Check

After translations are written, run a script on the Latest Snapshot to batch-check the items written in this round and their dependent locations:

| Check | Method | Handling |
|---|---|---|
| Control codes & placeholders | Read `TEXT_PRESERVE` warnings for items in this round and re-verify interpolations, text tag pairing, `[`/`{` closure, `{#…}`, `%` left operands, and `.format()` fields | Restore per "Control Codes and Placeholders" |
| Source-code items | Compare f-string source and translation item by item for prefixes, quotes, escapes, interpolation expressions, and format specs | Restore source-code structure from original |
| Newly released items | Re-verify reader locations item by item | Restore source text if confirmed as a program value: `dst: ""`, `status: "EXCLUDED"` |

# Write-Back & Verification

Ren'Py supports two offline monolingual export methods:

| Export Method | Call Arguments | Installation Prerequisite | Characteristics |
|---|---|---|---|
| Overlay Translation Pack (Default) | `generateFiles()` | Prepared game directory (archives unpacked, source scripts moved out) | Directly rewrites compiled scripts, fully covering all submitted translations (including `code` and `source`) |
| Standalone `tl` Language Pack | `generateFiles({ renpy: { mode: "tl" } })` | Original game root directory (no unpacking needed; merge into `game/`, install and uninstall cleanly) | Generates a plain-text UTF-8 standard `tl` baseline; dynamic text bypassing the standard string table is wired selectively by the Agent using the source manuscripts, while long-tail dynamic source code that cannot be reliably wired at low cost stays in the original language and is disclosed accurately |

## 1. Determine Export Parameters

1. **Select export method**: Prefer the user's explicit choice in the current round or a long-term decision recorded in `project-knowledge.md`. When neither is specified, briefly describe the installation prerequisites and characteristics of both methods in your message, then call `ask_user`:
   - Option 1: `Overlay Translation Pack (Default)`
   - Option 2: `Standalone tl Language Pack`
2. **Determine font options**: When the target language is `ZH`, `ZH-HANT`, `JA`, `KO`, or `RU`, both methods bundle the app's built-in regular and bold fonts by default (`CJK` also enables `unicode` line breaking). Pass `font: "none"` only when the user explicitly asks to keep the game's original fonts.

## 2. Execute Write-Back

- **Overlay Translation Pack (Default)**:
  1. Call `generateFiles()` (pass `{ renpy: { font: "none" } }` to keep original fonts).
  2. Export depends on the complete string table only when changes affect lookup keys in other languages; `scripts_incomplete: true` or a string-table read failure blocks exporting such changes.
  3. The backend rewrites affected `.rpyc`/`.rpymc` files and generates `game/zz_lg_language.rpy` and `game/zz_lg_strings.rpy`. Verify staged outputs are complete before moving to delivery.
- **Standalone `tl` Language Pack**: Read `references/tl.md` and execute its "Write-Back & Verification" section.

# Delivery Notes

When delivering an Overlay Translation Pack, explain that outputs should be copied over the prepared game directory (with archives unpacked and source scripts moved out); for a Standalone `tl` Language Pack, additionally execute "Delivery Notes" in `references/tl.md`.

Check against the table below and mention only the items that apply to this game:

| Condition | Note to User |
|---|---|
| `source_issues.jsonl` has records for this game | List the affected members and locations; text there may still appear in the original language |
| `common` in `__metadata__.json` is `null` or `scripts_incomplete` is `true` | Engine UI text such as settings and save/load screens still appears in the original language |
| Custom statements containing source-language text in the approximate script have no corresponding items in `strings` | Text in these custom statements still appears in the original language |
| Data files found during "Source Inspection" were not packaged as Generic Packages | Text in those files still appears in the original language |
| Built-in app fonts were automatically bundled | Regular and bold fonts have been bundled (`unicode` line breaking enabled for `CJK`) |
| Target language uses a script not covered by built-in fonts such as `AR` or `TH` | Fonts were not replaced automatically; recommend using the font tool or manually replacing with a font supporting that script |

Always state on every delivery:

- After loading a save, text already saved inside save files and the history log will still appear in the original language.
- Visible text gap-filling and "Display vs. Program Values" judgments are based on static code inspection and cannot guarantee zero omissions; recommend spot-checking in-game and using screenshots to locate issues for further patching.

# Fonts

- **Automatic scope**: When the target language is `ZH`, `ZH-HANT`, `JA`, `KO`, or `RU` and `font: "none"` is not passed, the app's built-in regular (`LGBaseFont-Regular.ttf`) and bold (`LGBaseFont-Bold.ttf`) fonts are bundled by default; `CJK` also switches the `western` style to `unicode` line breaking, while `RU` keeps `western`. Other languages are not automatically replaced.
- **Overlay Translation Pack and Standalone Font Tool**: Places `DejaVuSans.ttf` and `DejaVuSans-Bold.ttf` under `game/` to shadow the engine's default regular/bold fonts, and overwrites game-bundled `.ttf`/`.otf` files at their original paths (distinguishing bold by filename without altering style references); for `CJK`, generates `game/zz_lg_font.rpy` to switch `western` to `unicode` inside `init 1999 python`. Both share the same target paths, so the last writer takes effect.
- **Standalone `tl` Language Pack**: Built-in fonts are placed in `game/tl/<language>/fonts/`, registered in `config.font_replacement_map` by `game/tl/<language>/zz_lg_font.rpy` inside `init 999 python hide`, with `translate <language> style default` configured; `CJK` also switches `western` to `unicode` line breaking inside `translate <language> python`. Font mappings are registered at startup, so same-named fonts may remain replaced after switching back to the original language, while line breaking restores with the language switch.
