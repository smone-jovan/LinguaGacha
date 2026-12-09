---
name: reallive
description: Must be loaded before translating, reviewing, analyzing, or modifying RealLive games.
---

Built-in parsers do not recognize RealLive games; text is packaged into `.generic` Generic Packages via `generic-package` before entering the project. This skill provides methods for RealLive at each stage.

# Source Inspection

| Signature | Meaning |
|---|---|
| `Seen.txt` | Package of SEEN scenario scripts containing dialogue and flow control |
| `Gameexe.ini` | Game configuration containing `#NAMAE` name mappings, window title, etc. |

Scripts are compiled bytecode, and text is usually Shift-JIS. Use tools capable of decompiling and recompiling SEEN rather than replacing strings directly in bytecode.

# Character Names

- `【name_key】` preceding dialogue is first treated by the interpreter as an unquoted name control segment, followed by the quoted body text. During write-back, keep `【name_key】` outside ASCII quotation marks and quote only the body text; otherwise the name will be displayed as body text.
- Keep name keys unchanged, and map translated display names in `#NAMAE` inside `Gameexe.ini`. When modifying or adding `#NAMAE` lines, preserve the full parameter segments, which link voice channels and other settings; do not omit them or copy parameters from another character.

# Encoding

- Script reading, glyph-width measurement, glyph rendering, and byte-to-character conversion for window titles and native controls must all use the same target-language character encoding mapping.
- Before translating, check whether the game validates code page, system locale, or time zone, and configure a compatibility environment or font proxy according to actual conditions if needed.

# Write-Back & Verification

After translation length changes, completely rebuild the entry table and jump offsets across the entire file in SEEN format to ensure control flow matches the original. Re-decompile after write-back to verify jump targets and name control segments.

# Delivery Notes

Upon delivery, report only the conditions met by this game to the user:

| Condition | Note to User |
|---|---|
| Game depends on Japanese locale or code page | Runtime environment must be configured as instructed |
| Encoding mapping or font proxy was used | Verify in-game that target-language text displays properly |
