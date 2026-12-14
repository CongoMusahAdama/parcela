import { BRAND_LOGOS } from "@/components/home/brand-logos";
import { cn } from "@/lib/utils";

export type BrandName = (typeof BRAND_LOGOS)[number]["name"];

/** A platform's logo in its own colour. The Woo mark is a wordmark, so it is cropped and wider. A className replaces the default size. */
export function BrandMark({ name, className }: { name: BrandName; className?: string }) {
  const brand = BRAND_LOGOS.find((b) => b.name === name)!;
  const wide = name === "WooCommerce";
  return (
    <svg
      viewBox={wide ? "0 7.2 24 9.6" : "0 0 24 24"}
      className={cn("shrink-0", className ?? (wide ? "h-10 w-[6.25rem]" : "size-7"))}
      fill={brand.color}
      role="img"
      aria-label={name}
    >
      <path d={brand.path} />
    </svg>
  );
}
