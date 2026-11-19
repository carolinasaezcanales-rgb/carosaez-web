"use client";

import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCatalog } from "@/components/catalog-provider";
import { useCart } from "@/stores/cart";
import { useUI } from "@/stores/ui";
import { toast } from "sonner";

type Line = { slug: string; option?: string; quantity: number };

/** «Volver a comprar»: agrega las joyas del pedido a la bolsa y la abre. Omite las que ya no existen. */
export function BuyAgainButton({ lines, className }: { lines: Line[]; className?: string }) {
  const { bySlug } = useCatalog();
  const add = useCart((state) => state.add);
  const openCart = useUI((state) => state.openCart);

  const onClick = () => {
    let added = 0;
    for (const line of lines) {
      if (!bySlug.has(line.slug)) continue;
      add(line.slug, line.option, line.quantity);
      added += 1;
    }
    if (added === 0) {
      toast("Estas joyas ya no están disponibles.");
      return;
    }
    if (added < lines.length) toast("Algunas joyas ya no están disponibles y no se agregaron.");
    openCart();
  };

  return (
    <Button variant="outline" onClick={onClick} className={className}>
      <RotateCcw strokeWidth={1.3} /> Volver a comprar
    </Button>
  );
}
