"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Sparkle } from "@/components/brand/sparkle";
import { Button, buttonStyles } from "@/components/ui/button";
import { unsubscribeAction, type BajaState } from "./actions";

export function BajaForm({ token, maskedEmail }: { token: string; maskedEmail: string }) {
  const [state, action, pending] = useActionState<BajaState, FormData>(unsubscribeAction, { status: "idle" });

  if (state.status === "done") {
    return (
      <div role="status" className="flex flex-col items-center gap-6 text-center">
        <Sparkle className="size-3 text-gold" />
        <p className="font-serif text-2xl text-ink">Listo, ya no te escribiremos.</p>
        <p className="max-w-md text-[0.95rem] leading-relaxed text-taupe">
          Te diste de baja del newsletter. Seguirás recibiendo los correos de tus pedidos, si compras. Si fue un error, puedes volver a suscribirte cuando quieras desde el pie de la tienda.
        </p>
        <Link href="/" className={buttonStyles({ variant: "outline", size: "lg" })}>
          Volver a la tienda
        </Link>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col items-center gap-6 text-center">
      <input type="hidden" name="token" value={token} />
      <p className="max-w-md text-[0.95rem] leading-relaxed text-taupe">
        Dejaremos de enviar novedades a <span className="text-ink">{maskedEmail}</span>. Puedes volver cuando quieras.
      </p>
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Procesando…" : "Darme de baja"}
      </Button>
      {state.status === "error" && (
        <p role="alert" className="text-[0.8rem] text-[#a2533f]">
          {state.message}
        </p>
      )}
      <Link href="/" className="link-underline text-[0.8rem] text-taupe">
        Mejor me quedo
      </Link>
    </form>
  );
}
