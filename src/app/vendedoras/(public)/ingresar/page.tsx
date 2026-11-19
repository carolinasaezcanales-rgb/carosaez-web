import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { StarDivider } from "@/components/brand/sparkle";
import { SellerAuthFlow } from "@/components/vendedoras/auth-flow";
import { Card } from "@/components/vendedoras/ui";
import { getCurrentSeller } from "@/server/auth/seller";

export const metadata: Metadata = {
  title: "Ingresar",
  robots: { index: false, follow: false },
};

async function Gate() {
  if (await getCurrentSeller().catch(() => null)) redirect("/vendedoras/panel");
  return <SellerAuthFlow mode={{ kind: "login" }} />;
}

export default function SellerLoginPage() {
  return (
    <div className="container-luxe flex flex-col items-center pt-10 pb-20 text-center md:pt-16">
      <p className="eyebrow text-[0.8125rem] text-bronze">Vendedoras Caro Sáez</p>
      <h1 className="mt-4 font-serif text-[2.25rem] leading-[1.1] text-ink md:text-[3rem]">
        Ingresa a tu <em className="text-bronze">cuenta</em>
      </h1>
      <StarDivider className="mt-6 w-28" />
      <p className="mt-5 max-w-md text-[1.1875rem] leading-relaxed text-ink/85">Escribe tu correo y te enviamos un código de 4 números. Sin contraseñas.</p>
      <Card className="mt-8 w-full max-w-md px-5 py-7 text-left sm:px-8 sm:py-9">
        <Suspense fallback={<div className="h-56" aria-busy="true" aria-label="Cargando" />}>
          <Gate />
        </Suspense>
      </Card>
    </div>
  );
}
