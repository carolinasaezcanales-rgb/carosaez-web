import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountPageSkeleton } from "@/components/account/page-skeleton";
import { AddressManager } from "@/components/account/address-manager";
import type { SavedAddress } from "@/server/auth/customer-types";
import { requireCustomer } from "@/server/auth/customer";
import { getCustomer } from "@/server/repos/customers";

export const metadata: Metadata = { title: "Mis direcciones" };

async function AddressesContent() {
  const session = await requireCustomer("/cuenta/direcciones");
  const customer = await getCustomer(session.email).catch(() => null);
  return (
    <section aria-labelledby="mis-direcciones">
      <h2 id="mis-direcciones" className="font-serif text-[1.6rem] text-ink">
        Mis direcciones
      </h2>
      <p className="mt-2 mb-8 max-w-xl text-[0.875rem] text-taupe">Guárdalas una vez y elígelas al pagar. La predeterminada se completa sola.</p>
      <AddressManager initial={(customer?.addresses ?? []) as SavedAddress[]} />
    </section>
  );
}

export default function AddressesPage() {
  return (
    <Suspense fallback={<AccountPageSkeleton />}>
      <AddressesContent />
    </Suspense>
  );
}
