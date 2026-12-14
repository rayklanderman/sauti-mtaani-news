import { cn } from "@/lib/utils";

export function NewsImage({
  src,
  srcSet,
  sizes = "(min-width: 1024px) 800px, 100vw",
  alt,
  width,
  height,
  className,
  priority = false,
}: {
  src: string | null;
  srcSet?: string;
  sizes?: string;
  alt: string;
  width?: number;
  height?: number;
  className?: string;
  priority?: boolean;
}) {
  if (!src) {
    return <div className={cn("aspect-[16/9] w-full bg-cream-dark", className)} aria-hidden="true" />;
  }

  return (
    // Images are pre-sized to WebP/AVIF variants by the upload pipeline, so the
    // browser receives the smallest suitable file without a second optimizer.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      srcSet={srcSet}
      sizes={sizes}
      alt={alt}
      width={width}
      height={height}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : "auto"}
      decoding="async"
      className={cn("block h-auto w-full object-cover", className)}
    />
  );
}
