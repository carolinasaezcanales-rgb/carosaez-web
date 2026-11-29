import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginFlow } from "@/components/admin/auth/login-flow";
import { OtpLogin } from "@/components/admin/auth/otp-login";
import { Skeleton } from "@/components/admin/ui/skeleton";
import { Wordmark } from "@/components/brand/logo";
import { StarDivider } from "@/components/brand/sparkle";
import { getAdminSession, isAdminAuthConfigured, isAdminOtpMode } from "@/server/auth/admin";

export const metadata: Metadata = { title: "Ingresar" };

export default function LoginPage({ searchParams }: PageProps<"/admin/login">) {
  return (
    <main className="relative flex min-h-dvh items-center justify-center px-5 py-12">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(60rem_40rem_at_50%_-10%,color-mix(in_oklab,var(--color-gold)_16%,transparent),transparent)]" />
      <div className="relative w-full max-w-[26rem]">
        <div className="mb-8 flex flex-col items-center">
          <Wordmark className="text-[2.4rem]" />
          <StarDivider className="mt-7 w-32" />
          <p className="eyebrow mt-5 text-[0.625rem] text-taupe">Administración</p>
        </div>
        <div className="rounded-[3px] border border-line bg-ivory p-7 shadow-[0_30px_80px_-40px_rgba(59,50,42,0.35)] sm:p-9">
          <Suspense fallback={<LoginSkeleton />}>
            <LoginGate searchParams={searchParams} />
          </Suspense>
        </div>
        <p className="mt-6 text-center text-[0.6875rem] text-taupe">Acceso restringido al equipo de Caro Sáez Joyas.</p>
      </div>
    </main>
  );
}

function LoginSkeleton() {
  return (
    <div className="space-y-5" aria-hidden>
      <Skeleton className="h-12" />
      <Skeleton className="h-12" />
      <Skeleton className="h-12" />
    </div>
  );
}

async function LoginGate({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [session, sp] = await Promise.all([getAdminSession(), searchParams]);
  const raw = typeof sp.next === "string" ? sp.next : "";
  const next = raw.startsWith("/admin") && !raw.startsWith("//") && !raw.startsWith("/admin/login") ? raw : "/admin";
  if (session) redirect(next);
  if (!isAdminAuthConfigured()) {
    return (
      <p role="alert" className="text-[0.8125rem] text-taupe">
        El acceso de administración aún no está configurado en este entorno.
      </p>
    );
  }
  return isAdminOtpMode() ? <OtpLogin next={next} /> : <LoginFlow next={next} />;
}
