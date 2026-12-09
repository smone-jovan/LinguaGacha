This document provides stage-specific methods for standalone Ren'Py `.rpy` translation scripts and legacy `.rpy` migration packages, used alongside the main skill `SKILL.md` (inheriting its "Control Codes and Placeholders") and `generic-package`.

# Source Inspection

Determine the processing entrypoint by material structure:

| Material Structure | Identifying Features | Processing Entrypoint |
|---|---|---|
| Raw `.rpy` script | Standalone `.rpy` file or `game/tl/<lang>/` directory | Inspect block structure, then wrap as a single `.generic` per "Import Preparation" |
| Official `.rpy` Generic Package | Unpacks to a `files/` manuscript directory, write-back script, `README.md`, and `items.json` with `file` fields | Process or write back per locator notes inside the package |
| Legacy migration package | Unpacks to `files/` (or an early single-file `source.rpy`), and `items.json` contains `renpy_rpy_ref`, `legacy_template`, or `legacy_file_type` | Reuse existing items; handle write-back per "Write-Back & Verification" |

## Block Boundaries and Pairing

- **Block boundaries**: Only `translate <lang> <label>:` defines block boundaries—**never pair across blocks**; `strings` is a string-table block, `python` is a script block (skipped), and all other `<label>` blocks are dialogue blocks.
- **Distinguishing comments**: `# game/...:<line>` and `# TODO:` only provide context and are not template lines; on dialogue template comment lines, strip only one leading `#` and one optional space.
- **Pairing rules**:
  - In `strings` blocks, pair `old "..."` only with the `new "..."` immediately following it; when multiple `old` lines appear consecutively, skip the unpaired earlier ones and pair only the last pending `old`.
  - When a dialogue block contains unrelated statements mixed in, align in order by skeleton and the count of strings preceding the body text; mismatched speaker variables must never be paired together.

## Speakers, Attributes, and Trailing Parameters

**Top-level strings are the body text**; strings inside parentheses or subscripts belong to `who` expressions or trailing parameters:

| Statement Form | Example | Name Slot & Handling |
|---|---|---|
| Bare literal name | `"Alice" "Hello"`, `'Alice' "Hello"`, `u'Alice' "Hello"`, `r'A\B' "Hello"` | Extract as `name`, preserving original quote and prefix slots |
| Parenthesized adjacent concatenation | `("Al" "ice") "Hello"` | Concatenate and extract as `name` |
| Static wrapper or `Character` | `_("Alice") "Hello"`, `Character("Alice", color="#fff", callback=fn) "Hello"` | Extract only the 1st static string argument; leave remaining arguments untouched |
| Variable, dynamic, or narration | `e "Hello"`, `Character(None, ...)`, `Character("expr", dynamic=True)`, `people["Alice"] "Hello"`, `"Hello"` | No name slot (omit `name`); translate body text only |
| Character sprite attributes | `"Alice" happy -sad "Hello"`, `Character("Alice", image="alice") happy "Hello"`, `_("Alice") @ happy "Hello"` | Preserve as-is; do not include in name or body text |
| Trailing narration keywords | `"Narration" with "transition"` | `with`, `nointeract`, `id` are dialogue suffixes; the first string is the narration body text |
| Trailing function or callback arguments | `with PushMove("x")`, `(cb_name="mr")`, `(multiple=2)` | Program arguments; strictly forbid modification and exclude from pairing counts |

## Filtering and Existing Translations

- **Skip scope**: Empty source text, complete asset references (pure URL, Base64 data URI, or pure asset path; keep mixed sentences containing body text), pure interpolations `[var]`, or pure control strings with no visible text left after stripping `{...}` / `[...]`; **exception**: retain eligibility if starting with `{#...}` or `{image=...}`.
- **Existing translations**: A target line whose body text is non-empty and differs from the source, or whose name slot has been modified (even if the body text equals the source), counts as already translated; skip completed lines per user goal, or extract in full and backfill `dst`, `name_dst`, and `PROCESSED` after submitting the asset.

# Import Preparation

Whether a single `.rpy` or an entire `game/tl/<lang>/` directory, wrap it via `generic-package` into a single multi-file `.generic` asset:

- **Base manuscripts**: Save as-is to `files/<relative_path>`, preserving directory hierarchy as well as `.rpy` files that have no translatable items.
- **`items.json`**: Each record writes `message`, optional string `name` (omit when absent), `file` (corresponding to `files/<file>`), and private locators such as enclosing block (`lang`, `label`, `kind`), template/target line numbers, and literal slots.
- **Recovery materials**: Save 1 write-back script for the whole package (grouping by `file` to write back into the `files/` tree) and 1 `README.md` (specifying applicable skills `renpy` including `references/rpy.md` and `generic-package`, encoding, and slot conventions); representative samples must cover escaped quotes, consecutive spaces, newlines, character attributes, and trailing parameters.

# Source Manuscripts & Items

Generic Packages unpack into `sources/<file_path>/`, with base manuscripts in `files/` and item `row_number` values matching `items.json` array indices one-to-one. Legacy migration packages use the following private locator fields:

| Field | Locating Method |
|---|---|
| `file` | Relative path to base manuscript, corresponding to `files/<file>`; early single-file migration packages lack this field and read root `source.rpy` directly |
| `legacy_file_path` | Optional; records the original asset path when a legacy path was escaped due to conflict or non-portable characters |
| `renpy_rpy_ref` | Original `block` (`lang`, `label`, `kind`), `pair` (1-based `template_line` / `target_line`), and `slots` (literal indices corresponding to `NAME`, `DIALOGUE`, `STRING`) |
| `legacy_template` | Archaic string locator storing the original comment template line text; match against the enclosing block and base manuscript when `renpy_rpy_ref` is `null` |
| `legacy_row` | Original item row number; when locators are missing, cross-check against source text and the corresponding base manuscript |
| `legacy_file_type` | Original asset type (`RENPY_RPY` or `NONE`) |

- **Legacy slot verification**: Historical v1 `renpy_rpy_ref.slots` did not recognize single-quoted names (such as `'Alice' "Hello"`), so `DIALOGUE`'s `lit_index` may be undercounted by `1`; when writing back legacy migration packages, verify slots directly against the corresponding base manuscript rather than trusting old indices blindly.

# Post-Translation Check

Execute the "Control Codes and Placeholders" check in `SKILL.md`, and additionally verify:

- Quotes, backslashes, newlines, and consecutive spaces in body text are properly escaped inside Ren'Py literals with all quotes closed.
- Items with `name_dst` contain no characters that break speaker syntax and no unintended newlines.

# Write-Back & Verification

## Status and Target Value Alignment

Consume `items/entries.jsonl` from the same project version and the write-back input returned by `generateFiles()` (`<writeback.input_path>/<file_path>/items.json`), aligning by `file_path` and `row_number`:

| Item Status | Write-Back Behavior |
|---|---|
| `PROCESSED` | Write final body text and translated name into their slots; write `""` for completed empty translations, and write identical text as usual; if a name slot's `name_dst` is empty, fall back to writing the source name |
| All other unfinished statuses | Preserve the target line in the base manuscript as-is (including existing non-empty translations or original `""` empty placeholders—never backfill source text) |

## Slot Write-Back and Encoding/Decoding

- **Execution entrypoint**: For official packages, read and inspect the package's write-back script source code before executing it; legacy migration packages lack a built-in script, so group directly by `file` using the base manuscripts and locator fields (preserve base manuscripts without translatable items as-is).
- **Line-level baseline and fidelity**:
  - `LABEL` blocks preserve target-line indentation and use the template comment line (stripping `# `) as the code baseline when replacing target slots, keeping trailing parameters such as `with PushMove("x")` and `(cb_name="mr")` intact.
  - `STRINGS` blocks directly replace the 1st literal on the target `new` line.
  - Preserve original source slices for unmodified slots whenever possible (such as `r"..."` or original quote style); non-target blocks, `translate <lang> python:`, and comment template lines remain untouched.
- **Dual-track encoding/decoding**:
  - **Body text (Ren'Py semantics)**: When decoding ordinary strings, first collapse consecutive spaces and newlines into a single space, then interpret `\n`, `\{`, `\[`, `\%`, `\uXXXX` in a single pass (`r"..."` is neither collapsed nor unescaped); when writing back ordinary double-quoted strings, escape `\`, `"`, `\n`, **write consecutive spaces starting from the 2nd space as `\ `**, and escape control characters and line separators as `\uXXXX`.
  - **Names (Python semantics)**: Encode and decode as Python literals (no space collapsing); for parenthesized adjacent-concatenated names such as `("Al" "ice")`, write the translated name into the first string and `""` into the rest, keeping the literal count unchanged.

## Read-Back Verification

After writing out, re-parse all generated `.rpy` files and verify item by item:

- Completed slots have the right values, unfinished lines and non-target blocks are unchanged, and there are no unclosed quotes or broken indentation.
- `old` keys in `strings` blocks of the same language do not collide across files.

# Delivery Notes

- **Restoring directories and extensions**: Multi-file packages output the full `.rpy` directory tree following relative paths under `files/`, ready to place back into `game/tl/<lang>/`; early single-file migration packages strip `.generic` (and migration-avoidance suffixes) to restore `.rpy`.
- **Scope disclosure**: If there are skipped blocks, legacy items that cannot be written back automatically due to missing locators, or special syntax lines requiring in-game verification, disclose them accurately upon delivery.
