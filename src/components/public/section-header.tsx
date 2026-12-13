import { cn } from "@/lib/utils";

interface SectionHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  align?: "left" | "center";
  className?: string;
}

export function SectionHeader({
  eyebrow,
  title,
  description,
  align = "left",
  className,
}: SectionHeaderProps) {
  return (
    <div
      className={cn(
        "space-y-3",
        align === "center" ? "mx-auto max-w-2xl text-center" : "max-w-2xl",
        className
      )}
    >
      {eyebrow ? (
        <div
          className={cn(
            "inline-flex items-center gap-2.5",
            align === "center" ? "justify-center" : ""
          )}
        >
          <span
            aria-hidden="true"
            className="inline-block h-1.5 w-1.5 rounded-full bg-[#7FB8A3]"
          />
          <p className="text-xs font-semibold tracking-[0.14em] text-[#6B7280] uppercase">
            {eyebrow}
          </p>
        </div>
      ) : null}
      <h2 className="text-3xl leading-[1.15] font-bold tracking-[-0.025em] text-[#111827] sm:text-4xl">
        {title}
      </h2>
      {description ? (
        <p className="text-base leading-relaxed text-[#4B5563]">
          {description}
        </p>
      ) : null}
    </div>
  );
}
