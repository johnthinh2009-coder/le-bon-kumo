/**
 * The Book page's cut-out cast:  node scripts/build-cast.mjs
 *
 * Source: _reference/r16/book/cast/{G1..G6,S1,S2}/{stand,seat}/*.png + rig.json (Codex, round 16, the
 * footer painting's style; logged in scripts/ai-manifest.json), and the scene props in
 * _reference/r16/book/{table,function,catering}/ (on the 2048x1365 canvas of the round-15 paintings).
 * Every part sits on a 1024x1024 canvas in its assembled place; here each is cropped to its own painted box
 * (plus a margin) and exported, only the sets and props the scenes use, as AVIF + WebP at two sizes (0.45x and 0.9x of the canvas: a phone's and a
 * desktop's 2x). The rig (pivots, parents, draw order) and every part's box go to content/book-cast.json;
 * the scene props are cropped and exported like the round-15 layers, into the same file.
 */
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(root, "_reference", "r16", "book");
const OUT = path.join(root, "public", "book", "cast");
const CAST = ["G1", "G2", "G3", "G4", "G5", "G6", "S1", "S2"];
const SCALES = [0.45, 0.9];
const PAD = 3;
/** only what the scenes use (components/BookCast.tsx): which sets each character needs, and its held props */
const GUEST = { stand: ["wine-glass", "plate-cake-slice"], seat: ["cup"] };
const USED = {
  G1: GUEST,
  G2: { ...GUEST, stand: [...GUEST.stand, "box-stack"] },
  G3: GUEST,
  G4: GUEST,
  G5: { ...GUEST, stand: [...GUEST.stand, "box-stack"] },
  G6: GUEST,
  S1: { stand: ["platter", "box-stack"] },
  S2: { stand: ["box-stack"] },
};
const SCENE_PROPS = /^(chair-front-\d|cake-candles|dance-floor-spot|van-body-only|van-parked)$/;

async function box(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let x0 = info.width, y0 = info.height, x1 = -1, y1 = -1;
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++)
      if (data[(y * info.width + x) * 4 + 3] > 6) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) return null;
  x0 = Math.max(0, x0 - PAD);
  y0 = Math.max(0, y0 - PAD);
  x1 = Math.min(info.width - 1, x1 + PAD);
  y1 = Math.min(info.height - 1, y1 + PAD);
  return { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1, canvas: [info.width, info.height] };
}

async function exportPart(src, b, name, scales) {
  const buffer = await sharp(src).extract({ left: b.left, top: b.top, width: b.width, height: b.height }).png().toBuffer();
  const widths = [...new Set(scales.map((s) => Math.max(8, Math.round(b.width * s))))];
  for (const w of widths) {
    const r = sharp(buffer).resize({ width: w, kernel: "lanczos3" });
    await r.clone().avif({ quality: 60, effort: 5 }).toFile(path.join(OUT, `${name}-${w}.avif`));
    await r.clone().webp({ quality: 84, alphaQuality: 90, effort: 5 }).toFile(path.join(OUT, `${name}-${w}.webp`));
  }
  return widths;
}

const round = (v) => Number(v.toFixed(2));
await mkdir(OUT, { recursive: true });
const cast = {};
for (const who of CAST) {
  const rig = JSON.parse(await readFile(path.join(SRC, "cast", who, "rig.json"), "utf8"));
  cast[who] = {};
  for (const set of Object.keys(USED[who])) {
    const def = rig.sets[set];
    const parts = {};
    for (const [id, part] of [...Object.entries(def.parts), ...Object.entries(def.props).filter(([id]) => USED[who][set].includes(id))]) {
      const src = path.join(SRC, "cast", who, set, part.file);
      const b = await box(src);
      if (!b) throw new Error(`${who}/${set}/${part.file} is empty`);
      const name = `${who}-${set}-${id}`;
      const widths = await exportPart(src, b, name, SCALES);
      parts[id] = {
        file: `/book/cast/${name}`,
        widths,
        box: [b.left, b.top, b.width, b.height],
        pivot: part.pivot.map(round),
        parent: part.parent ?? null,
        z: part.z,
        ...(part.grip ? { grip: part.grip.map(round) } : {}),
      };
    }
    cast[who][set] = parts;
    process.stdout.write(`  ${who} ${set}: ${Object.keys(parts).length} parts\n`);
  }
}

// the scene props, on the paintings' 2048x1365 canvas
const props = {};
for (const scene of ["table", "function", "catering"]) {
  for (const file of (await readdir(path.join(SRC, scene))).filter((f) => f.endsWith(".png") && SCENE_PROPS.test(f.replace(".png", "")))) {
    const id = `${scene}-${file.replace(".png", "")}`;
    const src = path.join(SRC, scene, file);
    const b = await box(src);
    const widths = await exportPart(src, b, id, [400 / 2048, 800 / 2048, 1600 / 2048].map((s) => s * 1));
    props[id] = { file: `/book/cast/${id}`, widths, box: [b.left, b.top, b.width, b.height] };
    process.stdout.write(`  ${id} ${b.width}x${b.height} at ${b.left},${b.top}\n`);
  }
}
await writeFile(path.join(root, "content", "book-cast.json"), JSON.stringify({ canvas: 1024, cast, props }) + "\n");
