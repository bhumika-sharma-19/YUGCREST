import Link from "next/link";
import { YUGCREST_BRAND } from "@/lib/public-navigation";
import { cn } from "@/lib/utils";

interface BrandWordmarkProps {
  href?: string;
  size?: number;
  className?: string;
  onClick?: () => void;
}

/**
 * Geometric YUGCREST monogram and wordmark shared across public header and footer.
 */
export function BrandWordmark({
  href = "/",
  size = 30,
  className,
  onClick,
}: BrandWordmarkProps) {
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-label={`${YUGCREST_BRAND.name} Home`}
      className={cn(
        "inline-flex items-center gap-3 text-[#111827] transition-opacity hover:opacity-85",
        className
      )}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="0.75"
          y="0.75"
          width="30.5"
          height="30.5"
          rx="4"
          stroke="#111827"
          strokeWidth="1.5"
        />
        <path
          d="M9.5 9.5L16 17.2L22.5 9.5"
          stroke="#111827"
          strokeWidth="2"
          strokeLinecap="square"
        />
        <path
          d="M16 17.2V23.5"
          stroke="#111827"
          strokeWidth="2"
          strokeLinecap="square"
        />
        <circle cx="16" cy="7.5" r="1.75" fill="#7FB8A3" />
      </svg>
      <span className="text-[15px] font-bold tracking-[0.14em] text-[#111827]">
        {YUGCREST_BRAND.name}
      </span>
    </Link>
  );
}
