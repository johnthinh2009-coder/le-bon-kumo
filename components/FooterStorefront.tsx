import { image } from "@/lib/content";

const ALT = "Illustration of Le Bon Coffee House & Bar's shopfront in Dernancourt";

/**
 * The footer illustration (scripts/build-footer.mjs): the client's drawing of Le Bon's shopfront, with its
 * real lettering and logo drawn in by the client; nothing is laid over it.
 *  - 768px and up: the 3:1 painting (the original untouched in the centre, the street continued each side),
 *    full-bleed in a 3072:880 band, covered from the bottom: only empty sky comes off the top.
 *  - phones: the original 3:2 painting, whole, at the full width.
 * One <picture>: the browser loads only the one it shows (lazy); the band's ratio is set before it loads,
 * so nothing shifts.
 */
export function FooterStorefront() {
  const wide = image("footer-wide");
  const phone = image("footer-phone");
  const srcSet = (img: typeof wide, ext: string) => img.widths.map((w) => `${img.file}-${w}.${ext} ${w}w`).join(", ");
  return (
    <div className="lfooter-scenes" data-testid="footer-band">
      <picture className="lfooter-scene" data-testid="footer-scene">
        <source media="(min-width: 768px)" type="image/avif" srcSet={srcSet(wide, "avif")} sizes="100vw" />
        <source media="(min-width: 768px)" type="image/webp" srcSet={srcSet(wide, "webp")} sizes="100vw" />
        <source type="image/avif" srcSet={srcSet(phone, "avif")} sizes="100vw" />
        <source type="image/webp" srcSet={srcSet(phone, "webp")} sizes="100vw" />
        <img
          className="lfooter-scene-img"
          src={`${phone.file}-${phone.widths.at(-1)}.webp`}
          width={phone.width}
          height={phone.height}
          alt={ALT}
          loading="lazy"
          decoding="async"
          draggable={false}
          data-source={phone.source}
        />
      </picture>
    </div>
  );
}
