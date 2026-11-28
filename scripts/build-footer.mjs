/**
 * The footer illustration:  node scripts/build-footer.mjs
 *
 * Source: _reference/footer-2d/footer-final-v2.png (1536x1024), the client-supplied illustration of
 * Le Bon's shopfront, with its real lettering and logo already drawn in (the wall sign, the
 * "Le Bon • Coffee House & Bar" fascia, the umbrellas). Nothing is overlaid, masked, mirrored or
 * extended: the site only crops it.
 *   footer-v2-wide   desktop: rows 179-985 at full width (~1.91:1): the sky and the power lines are
 *                    cropped off; the wall logo, the fascia and the whole shopfront are kept
 *   footer-v2-phone  phones: a 4:3 crop on the wall logo, the fascia and the door (900 wide, so the
 *                    fascia's ~29px capitals render >= 11px at 360)
 * AVIF + WebP at display sizes, never wider than the source (the page never upscales it more than
 * 1.15x: above that it is capped and centred on the drawing's own sky colour, `SKY`).
 * The old footer-final.png is no longer used.
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(root, "_reference", "footer-2d", "footer-final-v2.png");
const ALT = "Illustration of Le Bon Coffee House & Bar's shopfront in Dernancourt";
const NOTE = "Client-supplied illustration (footer-final-v2.png), lettering and logo drawn in by the client; cropped only";

export const FOOTER = [
  { id: "footer-v2-wide", crop: { left: 0, top: 179, width: 1536, height: 806 }, widths: [800, 1200, 1536] },
  { id: "footer-v2-phone", crop: { left: 270, top: 176, width: 900, height: 675 }, widths: [390, 780, 900] },
];

export async function buildFooter(manifest) {
  for (const old of Object.keys(manifest)) if (old.startsWith("footer-")) delete manifest[old];
  for (const { id, crop, widths } of FOOTER) {
    const art = await sharp(SRC).extract(crop).removeAlpha().png().toBuffer();
    for (const w of widths) {
      const r = sharp(art).resize({ width: w, kernel: "lanczos3" });
      await r.clone().avif({ quality: 60, effort: 6 }).toFile(path.join(root, "public", "img", `${id}-${w}.avif`));
      await r.clone().webp({ quality: 82, effort: 5 }).toFile(path.join(root, "public", "img", `${id}-${w}.webp`));
    }
    const top = widths.at(-1);
    manifest[id] = { file: `/img/${id}`, widths, width: top, height: Math.round((top * crop.height) / crop.width), alt: ALT, source: "client", demo: true, note: NOTE };
    process.stdout.write(`  ${id}  ${crop.width}x${crop.height}\n`);
  }
  // the colour the capped desktop picture is centred on: the sky at the crop's top right
  const { data } = await sharp(SRC).extract({ left: 1400, top: 190, width: 120, height: 40 }).removeAlpha().resize(1, 1).raw().toBuffer({ resolveWithObject: true });
  process.stdout.write(`  sky #${[...data].map((v) => v.toString(16).padStart(2, "0")).join("")}\n`);
  return manifest;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const manifestPath = path.join(root, "content", "images.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  await buildFooter(manifest);
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
}
