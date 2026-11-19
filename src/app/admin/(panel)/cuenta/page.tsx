import type { Metadata } from "next";
import { Suspense } from "react";
import { ChangePasswordForm, TotpPanel } from "@/components/admin/auth/account-forms";
import { PageHeader, Panel } from "@/components/admin/ui/page-header";
import { Skeleton } from "@/components/admin/ui/skeleton";
import { getAdminMfaEnabled, requireAdmin } from "@/server/auth/admin";
import { signOut } from "@/server/auth/admin-actions";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Mi cuenta" };

export default function CuentaPage() {
  return (
    <>
      <PageHeader eyebrow="Seguridad" title="Mi cuenta" description="Tu acceso a la administración: contraseña, verificación en dos pasos y sesión." />
      <Suspense fallback={<Skeleton className="h-80" />}>
        <Account />
      </Suspense>
    </>
  );
}

async function Account() {
  const admin = await requireAdmin();
  const mfa = await getAdminMfaEnabled();
  return (
    <div className="space-y-6">
      <Panel title="Sesión">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[0.9375rem] text-ink">{admin.email}</p>
            <p className="text-[0.75rem] text-taupe">Administradora · la sesión dura hasta 7 días en este dispositivo.</p>
          </div>
          <form action={signOut}>
            <Button type="submit" variant="outline" size="sm">Cerrar sesión</Button>
          </form>
        </div>
      </Panel>
      <Panel title="Cambiar contraseña">
        <ChangePasswordForm />
      </Panel>
      <Panel title="Verificación en dos pasos">
        <TotpPanel enabled={mfa} />
      </Panel>
    </div>
  );
}
