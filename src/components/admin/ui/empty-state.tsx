import { AlertTriangle, Inbox, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Sparkle } from "@/components/brand/sparkle";
import { cn } from "@/lib/utils";

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center px-6 py-14 text-center", className)}>
      <span className="relative mb-4 flex size-12 items-center justify-center rounded-full border border-line bg-cream text-bronze">
        <Icon className="size-5" strokeWidth={1.2} />
        <Sparkle className="absolute -top-1 -right-1 size-2.5 text-gold" />
      </span>
      <p className="font-serif text-[1.125rem] text-ink">{title}</p>
      {description && <p className="mt-1.5 max-w-sm text-[0.8125rem] text-taupe">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorNotice({
  title = "No pudimos cargar esta información",
  description,
  action,
  className,
}: {
  title?: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "flex items-start gap-3 rounded-[3px] border border-[color-mix(in_oklab,var(--adm-bad)_35%,transparent)] bg-[color-mix(in_oklab,var(--adm-bad)_8%,transparent)] px-4 py-3.5",
        className,
      )}
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-(--adm-bad)" strokeWidth={1.4} />
      <div className="min-w-0 flex-1">
        <p className="text-[0.8125rem] font-medium text-ink">{title}</p>
        {description && <p className="mt-0.5 text-[0.75rem] text-taupe">{description}</p>}
      </div>
      {action}
    </div>
  );
}
