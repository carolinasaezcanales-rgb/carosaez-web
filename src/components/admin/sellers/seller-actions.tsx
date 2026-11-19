"use client";

import { Copy, Eye, Mail, UserCheck, UserX } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { resendWelcomeAction, setSellerStatusAction } from "@/app/admin/(panel)/revendedoras/actions";
import { ConfirmDialog } from "@/components/admin/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { copyText } from "./copy";
import type { SellerStatus } from "@/server/types";
import { useSellerAction } from "./use-seller-action";

const iconBtn =
  "inline-flex size-8 shrink-0 items-center justify-center rounded-[2px] border border-line bg-ivory text-taupe transition-colors hover:border-beige hover:bg-sand hover:text-ink focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-gold-deep disabled:opacity-50";

function IconButton({ label, children, ...props }: { label: string; children: ReactNode } & React.ComponentProps<"button">) {
  return (
    <button type="button" title={label} aria-label={label} className={cn(iconBtn, props.className)} {...props}>
      {children}
    </button>
  );
}

type Target = { email: string; name: string; slug: string; link: string; status: SellerStatus };

/** Acciones por vendedora. `row` = botones de icono para la tabla; `header` = botones con texto para la ficha. */
export function SellerActions({ seller, variant = "row" }: { seller: Target; variant?: "row" | "header" }) {
  const run = useSellerAction();
  const suspended = seller.status === "suspended";
  const canToggle = seller.status !== "pending";
  const canWelcome = seller.status === "active";

  const toggle = (
    <ConfirmDialog
      trigger={
        variant === "row" ? (
          <IconButton label={suspended ? "Reactivar" : "Suspender"}>{suspended ? <UserCheck className="size-4" strokeWidth={1.3} /> : <UserX className="size-4" strokeWidth={1.3} />}</IconButton>
        ) : (
          <Button variant="outline" size="sm">
            {suspended ? <UserCheck /> : <UserX />} {suspended ? "Reactivar" : "Suspender"}
          </Button>
        )
      }
      title={suspended ? `Reactivar a ${seller.name}` : `Suspender a ${seller.name}`}
      description={
        suspended
          ? "Volverá a poder entrar a su portal y sus nuevos enlaces volverán a registrar ventas."
          : "No podrá entrar a su portal ni pedir retiros, y sus enlaces dejarán de registrar ventas nuevas. Sus comisiones ya ganadas se conservan."
      }
      confirmLabel={suspended ? "Reactivar" : "Suspender"}
      destructive={!suspended}
      onConfirm={async () => (await run(() => setSellerStatusAction(seller.email, suspended ? "active" : "suspended"))).ok}
    />
  );

  const welcome = (
    <ConfirmDialog
      trigger={
        variant === "row" ? (
          <IconButton label="Reenviar bienvenida">
            <Mail className="size-4" strokeWidth={1.3} />
          </IconButton>
        ) : (
          <Button variant="outline" size="sm">
            <Mail /> Reenviar bienvenida
          </Button>
        )
      }
      title="Reenviar bienvenida"
      description={`Enviaremos a ${seller.email} el correo con su enlace personal y los pasos para empezar.`}
      confirmLabel="Enviar correo"
      onConfirm={async () => (await run(() => resendWelcomeAction(seller.email))).ok}
    />
  );

  if (variant === "header") {
    return (
      <>
        <Button variant="outline" size="sm" onClick={() => copyText(seller.link, "Enlace copiado.")}>
          <Copy /> Copiar enlace
        </Button>
        {canWelcome && welcome}
        {canToggle && toggle}
      </>
    );
  }
  return (
    <div className="flex items-center justify-end gap-1.5">
      <Link href={`/admin/revendedoras/${seller.slug}`} title="Ver detalle" aria-label={`Ver detalle de ${seller.name}`} className={iconBtn}>
        <Eye className="size-4" strokeWidth={1.3} />
      </Link>
      <IconButton label="Copiar enlace" onClick={() => copyText(seller.link, "Enlace copiado.")}>
        <Copy className="size-4" strokeWidth={1.3} />
      </IconButton>
      {canWelcome && welcome}
      {canToggle && toggle}
    </div>
  );
}
