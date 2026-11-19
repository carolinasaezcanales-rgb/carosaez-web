import type { Metadata } from "next";
import { Suspense } from "react";
import { CustomersTable, type CustomerRow } from "@/components/admin/customers/customers-table";
import { ErrorNotice } from "@/components/admin/ui/empty-state";
import { FilterBar, SearchFilter } from "@/components/admin/ui/filter-bar";
import { PageHeader } from "@/components/admin/ui/page-header";
import { SkeletonTable } from "@/components/admin/ui/skeleton";
import { requireAdmin } from "@/server/auth/admin";
import { listCustomers } from "@/server/repos/customers";
import type { Customer } from "@/server/types";

export const metadata: Metadata = { title: "Clientes" };

type SP = Promise<Record<string, string | string[] | undefined>>;

export default function ClientesPage({ searchParams }: { searchParams: SP }) {
  return (
    <>
      <PageHeader eyebrow="Operación" title="Clientes" description="Quiénes crearon su cuenta (por el modal, el checkout o su cuenta), si están en el newsletter y cuánto han comprado." />
      <Suspense fallback={<SkeletonTable rows={10} cols={6} />}>
        <CustomersContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function CustomersContent({ searchParams }: { searchParams: SP }) {
  await requireAdmin();
  const sp = await searchParams;
  const q = (Array.isArray(sp.q) ? sp.q[0] : sp.q)?.trim() ?? "";
  const all: Customer[] = [];
  try {
    let cursor: string | undefined;
    for (let i = 0; i < 10; i++) {
      const page = await listCustomers({ limit: 200, cursor, q: q || undefined });
      all.push(...page.items);
      cursor = page.cursor;
      if (!cursor) break;
    }
  } catch (error) {
    console.error("[admin/clientes]", error instanceof Error ? error.message : error);
    return <ErrorNotice description="No pudimos leer los clientes." />;
  }
  const rows: CustomerRow[] = all.map((c) => {
    const addr = c.addresses.find((a) => a.default) ?? c.addresses[0];
    return {
      email: c.email,
      name: `${c.firstName ?? ""} ${c.lastName ?? ""}`.trim(),
      phone: c.phone ?? "",
      orders: c.ordersCount,
      spent: c.totalSpent,
      createdAt: c.createdAt,
      lastLoginAt: c.lastLoginAt,
      marketing: c.marketingOptIn,
      city: addr?.comuna ?? "",
      source: c.source,
    };
  });
  return (
    <>
      <FilterBar>
        <SearchFilter placeholder="Nombre, correo o teléfono…" label="Buscar clientes" />
      </FilterBar>
      <CustomersTable rows={rows} filtered={Boolean(q)} />
    </>
  );
}
