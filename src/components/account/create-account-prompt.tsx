"use client";

import { Check, UserRound } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { LoginDialog } from "@/components/account/login-dialog";
import { Button, ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useCustomer } from "@/stores/customer";

/**
 * Invitación a crear cuenta para la confirmación del pedido (la monta PAGOS).
 *   <CreateAccountPrompt email={order.customer.email} orderNumber={order.orderNumber} />
 * Sin sesión: abre el diálogo de código con el correo del pedido ya escrito (los pedidos se asocian por correo, así que
 * al entrar ya aparece este). Con sesión: enlaza a «Mis pedidos». Si es otro correo, ofrece ingresar con el del pedido.
 */
export function CreateAccountPrompt({ email, orderNumber, className }: { email: string; orderNumber?: string; className?: string }) {
  const status = useCustomer((state) => state.status);
  const sessionEmail = useCustomer((state) => state.email);
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState(false);

  if (status === "unknown") return null;
  const sameAccount = status === "auth" && sessionEmail?.toLowerCase() === email.trim().toLowerCase();
  const orderHref = orderNumber ? `/cuenta/pedidos/${orderNumber}` : "/cuenta/pedidos";

  return (
    <section
      aria-labelledby="crear-cuenta-titulo"
      className={cn("rounded-[3px] border border-line bg-ivory/60 px-6 py-7 text-center sm:px-9", className)}
    >
      <span className="mx-auto grid size-11 place-items-center rounded-full border border-beige text-bronze">
        {sameAccount || created ? <Check className="size-5" strokeWidth={1.3} /> : <UserRound className="size-5" strokeWidth={1.2} />}
      </span>
      {sameAccount || created ? (
        <>
          <h2 id="crear-cuenta-titulo" className="mt-5 font-serif text-[1.5rem] text-ink">
            Este pedido está en tu cuenta
          </h2>
          <p className="mx-auto mt-2 max-w-md text-[0.8125rem] leading-relaxed text-taupe">
            Sigue su estado y su envío, y vuelve a comprar en un clic.
          </p>
          <ButtonLink href={orderHref} variant="outline" size="sm" className="mt-6">
            Ver mi pedido
          </ButtonLink>
        </>
      ) : (
        <>
          <h2 id="crear-cuenta-titulo" className="mt-5 font-serif text-[1.5rem] text-ink">
            Guarda tus datos para la próxima
          </h2>
          <p className="mx-auto mt-2 max-w-md text-[0.8125rem] leading-relaxed text-taupe">
            Crea tu cuenta con un código a <span className="text-ink break-all">{email}</span>: sigues este pedido, guardas tus direcciones y compras más rápido. Sin contraseñas.
          </p>
          <Button size="sm" onClick={() => setOpen(true)} className="mt-6">
            Crear mi cuenta
          </Button>
          <p className="mt-4 text-[0.6875rem] text-taupe">
            ¿Ya tienes cuenta?{" "}
            <Link href="/cuenta/ingresar" className="underline decoration-beige underline-offset-4 hover:text-ink">
              Ingresar
            </Link>
          </p>
          <LoginDialog
            open={open}
            onOpenChange={setOpen}
            initialEmail={email}
            startWithCode
            title="Crea tu cuenta"
            description="Confirma tu correo con un código de 6 dígitos. Tu pedido aparecerá en tu cuenta."
            onSuccess={(result) => {
              setOpen(false);
              setCreated(result.email.toLowerCase() === email.trim().toLowerCase());
              toast(result.isNew ? "Tu cuenta está lista. ¡Te damos la bienvenida!" : "Ingresaste a tu cuenta.");
            }}
          />
        </>
      )}
    </section>
  );
}
