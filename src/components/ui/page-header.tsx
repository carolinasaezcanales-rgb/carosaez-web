import type { ReactNode } from "react";
import { StarDivider } from "@/components/brand/sparkle";
import { TextReveal } from "@/components/motion/text-reveal";
import { Reveal } from "@/components/motion/reveal";
import { Breadcrumbs, type Crumb } from "@/components/ui/breadcrumbs";
import { Container } from "@/components/ui/container";
import { cn } from "@/lib/utils";

type PageHeaderProps = {
  eyebrow?: string;
  /** Admite *cursiva* de acento, como TextReveal. */
  title: string;
  description?: ReactNode;
  breadcrumbs?: Crumb[];
  className?: string;
  children?: ReactNode;
  /** Páginas de catálogo: en celular, menos aire y sin migas, divisor ni descripción, para que las joyas se vean al llegar. */
  compact?: boolean;
};

/** Cabecera editorial para páginas internas. */
export function PageHeader({ eyebrow, title, description, breadcrumbs, className, children, compact }: PageHeaderProps) {
  return (
    <header className={cn(compact ? "pt-5 pb-7 md:pt-14 md:pb-20" : "pt-10 pb-14 md:pt-14 md:pb-20", className)}>
      <Container className="flex flex-col items-center text-center">
        {breadcrumbs && <Breadcrumbs items={breadcrumbs} className={cn("mb-10 self-center md:mb-14", compact && "max-md:hidden")} />}
        {eyebrow && (
          <Reveal y={12}>
            <p className="eyebrow text-taupe">{eyebrow}</p>
          </Reveal>
        )}
        <TextReveal
          as="h1"
          trigger="mount"
          text={title}
          className={cn("max-w-4xl font-serif text-display-lg text-ink", compact ? "mt-3 md:mt-5" : "mt-5")}
          delay={0.1}
        />
        <Reveal delay={0.35} y={12} className={cn("mt-8 flex w-full flex-col items-center gap-8", compact && "max-md:hidden")}>
          <StarDivider className="w-32" />
          {description && (
            <div className="max-w-2xl text-[0.98rem] leading-relaxed text-taupe">{description}</div>
          )}
          {children}
        </Reveal>
      </Container>
    </header>
  );
}
