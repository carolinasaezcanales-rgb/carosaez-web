import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { AccountShell } from "@/components/account/account-shell";
import { Container } from "@/components/ui/container";

export const metadata: Metadata = {
  title: { default: "Mi cuenta", template: "%s · Mi cuenta · Caro Sáez Joyas" },
  robots: { index: false, follow: false },
};

function Skeleton() {
  return (
    <Container className="pt-10 pb-24 md:pt-16" aria-busy="true">
      <div className="h-3 w-24 animate-pulse bg-sand" />
      <div className="mt-5 h-10 w-64 max-w-full animate-pulse bg-sand" />
      <div className="mt-10 h-px w-full bg-line" />
      <div className="mt-12 grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-36 animate-pulse rounded-[3px] bg-sand/70" />
        ))}
      </div>
    </Container>
  );
}

/** Todo /cuenta (salvo /cuenta/ingresar) es dinámico y privado: lee cookies bajo Suspense. */
export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<Skeleton />}>
      <AccountShell>{children}</AccountShell>
    </Suspense>
  );
}
