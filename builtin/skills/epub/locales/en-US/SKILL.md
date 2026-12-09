---
name: epub
description: Load before translating, reviewing, analyzing, or modifying EPUB files.
---

Use this skill to inspect EPUB source manuscript structure, gather context, and generate standalone files outside the project when requested.

# Source Manuscripts & Items

EPUB files are unpacked as archive directories under `sources/<file_path>/`, for example `sources/novel/chapter-01.epub/`.

- Locate content using the standard structure: `META-INF/container.xml` points to the OPF, `spine` defines the reading order, and the navigation XHTML or NCX provides the table of contents.
- Resolved local paths must stay within the current book directory, and results should be referenced by archive-internal path and chapter location.

# Generate Standalone EPUB

Execute only when the user explicitly requests standalone files outside the project; standalone files are not written into the project. Save revised files in `work/` and follow these rules:

- Preserve XHTML structure, ruby annotations, images, footnotes, and link relationships, keeping the table of contents and body order unchanged.
- `mimetype` must be written as the first member using the `store` method, with its content strictly set to `application/epub+zip`.
- Keep all other members at their original relative paths, overwrite same-named members with the revised files, and do not write duplicate entries.

```js
import { ZipEntry, createZipArchiveSync } from 'node:zlib';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.join('sources', 'novel/chapter-01.epub');
const files = new Map();

async function collectFiles(directory, prefix = '') {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const name = prefix + entry.name;
    const source = path.join(directory, entry.name);
    if (entry.isDirectory()) await collectFiles(source, `${name}/`);
    else if (entry.isFile() && name !== 'mimetype') files.set(name, await readFile(source));
  }
}

await collectFiles(root);
// Overwrite using the revised file in work/ by archive-relative path: files.set('OEBPS/ch01.xhtml', await readFile('work/ch01.xhtml'));
const entries = [
  ZipEntry.createSync('mimetype', Buffer.from('application/epub+zip'), { method: 'store' }),
  ...[...files].map(([name, data]) => ZipEntry.createSync(name, data, { method: 'deflate' })),
];
await writeFile('work/revised.epub', Buffer.concat([...createZipArchiveSync(entries)]));
```

After writing, reopen the output and verify the following:

- `mimetype`, entry points, chapter order, target body text, and resource references are accurate and error-free.
- Unmodified binary resources match the original source manuscript.
- When layout adjustments are involved, verify against the actual reading result.
