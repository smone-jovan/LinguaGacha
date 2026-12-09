---
name: tyrano
description: Must be loaded before translating, reviewing, analyzing, or modifying Tyrano (TyranoScript, TyranoBuilder) games.
---

Built-in parsers recognize TyranoScript games, importing each game as a single project asset. This skill provides methods for TyranoScript at each stage.

# Source Inspection

After submitting the game, inspect materials outside the source manuscripts per `game_files.reference.txt`; see "Source Manuscripts & Items". The referenceable scope is `<app>/data/`.

Text files loaded by scripts outside `<app>/data/` or with extensions other than `.ks` and `.js` are not in the source manuscripts; those containing translatable text should be packaged as supplemental Generic Packages via `generic-package`.

# Source Manuscripts & Items

Each game is a project asset whose items have `file_path` pointing to the entire game, with source manuscript members located under `sources/<file_path>/`. The application directory `<app>` is `resources/app`, or empty for web versions or project-directory layouts:

| Member | Contents |
|---|---|
| `<app>/data/**/*.ks` | Scenario scripts, including system scenarios, macros, and plugin scenarios under `scenario/`, `system/`, and `others/plugin/` |
| `<app>/data/**/*.js` | Game-specific scripts and plugins |
| `<app>/data/system/Config.tjs` | Engine configuration; only `System.title` generates an item |

The original files are directly readable with no projection. The engine, third-party libraries, and assets under `<app>/tyrano/` are not in the source manuscripts; their paths are listed in `sources/<file_path>/game_files.reference.txt`.

Scenarios are split according to the engine's parsing rules, with one item corresponding to one raw text node or parameter value:

- Body text breaks at tags such as `[r]`, `[p]`, and `[l]`, so a single sentence may be split across multiple items. Keep the word order and continuity across fragments in translations, and do not add line breaks.
- `#name:expression` lines set the speaker, `*label|title` are jump targets, `;` and `/* */` are comments, and leading `_` preserves leading whitespace.
- Content between `[iscript]` and `[endscript]` executes as JavaScript, and content between `[html]` and `[endhtml]` is inserted as HTML.

# Default Status

On import, usage is classified by the tag, parameter, and code location of the source text:

| Usage | Source | Default Status |
|---|---|---|
| `text` | Regular body text; `text` of `glink`, `ptext`, `mtext`, `tb_ptext_show`, `dialog`, `ruby`; `name` of `title`; `val` of `text`; `System.title` | `NONE` |
| `name` | Name on `#` lines, `jname` of `chara_new`, `name` of `chara_ptext` | `RULE_SKIPPED` |
| `parameter` | `name` of `voconfig` (voice lookup key; generates an item even when ASCII-only), and values containing non-ASCII characters in other tag parameters, such as macro parameters, character IDs, and filenames | `RULE_SKIPPED` |
| `code` | Strings in `[iscript]` and `.js`, `exp`, `cond`, and `preexp` parameters, expressions starting with `&`, and content inside `[html]` | `RULE_SKIPPED` |

Other ASCII-only parameters and macro parameter references starting with `%` do not generate items; the reviewable scope is determined by the items actually generated. `RULE_SKIPPED` indicates items that require judgment by usage—they may still contain player-visible text and will be written back normally once included.

# Dependency Coordination

Trace from speaker lines or tag parameters to their read sites to confirm whether the name is used for display, character resolution, voice registration, or script comparison. The same name may serve multiple purposes; check every use before renaming.

## Names & Voices

In `chara_new`, `name` is the character ID and `jname` is the display name. When the name on a `#` line or `chara_ptext` matches a `jname`, it is first converted to the corresponding ID, then the character is looked up by ID and its `jname` is displayed; if no matching character exists, that text is displayed directly. `[voconfig name=…]` registers auto-voices by name, so the name on `#` lines must match the registered key. Names without a character definition may also be voice keys.

1. Keep character IDs unchanged.
2. When translating `jname`, search all `#` lines, `chara_ptext`, `[chara_config]`, and script comparisons using the original `jname`, and update all sites referenced by display name to the same translated name.
3. Before modifying a `#` line, check character IDs, comparisons against `f.` or `sf.` variables, and `voconfig` registrations of the same name. If that line triggers voices by name, update the registration key in sync when renaming; if it only displays the name, translate according to that speaker.
4. Keep dynamic names, duplicate definitions, and same-name ambiguities as-is and mark them as Pending.

# Write-Back Constraints

Write-back prioritizes preserving normal script syntax. When body text, names, or parameters cannot be represented directly, the product automatically rewrites them into `&String.fromCharCode(…)` or `[text val="…"]`, restoring them to plain text on re-import.

The following translations cannot be written back and will cause translation generation to fail:

- `code` parameter items can only be written back in normal syntax. In newer engine versions, translations must not contain `\`, nor contain `"`, `'`, and backtick simultaneously.
- In older engine versions, `code` parameter translations must not contain spaces, `#`, `[`, `]`, nor contain `"` and `'` simultaneously.
- Script strings containing line breaks in the source text become a single line after rewriting, which alters the scenario's node indices. Keep such items as the source text.
- `System.title` translations must not contain `;`, `"`, `=`, `//`, line breaks, or leading/trailing whitespace. Quotation marks, semicolons, and comments flanking the source text remain preserved.

# Visible Text Gap-Filling

Candidates are `RULE_SKIPPED` items containing source-language characters; determine usage by the source text's position in the source manuscripts, and handle `name` items per "Dependency Coordination". Locate the code that reads the candidate based on its position:

| Location | Read Mechanism | Investigation Focus |
|---|---|---|
| Macro call parameters | `[macro name=X]` defines tag `X`, and `%parameter` inside the macro body is substituted on call | Locate the macro definition across all `.ks` files and trace which tags `%parameter` enters |
| Plugin tag parameters | Plugin `.js` defines tags via `tyrano.plugin.kag.tag.X` | Determine parameter usage from the plugin code |
| Strings in `[iscript]` and `.js` | Display text often flows through `tf.`, `f.`, or `sf.` variables and is written to the page via `[emb exp="…"]`, `ptext`, or jQuery | Trace assignments backward from the display sites |
| `exp`, `cond`, `preexp` parameters and `&` expressions | The entire value is JavaScript | Modify only the display strings within |
| `[html]` content | Inserted into the page as a block | Modify only the text between tags; keep tags and attributes as-is |

After locating the reading code, classify by read result:

| Read Result | Classification |
|---|---|
| Enters body text, `ptext`, `glink`, `[emb]`, dialog boxes, or page elements | `Display`; handle via "In-Conversation Translation". Translations must satisfy "Write-Back Constraints" |
| Used as `storage`, `target`, `name`, variable name, selector, class name, filename, comparison value, or lookup key | `Preserve`. If the value is used for both display and program lookup or comparison, handle per "Dependency Coordination" |
| No reading code found | `Preserve`; record the search scope |
| Reading code exists, but usage cannot be confirmed (e.g., read via a dynamic key) | `Pending` |

# Post-Translation Check

After translations are written, run the following checks in batch via script on the items written in this round and their dependent locations:

| Check | Method | Handling |
|---|---|---|
| Text Preserve & line count | Read `TEXT_PRESERVE` and `LINE_COUNT_MISMATCH` for the current items from the `warnings` dataset | Restore protected segments from the source text and remove newly added line breaks |
| Name dependencies | For `name` items written in this round and gap-filled `Display` items, search `#` lines, `chara_ptext`, `voconfig`, and script comparisons using the source text | Handle per "Dependency Coordination"; mark as Pending when evidence is insufficient |
| Lookup key collisions | Check character display-name resolution, auto-voice registration, and script branches separately. Verify whether the same lookup can still distinguish the original characters, voices, or branches after renaming | Adjust colliding names and synchronize actual references per "Names & Voices" |
| Write-back constraints | Check translations of `code` items, script strings whose source contains line breaks, and `System.title` | Rewrite per "Write-Back Constraints". Restore items that cannot be rewritten to `dst: ""`, `status: "EXCLUDED"` |

# Delivery Notes

Check against the table below upon delivery, and report only the conditions met by this game to the user:

| Condition | Note to User |
|---|---|
| `source_issues.jsonl` has records for this game, or script blocks have syntax errors or produced no items | The affected members and script blocks, where text may still appear in the source language |
| Text files found during "Source Inspection" were not packaged as Generic Packages | Text in those files still appears in the source language |
| Scripts draw text directly via Canvas or plugins | Font replacement only covers message boxes, text layers, and choice buttons; such text may have missing glyphs |
| Remotely loaded or runtime-concatenated text was found during gap-filling | Such text has no complete items and may still appear in the source language in-game |

Always state on every delivery:

- Visible Text Gap-Filling and Dependency Coordination rely on static code inspection and cannot prove zero omissions. Recommend that the user spot-check in-game and use screenshots to locate any omissions.

# Fonts

- Add font files and a stylesheet declaring `@font-face`, and `@import` that stylesheet at the beginning of the main stylesheet `tyrano/tyrano.css`.
- When the main stylesheet begins with a BOM, place `@import` after the BOM.
- Apply font rules to `p`, `.message_inner`, `.glink_button`, and `.text_box` under `#tyrano_base`, using `!important`.
- Added files must not overwrite existing game files of the same name.
