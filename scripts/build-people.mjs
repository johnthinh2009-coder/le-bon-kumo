/**
 * The Book page's people (function and catering):  node scripts/build-people.mjs
 *
 * Source: the round-16 cast, _reference/r16/book/cast/{G1..G6}/{stand,seat}/*.png (Codex, the footer
 * painting's style; logged in scripts/ai-manifest.json). Every part is painted on the same 1024 canvas in
 * its assembled place, so a figure is simply its parts stacked in the rig's draw order (rig.json z): no
 * joints move, ever. Each variant (a set, and what the hand holds) is flattened into one picture, cropped to
 * its box and exported as AVIF + WebP at two sizes. Writes content/book-people.json (each figure's box in
 * its 1024 canvas, where the feet are at y = 900 and the middle at x = 512, and its width at 20 heights).
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(root, "_reference", "r16", "book", "cast");
const OUT = path.join(root, "public", "book", "people");
const PAD = 3;
const BANDS = 20;
const SCALES = [0.4, 0.8];
const GUESTS = ["G1", "G2", "G3", "G4", "G5", "G6"];
/** the variants the scenes use: [set, held prop (or none)] */
const VARIANTS = [
  ["stand", "wine-glass"],
  ["stand", "plate-cake-slice"],
  ["stand", null],
  ["stand", "box-stack"],
  ["seat", "wine-glass"],
];

async function flatten(who, set, prop) {
  const rig = JSON.parse(await readFile(path.join(SRC, who, "rig.json"), "utf8")).sets[set];
  const layers = Object.values(rig.parts).map((p) => ({ file: p.file, z: p.z }));
  if (prop) layers.push({ file: rig.props[prop].file, z: rig.props[prop].z });
  layers.sort((a, b) => a.z - b.z);
  const canvas = await sharp({ create: { width: 1024, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(layers.map((l) => ({ input: path.join(SRC, who, set, l.file) })))
    .png()
    .toBuffer();
  const { data, info } = await sharp(canvas).raw().toBuffer({ resolveWithObject: true });
  let x0 = 1024, y0 = 1024, x1 = -1, y1 = -1;
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++)
      if (data[(y * info.width + x) * 4 + 3] > 6) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  x0 = Math.max(0, x0 - PAD);
  y0 = Math.max(0, y0 - PAD);
  x1 = Math.min(1023, x1 + PAD);
  y1 = Math.min(1023, y1 + PAD);
  const box = { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
  // the figure's width at each height (20 bands, top to bottom): what shows when it is cut at a line
  const bands = Array.from({ length: BANDS }, (_, k) => {
    let a = Infinity;
    let b = -1;
    const from = y0 + Math.floor((k * box.height) / BANDS);
    const to = y0 + Math.floor(((k + 1) * box.height) / BANDS);
    for (let y = from; y < to; y++)
      for (let x = x0; x <= x1; x++)
        if (data[(y * info.width + x) * 4 + 3] > 40) {
          if (x < a) a = x;
          if (x > b) b = x;
        }
    return b < 0 ? null : [a - x0, b - x0 + 1];
  });
  return { buffer: await sharp(canvas).extract(box).png().toBuffer(), box, bands };
}

await mkdir(OUT, { recursive: true });
const people = {};
for (const who of GUESTS) {
  for (const [set, prop] of VARIANTS) {
    const id = `${who}-${set}${prop ? `-${prop}` : ""}`;
    const { buffer, box, bands } = await flatten(who, set, prop);
    const widths = SCALES.map((s) => Math.round(box.width * s));
    for (const w of widths) {
      const r = sharp(buffer).resize({ width: w, kernel: "lanczos3" });
      await r.clone().avif({ quality: 60, effort: 5 }).toFile(path.join(OUT, `${id}-${w}.avif`));
      await r.clone().webp({ quality: 84, alphaQuality: 90, effort: 5 }).toFile(path.join(OUT, `${id}-${w}.webp`));
    }
    people[id] = { file: `/book/people/${id}`, widths, box: [box.left, box.top, box.width, box.height], bands };
    process.stdout.write(`  ${id.padEnd(30)} ${box.width}x${box.height} at ${box.left},${box.top}\n`);
  }
}
await writeFile(path.join(root, "content", "book-people.json"), JSON.stringify(people, null, 2) + "\n");
