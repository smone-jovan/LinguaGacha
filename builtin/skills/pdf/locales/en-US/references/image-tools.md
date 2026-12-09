# Region Joining & Annotation

The examples below use `mupdf` installed via `@lg/npm` to process rendered PNGs, and inspect results with `ws.emitImage`. Before running, confirm that `pdf.missingDependencies()` is empty per the main skill.

## Joining Related Regions

Confirm the reading order and relationship among regions before joining them. Keep consistent scale across crops from different pages, and record source pages and coordinates; joining too many regions into a single image compresses small-text pixels, so group by coherent content.

The example below vertically stacks two cropped images with a gap and sends the result at the standard `ws.emitImage` size; only pass a higher `maxEdge` explicitly when the combined canvas is large and small text is dense (prefer narrowing the inspection scope if the total canvas is too large):

```js
import { readFile, writeFile } from 'node:fs/promises';
import * as mupdf from 'mupdf';

const images = [];
try {
  for (const file of ['work/region-1.png', 'work/region-2.png']) {
    images.push(new mupdf.Image(new Uint8Array(await readFile(file))));
  }
  const gap = 24;
  const width = Math.max(...images.map((image) => image.getWidth()));
  const height = images.reduce((sum, image) => sum + image.getHeight(), 0) + gap;
  const pixels = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, width, height], false);
  try {
    pixels.clear(255);
    const device = new mupdf.DrawDevice(mupdf.Matrix.identity, pixels);
    try {
      let y = 0;
      for (const image of images) {
        device.fillImage(image, [image.getWidth(), 0, 0, image.getHeight(), 0, y], 1);
        y += image.getHeight() + gap;
      }
      device.close();
    } finally {
      device.destroy();
    }
    await writeFile('work/joined.png', pixels.asPNG());
  } finally {
    pixels.destroy();
  }
} finally {
  for (const image of images) image.destroy();
}
await ws.emitImage('work/joined.png');
```

## Region Annotation & Chinese Text

Annotations are used to locate inspection evidence: place text in a blank margin outside the content, keep bounding boxes clear of text to be read, preserve original images, and modify only working copies. MuPDF's `zh-Hans` font can render Simplified Chinese; check missing glyphs, sizing, and line wrapping against actual text:

```js
import { readFile, writeFile } from 'node:fs/promises';
import * as mupdf from 'mupdf';

const image = new mupdf.Image(new Uint8Array(await readFile('work/detail.png')));
try {
  const header = 80;
  const pixels = new mupdf.Pixmap(
    mupdf.ColorSpace.DeviceRGB,
    [0, 0, image.getWidth(), image.getHeight() + header],
    false,
  );
  try {
    pixels.clear(255);
    const device = new mupdf.DrawDevice(mupdf.Matrix.identity, pixels);
    try {
      device.fillImage(image, [image.getWidth(), 0, 0, image.getHeight(), 0, header], 1);
      const font = new mupdf.Font('zh-Hans');
      try {
        const text = new mupdf.Text();
        try {
          // Example Simplified Chinese label ("Inspection area: verify legend and units") rendered with the zh-Hans font
          text.showString(font, [28, 0, 0, -28, 16, 48], '检查区域：核对图例与单位');
          device.fillText(text, mupdf.Matrix.identity, mupdf.ColorSpace.DeviceRGB, [0, 0, 0], 1);
        } finally {
          text.destroy();
        }
      } finally {
        font.destroy();
      }
      const outline = new mupdf.Path();
      const stroke = new mupdf.StrokeState({
        lineWidth: 2,
        lineCap: 'Butt',
        lineJoin: 'Miter',
        miterLimit: 10,
      });
      try {
        outline.rect(10, header + 10, image.getWidth() - 10, header + image.getHeight() - 10);
        device.strokePath(
          outline,
          stroke,
          mupdf.Matrix.identity,
          mupdf.ColorSpace.DeviceRGB,
          [0.85, 0.15, 0.1],
          1,
        );
      } finally {
        stroke.destroy();
        outline.destroy();
      }
      device.close();
    } finally {
      device.destroy();
    }
    await writeFile('work/annotated.png', pixels.asPNG());
  } finally {
    pixels.destroy();
  }
} finally {
  image.destroy();
}
await ws.emitImage('work/annotated.png');
```
