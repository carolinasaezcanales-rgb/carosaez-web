import { Suspense, type ReactNode } from "react";
import { AdminShell } from "@/components/admin/shell/admin-shell";
import { UserMenu } from "@/components/admin/shell/user-menu";
import { Skeleton, SkeletonPage } from "@/components/admin/ui/skeleton";
import { requireAdmin } from "@/server/auth/admin";

/**
 * Panel autenticado. La lectura de sesión (cookies) va dentro de <Suspense> para no bloquear
 * el cascarón estático (Cache Components); cada página y acción vuelve a exigir `requireAdmin()`.
 */
export default function PanelLayout({ children }: { children: ReactNode }) {
  return (
    <AdminShell
      user={
        <Suspense fallback={<Skeleton className="mx-2 h-8 w-32" />}>
          <CurrentUser />
        </Suspense>
      }
    >
      <Suspense fallback={<SkeletonPage />}>
        <AuthGate>{children}</AuthGate>
      </Suspense>
    </AdminShell>
  );
}

async function CurrentUser() {
  const admin = await requireAdmin();
  return <UserMenu email={admin.email} />;
}

/** Nada del contenido se renderiza hasta confirmar la sesión. */
async function AuthGate({ children }: { children: ReactNode }) {
  await requireAdmin();
  return <>{children}</>;
}
