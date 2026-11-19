import Image from "next/image";
import Link from "next/link";
import { itemsCount, formatDate } from "@/components/account/order-meta";
import { StatusBadge } from "@/components/account/status-badge";
import { resolveProductImage } from "@/lib/catalog-adapter";
import { formatPrice, pluralize } from "@/lib/format";
import { serverEnv } from "@/server/env";
import type { Order, OrderLine } from "@/server/types";

export function LineThumb({ line, size = 64 }: { line: OrderLine; size?: number }) {
  const image = line.image ? resolveProductImage(line.image, serverEnv.media.baseUrl) : null;
  return (
    <span
      className="relative block shrink-0 overflow-hidden rounded-[2px] bg-sand"
      style={{ width: size, height: Math.round(size * 1.25) }}
    >
      {image && (
        <Image
          src={image}
          alt=""
          fill
          sizes={`${size}px`}
          className="object-cover"
          unoptimized={typeof image.src === "string" && image.src.startsWith("data:")}
        />
      )}
    </span>
  );
}

/** Tarjeta de pedido para la lista y el resumen. */
export function OrderCard({ order }: { order: Order }) {
  const shown = order.lines.slice(0, 4);
  return (
    <Link
      href={`/cuenta/pedidos/${order.orderNumber}`}
      className="group block rounded-[3px] border border-line bg-ivory/50 p-5 transition-colors duration-500 hover:border-beige hover:bg-ivory sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div>
          <p className="font-serif text-[1.25rem] text-ink">{order.orderNumber}</p>
          <p className="mt-1 text-[0.75rem] text-taupe">{formatDate(order.createdAt)}</p>
        </div>
        <StatusBadge status={order.status} />
      </div>
      <div className="mt-5 flex items-end justify-between gap-4">
        <div className="flex items-center gap-2">
          {shown.map((line, index) => (
            <LineThumb key={`${line.slug}-${line.option ?? ""}-${index}`} line={line} size={44} />
          ))}
          {order.lines.length > shown.length && (
            <span className="text-[0.75rem] text-taupe">+{order.lines.length - shown.length}</span>
          )}
        </div>
        <div className="text-right">
          <p className="font-serif text-[1.15rem] text-ink tabular-nums">{formatPrice(order.total)}</p>
          <p className="text-[0.6875rem] text-taupe">{pluralize(itemsCount(order), "joya", "joyas")}</p>
        </div>
      </div>
      <p className="eyebrow mt-5 text-[0.5625rem] text-bronze transition-transform duration-500 group-hover:translate-x-0.5">
        Ver detalle →
      </p>
    </Link>
  );
}
