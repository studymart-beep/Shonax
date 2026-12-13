import Image from "next/image";

type ShonaxLogoProps = {
  tone?: "dark" | "light";
  className?: string;
  /** Visual height of the lockup. The supplied artwork is never cropped or stretched. */
  size?: "sm" | "md" | "lg";
  priority?: boolean;
};

const sizeClasses: Record<NonNullable<ShonaxLogoProps["size"]>, string> = {
  sm: "h-6 w-auto",
  md: "h-9 w-auto",
  lg: "h-12 w-auto sm:h-14",
};

/**
 * Official SHONAX lockup as supplied in `public/brand/shonax-logo.png`
 * (1536×1024, opaque near-white background).
 *
 * The artwork sits in the middle band of that canvas: measured content
 * spans x 91–1446, y 280–708 (aspect ≈ 3.16), leaving large empty
 * near-white margins above and below. Rendering the raw canvas at header
 * heights would shrink the visible logo to roughly 40% of the box height,
 * so the empty margins are trimmed with CSS only (`CROP_*` below, padded
 * 10px beyond the measured content). No image pixels are altered, nothing
 * is recoloured, and the artwork keeps its exact proportions: the
 * positioned image is scaled uniformly and clipped by the wrapper.
 *
 * The background is opaque near-white, so on light surfaces it is blended
 * away with `mix-blend-multiply`; on dark surfaces it sits on a white plate.
 */
const LOGO_WIDTH = 1536;
const LOGO_HEIGHT = 1024;
const CROP_X = 81;
const CROP_Y = 270;
const CROP_WIDTH = 1376;
const CROP_HEIGHT = 449;

export function ShonaxLogo({
  tone = "dark",
  className = "",
  size = "md",
  priority = false,
}: ShonaxLogoProps) {
  const image = (
    <span
      className={`relative inline-block shrink-0 overflow-hidden ${sizeClasses[size]}`}
      style={{ aspectRatio: `${CROP_WIDTH} / ${CROP_HEIGHT}` }}
    >
      <Image
        src="/brand/shonax-logo.png"
        alt="SHONAX — Payments Made Simple."
        width={LOGO_WIDTH}
        height={LOGO_HEIGHT}
        priority={priority}
        sizes={size === "sm" ? "96px" : size === "lg" ? "224px" : "144px"}
        className={`absolute h-auto max-w-none ${
          tone === "dark" ? "mix-blend-multiply" : ""
        }`}
        style={{
          width: `${(LOGO_WIDTH / CROP_WIDTH) * 100}%`,
          left: `${(-CROP_X / CROP_WIDTH) * 100}%`,
          top: `${(-CROP_Y / CROP_HEIGHT) * 100}%`,
        }}
      />
    </span>
  );

  if (tone === "light") {
    return (
      <span
        className={`inline-flex shrink-0 items-center rounded-xl bg-white px-2.5 py-1.5 ${className}`}
      >
        {image}
      </span>
    );
  }

  return (
    <span className={`inline-flex shrink-0 items-center ${className}`}>
      {image}
    </span>
  );
}

type PoweredByRoyceProps = {
  tone?: "dark" | "light";
  className?: string;
};

export function PoweredByRoyce({
  tone = "dark",
  className = "",
}: PoweredByRoyceProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs ${
        tone === "light" ? "text-on-brand/65" : "text-ink/65"
      } ${className}`}
    >
      <span>Powered by</span>
      <span
        className={
          tone === "light"
            ? "font-semibold tracking-[0.08em] text-accent"
            : "font-semibold tracking-[0.08em]"
        }
      >
        Royce
      </span>
    </span>
  );
}
