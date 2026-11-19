import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Cabecera de página del admin: etiqueta, título serif, descripción y acciones. */
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
}: {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-4", className)}>
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-2 text-[0.625rem] text-bronze">{eyebrow}</p>}
        <h1 className="font-serif text-[1.75rem] leading-tight lining-nums tracking-[-0.01em] text-ink md:text-[2rem]">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-[0.8125rem] text-taupe">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

/** Tarjeta con título opcional. */
export function Panel({
  title,
  description,
  action,
  children,
  className,
  bodyClassName,
  id,
}: {
  title?: string;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  id?: string;
}) {
  return (
    <section id={id} className={cn("rounded-[3px] border border-line bg-ivory", className)}>
      {(title || action) && (
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-3.5">
          <div className="min-w-0">
            {title && <h2 className="font-serif text-[1.0625rem] leading-snug text-ink">{title}</h2>}
            {description && <p className="mt-0.5 text-[0.75rem] text-taupe">{description}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      <div className={cn("p-5", bodyClassName)}>{children}</div>
    </section>
  );
}
