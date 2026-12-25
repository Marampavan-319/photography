import type { ImgHTMLAttributes } from "react";
import { CATALOGUE_IMAGE_PLACEHOLDER } from "@/lib/catalogue-image-src";

type NativeMediaImageProps = ImgHTMLAttributes<HTMLImageElement> & { alt: string };

export function NativeMediaImage({ alt, ...props }: NativeMediaImageProps) {
  // Private/signed and local preview images must remain browser-loaded; gallery viewers retain intrinsic dimensions.
  const src = typeof props.src === "string" && props.src.trim() ? props.src : CATALOGUE_IMAGE_PLACEHOLDER;
  // eslint-disable-next-line @next/next/no-img-element
  return <img {...props} src={src} alt={alt} />;
}
