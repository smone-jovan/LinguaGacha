---
name: unity
description: Must be loaded before translating, reviewing, analyzing, or modifying Unity or Naninovel games.
---

Built-in parsers do not recognize Unity games; text inside assets is packaged into `.generic` Generic Packages via `generic-package` before entering the project. This skill provides methods for locating, parsing, and writing back Unity assets at each stage.

# Source Inspection

| Signature | Meaning |
|---|---|
| Root directory contains `UnityPlayer.dll` and `<GameName>_Data/` | Unity game |
| `<GameName>_Data/Managed/Assembly-CSharp.dll` | Mono build; script types come from assemblies under `Managed/` |
| Root directory contains `GameAssembly.dll`, and `<GameName>_Data/il2cpp_data/Metadata/global-metadata.dat` | IL2CPP build; script types come from these two files |

Asset containers:

- `<GameName>_Data/data.unity3d`: Monolith main bundle containing `globalgamemanagers`, `level*`, `sharedassets*.assets`, `resources.assets`, and similar files. Unbundled games place these files directly in `<GameName>_Data/`.
- `<GameName>_Data/StreamingAssets/aa/`: Addressables bundles `*.bundle` and `catalog.json` or `catalog.bin`.
- `.resS`, `.resource`: Streaming data for textures and audio; contain no text.

## Text Sources

| Source | Characteristics | Handling |
|---|---|---|
| `MonoBehaviour` serialized fields | Dialogue tables, localization tables, skill and item data, etc.; usually the bulk of body text | Extract by field |
| `TextMeshProUGUI` `m_text` | Static TextMeshPro UI text | Runtime code may overwrite displayed content; spot-check consumer code |
| `UnityEngine.UI.Text` `m_Text` | Legacy UI static text; field name starts with an uppercase letter | Same as above |
| `TextAsset` `m_Script` | CSV, JSON, or custom scripts; may also be binary data such as sprite variations | Handle by content format; scattered source-language bytes do not prove body text |
| Assembly hardcoded strings | In the `#US` string heap of `Assembly-CSharp.dll` for Mono, or `global-metadata.dat` for IL2CPP | Determine usage by reference sites; see below |
| Textures | Text baked into images | Do not process |

Localization tables often store values for multiple languages per key, and language IDs are not standardized across games. Confirm the ID corresponding to the source language from actual records, extract values for that language, and write back to the same slot.

An asset of the same name may exist simultaneously in main assets, `sharedassets`, and Addressables bundles. Trace the actual loading chain to confirm the active instance before extracting.

String heaps store only literals and do not indicate which strings are displayed; literals containing source-language characters may also be logs or asset keys. For Mono, locate every reference from `ldstr` instructions in method bodies; for IL2CPP, locate referencing code in `GameAssembly.dll`. Record the assembly, type, method, and instruction location, then determine usage from consumer code. When the same literal serves as both key and display text, preserve the original value per `generic-package` and handle at the display call site. Write-back requires modifying the assembly or metadata; identical copy in assets is a separate write-back location and must be recorded separately.

# Import Preparation

Install `UnityPy` via `@lg/uv` to read and write assets; recovering script types additionally requires `TypeTreeGeneratorAPI`.

## Read Entry Point

Use [scripts/typetree.py](scripts/typetree.py) to read `MonoBehaviour`, uniformly repairing generated nodes and verifying object headers. Reading follows UnityPy's default path, using C acceleration in environments that support C extensions.

Copy the script from `base_url` returned by `read_skill` for this skill into the directory where your task Python script resides. When the write-back program inside a package depends on it, include it inside the `.generic` package and record dependency versions per `generic-package`.

```js
import { copyFile, mkdir } from 'node:fs/promises';
await mkdir('work/py', { recursive: true });
await copyFile(new URL('scripts/typetree.py', base_url), 'work/py/typetree.py');
```

`read_monobehaviour` prefers reading the full TypeTree bundled with the asset. When the asset lacks a TypeTree, pass the generated nodes and the function repairs them before reading. The function preserves full length checking and verifies the script reference against the independently parsed object header. Its return value is `(tree, nodes)`; reuse the returned nodes for write-back. When reading an asset's built-in TypeTree fails, preserve the error and investigate the failure cause first.

## Object Locating

`path_id` is unique only within its owning serialized file. Identify objects in the same container by `(assets_file.name, path_id)`, and include the container path for cross-container records. Candidate manifests, object indices, and write-back coordinates must use the same identity. Indexing solely by `path_id` overwrites objects with the same ID across different files and subsequently reads them with the wrong TypeTree, manifesting as out-of-bounds reads, negative lengths, or misaligned fields.

`head = obj.parse_monobehaviour_head()` returns the `MonoBehaviour` header; access the script reference via `head.m_Script`. Read `MonoScript` using `head.m_Script.deref_parse_as_object()`, and determine the assembly and full class name from `m_AssemblyName`, `m_Namespace`, and `m_ClassName`. When a reference fails to resolve, inspect `m_FileID`: `0` points to the current file; otherwise it points to `externals[m_FileID - 1]` of the current file. Load missing dependencies before re-parsing.

## Type Checking & Sample Parsing

1. Search the UTF-8 bytes of source-language text in the object's raw data `get_raw_data()` to discover candidate objects and types. Byte hits provide leads only; field usage still requires structural and consumer-code verification.
2. When assets lack full TypeTrees, use `from UnityPy.helpers.TypeTreeGenerator import TypeTreeGenerator` and instantiate the generator with `assets_file.unity_version`. Call `load_local_dll_folder` for Mono, `load_il2cpp` for IL2CPP, or `load_local_game` for automatic detection. Retrieve generated nodes with `get_nodes_up(assembly, fullname)`. Cache nodes by `(assembly, fullname)` within the same Unity version and assembly set.
3. Verify each candidate type on a representative object using `read_monobehaviour` first, including a sample with non-empty lists when lists are involved. Repair generated nodes before reading; reading without throwing an exception does not substitute for header verification. Generated nodes containing polymorphic references are rejected prior to reading; record those objects by type and move them to separate investigation.
4. Before probing, log the attempted types and sample conditions, recording both successes and failures. For known failures under the same version, assembly, type, and node layout, only aggregate the objects and retry after the parsing method or sample conditions change. When batch-reading verified types, every object must still pass full checks.

When parsing fails, verify object identity, script reference, and TypeTree first. Once all three match, log read offsets field by field to pinpoint the first misread field. Identical error messages do not imply identical root causes.

### Known Defects in Generated TypeTrees

The following issues have been confirmed on samples with UnityPy 1.25.4 and `TypeTreeGeneratorAPI` 0.0.10; other versions or IL2CPP builds must first be verified with samples.

- List type names: When generating lists such as `List<string>`, the outer node's type name is written as the element type, e.g., `string`. UnityPy reads that node as a single value, misaligning all subsequent data. The symptom is that some objects of the same class parse while others raise `Negative length read from TypeTree`, `read_str out of bounds`, or a read-length mismatch. Objects whose list happens to be empty succeed because an empty list has the same bytes as an empty string.
- Header alignment: The root-level `m_Enabled` of generated nodes lacks the 4-byte alignment flag, causing `m_Script` to read an incorrect value. Re-serializing with the same broken layout may still produce identical bytes, so it must be checked against `parse_monobehaviour_head()`.
- Non-serialized fields: The generator includes fields in the TypeTree that Unity does not serialize. Confirmed cases include multidimensional arrays—for example, `Node[,] grid` is generated as a single `Node grid` node, indistinguishable from the node itself. The symptom is that all objects of that class fail to read. After confirming from assembly field signatures that a field is not serialized, pass its field path to `unserialized_fields`. Judge by serialization rules rather than maintaining special cases per game class name, and do not relax full length checks.
- Polymorphic references: Samples using `[SerializeReference]` contain nodes whose `m_Type` is `managedReference` or `ManagedReferencesRegistry`; the latter's `m_Name` may be `references`. Currently generated nodes cannot read these samples properly and require separate investigation of type information and field layout.

`read_monobehaviour` internally calls `repair_generated_tree(root, unserialized_fields)` to fix list type names and header alignment on an isolated node copy, and deletes fields confirmed by the caller as non-serialized. Field paths start from the root node's child fields joined with `.` (e.g., `settings.cells`) and raise an error if unmatched. This parameter is unused when the asset carries its own TypeTree. Original nodes keep their original values and other node attributes are preserved. `NotImplementedError` is raised if polymorphic references are detected. When upgrading dependencies or handling other versions or build types, verify with representative samples first.

```python
from typetree import read_monobehaviour

generated = None
unserialized = ()  # Field paths confirmed non-serialized per assembly signature, e.g., ("grid",).
if obj.serialized_type is None or obj.serialized_type.node is None:
    generated = generator.get_nodes_up(assembly, fullname)
tree, nodes = read_monobehaviour(obj, generated, unserialized)
# After modifying confirmed display fields, use the same nodes for reading and write-back.
changed_bytes = obj.save_typetree(tree, nodes=nodes)
```

## Batch Extraction

After confirming translatable types and fields, check the complete set of objects and fields of the same kind; every target object must read successfully. Character scans are for entry discovery only—display text consisting purely of Chinese characters, Latin letters, or symbols may also need handling. Multilingual tables select records by the confirmed language ID.

Distinguish display text, resource keys, and developer remarks by field usage. Keep field names when grouping statistics, normalizing only array indices so that merging `Text`, `Name`, and control fields does not lose decision evidence. Categorize candidate objects per the full-inventory checklist in `generic-package`, using complete object identities for manifest entries. Provide exclusion rationale for unmatched types, and record container, file, `path_id`, type, and cause for objects that fail to parse.

# Write-Back & Verification

Serialized strings include length, UTF-8 body, and alignment padding. Changes in translation length shift subsequent data; use `save_typetree` to re-serialize objects with the verified TypeTree.

Place texts from the same container into a single Generic Package and write them back together; packing them separately will overwrite one another. Save the entire container after modification and reload to verify per "Mechanical Comparison to Confirm Write-Back" in `generic-package`:

- **Modified and affected objects**: Locate modified objects and objects affected by length/offset recalculation using complete object identities, read them back with the write-back nodes, pass full length and header checks, and verify target fields, remaining fields of the same object, and script references.
- **Unmodified objects**: For all other objects in the container that must remain unchanged, directly compare raw bytes or hashes.
- **Containers and resource streams**: Verify that compression mode, external references, and resource streams such as `.resS` match the original files.

Successful asset read-back proves only structural validity; runtime loading and display must still be verified for the changes made.

In UnityPy 1.25.4, `Environment.save(pack="original", out_path=...)` saves only top-level files marked as modified and returns `None`. The `out_path` directory must be created beforehand. For a single asset bundle, you can explicitly save the corresponding container:

```python
from pathlib import Path

output_dir = Path("work/output")
output_dir.mkdir(parents=True, exist_ok=True)
# container is the top-level asset bundle in env.files corresponding to the target objects.
output_file = output_dir / Path(container_path).name
output_file.write_bytes(container.save(packer="original"))
```

`save_typetree` returns the serialized bytes from this run. In the current version, `get_raw_data()` still reads from the original reader and cannot be used immediately after write-back to judge whether edits took effect. Reload the container after saving and verify fields and script references via `read_monobehaviour`. When object coordinates and nodes are already available, locate and re-read directly instead of traversing and dereferencing unrelated objects for type identification. When resolving external references is truly needed, load the corresponding dependencies.

## Addressables Verification

After modifying Addressables bundles, the size or CRC recorded in `catalog` may cause the game to reject loading. Check the corresponding entries in `catalog` when writing back bundles and update them in sync if needed.

# Naninovel

For games built on the Naninovel framework, scenarios reside in `.nani` scripts, typically stored as `TextAsset`s or files inside bundles:

- Keep command names, parameter names, character IDs, interpolations, and rich-text shells intact; extract only visible text. For example, display names inside name-tag parameters may be translated, while character IDs, player-customizable name variables, and save keys remain unchanged.
- UI text may come from Managed Text: static fields with the `[ManagedText]` attribute or `ManagedTextProvider` components. When assets are translated but the UI does not change, check whether the corresponding types are registered, whether the assets are loaded, and whether the UI re-reads after switching languages.
- Static constructors may copy source text from static fields into arrays or dictionaries at startup; updating the fields afterward will not refresh those caches. In such cases, modify the reading method or refresh the caches in sync after field updates.

# Control Tokens & Placeholders

TextMeshPro text such as `m_text` may contain rich-text tags such as `<color=#FF0000>`, `<size=120%>`, `<sprite=0>`, and `<br>`. Preserve tag names and parameters as-is, translating only the text between tags.

Localization tables and custom display fields may also contain format placeholders such as `{0}`, `{0:N0}`, `{basePower:0}`, and `{player:INT}`. Preserve placeholders and their format parameters, confirm syntax against consumer code, and protect them via `text-preserve`.

# Fonts

When a TextMeshPro font asset lacks glyphs for the target language, translations render as missing-glyph boxes. Check in the following order:

- Missing-glyph warnings in the game runtime log `Player.log`, which include missing code points, font asset names, and text object names.
- The target font's `fallbackFontAssetTable` and global `TMP_Settings`; if font assets supporting the target language already exist in the package, add them to the fallback chain.
- For static fonts, check the pre-baked character table and atlas; for dynamic fonts, check `atlasPopulationMode` and character coverage of the source font file.
