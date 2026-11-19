import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountPageSkeleton } from "@/components/account/page-skeleton";
import { OrderCard } from "@/components/account/order-card";
import { ButtonLink } from "@/components/ui/button";
import { requireCustomer } from "@/server/auth/customer";
import { listOrders } from "@/server/repos/orders";

export const metadata: Metadata = { title: "Mis pedidos" };

async function OrdersContent() {
  const session = await requireCustomer("/cuenta/pedidos");
  const { items } = await listOrders({ email: session.email, limit: 50 }).catch(() => ({ items: [] }));
  // Los intentos de pago abandonados no son pedidos para la clienta.
  const orders = items.filter((order) => order.status !== "payment_failed");

  return (
    <section aria-labelledby="mis-pedidos">
      <h2 id="mis-pedidos" className="font-serif text-[1.6rem] text-ink">
        Mis pedidos
      </h2>
      {orders.length === 0 ? (
        <div className="mt-6 max-w-xl text-[0.9rem] leading-relaxed text-taupe">
          <p>Todavía no tienes pedidos con este correo. Cuando compres, los verás aquí.</p>
          <ButtonLink href="/joyas" className="mt-7">
            Descubrir las joyas
          </ButtonLink>
        </div>
      ) : (
        <ul className="mt-8 grid gap-4 lg:grid-cols-2">
          {orders.map((order) => (
            <li key={order.orderNumber}>
              <OrderCard order={order} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function OrdersPage() {
  return (
    <Suspense fallback={<AccountPageSkeleton />}>
      <OrdersContent />
    </Suspense>
  );
}
