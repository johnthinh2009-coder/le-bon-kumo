@AGENTS.md

# Le Bon: working rules

- Front end only. There is no backend of ours: auth, bookings, enquiries and the Passport are browser-only demos (localStorage). Never call or add a server.
- Commit locally only. No push. Deploying is allowed to the Vercel project `le-bon` only (check `.vercel/project.json` says `le-bon` first); never link or deploy any other project.
- Images: the client's real photos come first (`_reference/v2/`, including `gpt-images/enh-*.png`, and assets derived from them). AI images are allowed only to fix a bad photo or fill a missing one, must look real (or match the illustration style they belong to), and every one is logged in `scripts/ai-manifest.json`.
- Assets: UI graphics and motion (boards, tickets, icons, transitions, textures) are built in code. People, food and scenes come from AI images (Codex first, the Canva connector as fallback). Never hand-draw people or food in SVG: if one is missing and no AI is available, use a simple placeholder, list it in the report and move on. Log every AI image in `scripts/ai-manifest.json`.
- Brand logos on dark backgrounds use the official white version (e.g. the Uber Eats wordmark on a navy button), never recoloured.
- The footer illustration is the client-supplied drawing `_reference/footer-2d/footer-final-v2.png`, with its real lettering and logo drawn in. Nothing is ever painted into it (the client said so). Phones show it whole; from 768px the approved 2:1 stretch `footer-2x1.png` (only its plain areas widened, every pixel from the original) sits whole in the centre of a band, its edges fading into flat colour bands from `footer-colors.json` (`scripts/build-footer.mjs`). Never overlay, mirror or redraw it, never crop or stretch it in CSS, and never upscale more than 1.15x.
- Facts: only what is in `content/business.json` and `content/menu.json`. Never invent a founding year, an owner story, awards, hours or prices.
- Gate before every commit: `npm run gate` (typecheck, lint, unit, build, e2e).

## Design rules: never add

These read as "AI-made". Do not add them anywhere, and remove them if you find them:

- Pulsing or blinking status dots, a dot with a halo, "live" indicators. Open status is plain text, e.g. "Open today · 7:30am–4pm", with no dot and no red / green colour.
- Emoji, in copy or UI.
- Sparkle icons, magic-wand icons, star bursts.
- Floating blurred gradient blobs or orbs behind content.
- Outlined or filled pill "eyebrow" labels above headings (a plain small text line is fine).
- Glowing text (large soft text-shadows); a tight 1–2px legibility shadow on photos is the limit.
- Gradient borders, gradient text, neon outlines.
- Auto-added "New", "Popular", "Hot", "Bestseller" badges on menu items.
- Demo / status notes styled as chips with a dot: they are small grey text.

The only exception to "nothing blinks" is the typing cursor in the hero title, which stops when typing ends.
