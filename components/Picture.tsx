import type { CSSProperties } from "react";
import type { ImageAsset } from "@/lib/content";

type Props = {
  image: ImageAsset;
  /** `sizes` attribute: how wide the picture renders at each breakpoint. */
  sizes: string;
  className?: string;
  imgClassName?: string;
  style?: CSSProperties;
  priority?: boolean;
  /** Load straight away without raising fetch priority (for images that start off-stage). */
  eager?: boolean;
  /** Override the manifest alt (pass "" for decorative use). */
  alt?: string;
  draggable?: boolean;
};

/** Pre-optimised responsive image: AVIF first, WebP fallback. */
export function Picture({ image, sizes, className, imgClassName, style, priority, eager, alt, draggable = false }: Props) {
  const srcSet = (ext: string) => image.widths.map((w) => `${image.file}-${w}.${ext} ${w}w`).join(", ");
  return (
    <picture className={className} style={style}>
      <source type="image/avif" srcSet={srcSet("avif")} sizes={sizes} />
      <source type="image/webp" srcSet={srcSet("webp")} sizes={sizes} />
      <img
        src={`${image.file}-${image.widths.at(-1)}.webp`}
        width={image.width}
        height={image.height}
        alt={alt ?? image.alt}
        loading={priority || eager ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : undefined}
        decoding="async"
        draggable={draggable}
        className={imgClassName}
        data-source={image.source}
      />
    </picture>
  );
}
