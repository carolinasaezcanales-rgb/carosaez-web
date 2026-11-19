import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountPageSkeleton } from "@/components/account/page-skeleton";
import Link from "next/link";
import { MapPin, Package, UserRound } from "lucide-react";
import { OrderCard } from "@/components/account/order-card";
import { ButtonLink } from "@/components/ui/button";
import { requireCustomer } from "@/server/auth/customer";
import { getCustomer } from "@/server/repos/customers";
import { listOrders } from "@/server/repos/orders";

export const metadata: Metadata = { title: "Resumen" };

async function AccountHomeContent() {
  const session = await requireCustomer();
  const [customer, orders] = await Promise.all([
    getCustomer(session.email).catch(() => null),
    listOrders({ email: session.email, limit: 20 }).catch(() => ({ items: [] })),
  ]);
  const placed = orders.items.filter((order) => order.status !== "pending_payment" && order.status !== "payment_failed");
  const last = orders.items[0];
  const addresses = customer?.addresses.length ?? 0;
  const profileDone = Boolean(customer?.firstName && customer?.lastName && customer?.phone);

  const cards = [
    { href: "/cuenta/pedidos", icon: Package, title: "Pedidos", value: String(placed.length), text: placed.length === 1 ? "pedido realizado" : "pedidos realizados" },
    { href: "/cuenta/direcciones", icon: MapPin, title: "Direcciones", value: String(addresses), text: addresses === 1 ? "dirección guardada" : "direcciones guardadas" },
    { href: "/cuenta/datos", icon: UserRound, title: "Mis datos", value: profileDone ? "Al día" : "Pendiente", text: profileDone ? "nombre y celular guardados" : "completa tu nombre y celular" },
  ];

  return (
    <div className="space-y-14">
      <ul className="grid gap-4 sm:grid-cols-3">
        {cards.map(({ href, icon: Icon, title, value, text }) => (
          <li key={href}>
            <Link
              href={href}
              className="group flex h-full flex-col rounded-[3px] border border-line bg-ivory/50 p-6 transition-colors duration-500 hover:border-beige hover:bg-ivory"
            >
              <Icon className="size-5 text-bronze" strokeWidth={1.1} />
              <p className="eyebrow mt-6 text-[0.5625rem] text-taupe">{title}</p>
              <p className="mt-2 font-serif text-[2rem] leading-none text-ink">{value}</p>
              <p className="mt-2 text-[0.75rem] text-taupe">{text}</p>
            </Link>
          </li>
        ))}
      </ul>

      <section aria-labelledby="ultimo-pedido">
        <h2 id="ultimo-pedido" className="font-serif text-[1.6rem] text-ink">
          {last ? "Tu último pedido" : "Aún no tienes pedidos"}
        </h2>
        {last ? (
          <div className="mt-6 max-w-2xl">
            <OrderCard order={last} />
          </div>
        ) : (
          <div className="mt-6 max-w-xl text-[0.9rem] leading-relaxed text-taupe">
            <p>Cuando compres, aquí verás el estado de tu pedido, su seguimiento y podrás volver a comprar en un clic.</p>
            <ButtonLink href="/joyas" className="mt-7">
              Descubrir las joyas
            </ButtonLink>
          </div>
        )}
      </section>
    </div>
  );
}

export default function AccountHomePage() {
  return (
    <Suspense fallback={<AccountPageSkeleton />}>
      <AccountHomeContent />
    </Suspense>
  );
}
