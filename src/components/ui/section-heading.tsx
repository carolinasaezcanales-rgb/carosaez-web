import type { ReactNode } from "react";
import { StarDivider } from "@/components/brand/sparkle";
import { Reveal } from "@/components/motion/reveal";
import { cn } from "@/lib/utils";

type SectionHeadingProps = {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  align?: "center" | "left";
  as?: "h1" | "h2" | "h3";
  ornament?: boolean;
  /** Acción opcional alineada a la derecha (solo con align="left"). */
  action?: ReactNode;
  className?: string;
  titleClassName?: string;
};

/** Encabezado de sección: eyebrow en versalitas + titular serif + bajada. */
export function SectionHeading({
  eyebrow,
  title,
  description,
  align = "center",
  as: Tag = "h2",
  ornament = false,
  action,
  className,
  titleClassName,
}: SectionHeadingProps) {
  const centered = align === "center";
  return (
    <Reveal
      className={cn(
        "flex flex-col gap-5",
        centered ? "items-center text-center" : "items-start text-left md:flex-row md:items-end md:justify-between",
        className,
      )}
    >
      <div className={cn("flex flex-col gap-4", centered ? "items-center" : "items-start")}>
        {eyebrow && <p className="eyebrow text-taupe">{eyebrow}</p>}
        <Tag className={cn("max-w-3xl font-serif text-display-md text-ink", titleClassName)}>{title}</Tag>
        {ornament && <StarDivider className="w-28" />}
        {description && (
          <div className={cn("max-w-xl text-[0.9375rem] leading-relaxed text-taupe", centered && "mx-auto")}>
            {description}
          </div>
        )}
      </div>
      {action && !centered && <div className="shrink-0">{action}</div>}
    </Reveal>
  );
}
