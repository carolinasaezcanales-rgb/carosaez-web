import { LogIn, LayoutDashboard } from "lucide-react";
import { Suspense } from "react";
import { BigLink } from "@/components/vendedoras/ui";
import { getCurrentSeller } from "@/server/auth/seller";

async function Cta({ className }: { className?: string }) {
  const seller = await getCurrentSeller().catch(() => null);
  return seller ? (
    <BigLink href="/vendedoras/panel" huge className={className}>
      <LayoutDashboard aria-hidden strokeWidth={1.4} /> Ir a mi panel
    </BigLink>
  ) : (
    <BigLink href="/vendedoras/ingresar" huge className={className}>
      <LogIn aria-hidden strokeWidth={1.4} /> Ingresar
    </BigLink>
  );
}

/** Botón "Ingresar" (o "Ir a mi panel" si ya hay sesión). Lee cookies, por eso va dentro de <Suspense>. */
export function AuthCta({ className }: { className?: string }) {
  return (
    <Suspense
      fallback={
        <BigLink href="/vendedoras/ingresar" huge className={className}>
          <LogIn aria-hidden strokeWidth={1.4} /> Ingresar
        </BigLink>
      }
    >
      <Cta className={className} />
    </Suspense>
  );
}
