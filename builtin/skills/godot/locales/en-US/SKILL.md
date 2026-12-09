---
name: godot
description: Must be loaded before translating, reviewing, analyzing, or modifying Godot or ACTION GAME MAKER games
---

The built-in parser recognizes Godot games and imports each game as a project asset. ACTION GAME MAKER is built on top of Godot and is handled using this skill. This skill provides Godot-specific methods for each stage.

# Source Inspection

After the game is submitted, inspect materials outside the source manuscripts using `game_files.reference.txt`; see "Source Manuscripts & Items". The inspectable scope is the game root directory, excluding `.godot/`.

Text-format `.tscn`, `.tres`, and other custom data files are not in the source manuscripts; package those containing translatable text as supplemental Generic Packages via `generic-package`. C# or Mono DLLs and GDExtension native libraries are not processed.

# Source Manuscripts & Items

Each game is a project asset whose item `file_path` points to the entire game. `sources/<file_path>/` contains the original files for the following members and writes projections alongside them:

|Member|Contents|Projection|
|---|---|---|
|`project.binary`|Project settings|`project.binary.reference.json`|
|`.gdc`|Compiled GDScript|`x.gdc.reference.gd` decompiled script, `x.gdc.reference.json`|
|`.gd`|GDScript source code|None, readable directly in source|
|`.scn`, `.res`|Binary scene `PackedScene` or custom resource `Resource`|`x.scn.reference.json`, `x.res.reference.json`|
|`.translation`|Translation table, all locales|`x.translation.reference.json`|
|`.po`|PO translation catalog|None, readable directly in source|

Candidates are discovered by extension, case-insensitively. Binary members are identified by file header: `GDSC` indicates a compiled script. `RSRC` and `RSCC` distinguish translation tables from other resources by resource `type` (for example, a `.res` file can also be a translation table). Projection filenames append `.reference.json` or `.reference.gd` after the member path. If parsing a member fails, no projection is generated and the failure is recorded in `source_issues.jsonl`.

Path mapping:

- Exported scenes are usually located at `.godot/exported/<id>/export-<hash>-<name>.scn`, while code and `external` reference the original path `res://…/<name>.tscn`; match them by name.
- Compiled scripts keep their original path with only the `.gd` extension replaced by `.gdc`. Code and `external` still write `res://…/x.gd`.

`sources/<file_path>/game_files.reference.txt` lists one file path per line relative to the game root directory. PCK members are listed under their unpacked paths, and the manifest includes all assets such as images, audio, `.remap`, `.import`, and custom data files like JSON and CSV. Files that failed to read during import are still listed in the manifest. Projects imported with earlier versions do not have this file.

## Projections

The unified structure of JSON projections is as follows:

|Field|Meaning|
|---|---|
|`internal_file_path`|Member path|
|`type`|`GDSC`, `PackedScene`, resource class name, `OptimizedTranslation`, `Translation`, `TranslationPO`, or `ProjectSettings`|
|`strings`|All writable string locations in this member, including strings that do not produce items. Each entry is `{ location, text, context }`|

Body fields by type:

|Type|Body Fields|`context`|
|---|---|---|
|`GDSC`|None; source code is in `x.gdc.reference.gd`|`line N`, i.e., line `N` of `x.gdc.reference.gd`|
|`PackedScene`|`external` (external resources), `resources` (internal resources), `nodes[]` (`{ path, type, instance, groups, properties }`), `connections[]` (`{ from, signal, to, method }`)|`<node_path>:<property>`|
|Resource|`external`, `resources[]` (`{ path, class, properties }`)|`<class_name>.<property>`|
|Translation table|`locale`, `selected` indicating whether this table is selected for translation|Message key, or `null` if it cannot be recovered|
|`ProjectSettings`|`settings` (all settings), `translation` (`{ fallback, locale, tables }`)|No `strings`|

Node paths are relative to the scene root, where the root node is `.`. Instanced nodes have `type` set to `null` and `instance` pointing to the instanced scene.

Non-JSON types in property values:

|Representation|Meaning|
|---|---|
|`{ "$string_name": "…" }`|`StringName`|
|`{ "$node_path": "a/b:prop" }`|`NodePath`|
|`{ "$dictionary": [[key, value], …] }`|Dictionary where keys may be non-strings|
|`{ "$ext": "res://…" }`|External resource reference|
|`{ "$sub_resource": N }`|Internal resource, where `N` is the index in `resources`|
|`{ "$type": "VECTOR2" }`|Numeric types such as vectors and colors; Packed arrays additionally have `$length`. `PackedStringArray` is written directly as a JSON string array|

`x.gdc.reference.gd` restores line numbers matching the original script; comments were stripped at compile time and whitespace is only approximate. Line numbers and string literals match the original script and can be searched directly.

## Location Coordinates

Projection `strings[].location` distinguishes coordinates by `kind`:

|`kind`|Coordinates|Corresponding Location|
|---|---|---|
|`gdsc`|`token`|`strings` in `x.gdc.reference.json`; `context` gives the line number|
|`scene`|`node`, `property`|Property on `nodes[node]`, where `node` is the index in `nodes`|
|`resource`|`offset`|`strings` in a resource or non-optimized translation table|
|`slot`|`word`|`strings` in an optimized translation table|

`.gd` and `.po` have no projections; search directly in the source files.

# Default Status

The following strings do not produce items:

- Strings containing Private Use Area characters, starting with `res://`, `user://`, or `uid://`, or formatted like `#fff` / `#rrggbbaa` color values.
- Strings with no letters remaining after stripping format placeholders such as `%s`, `{…}`, and `[…]`.
- Literals in `.gd` prefixed with `&`, `^`, or `$`.
- Resources other than custom `Resource` classes, as well as `GDScript`, `Shader`, `ShaderInclude`, and `VisualShader` embedded in resources.
- Translation tables for unselected locales.

Strings that produce items receive a default status based on their location:

|Default `NONE`|Default `RULE_SKIPPED`|
|---|---|
|`text`, `tooltip_text`, `dialog_text`, and `placeholder_text` properties in scenes, including list items such as `popup/item_N/text`|Strings that are already message keys in the selected translation table|
|`title` on `Window`, `AcceptDialog`, `ConfirmationDialog`, `FileDialog`, and `Popup` nodes|Dictionary keys, either side of `==`, `!=`, `in`, or `match`, and subscript lookups `x["…"]`|
|Direct assignments in compiled scripts to `text`, `tooltip_text`, `dialog_text`, `placeholder_text`, and `title`|Arguments to annotations and `assert`, and assignments to `code`, `source_code`, or `expression`|
|Arguments to display calls in compiled scripts: `tr`, `tr_n`, `atr`, `atr_n`, `set_text`, `set_tooltip_text`, `set_placeholder`, `add_item`, `add_icon_item`, `add_check_item`, `add_radio_check_item`, `set_item_text`, `set_item_tooltip`, `set_tab_title`, `add_text`, `append_text`|Arguments to code-level calls in compiled scripts, such as `print`, `get_node`, `load`, `connect`, `emit_signal`, `call`, `get`, `set`, `has`, `is_action_pressed`, `add_to_group`, `play`, `change_scene_to_file`|
|All translated entries in the selected translation table|`StringName` values in scenes and resources|

All other strings are judged by appearance: `NONE` if they contain whitespace or non-ASCII characters, otherwise `RULE_SKIPPED`.

- Call matching only recognizes parentheses directly enclosing the literal; literals inside arrays or dictionaries are judged by appearance.
- In `.gd` source files, dictionary keys and comparisons are recognized only from characters immediately surrounding the literal; both display calls and code calls are judged by appearance.

`NONE` items may still be compared or looked up by code, and `RULE_SKIPPED` items may still contain player-visible text.

# Write-Back Granularity

Each item rewrites only its own location:

- Compiled scripts append new constants by token; other references to the same constant keep the original text.
- Scenes redirect by "node + property" to the new value; values shared by other nodes keep the original text.
- Resources, `.gd`, `.po`, and translation tables are rewritten by range or slot.

When the game compares, looks up, or persists modified values, handle it according to "Dependency Coordination".

# Translation Tables

Only one locale's translation table is translated:

1. If the project's `fallback` locale has a translation table, translate that locale. When `fallback` is unset, it defaults to `en`.
2. Otherwise, translate the locale of the first table in the registration order of `internationalization/locale/translations`, and change `fallback` to that locale on export.
3. Tables that are registered but not shipped in the package do not participate in selection.

Locale matching is exact (`en` and `en_US` do not match). `translation` in `project.binary.reference.json` gives the selection result, and `selected` in translation table projections matches it.

Unselected tables serve as parallel reference corpora in projections. Optimized translation tables store only hashes; `context` is the message key reverse-looked up from strings in scripts, scenes, resources, and message keys in other translation tables, or `null` when not found.

## Message Key Determination

Distinguish by location first, then compare text:

1. Translated-text slots in the selected translation table are translated normally, even when the source text equals the message key. These slots are `strings` in translation table projections where `selected` is `true`, and `msgstr` in `.po` files listed in `translation.tables`.
2. For strings in code, scenes, and other resources that equal a message key, inspect the reading code to confirm usage. Revert only confirmed mistranslated message-key references back to the source text; mark as Pending when evidence is insufficient.

For example, in a translation table entry `Start → Start`, the `Start` on the right is the translation slot and can be translated into the target language. `tr("Start")` in code uses the message key and must keep the original text.

# Dependency Coordination

1. Search `.gd`, `.gdc.reference.gd`, and JSON projections under `sources/<file_path>/` using the source text to trace whether a display value flows into dictionary subscripts, comparisons, `match`, or save data.
2. When display text and internal keys are separate, translate only the display location. If a script passes button text into `match`, the button translation must match the comparison value in the corresponding branch. When a dictionary looks up entries by display name, synchronize both the dictionary key and the subscript lookups using that name.
3. If it is impossible to determine which object a dynamic key corresponds to, or whether old save data can still be read after renaming, keep the current values at the relevant locations and explain why at delivery.
4. Check for duplicate-name collisions separately within each dictionary or within each branch statement. Distinct keys in the same dictionary must remain distinguishable, while independent dictionaries may share the same translated name.

Node names, signal names, group names, input action names, and animation names do not produce items and must not be modified. String items in code that reference them must keep the original text.

# Control Codes & Placeholders

Default protection matches the `godot` preset of `text-preserve`:

- `%s`, `%.2f`, and `%-5d` are substituted positionally and cannot be reordered; adjust phrasing instead when word order needs to change.
- `{name}` is substituted by name and may move with word order.
- Keep BBCode tags such as `[b]`, `[/b]`, and `[color=red]` as-is. Resource paths between `[img]` and `[/img]` are not covered by default protection, and should also be kept as-is.

# Visible Text Gap-Filling

Candidates are `RULE_SKIPPED` items containing source-language text. First identify translation slots and message-key references per "Message Key Determination". After finding the code that reads the location, classify based on the read result:

|Read Result|Classification|
|---|---|
|Displayed to a control, dialogue, tooltip, or log UI|`Display`; handle via "In-Conversation Translation"|
|Used as a comparison value, dictionary key, lookup key, save value, node path, resource name, or translation table message key|`Preserve`. If the script uses a display location's value for comparison or lookup, handle per "Dependency Coordination"|
|No reading code found|`Preserve`; record the search scope|
|Reading code exists, but usage cannot be confirmed (e.g., read via a dynamic key)|`Pending`|

For `.gdc`, the reading code is near the `context` line in `x.gdc.reference.gd`; for scene properties, the reading code is in the attached script indicated by the node's `script` property.

# Post-Translation Check

After translations are written, run batch script checks on the newly written items and their dependent locations:

|Check|Method|Handling|
|---|---|---|
|Control codes & placeholders|Read `TEXT_PRESERVE` and `LINE_COUNT_MISMATCH` warnings for the current items from the `warnings` dataset|Restore per "Control Codes & Placeholders"|
|Name dependencies|For newly written items and gap-filled `Display` items, search by source text across comparisons, dictionary keys, `match`, subscripts, and lookup locations|Handle per "Dependency Coordination"; mark as Pending when evidence is insufficient|
|Comparison value collisions|Check dictionary keys or branch values within the same conditional involved in the current changes, including candidates kept as original|If originally distinct targets become indistinguishable, adjust the translation and synchronize reading locations|
|Translation table message keys|Check locations and reading code per "Message Key Determination"|Revert confirmed mistranslated message-key references: `dst: ""`, `status: "EXCLUDED"`|

# Delivery Notes

Check the table below at delivery, and inform the user only of items whose conditions apply to this game:

|Condition|Explain to User|
|---|---|
|`source_issues.jsonl` has records for this game|The affected members, whose text may still appear in the original language|
|There are translation tables with `selected` equal to `false`|When the OS language or in-game language menu selects those locales, the game will still display the original text in them|
|`game_files.reference.txt` lists C# or Mono DLLs or GDExtension native libraries|Text inside them will still appear in the original language|
|Text files discovered in "Source Inspection" were not packaged into a Generic Package|Text inside them will still appear in the original language|

Always state on every delivery:

- "Visible Text Gap-Filling" and "Dependency Coordination" are based on static code inspection and cannot guarantee zero omissions. Advise the user to spot-check in-game and use screenshots to locate any remaining untranslated text.

# Fonts

- When resources are still inside a PCK or EXE embedded pack, unpack them into loose directories before modifying.
- When the `[remap]` section of an `.import` file has `type="FontFile"`, change only `path` in that section to point to the new font resource, leaving everything else unchanged.
- The new font resource is a binary `FontFile` resource with only the `data` property set.
- Controls without an explicit font override use the default theme font. Append a `[gui]` section at the end of `override.cfg` in the game root directory and set `theme/custom_font` to the new font resource.
- When the project setting `application/config/disable_project_settings_override` is `true`, the engine does not read `override.cfg`.
