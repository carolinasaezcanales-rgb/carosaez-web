import { orderStatusMeta } from "@/components/account/order-meta";
import { cn } from "@/lib/utils";
import type { OrderStatus } from "@/server/types";

const tones = {
  gold: "border-gold/50 bg-gold-light/25 text-gold-deep",
  ink: "border-ink/20 bg-ink/[0.04] text-ink",
  muted: "border-line bg-sand/60 text-taupe",
  alert: "border-[#b5654f]/40 bg-[#b5654f]/[0.07] text-[#a2533f]",
};

export function StatusBadge({ status, className }: { status: OrderStatus; className?: string }) {
  const meta = orderStatusMeta[status];
  return (
    <span
      className={cn(
        "eyebrow inline-flex items-center rounded-full border px-3 py-1 text-[0.5625rem] whitespace-nowrap",
        tones[meta.tone],
        className,
      )}
    >
      {meta.label}
    </span>
  );
}
