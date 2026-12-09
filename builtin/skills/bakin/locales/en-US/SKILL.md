---
name: bakin
description: Must be loaded before translating, reviewing, analyzing, or modifying RPG Developer Bakin games
---

The built-in parser does not recognize Bakin games; all text enters the project as a `.generic` Generic Package via `generic-package`. This skill provides Bakin-specific methods for each stage.

# Source Inspection

|Signature|Meaning|
|---|---|
|`data.rbpack`|Main data container containing the `BKNPAK` resource table|
|`.rbr` records|Native records for maps, events, databases, etc.|
|`bakinplayer.pak`|ZIP archive from which the launcher extracts and overwrites the player EXE and DLLs|

The player is .NET-based, with native types under the `Yukar` namespace; records can be read and written via assembly reflection.

## Text Sources

Low-level string extraction hits asset paths, internal keys, and editor descriptions at the same time. Filter by actual display location: dialogue, choices, database descriptions, layout menus, place names, system terms, and titles.

- The in-game title `GameSettings.meta.title` differs from the desktop window title. The window title comes from `GameSettings.name`; extract both.
- Top toolbar menus may reside in Windows menu resources inside `kmyCore.dll` or `kmyWindowsCommon.dll`. Modify titles according to actual menu hierarchy and command IDs, preserving mnemonics `(&X)`, literal `&&`, and shortcut keys after tabs.

# Import Preparation

Before extracting, confirm that an unmodified round-trip matches the original file byte-for-byte. The following cases break round-trips:

- Reading and tree-linking some objects is a two-step process. For example, after reading the common event list, `initialize` must be called with the directory to restore subfolder associations before saving; saving directly after reading drops subfolders. When full restoration is not possible, preserve the raw bytes of that sub-block.
- Preserve trailing bytes remaining after the reader returns, as well as non-target sub-blocks, verbatim.
- When rebuilding the container, verify the name, order, length, offset, and compression flag of every entry in the resource table.

# Post-Translation Check

After translations are written, check the following constraints on the newly written items:

- `\$[key]` is a named variable reference; even if the text inside brackets contains source-language characters, it is a lookup key and the entire sequence must remain verbatim. Protecting only backslash-plus-letter control codes will miss it. If on-screen numbers turn blank, check first whether variable keys were translated.
- String variables may be used for both display and conditional comparison. Modifying variable values or comparison constants will break branches and old save files.

# Write-Back & Verification

- Modifying only loose player files will be overwritten by `bakinplayer.pak` on launch; update the corresponding files inside the archive as well.
- `defaultLayoutFont` and `defaultMessageFont` control layout and dialogue fonts respectively, and layout nodes may also specify fonts individually. Before replacing a font, check whether the font record is shared across multiple locations, verify target-language glyph coverage, and preserve font size and other parameters.
- After modifying nested value types such as `Vector2` in layouts via reflection, assign the modified value back to the parent object field before saving.

# Delivery Notes

At delivery, inform the user only of items whose conditions apply to this game:

|Condition|Explain to User|
|---|---|
|Native menu resources were not processed|The top menu will still appear in the original language|
|Fonts or layouts were replaced or adjusted|Need to confirm in-game that UI rendering displays properly|
