# External Skill Installation Guide

Follow this guide when installing skills from external text, uploaded archives, or GitHub repositories into `ws.userSkillDirectory`.

## Preparing & Extracting Sources

| Source Type | Handling |
|---|---|
| User-provided text | Organize in `work/` as a skill package with `SKILL.md` at the root |
| Uploaded file or archive | Read from `uploads/` and stage in `work/` |
| GitHub source | Specify repository, branch/version, and package path (default to the default branch if no version is given; verify references first when branch names contain slashes or paths are ambiguous), then call public APIs or download the archive via `fetch` |

- Extract using `ZipBuffer` or `ZipFile` from `node:zlib`. Validate every `entry.name`, extract only regular files (`entry.isFile`), reject absolute paths, parent traversals (`..`), and symbolic links (`entry.isSymlink`), and ensure destinations remain inside the staging directory in `work/`.
- Extract only the selected skill package and its internal resources, preserving directory hierarchy and raw bytes; if authentication is required and no access method exists in the current environment, explain the gap and ask the user for a readable source or uploaded package.
- If the user only asks for a draft or shareable archive, save it in `work/` and report the path without writing to `ws.userSkillDirectory`.

## Conflict Check & Adaptation

1. Inspect root `SKILL.md` metadata, internal resource references, and the tools and runtime behavior the skill actually depends on; adapt per `skill-creator` when integrating into this application.
2. Check all existing packages in `ws.userSkillDirectory` (including disabled or overridden packages) for conflicts by whitespace-collapsed `name` (defaulting to directory name) and directory path:
   - If a same-named user package already exists, update, replace, or adopt a new name per the user's intent.
   - Using the same name as a built-in skill overrides built-in behavior; use that name only when the user explicitly requests an override.

## Installation & Whole-Package Replacement

- **Fresh install**: Stage and rename using the hidden staging directory (`.install-*`) flow in `skill-creator`.
- **Whole-package replacement**: Prepare the new package in a staging directory inside `ws.userSkillDirectory`, move the old package to a hidden backup directory, then rename the new package to the final directory; delete this backup once replacement succeeds, or restore from it on failure. Read current disk state before resuming from an interruption.
- **Verify result**: After the installation script returns, call `read_skill` to verify the active body, package location, and required resources; existing enable/disable and sort preferences remain unchanged, so if the skill is disabled, remind the user to enable it on the Skills page.
