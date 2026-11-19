import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { StarDivider } from "@/components/brand/sparkle";
import { SellerAuthFlow } from "@/components/vendedoras/auth-flow";
import { Card } from "@/components/vendedoras/ui";
import { getCurrentSeller } from "@/server/auth/seller";
import { getProgramSettings, isInviteTokenValid } from "@/server/repos/sellers";

export const metadata: Metadata = {
  title: "Únete como vendedora",
  robots: { index: false, follow: false, nocache: true },
};

/** Valida el enlace privado. Un token inválido (o el programa en pausa) responde 404. */
async function Gate({ params }: { params: Promise<{ token: string }> }) {
  await connection();
  const { token } = await params;
  const [valid, settings] = await Promise.all([isInviteTokenValid(token), getProgramSettings()]);
  if (!valid || !settings.enabled) notFound();
  if (await getCurrentSeller().catch(() => null)) redirect("/vendedoras/panel");
  return <SellerAuthFlow mode={{ kind: "signup", token }} />;
}

export default function JoinPage({ params }: PageProps<"/vendedoras/unete/[token]">) {
  return (
    <div className="container-luxe flex flex-col items-center pt-10 pb-20 text-center md:pt-16">
      <p className="eyebrow text-[0.8125rem] text-bronze">Vendedoras Caro Sáez</p>
      <h1 className="mt-4 font-serif text-[2.25rem] leading-[1.1] text-ink md:text-[3rem]">
        Crea tu <em className="text-bronze">cuenta</em>
      </h1>
      <StarDivider className="mt-6 w-28" />
      <p className="mt-5 max-w-md text-[1.1875rem] leading-relaxed text-ink/85">Son pocos datos. Después te enviamos un código de 4 números a tu correo para entrar.</p>
      <Card className="mt-8 w-full max-w-md px-5 py-7 text-left sm:px-8 sm:py-9">
        <Suspense fallback={<div className="h-72" aria-busy="true" aria-label="Cargando" />}>
          <Gate params={params} />
        </Suspense>
      </Card>
    </div>
  );
}
