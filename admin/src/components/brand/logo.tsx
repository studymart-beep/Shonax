import Image from "next/image";

type ShonaxLogoProps = {
  tone?: "dark" | "light";
  className?: string;
  /** Visual height of the lockup. The supplied artwork is never stretched. */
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
 * (1536×1024, opaque near-white background; byte-identical copy of the
 * frontend asset). The artwork occupies the middle band of the canvas
 * (measured content x 91–1446, y 280–708), so the empty near-white margins
 * are trimmed with CSS only (`CROP_*` below, padded 10px beyond the
 * measured content). No image pixels are altered or recoloured, and the
 * artwork keeps its exact proportions. On dark surfaces the opaque
 * near-white background sits on a white plate; on light surfaces it is
 * blended away with `mix-blend-multiply`.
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
        className={`inline-flex shrink-0 items-center rounded-xl bg-[#fff] px-2.5 py-1.5 ${className}`}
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
        tone === "light" ? "text-white/65" : "text-ink/65"
      } ${className}`}
    >
      <span>Powered by</span>
      <span className="font-semibold tracking-[0.08em]">Royce</span>
    </span>
  );
}
