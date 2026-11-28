import { image } from "@/lib/content";
import { Picture } from "@/components/Picture";

const ALT = "Illustration of Le Bon Coffee House & Bar's shopfront in Dernancourt";

/**
 * The footer illustration (scripts/build-footer.mjs): the client-approved drawing of Le Bon's
 * shopfront, with its real lettering and logo drawn in by the client. Nothing is overlaid, masked,
 * mirrored or extended; the site only crops it:
 *  - desktop: a short band (260-300px tall, at most 1000px wide, covered from the top): the wall logo, the fascia, the
 *    door and the umbrellas. It is
 *    never upscaled more than 1.15x: wider than that it is capped and centred on the drawing's own sky colour.
 *  - phones: its own crop, 200px tall: the wall logo, the fascia (legible), the door and the umbrellas.
 * Only the one that is shown is ever loaded (lazy, and the other is display: none); each box has a fixed
 * height, so nothing shifts as it loads.
 */
export function FooterStorefront() {
  return (
    <div className="lfooter-scenes" data-testid="footer-band">
      <div className="lfooter-scene lfooter-scene--wide" data-testid="footer-scene-wide">
        <Picture image={image("footer-v2-wide")} sizes="(min-width: 1001px) 1000px, 100vw" alt={ALT} className="lfooter-scene-pic" imgClassName="lfooter-scene-img" />
      </div>
      <div className="lfooter-scene lfooter-scene--phone" data-testid="footer-scene-phone">
        <Picture image={image("footer-v2-phone")} sizes="(max-width: 767px) 100vw, 1px" alt={ALT} className="lfooter-scene-pic" imgClassName="lfooter-scene-img" />
      </div>
    </div>
  );
}
