---
name: kirikiri
description: Must be loaded before translating, reviewing, analyzing, or modifying Kirikiri (KAG, TJS) games
---

The built-in parser does not recognize Kirikiri games; all text enters the project wrapped as `.generic` Generic Packages via `generic-package`. This skill provides Kirikiri-specific methods for each stage.

# Source Inspection

| Signature | Meaning |
|---|---|
| `data.xp3` or similar `.xp3` archives in root directory | Kirikiri game; resources are packed inside archives |
| `.ks` files | KAG scenario scripts, typically under `scenario/` |
| `.tjs` files, e.g., `startup.tjs`, `Config.tjs` | TJS scripts containing UI, system settings, and custom windows |
| `patch.xp3`, `patch2.xp3`, etc. | Patch archives that override same-named files in the main archive |

Many commercial games encrypt `.xp3` archives and require that specific game's decryption method to read. When unreadable, explain this to the user without guessing the format.

Script encodings are commonly Shift-JIS or UTF-16 LE with BOM. Shift-JIS cannot represent most Chinese or non-Japanese characters; before writing back, confirm the encoding supported by the target build and verify loading in-game.

## Text Sources

| Source | Contents |
|---|---|
| `.ks` body text | Dialogue and narration, often interspersed with line breaks, wait tags, and other tags |
| `.ks` tag attributes | Choices and display parameters for custom macros |
| `.tjs` | Window titles, menus, settings screens, and custom text windows |
| `Config.tjs` and native menus | Window titles and top-menu labels and tooltips, which may each be assigned independently |

The same game frequently mixes KAG body text, macro attributes, and TJS strings—for example, embedding a TJS string inside the quotes of a KAG attribute. Use a parser matching that game's dialect to recognize tags, nested quotes, escapes, and comments rather than running line-wide regex replacements.

# Display Text and Internal Identity

The same string may simultaneously be displayed on screen and used as an object name, dictionary key, button lookup key, history-log key, or save key. Keep `label`, `storage`, `target`, conditional expressions, and event bindings unchanged. Even when an attribute is named `text`, confirm whether it participates in lookups first.

# Write-Back & Verification

- `[` in KAG body text starts a tag. When introducing a visible `[` in a translation, write it as `[[`, and leave original tags intact.
- In some builds, looking up an empty string `""` in a TJS dictionary reads an object's own property and throws a type error. Check for non-emptiness before using a translated string as a dictionary key.

## Loading and Packing

- Kirikiri can look up files by filename or target a specific archive with `archive.xp3>member.ks`. When a call site explicitly specifies an archive, loose files or same-named files in `patch.xp3` cannot override it; modify the call site or the corresponding archive directly.
- Place only modified files inside patch archives. After packing, unpack again to verify the file list, encoding, BOM, and script structure.

# Delivery Notes

On delivery, report only the items whose conditions apply to this game:

| Condition | Note to User |
|---|---|
| Un-decryptable archives exist | Text inside those archives still appears in the original language |
| Native dialogs draw text directly via system APIs | Those screens may remain in the original language or display abnormally |
| Patch archives were used | Needs in-game verification that the patch is loaded |
