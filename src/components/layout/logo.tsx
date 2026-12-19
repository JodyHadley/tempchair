import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * Option 6 pulse-rings lockup.
 * Horizontal lockup is the default (header, footer, mobile menu, 404).
 * Stacked lockup and the badge are for auth cards and heroes.
 * SVGs are served as <img> so each file is its own document (gradient ids
 * stay local) and the image keeps the viewBox aspect ratio.
 */

type Lockup = "horizontal" | "stacked" | "badge";
type Tone = "light" | "dark" | "auto";
type Size = "sm" | "md" | "lg";

const ASSETS = {
  horizontal: {
    light: "/brand/lockup_horizontal.svg",
    dark: "/brand/lockup_horizontal_dark.svg",
    width: 892,
    height: 200,
  },
  stacked: {
    light: "/brand/lockup_stacked.svg",
    dark: "/brand/lockup_stacked_dark.svg",
    width: 564,
    height: 341,
  },
  badge: {
    light: "/brand/badge.svg",
    dark: "/brand/badge_dark.svg",
    width: 200,
    height: 200,
  },
} as const;

/** CSS height only — width stays auto so the lockup cannot stretch. */
const HEIGHT: Record<Lockup, Record<Size, string> & { fill: string }> = {
  horizontal: {
    sm: "h-7",
    md: "h-9",
    lg: "h-12",
    // Wide wordmark inside the 64px bar. Shorter than the bar so it
    // still fits beside the mobile menu on a 320px screen.
    fill: "h-10 sm:h-11",
  },
  stacked: {
    sm: "h-16",
    md: "h-20",
    lg: "h-24",
    fill: "h-16",
  },
  badge: {
    sm: "size-8",
    md: "size-10",
    lg: "size-16",
    fill: "h-[80%] max-h-[80%] w-auto",
  },
};

export function Logo({
  className,
  markClassName,
  wordmark = true,
  size = "md",
  /** Center a header-sized horizontal lockup in a full-height bar. */
  fillHeight = false,
  variant = "horizontal",
  tone = "auto",
}: {
  className?: string;
  markClassName?: string;
  wordmark?: boolean;
  size?: Size;
  fillHeight?: boolean;
  variant?: Lockup;
  tone?: Tone;
}) {
  const lockup: Lockup = wordmark ? variant : "badge";
  const asset = ASSETS[lockup];
  const heightClass = fillHeight ? HEIGHT[lockup].fill : HEIGHT[lockup][size];
  const showLight = tone !== "dark";
  const showDark = tone !== "light";

  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center",
        fillHeight && "h-full",
        className,
      )}
    >
      {showLight && (
        <LockupImage
          src={asset.light}
          width={asset.width}
          height={asset.height}
          alt="TempChair"
          className={cn(heightClass, tone === "auto" && "dark:hidden", markClassName)}
        />
      )}
      {showDark && (
        <LockupImage
          src={asset.dark}
          width={asset.width}
          height={asset.height}
          alt={showLight ? "" : "TempChair"}
          className={cn(
            heightClass,
            tone === "auto" && "hidden dark:block",
            markClassName,
          )}
          decorative={showLight}
        />
      )}
    </span>
  );
}

function LockupImage({
  src,
  width,
  height,
  alt,
  className,
  decorative = false,
}: {
  src: string;
  width: number;
  height: number;
  alt: string;
  className?: string;
  decorative?: boolean;
}) {
  return (
    // Native img: Next/Image refuses SVG without a next.config change,
    // and a parallel PR owns that file.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      width={width}
      height={height}
      decoding="async"
      aria-hidden={decorative ? true : undefined}
      className={cn("block w-auto max-w-full shrink-0", className)}
    />
  );
}

/** Icon-only badge (compact UI). */
export function LogoMark({
  className,
  size = 40,
}: {
  className?: string;
  size?: number;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/brand/badge.svg"
      alt="TempChair"
      width={size}
      height={size}
      decoding="async"
      className={cn("block shrink-0", className)}
      style={{ width: size, height: size }}
    />
  );
}

/**
 * Pulse-rings badge centered above an auth or account form card.
 * The header already shows the horizontal lockup, so this stays icon-only.
 */
export function AuthBrand() {
  return (
    <Link href="/" aria-label="TempChair home" className="mb-6 inline-flex">
      <Logo variant="badge" size="lg" />
    </Link>
  );
}

/** Pulse-rings badge for the home and welcome heroes. Decorative: the header lockup names the brand. */
export function HeroMark({ tone = "auto" }: { tone?: Tone }) {
  return (
    <div className="mb-6 flex justify-center" aria-hidden="true">
      <Logo variant="badge" size="lg" tone={tone} />
    </div>
  );
}
