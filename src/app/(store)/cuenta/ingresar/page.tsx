import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginPanel } from "@/components/account/login-panel";
import { Sparkle, StarDivider } from "@/components/brand/sparkle";
import { Reveal } from "@/components/motion/reveal";
import { Container } from "@/components/ui/container";
import { getCustomerSession } from "@/server/auth/customer";

export const metadata: Metadata = {
  title: "Ingresar",
  description: "Ingresa o crea tu cuenta de Caro Sáez Joyas con un código enviado a tu correo. Sin contraseñas.",
  alternates: { canonical: "/cuenta/ingresar" },
  robots: { index: false, follow: false },
};

/** Solo rutas internas: evita redirecciones abiertas (//otro.sitio, https://…). */
function safeNext(value: string | string[] | undefined) {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw && raw.startsWith("/") && !raw.startsWith("//") && !raw.includes("\\") ? raw : "/cuenta";
}

const perks = ["Sigue tus pedidos y su envío", "Guarda tus direcciones y compra más rápido", "Vuelve a comprar tus favoritas en un clic"];

async function Gate({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const next = safeNext((await searchParams).next);
  if (await getCustomerSession()) redirect(next);
  return <LoginPanel next={next} />;
}

export default function SignInPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Container className="flex flex-col items-center pt-12 pb-24 text-center md:pt-20 md:pb-32">
      <Reveal y={12}>
        <p className="eyebrow text-taupe">Tu cuenta</p>
      </Reveal>
      <Reveal y={16} delay={0.08}>
        <h1 className="mt-5 font-serif text-display-md text-ink">
          Ingresa a tu <em className="text-bronze">cuenta</em>
        </h1>
      </Reveal>
      <Reveal y={12} delay={0.2} className="mt-7 flex w-full flex-col items-center">
        <StarDivider className="w-28" />
        <p className="mt-6 max-w-md text-[0.95rem] leading-relaxed text-taupe">
          Escribe tu correo y te enviamos un código para entrar. Sin contraseñas que recordar.
        </p>
      </Reveal>

      <Reveal y={20} delay={0.3} className="mt-10 w-full max-w-md">
        <div className="rounded-[3px] border border-line bg-ivory/60 px-6 py-8 text-left sm:px-9 sm:py-10">
          <Suspense fallback={<div className="h-48" aria-busy="true" />}>
            <Gate searchParams={searchParams} />
          </Suspense>
        </div>
        <ul className="mt-9 space-y-3 text-left text-[0.8125rem] text-taupe">
          {perks.map((perk) => (
            <li key={perk} className="flex items-center gap-3">
              <Sparkle className="size-2 text-gold" /> {perk}
            </li>
          ))}
        </ul>
      </Reveal>
    </Container>
  );
}
