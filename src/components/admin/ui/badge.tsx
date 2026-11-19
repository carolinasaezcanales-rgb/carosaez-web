import type { ReactNode } from "react";
import { orderStatusMeta, type Tone } from "@/components/admin/status";
import { cn } from "@/lib/utils";
import type { OrderStatus } from "@/server/types";

const tones: Record<Tone, { box: string; dot: string }> = {
  neutral: { box: "bg-sand text-taupe", dot: "bg-taupe/60" },
  ok: { box: "bg-[color-mix(in_oklab,var(--adm-ok)_14%,transparent)] text-(--adm-ok)", dot: "bg-(--adm-ok)" },
  warn: { box: "bg-[color-mix(in_oklab,var(--adm-warn)_16%,transparent)] text-(--adm-warn)", dot: "bg-(--adm-warn)" },
  bad: { box: "bg-[color-mix(in_oklab,var(--adm-bad)_14%,transparent)] text-(--adm-bad)", dot: "bg-(--adm-bad)" },
  info: { box: "bg-[color-mix(in_oklab,var(--adm-info)_14%,transparent)] text-(--adm-info)", dot: "bg-(--adm-info)" },
  gold: { box: "bg-[color-mix(in_oklab,var(--color-gold)_20%,transparent)] text-gold-deep", dot: "bg-gold" },
};

export function Badge({
  tone = "neutral",
  children,
  className,
  dot = true,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
  dot?: boolean;
}) {
  const t = tones[tone];
  return (
    <span
      className={cn(
        "inline-flex h-[1.375rem] items-center gap-1.5 rounded-[2px] px-2 text-[0.6875rem] font-medium whitespace-nowrap",
        t.box,
        className,
      )}
    >
      {dot && <span aria-hidden className={cn("size-1.5 rounded-full", t.dot)} />}
      {children}
    </span>
  );
}

/** Estado de pedido: siempre punto + texto (nunca solo color). */
export function StatusBadge({ status, className }: { status: OrderStatus; className?: string }) {
  const meta = orderStatusMeta[status] ?? { label: status, tone: "neutral" as Tone };
  return (
    <Badge tone={meta.tone} className={className}>
      {meta.label}
    </Badge>
  );
}
