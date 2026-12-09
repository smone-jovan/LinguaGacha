# Existing `.image` Asset Maintenance & Legacy Package Migration

## 1. Preparing an Editable Directory

When resetting a conversation, switching machines, missing the original prepared directory in `work/`, or needing to maintain or migrate an existing `.image` asset directly, first load the `image` module from the `image` skill and prepare the package members into a **brand-new** directory `<dir>/package` under `work/`:

- **Existing in-project asset**: `sources/<asset>` is already unpacked as a read-only directory of ZIP members; copy it directly to `<dir>/package`.
- **External `.image` archive file**: Call `image.unpack(source, directory)` to safely unpack it into `<dir>/package`.

```js
import { cp, mkdir, stat } from 'node:fs/promises';

const source = 'sources/book.image';
const directory = 'work/image/maintain';

if ((await stat(source)).isDirectory()) {
  await mkdir(directory, { recursive: true });
  await cp(source, `${directory}/package`, { recursive: true });
} else {
  await image.unpack(source, directory);
}
```

## 2. Routine Maintenance (Current-Contract Assets)

Once `directory` is prepared, read the manifest via `const { book, records } = image.read(directory)` and perform maintenance as needed:

- **Fixing source text**: Edit `message` in `${directory}/package/items.json`, call `image.pack(directory, output)` to repackage, and submit the replacement via `files.replaces`.
- **Adjusting layout, font size, or text color**: Call `splitBubble`, `mergeBubble`, `setFontSizes`, or `setTextColors` from the main skill directly on the unpacked `directory`, then package and submit via `files.replaces`.
- **Supplemental erasure, mask edits, or registering missed regions**: Without needing the original scan directory, call `inspectPage` (as needed) and `editRegions` from the main skill directly on the unpacked `directory` to edit and package in one step, then submit the replacement via `files.replaces`.

## 3. Migrating Legacy `.image` Assets (Missing `patch.mask` or Using `backgroundColor`)

- **Applicable signs**: In the legacy `.image`'s `image.json`, a non-null `region.patch` has only `{ path, box }` and is missing `mask`, or a region uses the legacy field `backgroundColor` without `textColor`. Such packages cannot be read or imported directly under the current contract.
- **Lossless principle**:
  - Legacy source images were all opaque, so the binary alpha channel of the legacy patch PNG is the exact coverage mask; splitting it out as an 8-bit grayscale image at `patch-masks/<pageId>/<regionId>.png` and setting the patch alpha to `255` losslessly preserves erasure results, original image bytes, and item identities.
  - Regions containing the legacy field `backgroundColor` are converted by sRGB relative luminance into an equivalent black or white `textColor` (`[0, 0, 0]` or `[255, 255, 255]`) and the legacy field is removed, preserving the original light/dark text rendering tendency.

### Converting in the Workspace

After completing directory preparation in Section 1, save the Python script below as `work/migrate-image-package.py` and run it:

```js
import { uv } from '@lg/uv';

await uv.run(['add', ...image.PIP_DEPENDENCIES.filter((value) => value.startsWith('pillow=='))]);
await uv.run(['run', 'python', '-I', '-B', '-X', 'utf8', 'work/migrate-image-package.py', `${directory}/package`]);
console.log(await image.pack(directory, 'work/migrated.image'));
```

```python
import json
import re
import sys
from pathlib import Path

from PIL import Image

root = Path(sys.argv[1])
manifest = root / "image.json"
book = json.loads(manifest.read_text(encoding="utf-8"))


def legacy_text_color(bg_rgb):
    linear = [
        (c / 255.0) / 12.92 if c / 255.0 <= 0.04045 else ((c / 255.0 + 0.055) / 1.055) ** 2.4
        for c in bg_rgb
    ]
    luminance = linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722
    return [0, 0, 0] if (luminance + 0.05) / 0.05 >= 1.05 / (luminance + 0.05) else [255, 255, 255]


for page in book["pages"]:
    for region in page["regions"]:
        if "backgroundColor" in region and "textColor" not in region:
            region["textColor"] = legacy_text_color(region.pop("backgroundColor"))
        patch = region["patch"]
        if patch is None or "mask" in patch:
            continue
        name = f"{page['pageId']}/{region['regionId']}.png"
        if not re.fullmatch(r"[\w-]+/[\w-]+\.png", name, re.ASCII):
            raise ValueError(f"Invalid patch member: {name}")

        patch_file = root / "patches" / name
        with Image.open(patch_file, formats=["PNG"]) as source:
            mask = source.getchannel("A")
            if any(mask.histogram()[1:255]):
                raise ValueError(f"Non-binary legacy alpha: {name}")
            pixels = source.copy()
        pixels.putalpha(255)

        patch["mask"] = f"patch-masks/{name}"
        mask_file = root / patch["mask"]
        mask_file.parent.mkdir(parents=True, exist_ok=True)
        mask.save(mask_file)
        pixels.save(patch_file)

manifest.write_text(json.dumps(book, ensure_ascii=False), encoding="utf-8")
```

### Inheriting Translations & Switching Assets

1. Follow "Method 2: Add-and-Compare Before Switching" in `project-operation` to submit `files.creates` (targeting `work/migrated.image`) with `inheritance_mode: "inherit"`, automatically inheriting all translated items from the legacy asset.
2. After verifying that the source text, inherited translations, and rendered outputs of the new asset are error-free, delete the legacy asset and restore the new asset's original `file_path` and `sort`.

> [!WARNING]
> Do not use `files.replaces` to inherit translations for cross-contract legacy packages: replacement inheritance parses the legacy package in the project under the current contract and will fail immediately due to missing `patch.mask`.
