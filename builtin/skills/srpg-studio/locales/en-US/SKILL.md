---
name: srpg-studio
description: Must be loaded before translating, reviewing, analyzing, or modifying SRPG Studio games
---

The built-in parser does not recognize SRPG Studio games; main game text enters the project as a `.generic` Generic Package via `generic-package`. This skill provides SRPG Studio methods for each stage.

# Source Inspection

## Directory Signatures

|File or Directory|Meaning|Handling|
|---|---|---|
|`data.dts`|Main archive containing maps, events, databases, scripts, plugins, and assets|Primary container for game body text; package as a Generic Package|
|`runtime.rts`|Shared engine runtime resource pack|Usually contains no game-specific body text; keep as-is|
|`game.exe`, `<game_name>.exe`|Engine executable containing native window resources and low-level prompts|Keep as-is|
|`game.ini`|Runtime configuration, commonly CP932-encoded|Keep the original file and config key names; if localized notes are needed, prepare a separate standalone document|
|`localization.dat`|Bundled with some newer builds, commonly a 16-byte all-zero placeholder|Do not assume it carries body-text translations before verifying its contents|
|`environment.evs`, `system.dat`, `Save/`|Environment data and save files|Do not process|
|Root-directory `.txt`|Manuals, control guides, credits, etc., commonly CP932-encoded|Decode and verify without mojibake, then import as plain text rather than placing them in the game Generic Package|

## Version & Container Boundaries

Read the `data.dts` file header first to determine the unpacking method by version generation:

|Version Range|Header & Encryption Characteristics|Parsing Method|
|---|---|---|
|`fileVersion >= 1301`|Has `SDTS` magic; script and project sections use the new RC4 key `_dynamic`, and remaining resource sections use the 16-byte `customKey`|Unpack and repack using `SRPG-ToolBox` (`SRPG_Unpacker.exe`)|
|`1140 <= fileVersion < 1301`|Has `SDTS` magic; uses the legacy RC4 key `keyset`|Unpack and repack using `SRPG-ToolBox` (`SRPG_Unpacker.exe`)|
|`fileVersion < 1140` (e.g., `1.048`)|No `SDTS` magic; entire archive encrypted with Windows CryptoAPI RC2-CBC (zero IV)|Check first whether a 16-byte header XOR is present, then decrypt and parse|

Version verification notes:

- **Newer-than-supported versions**:
  - `SRPG-ToolBox` declares support up to `1322` (`0x52A`).
  - When encountering a higher minor version (such as `1323` / `0x52B`), the tool emits a version warning; verify unpack, export, and repack round-trips on a representative sample first.
- **Legacy magic-less key**:
  - The RC2-CBC key is the MD5 of the first 6 bytes of `UTF-16LE("_dummy")`, using a zero IV.
  - Different early builds may or may not XOR the first 16 bytes of the header; if unpacking with the default header XOR fails, try decrypting the entire archive directly.
- **Legacy magic-less layout**:
  - The first 32 decrypted bytes are `fileVersion`, `loadRuntime`, `projectDataAddress`, and 5 section flags in order.
  - This is followed by a 35-entry legacy section table ending at `0xAC` (the data area base address); the last entry in the section table points to the script section, and `project.dat` immediately follows the script section.

## Text Sources

Candidate text inside `data.dts` is distributed across the following locations:

|Source|Contents|Extraction Principle|
|---|---|---|
|`project.dat`|Maps, events, databases, titles, command layouts, and system terms|Export JSON via `-c` or locate binary text slots directly, filtering by field|
|`Script/constants/constants-stringtable.js`|Engine system UI string table (save/load, prompts, menu descriptions, etc.)|Extract display text; skip pure symbols and universal abbreviations (such as `Lv`, `Ex`, `HP`, `%`)|
|`Plugin/*.js`|Hardcoded plugin menus, prompts, and battle popups|Filter display literals by consuming code; skip `root.log` debug output and program keys|
|Embedded literals in `customParameters`|Some plugins write display names or configs inside object parameter strings|Extract only when confirmed to be used for UI display and not also used as an internal lookup key|
|Unexported fields in `project.dat`|Tool `-c` may miss occasional text such as scrolling credits `getStaffRollString()`|Scan `project.dat` for UTF-16LE strings and diff against the exported set to fill gaps|
|`Graphics/`, `UI/` images|Title art, character portraits, and decorative illustration text|Keep original images by default; evaluate separately under `image` only if the user explicitly requests translating text inside images|

### Common `project.dat` Export File Mapping

Standard translatable scope:

|Category|Common Files|Main Contents|
|---|---|---|
|Title & global|`titles.json`|`windowTitle`, `gameTitle`, `saveFileTitle`|
|Maps & base|`Maps/map_*.json`, `Base/`|Chapter names, map names, victory/defeat conditions, unit names, base and map event dialogue|
|Recollection & bookmarks|`Extra/recollection.json`, `bookmark.json`, `bookmarkevents.json`|Recollection scenes and bookmark events|
|Databases|`players.json`, `classes.json`, `classtypes.json`, `weapons.json`, `items.json`, `skills.json`, `states.json`, `difficulties.json`|Characters, classes, equipment, skills, states, and difficulties; extract only player-visible characters from `NPCSettings/`|
|UI & vocabulary|`CommandLayout/*.json`, `ResourceLocation/strings.json`|Command buttons and system display strings|

Default-excluded scope or items requiring consumer verification:

- `Variables/` (editor variable names) and `fonts.json` (font family names; see "Fonts").
- Events containing only script code, such as `Base/autoevents.json`.
- `comment`, `type`, and editor event list names on event objects.
- `classesgroups.json` and `ResourceLocation/screens.json` (often internal class-change group keys or editor labels; extract only after confirming they are displayed to players).
- `customParameters` code bodies, asset paths, and placeholders such as `ダミー` (dummy) and `デバッグ` (debug).

Derived `speaker` field:

- `speaker` in message events exported by the tool is a reverse-looked-up display context and does not correspond to an independent storage slot.
- It may be written to the `name` field of Generic Package items for translation reference (excluding placeholder values like `No Speaker` and `Unknown_*`), but do not write back to `speaker`.
- The speaker names actually displayed in-game come from the `name` fields of `players.json`, `NPCSettings/`, and map units.

# Import Preparation

## Single Package & Self-Containment

- **Consolidated single package**: All translatable sources inside `data.dts` (project data, system string table, plugins, and gap-scanned text) must be packaged into a single `.generic` package producing only one `data.dts`. Writing back from split packages will overwrite `data.dts` against each other.
- **Tools & bundled materials**:
  - `SRPG_Unpacker.exe` is from https://github.com/Sinflower/SRPG-ToolBox
  - When relying on this tool for write-back, bundle the frozen baseline `data.dts`, the tool, its license, and `writeback.mjs` together, and verify the tool's SHA-256 in the write-back script
- **Script locating**: Use a JS parser (such as `acorn`) to extract script literals, storing file path, character range, and original literal in private coordinates to avoid regexes accidentally modifying comments or key names
- **Unexported text write-back points**: Text missed by `-c` (such as scrolling credits) can be written back at the final display call site in the corresponding script, or rewritten directly in `project.dat` under the partial byte-replacement route

## Write-Back Route Selection

### Route 1: Tool Round-Trip (Modern Versions)

Applicable to modern archives that `SRPG_Unpacker.exe` can completely unpack and round-trip:

|Step|Command|Purpose|
|---|---|---|
|1. Unpack archive|`SRPG_Unpacker.exe <data.dts> -o <unpacked_dir>`|Expand assets, scripts, `project.dat`, and `config.json`|
|2. Export patch|`SRPG_Unpacker.exe <unpacked_dir>/project.dat -c -o <patch_dir>`|Generate editable JSON patch tree|
|3. Apply patch|`SRPG_Unpacker.exe <unpacked_dir>/project.dat -a -o <patch_dir>`|Write modified JSON back into `project.dat`|
|4. Repack archive|`SRPG_Unpacker.exe <unpacked_dir> -o <output.dts>`|Pack and generate new `data.dts`|

- When running `-c` or `-a` on a standalone `project.dat`, the matching `config.json` (providing `fileVersion`, `segments`, etc.) must exist in the same directory.

### Route 2: Partial Byte Replacement (Legacy Versions or Tool Desync)

When `SRPG-ToolBox` desyncs while parsing a legacy `project.dat` (e.g., reporting `End of file reached`), proceed as follows:

1. **Locate the desync point**:
   - Run `-c` with `--log-mem-data` and inspect the trailing entries in `SRPG_MemDataLog.txt`.
   - Verify the last valid text entry and the desynced struct (for example, `UNITCONDITIONDATA` in `1.048` has 2 extra DWORDs compared to what the tool expects).
2. **Separate the validator from the writer**:
   - A patched and compiled parser is used only to locate field offsets and verify that the final archive reads cleanly to EOF.
   - Do not use it with `-a` to re-serialize an entire legacy `project.dat`—legacy re-serialization often fails to match byte-for-byte even on the unmodified original.
3. **Replace text slots locally**:
   - Text slots in `project.dat` consist of a `uint32` byte-length prefix (including trailing `\0`) + UTF-16LE body + `\0`.
   - Replace text in place at the verified exact offsets and rewrite the length prefix, splicing all other bytes verbatim.
4. **Synchronize container offsets**:
   - Legacy script sections likewise use a `uint32` length prefix + `\0`-terminated UTF-16LE.
   - When the script section length changes, update the project block offset per that version's container header layout (for example, at `0x08` relative to `0xAC` in magic-less legacy builds), then encrypt the whole archive.

## Plugin Name-Reference Investigation

Before extraction, search `Plugin/*.js` and event scripts for `getName()` and database name comparisons:

- Names used solely as internal lookup keys (such as class-change group names `ClassChangeGroupName`) keep their original values.
- Names that are both displayed and looked up by name in plugins (such as weapon names looked up by an auto-equip-on-class-change plugin) must have no duplicate-name collisions after translation, and either build an original-to-translated name map at the plugin lookup entry point or synchronize all referencing sites.

# Source Manuscripts & Items

## Dialogue Names

- An item's `name` serves only as translation context; actual renaming takes effect through actor, NPC, and map unit items.
- Some games place the speaker directly on the first line of the body text (e.g., `CharacterName\n"Dialogue"`); preserve the first-line name during both translation and review.

## English UI Items

- `constants-stringtable.js`, `difficulties.json`, and plugins often contain English UI strings such as `no data`, `Chapter`, `File`, `Press Space`, `PLAYER`, `ENEMY`, `Normal`, and `Easy`.
- In non-English-source projects, such items are often marked `LANGUAGE_SKIPPED` by default.
- During translation, filter out the visible UI items among them and translate them separately; fixed identifiers such as `HP`, `Lv`, key names, and URLs keep their original form.

## Homographs

Confirm the usage of each source string using its coordinates inside the package. For example, `ロード` translates to "Lord" when used as a class name, and to "Load" when used as a save/load menu item.

## Control Code Protection

This engine has no built-in `text-preserve` preset. Before translating, scan control codes actually appearing in the project and add custom protection rules per `text-preserve`:

- Common message control codes: `\fw[n]`, `\fs[n]`, `\sp[n]`, `\at[n]`, `\cdb[n]`, `\va1[n]`–`\va6[n]`, `\T`, `\.`, `\_`.
- Common script placeholders: `%s`, `%d`, `{0}`.
- Single-letter control codes must include boundary constraints (such as `\T(?![A-Za-z])`) to avoid falsely matching ordinary letters.

# Post-Translation Check

After translations are written, run batch script checks against the Latest Snapshot:

|Check|Method|Handling|
|---|---|---|
|Control codes & line breaks|Check `TEXT_PRESERVE` and `LINE_COUNT_MISMATCH` warnings on current items, and compare backslash control codes, placeholders, and line counts against the source (including page-break blank lines)|Restore damaged control codes, placeholders, and source line counts|
|English UI & first-line names|Re-check display items in `LANGUAGE_SKIPPED`, as well as dialogue whose source starts with a speaker name on the first line|Fill in missed English UI items and restore accidentally deleted first-line names|
|Homographs & name-lookup collisions|Check cross-context duplicates by package coordinates, as well as translated names of objects involved in plugin name-based lookups|Split conflated duplicates; eliminate translated-name collisions among name-looked-up objects and verify mapping coverage|

# Write-Back & Verification

## Script Write-Back

- Before writing JS string literals back to `Script/`, `Plugin/`, and embedded `customParameters`, confirm the original file encoding (modern unpacked builds are usually UTF-8; magic-less legacy builds use UTF-16LE internally).
- In addition to standard JS string escapes, also escape `\u2028` and `\u2029` (legacy JS engines treat them as line terminators), and prohibit writing `\0` or lone surrogates.
- Every modified script must pass JS syntax validation (such as `new vm.Script(code, { filename })`).

## Archive Verification

- **Tool application order**: When using the tool round-trip route, after modifying the JSON exported by `-c`, you must run `-a` to apply it back to `project.dat` before repacking `data.dts`.
- **Tool round-trip verification**:
  - Re-unpack the newly generated `data.dts`, export JSON again with `-c`, and verify modified field values file by file.
  - When comparing exported JSON, ignore the derived `speaker` field on `message` event commands to avoid false positives triggered by unit renaming.
  - Verify SHA-256 for all unmodified assets such as `Graphics`, `Material`, `Script`, and `Plugin`.
- **Partial replacement verification**:
  - Verify that unmodified byte ranges match the baseline byte-for-byte.
  - Re-read all target text slots at their new offsets and confirm the UTF-16LE contents match the translations.
  - Parse the new `project.dat` to EOF using the structural validator.

## Live Verification on a Copy

- Create a full copy of the game in the workspace (keeping the original game directory untouched), replace only `data.dts` in the copy, launch it, and inspect the window title, menu UI, and font rendering.
- If the current runtime environment cannot capture the game window, record truthfully that live visual verification was not completed rather than claiming display is normal without evidence.

# Fonts

- Font slot configuration is in `fonts.json` exported from `project.dat`; the default common Japanese font is `ＭＳ ゴシック` (MS Gothic).
- If switching to a target-language font is needed, replace only `fontName` on the target font slot during write-back (for example, to a font installed on the target system such as `Microsoft YaHei`), keeping the original number of font slots, font sizes, and other parameters.
- When the partial byte-replacement route leaves font slots unchanged, or when live visual confirmation has not been completed, remind the user in "Delivery Notes" to verify rendering in-game.

# Delivery Notes

Always explain installation instructions and applicable scope on every delivery:

- Back up the original game directory first, then overwrite only the exported `data.dts` into the game copy at the same directory level as the executable.
- Keep the original executable, `runtime.rts`, `game.ini`, save files, and all other files intact.
- The patch applies only to the exact game version targeted here (for example, a trial patch must not be applied over the full release).

In addition, inform the user only of items whose conditions apply to this game:

|Condition|Explain to User|
|---|---|
|Archive version exceeds the tool's declared limit, or a legacy build used structural patching and partial replacement|Explain the version difference and advise confirming story, menu, and battle flows in-game|
|Font configuration was adjusted, or live window/screen verification was not completed|Need to confirm in-game that translated text displays properly without missing glyphs or truncation|
|Texture text, native window resources, or low-level engine prompts were not processed|Title art, illustration text, and low-level system popups will still appear in the original language|
|Chapter-by-chapter live playthrough testing was not completed, or names that may affect save recognition were translated|Advise backing up old save files and spot-checking key flows in-game|
