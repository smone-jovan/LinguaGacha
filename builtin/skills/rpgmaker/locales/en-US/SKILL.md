---
name: rpgmaker
description: Must be loaded before translating, reviewing, analyzing, or modifying RPGMAKER (XP, VX, VX Ace, MV, MZ) games
---

The built-in parser recognizes RPGMAKER games and imports each game as a project asset. This skill provides RPGMAKER-specific methods for each stage.

# Source Inspection

After the game is submitted, inspect materials outside the source manuscripts using `game_files.reference.txt`; see "Source Manuscripts & Items". Inspectable scope: for MV and MZ, the data root directory (retaining the `www/` prefix in paths); for XP, VX, and VX Ace, the game root directory.

Text files other than data, plugins, and scripts are not in the source manuscripts; package those containing translatable text as supplemental Generic Packages via `generic-package`.

# Source Manuscripts & Items

Each game is a project asset whose item `file_path` points to the entire game. Source manuscript members are located under `sources/<file_path>/`:

|Engine|Data & Events|Plugins & Scripts|
|---|---|---|
|MV, MZ|`data/*.json` (MV may carry a `www/` prefix). Event commands are `code` and `parameters` inside `list[]`|`js/plugins.js` stores plugin parameters; `js/plugins/*.js` contains plugin source code|
|XP, VX, VX Ace|Each data file under `Data/` has a JSON projection `<original_filename>.reference.json` alongside it. Objects are written with `$class` and `$fields`, field names carry `@`, and `$ref` points to the first occurrence|Decompiled source code is located at `Data/<script_archive>.reference/NNNN.rb`, with script names in `scripts.json` in the same directory|

`sources/<file_path>/game_files.reference.txt` lists one file path in the game directory per line. Paths are relative to the game root directory and include images, audio, and other assets. Files that failed to read during import are still listed in the manifest. Projects imported with earlier versions do not have this file.

In MV and MZ, nested JSON inside plugin parameters, `note`, and script strings is split into multiple items by leaf value. Default translation fields and event script blocks are each kept as a single item even if they look like JSON.

# Default Status

An item's default status is determined by its source location, evaluating database fields and event text separately:

- File identity determines database field rules: only direct members of the data directory apply the standard database field allowlist; same-named files in subdirectories only recognize event text by event structure.
- Event structure determines event text rules: event commands in any data file are evaluated by command code.

|Default `NONE`|Default `RULE_SKIPPED`|
|---|---|
|Default translation fields in standard databases: actor names, nicknames, and profiles; names, descriptions, and battle messages of classes, skills, items, weapons, armors, enemies, and states|Database `note` and plugin-extended fields|
|Currency unit, terms, and category names in `System`, map display names, and the game title in MV and MZ|Game title in XP, VX, and VX Ace|
|Show Text `101` and `401` (including the MZ name box), and Show Scrolling Text `105` and `405`|Event Comments `108` and `408`, plugin parameters, and plugin command parameters|
|Show Choices `102` (corresponding `402` branch labels are written back in sync by the project)|Scripts `355` and `655`, scripts inside conditional branches, variable operations, and move routes, and string literals inside plugin and RGSS script source code|
|Change Name `320`, Change Nickname `324`, Change Profile `325`|Other command parameters, such as actor names compared in Conditional Branch `111`|

`NONE` items may still be compared or looked up by code, and `RULE_SKIPPED` items may still contain player-visible text. Released items will no longer be filtered out for appearances like `EV001` or `0=`, though they remain subject to source-language settings—items with mixed languages or no source-language characters may become `LANGUAGE_SKIPPED`.

# Dependency Coordination

1. Search events, plugins, and scripts under `sources/<file_path>/` using the source text to locate name definitions and read locations.
2. Confirm location by location how events, plugins, or scripts read the object. When all related locations access it by ID, the display name can be translated independently. If name-based references are found, synchronize the definition and corresponding references. For example, if `111` compares against an actor name just set by `320`, both locations must use the same translated name.
3. Check for duplicate-name collisions only among candidates in that lookup or branches within the same conditional check. Translate pure display text by context; when the reference relationship is unclear, keep the current value and report the location and reason.

Common dependency locations:

|Topic|Dependency Locations|
|---|---|
|Actor names|Initial database name, `320` Change Name, name comparisons in `111` Conditional Branch, `setName` or `name =` assignments in scripts, and `303` Name Input Processing. Actors that players can rename may only use `\N[n]` in dialogue|
|Name relationships|The same actor may use multiple names across different stages; each name corresponds to its own dependency locations|
|Category names|`equipTypes`, `skillTypes`, `weaponTypes`, `armorTypes`, `elements`, etc. may be referenced by name in plugins, `note`, or scripts—for example, `<属性威力:陰>` (an element-power notetag referencing an element name)|
|XP tag conventions|XP scripts often treat element names or state names as tags. It counts as a dependency only when code reading or comparing by name is found|
|Script text|For RGSS, inspect the `Vocab` module, `$game_message.add`, and `draw_text` first. For MV and MZ, inspect `TextManager`, `$gameMessage.add`, `drawText`, `drawTextEx`, `addCommand`, and `setText` first. Module names or string shapes alone cannot prove usage|
|Game title|In MV outside local mode, built-in save recognition compares the title stored in save data against the current title, so this dependency exists even without plugins. RGSS titles may be used by scripts as window identifiers or passed to system APIs. MV and MZ core JS is not in the source manuscripts, so finding no hits in a search does not prove there is no dependency|

# Visible Text in Default-Skipped Locations

Plugin parameters, `note`, comments, and scripts are skipped by default, yet plugins and scripts frequently store menus, tooltips, help text, and encyclopedia entries in them. Sources of visible text are as follows:

|Source|Engine Fact|Inspection Focus|
|---|---|---|
|Event commands|Map event pages, `CommonEvents.json`, and `Troops.json` battle event pages all have command lists, and move routes can also contain scripts|Exhaustively traverse all event sources|
|`355` and consecutive `655` at the same indentation|The entire event script block is treated as a single item|Translate only the display portion as a mixed item. For custom syntax defined by plugins or scripts, locate the code that interprets it and keep the original syntax intact|
|`111` script conditions, move route scripts|String literals in expressions are split into items|Distinguish comparison values, asset names, and display text|
|`122` script operand in Control Variables|String literals in expressions are stored into variables|Trace variable assignment, copying, replacement, and reads all the way to display locations|
|MV `356` Plugin Command|A single string; plugins typically split arguments by spaces|Translations must not add or remove spaces|
|MZ `357` Plugin Command|Runtime reads the argument object; following `657` lines are only editor display `"key = value"`|Translate the items corresponding to `357` parameters, and leave `657` items skipped|
|`108`/`408` comments, database `note`|Plugins read by first-line marker or tag|Handle under the mixed-item rules below|
|Plugin parameters|Only plugins with `status` equal to `true` in `js/plugins.js` are loaded|Inspect enabled plugins only|
|Plugin & script source code|Authors often group menus and tooltips in constant objects|Trace constants backward from display calls|
|Custom data tables|Plugins can load arbitrary files from `data/` into `$data…` global objects via `DataManager._databaseFiles` or similar|Locate data tables from loading code and `$data…` references, then determine field usage|

In `111`, `122`, move route scripts, and plugin/script source code, template strings and interpolated strings are split into fixed fragments whose order must not change.

RGSS uses the same event command IDs as above. The `122` script operand exists only in VX Ace, database `note` exists only in VX and VX Ace, and plugin commands and plugin parameters do not apply.

Visible text can also be displayed through indirect paths; input strings along the following paths are body text:

- Stored first in variables, arrays, or objects, then displayed via `\V[n]`, UI windows, or message logs.
- Substituted into templates via `replace` by plugins, e.g., replacement values for `{city}` or `[word]`.
- Drawn as images by text-picture plugins, e.g., `DTextPicture`.

When finding one end of a path, trace to the other end. Variable names in `System.json` only help locate candidates; strings may still be asset names, state values, or comparison keys.

When a string without an extension matches the last segment or trailing segments of a path in `game_files.reference.txt` without its extension, it is usually an asset name—for example, `Actor1` matching `img/faces/Actor1.png`. Confirm with the reading code.

A read conclusion for one plugin may be reused elsewhere only after confirming that the other location is read by the same code.

An item containing both program structure and display text is a mixed item; translate only the display portion:

- `108` and subsequent `408` lines form a single item. Plugins may match the first line exactly to identify a comment block—for example, `選択肢ヘルプ` (choice help) or `EVM:`—so keep the first line verbatim.
- Keep tag keys, parameter keys, delimiters, and asset values verbatim; evaluate each tag individually based on its reading code.
- Single-line `<key:value>` structures are covered as a whole by default Text Preserve, so batch translation will not alter the value inside. When the value is display text, handle it via "In-Conversation Translation".

# Control Codes & Placeholders

- Default control codes are case-insensitive; when `\n` is followed by `[`, it is `\N[n]`, not a newline.
- `%1` and `%2` in MV and MZ may move with word order. Positional `%s` and `%d` in RGSS cannot be reordered; adjust phrasing instead when word order needs to change.
- Some message plugins use `\N<name>` and `\NC<name>` to display the speaker. Default protection covers only `\N` and `\NC`, not the angle brackets. Once confirmed that an enabled plugin parses them this way, keep the angle brackets verbatim and keep the name inside consistent with the Glossary.
- Default protection covers only common format placeholders. Special formats such as space flags cannot be distinguished from ordinary percent-sign prose without call context; verify how they are consumed and add custom rules per `text-preserve`.

# Visible Text Gap-Filling

Candidates are `RULE_SKIPPED` items containing source-language text, excluding the following locations:

- Plugin parameters for plugins whose `status` is not `true` in `js/plugins.js`, as those plugins are never loaded.
- MZ `657` items, whose corresponding text is translated through the `357` parameter items.

Group candidates by the sources in "Visible Text in Default-Skipped Locations", locate the plugin, script, or event code that reads each location, and classify based on the read result:

|Read Result|Classification|
|---|---|
|Displayed to a window, message, text picture, or log|`Display`. For mixed items, translate only the display portion and handle via "In-Conversation Translation"|
|Used as a filename, switch key, object name, comparison value, or plugin marker|`Preserve`. If the code uses a display location's value for comparison or lookup, handle per "Dependency Coordination"|
|No reading code found across enabled plugins and scripts|`Preserve`; record the search scope|
|Reading code exists, but usage cannot be confirmed (e.g., read via a dynamic key)|`Pending`|

When the source text of a `Display` item is used elsewhere as a comparison value or lookup key, coordinate it under "Name dependencies" in "Post-Translation Check".

# Post-Translation Check

After the translation workflow writes translations, run batch script checks on the newly written items and their dependent locations:

|Check|Method|Handling|
|---|---|---|
|Control codes & placeholders|Read `TEXT_PRESERVE` and `LINE_COUNT_MISMATCH` warnings for the current items from the `warnings` dataset|Restore per "Control Codes & Placeholders"|
|Inline speaker names|For items whose source text contains `\N<` or `\NC<`, verify the corresponding angle-bracket wrapper is intact in the translation|Restore per "Control Codes & Placeholders"|
|Name dependencies|Trace newly written database names, category names, `320`, `324`, and gap-filled `Display` items to event conditions, `note`, or script read locations|Check definitions and references per "Dependency Coordination"|
|Name collisions|Check whether renamed items remain distinguishable within the same name-based lookup or conditional check (e.g., two elements looked up by the same plugin)|Adjust colliding names and synchronize corresponding references|
|Plugin recognition markers|For items containing program structure, verify that first-line markers, tag keys, and technical values match the source text|Restore verbatim|
|Game title|Check whether the MV or MZ title item has been translated|Do not modify; explain the impact on save recognition at delivery|

# Delivery Notes

Check the table below at delivery, and inform the user only of items whose conditions apply to this game:

|Condition|Explain to User|
|---|---|
|`source_issues.jsonl` has records for this game, or syntax errors exist in `111` conditions, variable operations, move route scripts, or plugin/script source code|The affected members and scripts, whose text may still appear in the original language|
|MV or MZ game|Core JS is not in the source manuscripts, so engine text inside it will still appear in the original language|
|XP, VX, or VX Ace game|The title in `Game.ini` does not produce an item, so the window title will still appear in the original language|
|Text files discovered in "Source Inspection" were not packaged into a Generic Package|Text inside them will still appear in the original language|
|There are locations requiring coordination that have no writable items and no patch was created|Those locations, and how translating only one side may alter game behavior|

Always state on every delivery:

- "Visible Text Gap-Filling" is based on static code inspection and cannot guarantee zero omissions. Advise the user to spot-check in-game and use screenshots to locate any remaining untranslated text.

# Fonts

- For MV and MZ, overwrite the font files under `fonts/` in the data root using the target font with the original filenames. The engine detects font format by content, so loading references do not need to be rewritten.
