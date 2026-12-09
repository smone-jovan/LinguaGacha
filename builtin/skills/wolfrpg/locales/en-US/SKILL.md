---
name: wolfrpg
description: Must be loaded before translating, reviewing, analyzing, or modifying WOLF RPG games.
---

Built-in parsers recognize WOLF RPG games, importing each game as a single project asset. This skill provides methods for WOLF RPG at each stage.

# Source Inspection

After submitting the game, inspect materials outside the source manuscripts per `game_files.reference.txt`; see "Source Manuscripts & Items". The referenceable scope is the game root directory.

Among text files outside the source manuscripts, those containing translatable text should be packaged as supplemental Generic Packages via `generic-package`.

# Source Manuscripts & Items

Each game is a project asset whose items have `file_path` pointing to the entire game. `sources/<file_path>/` contains `.dat` and `.project` under `Data/BasicData/` as well as map `.mps` files. Members supported by the parser have a sidecar projection `<member_path>.reference.json`. No projection is generated on parse failure, and failures are recorded in `source_issues.jsonl`. When companion files are missing, the projection still writes the structure, but `usage` does not reflect actual usage, and that member is likewise recorded in `source_issues.jsonl`. Projections contain:

- `data`: Parsed structure. Commands in common events and map events are `{ code, integers, strings }`, and databases contain types, fields, record names, and string values.
- `strings`: All editable slots, each `{ text, location, usage, context }`, where `usage` is `text` or `metadata` and `context` explains the source.

`sources/<file_path>/game_files.reference.txt` lists one file path from the game directory per line, relative to the game root. Files that failed to read on import are still listed in the manifest. Asset paths in commands and databases usually omit the leading `Data/`. Projects imported earlier do not have this file.

`location` is a zero-based physical index in the projection; `kind` has the following meanings:

| `kind` | Source |
|---|---|
| `database_string` | String value in `.dat`, where `context` is `"Type / Record Name / Field"` |
| `database_type`, `database_record`, `database_field` | Type name, record name, and field name in `.project` |
| `common_name`, `common_command` | Event name and command string in `CommonEvent.dat`; `command` is the index in `data.events[event].commands` |
| `map_name`, `map_graphic`, `map_command` | Map event name, page walk graphic, and command string |
| `game_string`, `tileset_string` | `Game.dat`, `TileSetData.dat` |

When selecting items to translate, check database names and parameters that may participate in lookups per "By-Name References", and handle concatenated filename values per "Resource Paths".

# Default Status

Items generated from positions where `usage` is `text` default to `NONE`; all others default to `RULE_SKIPPED`:

| `NONE` | `RULE_SKIPPED` |
|---|---|
| Message `101`, Choices `102` | Event names, all names in `.project` |
| Display text of `150` String Picture | String parameters of other commands such as `250` Database Operations, `210` Common Event Calls, `212`/`213` Labels |
| `122` directly assigned strings | Filename parameters such as sound effects and images, walk graphics, tilesets |
| Values of string-type fields in `.dat` | Values of file-type or other-type fields in `.dat`, and field values concatenated into resource paths by common events |
| Text slots such as title in `Game.dat` | All items from maps not registered in `SysDatabase` map settings; these maps are not loaded by the game |

`103` comments, `106` debug commands, and common event descriptions do not generate items.

# Engine Dependencies

## By-Name References

Search for the source text across databases, common events, and map projections of the same game. If at least one identical-text item comes from `.dat` or `.project` of `DataBase`, `CDataBase`, or `SysDatabase`, this group of items is called an anchor set. Use it to list potentially related locations, then trace along commands to confirm which object each text actually points to or where it is used.

| Location | How to Confirm Dependencies |
|---|---|
| `250` Database Operations | First locate the database selected by the command. `strings[1]` through `strings[3]` specify type, record, and field respectively; non-empty parameters match the corresponding definition by name, while empty parameters locate by index in `integers`. The last element of `integers` is the receiving or output variable. |
| `210` Common Event Calls | Locate the called event from `integers[0]` (often `500000 + common event ID`). String parameters are passed sequentially into `\cself[5]` through `\cself[9]`; trace along the variables to display, lookup, comparison, or path-concatenation sites. Variable ID `1600000 + k` denotes `\cself[k]` of that event. |

- When renaming, update both the definition and confirmed references in sync, including name parameters that default to `RULE_SKIPPED`. Adopt the new translation in sync when the user specifies retranslation or a review has confirmed a new translation; reuse the confirmed existing translation during gap-filling.
- If identical-text items are used only for display, translate each in its own context. If a parameter may reference an object being renamed but its usage cannot be determined, preserve the current values of the definition and related parameters and mark the rename as Pending.

## Resource Paths

The following items are file paths or path components and must never be translated:

- Source text containing resource extensions such as `.png`, `.ogg`, `.wav`, `.mp3`, `.txt`, `.dat`, `.mps`, excluding `101` messages and `102` choices.
- Substituted values for concatenated paths: command strings can concatenate variables with fixed segments into paths, such as `\cself[06]\cself[11]_\cself[12].ogg`. Even without an extension, substituted values are path components.
  - Fields read into `\cself[k]` from a database by `250` within the same common event already default to `RULE_SKIPPED` on import.
  - Other sources require tracing: `\cself[5]`–`\cself[9]` come from the corresponding parameters of caller `210`, `\s[k]` are global string variables requiring assignment tracing across the whole project, and `\cdb[...]` directly specifies database fields.
  - Verify against `game_files.reference.txt` whether the concatenated result is an existing file. When the manifest is absent or a full path cannot be assembled, judge from the substituted values and template whether the concatenated result is a path—for example, values containing directory separators, or forming asset filenames when joined with fixed segments. Once confirmed, handle both the corresponding parameters and field values as resource paths.

# Visible Text Gap-Filling

In registered maps and other game members, inspect `RULE_SKIPPED` items containing source-language characters. First exclude filenames and path components per "Resource Paths", then classify by read usage:

| Read Usage | Classification |
|---|---|
| Database names, field values, or event parameters entering display positions such as messages, choices, or string pictures | `Display`; translate according to usage context, and coordinate renames per "By-Name References" when also used as a lookup key |
| Used solely for numbering, management, lookup, or comparison | `Preserve`; confirmed name references are renamed along with their corresponding definitions |
| A reader exists but usage is unclear (e.g., `210` parameters passed indirectly via dynamic variables) | `Pending`; record the call site and unconfirmed usage |

# Post-Translation Check

Use a script to read the Latest Snapshot and inspect items written in this round along with their dependent locations. When verifying runtime names, take the actual written-back `dst` (including empty strings) for `PROCESSED` items, and take the source manuscript value for all other locations.

| Check | Method | Handling |
|---|---|---|
| Resource paths | Check filenames and substituted values for concatenated paths per "Resource Paths" | Restore mistranslated items to `dst: ""`, `status: "EXCLUDED"` |
| By-name references | Check definitions and every confirmed reference per "By-Name References" to verify whether lookups still resolve to the original object after translation | Use the same name for the definition and confirmed references; record unconfirmed references as Pending |
| Name collisions | Within definitions reachable by that lookup, check whether renaming causes previously distinct objects to collide—for example, two fields under the same database type | Choose distinguishable names and update corresponding references in sync; identically named fields in different types may be kept |
| Control tokens | Read `TEXT_PRESERVE` and `LINE_COUNT_MISMATCH` warnings for the current items | Restore control tokens and line breaks from the source text |

Re-check affected locations after submitting fixes.

# Delivery Notes

Check against the table below upon delivery, and report only the conditions met by this game to the user:

| Condition | Note to User |
|---|---|
| `source_issues.jsonl` has records for this game | The affected members, where text may still appear in the source language |
| Pending items remain for By-Name References | Definitions, suspected reference sites, and lookups that may be affected |
| Database names were translated in this round | Data saved by name in old save files may no longer match |
| Text files found during "Source Inspection" were not packaged as Generic Packages | Text in those files still appears in the source language |

Always state on every delivery:

- Visible Text Gap-Filling, concatenated paths, and By-Name References rely on static tracing and cannot prove zero omissions or mismatches. Recommend that the user spot-check in-game and use screenshots to locate issues.

# Fonts

- Place font files in the game root directory.
- Write the font's internal family name into the primary font slot and all three sub-font slots in `Data/BasicData/Game.dat`.
- When the family name has multiple aliases, choose an alias that can be saved in the game's encoding.
