import type { ImgHTMLAttributes } from "react";

type NativeMediaImageProps = ImgHTMLAttributes<HTMLImageElement> & { alt: string };

export function NativeMediaImage({ alt, ...props }: NativeMediaImageProps) {
  // Private/signed and local preview images must remain browser-loaded; gallery viewers retain intrinsic dimensions.
  // eslint-disable-next-line @next/next/no-img-element
  return <img {...props} alt={alt} />;
}
