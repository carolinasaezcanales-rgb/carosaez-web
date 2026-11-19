import { UserRound } from "lucide-react";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Monogram } from "@/components/brand/logo";
import { BottomNav } from "@/components/vendedoras/bottom-nav";
import { getCurrentSeller } from "@/server/auth/seller";

/** Nombre de pila para el encabezado (lee la sesión, por eso va bajo <Suspense>). */
async function SellerFirstName() {
  const seller = await getCurrentSeller().catch(() => null);
  return <>{seller?.name.trim().split(/\s+/)[0] ?? "Mi perfil"}</>;
}

/**
 * Marco del panel. Es estático (marca, barra inferior, contenedor): la sesión se exige en cada página con
 * `requireSeller()` y el nombre se lee bajo <Suspense>, así la navegación entre pestañas es instantánea.
 */
export function PanelShell({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="border-b border-line bg-cream">
        <div className="mx-auto flex h-[4.5rem] max-w-3xl items-center justify-between px-5">
          <Link href="/vendedoras/panel" aria-label="Inicio de mi panel">
            <Monogram className="text-[2rem]" />
          </Link>
          <Link href="/vendedoras/panel/perfil" className="inline-flex min-h-12 items-center gap-2.5 rounded-[3px] px-3 text-[1.0625rem] font-medium text-ink hover:text-bronze">
            <span className="flex size-9 items-center justify-center rounded-full bg-gold-light/60 text-bronze">
              <UserRound className="size-5" strokeWidth={1.4} aria-hidden />
            </span>
            <span className="max-w-[9rem] truncate">
              <Suspense fallback="Mi perfil">
                <SellerFirstName />
              </Suspense>
            </span>
            <span className="sr-only">: mi perfil</span>
          </Link>
        </div>
      </header>
      <main id="contenido" className="mx-auto w-full max-w-3xl flex-1 px-5 pt-8 pb-32 md:pt-12">
        {children}
      </main>
      <BottomNav />
    </>
  );
}

/** Cada página del panel envuelve su contenido (que lee la sesión) en esto. */
export function PanelPage({ children }: { children: ReactNode }) {
  return <Suspense fallback={<PageSkeleton />}>{children}</Suspense>;
}

function PageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Cargando">
      <div className="h-4 w-28 animate-pulse bg-sand" />
      <div className="mt-5 h-11 w-3/4 animate-pulse bg-sand" />
      <div className="mt-8 h-40 animate-pulse rounded-[3px] bg-sand/70" />
      <div className="mt-5 h-[4.25rem] animate-pulse rounded-[3px] bg-sand/70" />
      <div className="mt-5 h-14 animate-pulse rounded-[3px] bg-sand/70" />
    </div>
  );
}
