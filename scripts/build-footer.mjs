/**
 * The footer illustration:  node scripts/build-footer.mjs
 *
 * Sources (_reference/footer-2d/):
 *   footer-final-v2.png  (1536x1024) the client-supplied illustration of Le Bon's shopfront, with its real
 *                        lettering and logo drawn in (the wall sign, the fascia, the umbrellas).
 *   footer-wide-3x1.png  (3072x1024) the same painting widened to 3:1 by Codex (logged in
 *                        scripts/ai-manifest.json): the original sits untouched in the centre (x 768-2304,
 *                        pixel for pixel); the street continues 768px each side (a neighbour's shopfront on the
 *                        left, the fence, trees and garden bed on the right). Nothing is drawn over the original.
 * Outputs (public/img/footer/, AVIF + WebP, never wider than their source):
 *   footer-wide   768px and up: the whole 3:1 painting, at 1280, 1920, 2560 and 3072 wide
 *   footer-phone  phones: the original 3:2 painting, whole, at 480, 768 and 1080 wide
 */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIR = path.join(root, "_reference", "footer-2d");
const OUT = path.join(root, "public", "img", "footer");
const ALT = "Illustration of Le Bon Coffee House & Bar's shopfront in Dernancourt";

export const FOOTER = [
  {
    id: "footer-wide",
    src: "footer-wide-3x1.png",
    widths: [1280, 1920, 2560, 3072],
    note: "The client's illustration (footer-final-v2.png) untouched in the centre, widened to 3:1 by Codex (AI, logged in scripts/ai-manifest.json)",
  },
  { id: "footer-phone", src: "footer-final-v2.png", widths: [480, 768, 1080], note: "Client-supplied illustration (footer-final-v2.png), lettering and logo drawn in by the client; whole, not cropped" },
];

export async function buildFooter(manifest) {
  for (const old of Object.keys(manifest)) if (old.startsWith("footer-")) delete manifest[old];
  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });
  for (const { id, src, widths, note } of FOOTER) {
    const file = path.join(DIR, src);
    const { width, height } = await sharp(file).metadata();
    for (const w of widths) {
      if (w > width) throw new Error(`${id}: ${w} is wider than its source (${width})`);
      const r = sharp(file).removeAlpha().resize({ width: w, kernel: "lanczos3" });
      await r.clone().avif({ quality: 60, effort: 6 }).toFile(path.join(OUT, `${id}-${w}.avif`));
      await r.clone().webp({ quality: 82, effort: 5 }).toFile(path.join(OUT, `${id}-${w}.webp`));
    }
    const top = widths.at(-1);
    manifest[id] = { file: `/img/footer/${id}`, widths, width: top, height: Math.round((top * height) / width), alt: ALT, source: "client", demo: true, note };
    process.stdout.write(`  ${id}  ${width}x${height}  ${widths.join("/")}\n`);
  }
  return manifest;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const manifestPath = path.join(root, "content", "images.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  await buildFooter(manifest);
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
}
