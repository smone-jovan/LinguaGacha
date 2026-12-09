---
name: skill-creator
description: Use when creating, modifying, merging, deleting, or installing user skills, including autonomously maintaining lg-* skills and installing external skill packages at the user's request.
---

# Authoring & Maintaining User Skills

User skills are stored in `ws.userSkillDirectory`, with each skill package residing in its own directory containing `SKILL.md` at the root.

- **Installing or whole-package replacing external skills**: Also read [External Skill Installation Guide](references/install.md).
- **Maintenance permission boundaries**:
  - `lg-*` skills (both directory name and `name` start with `lg-`) are autonomously managed by the Agent and may be silently created, modified, merged, or deleted as a whole package.
  - Non-`lg-*` user skills are changed only when the user explicitly requests it; never silently modify or delete them proactively.
  - Do not create user skills with the same name as a built-in skill (same-named user skills override built-in ones); use a built-in skill's name only when the user explicitly asks to override that built-in skill.

## Content & Structure Design

Organize skills around real, cross-project reusable working methods, writing only information that changes execution decisions:

- Keep `description` concise, stating trigger timing and applicable requests for accurate selection.
- Focus the body on methods, judgment criteria, known pitfalls, and completion conditions; split longer conditional workflows into `references/` and state when to read them.
- Reference system instructions or corresponding common skills for shared workflows such as import, submission, export, and Project Knowledge rather than writing duplicate instructions.
- Do not include current project paths, item counts, work content, or task progress; elevate case-specific preferences to general rules only when requested by the user.

### Format Skill Conventions

When writing or supplementing a format skill for a file type or game engine, align with the stage-hook structure in "Format Skills" of the system instructions:

- Use the stage entrypoints directly as top-level heading names, including only the stages that apply: `Source Inspection`, `Import Preparation`, `Source Manuscripts & Items`, `Visible Text Gap-Filling`, `Post-Translation Check`, `Write-Back & Verification`, `Delivery Notes`.
- Use remaining top-level sections for general constraints or specialized methods, applied whenever their heading and body conditions match.
- Open with a concise paragraph explaining applicable formats and composition (e.g., pairing with `generic-package`) without repeating a table of contents; state any stage exceptions or global constraints at the start.
- Express deviations from common workflows as exceptions on specific stages with reasons; ensure related facts across source and delivery correspond across "Source Inspection" and "Delivery Notes".

## Package Directory & Metadata

The skill package root must contain `SKILL.md` starting with YAML metadata enclosed by two `---` lines, followed by the Markdown body:

| Directory or Field | Requirements |
|---|---|
| `name` | 1–64 Unicode characters after collapsing whitespace; defaults to directory name if omitted. Autonomous skills must start with `lg-`; lowercase letters, digits, and hyphens are recommended for new skills |
| `description` | Non-empty YAML string; quote when containing colons or other special characters |
| Package directory name | Match `name` for new packages; keep the existing directory location when modifying an existing package |
| `references/` | Supplementary workflows or domain references loaded on demand |
| `assets/` | Templates or static assets needed for output |
| `scripts/` | Reusable or deterministically executed scripts imported and run via `workspace_run` |

## Scripts & Dependencies

- Locate package scripts and resources via `base_url` returned by `read_skill`, importing with `new URL("scripts/example.mjs", base_url)`; inside scripts, locate relative resources based on `import.meta.url`.
- Do not place `node_modules` inside skill packages; list third-party packages required by scripts in the skill body. Manage Node dependencies and CLI tools via `@lg/npm`, and Python dependencies and scripts via `@lg/uv`.
- When reading or writing project data, check the `ws` interface, `ws.contract` paths, and `<workspace_contract>` in the current tool declarations, and use the actual interface names.

## Writing, Cleanup & Verification

1. **Inspect before editing**: Check existing packages in `<available_skills>` and `ws.userSkillDirectory`; for autonomous maintenance, prefer merging into an `lg-*` skill on the same topic, and before editing an existing package, read its current contents on disk and preserve still-valid resources and metadata.
2. **Atomic writes**:
   - When modifying a single file, write a temporary file in the same directory first, then rename to replace.
   - When creating a new package, prepare the full directory inside `ws.userSkillDirectory` using `fs.mkdtemp(path.join(ws.userSkillDirectory, ".install-"))`, verify `SKILL.md` and referenced resources, then rename to the final directory; on failure, clean up the exact temporary directory created for that attempt.
   - When deleting an obsolete or merged `lg-*` package as a whole, verify first that the target directory is inside `ws.userSkillDirectory` and corresponds to an `lg-*` skill before removing the directory.
3. **Verify active result**: After the script finishes, the host automatically refreshes the skill catalog. After creating or modifying a skill, call `read_skill` to verify the active body and `base_url` (confirming it is not falling back to a same-named built-in package); test newly created or modified scripts on a small sample.
4. **Delivery notes**: State the skill name, action taken (created, updated, merged, deleted, or installed), verification evidence, unmet runtime prerequisites, and activation status (if the package already existed in a disabled state, remind the user to enable it on the Skills page).
