---
name: escude
description: Must be loaded before translating, reviewing, analyzing, or modifying Escude games
---

The built-in parser does not recognize Escude games; all text enters the project as a `.generic` Generic Package via `generic-package`. This skill provides Escude-specific methods for each stage.

# Source Inspection

Resource archive headers carry markers such as `ESC-ARC2`. Structures vary across versions; rely on the target build's reading code and actual files.

# Write-Back & Verification

## Archive Index

The engine typically performs binary search over the archive directory using locale-dependent ANSI string comparison:

- When repacking, the sorting order of directory entries must match runtime comparison rules, including case sensitivity and unsigned byte order under the code page. If the order mismatches, even files present in the archive will fail lookup.
- After packing, simulate a binary search across all entries to confirm every file hits and there are no duplicate-name collisions caused by code-page conversion.

## Encoding & Bitmap Font

- For games that index a custom-drawn bitmap font using Shift-JIS bytes, you cannot simply switch scripts to GBK or UTF-8. Script encoding, font slot positions, glyph rendering, and width measurement must all use the same mapping.
- Check glyph bounds and kerning/spacing for new glyphs to prevent overflowing slots and corrupting adjacent characters.
- Character names, choices, and fixed-length database fields have byte limits.
- Window titles, system popups, and native controls may call system APIs directly to render text without going through the custom-drawn bitmap font; verify their encoding conversion separately.

# Delivery Notes

At delivery, inform the user only of items whose conditions apply to this game:

|Condition|Explain to User|
|---|---|
|Font table or encoding mapping was modified|Need to confirm in-game that translated text displays properly|
|Native windows were not processed|Window titles and system popups may still appear in the original language or as garbled text|
