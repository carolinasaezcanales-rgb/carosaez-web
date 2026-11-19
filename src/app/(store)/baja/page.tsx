import type { Metadata } from "next";
import { Suspense } from "react";
import { StarDivider } from "@/components/brand/sparkle";
import { Container } from "@/components/ui/container";
import { site } from "@/lib/site";
import { verifyUnsubscribeToken } from "@/server/mail/tokens";
import { BajaForm } from "./baja-form";

export const metadata: Metadata = {
  title: "Darme de baja",
  description: "Deja de recibir el newsletter de Caro Sáez Joyas.",
  robots: { index: false, follow: false },
};

const mask = (email: string) => {
  const [user = "", domain = ""] = email.split("@");
  return `${user.slice(0, 2)}${"•".repeat(Math.max(user.length - 2, 2))}@${domain}`;
};

export default function BajaPage({ searchParams }: PageProps<"/baja">) {
  return (
    <main className="py-16 md:py-24">
      <Container className="flex flex-col items-center text-center">
        <p className="eyebrow text-taupe">Newsletter</p>
        <h1 className="mt-5 max-w-2xl font-serif text-display-md text-ink">
          ¿Te damos de <em className="text-bronze">baja</em>?
        </h1>
        <StarDivider className="my-9 w-32" />
        <Suspense fallback={<p className="text-sm text-taupe">Cargando…</p>}>
          <BajaContent searchParams={searchParams} />
        </Suspense>
      </Container>
    </main>
  );
}

async function BajaContent({ searchParams }: { searchParams: PageProps<"/baja">["searchParams"] }) {
  const params = await searchParams;
  const raw = params.token;
  const token = Array.isArray(raw) ? raw[0] : raw;
  const email = verifyUnsubscribeToken(token);
  // Los tokens antiguos del repositorio (sin firma) también se aceptan; el correo se infiere del token.
  const legacy = !email && token ? decodeLegacy(token) : null;
  const shown = email ?? legacy;
  if (!token || !shown) {
    return (
      <p className="max-w-md text-[0.95rem] leading-relaxed text-taupe">
        Este enlace no es válido o está incompleto. Escríbenos a{" "}
        <a className="link-underline text-ink" href={`mailto:${site.email}`}>{site.email}</a> y te damos de baja a mano.
      </p>
    );
  }
  return <BajaForm token={token} maskedEmail={mask(shown)} />;
}

function decodeLegacy(token: string): string | null {
  try {
    const email = Buffer.from(token.split(".")[0] ?? "", "base64url").toString("utf8");
    return /^[^\s@]+@[^\s@]+$/.test(email) ? email : null;
  } catch {
    return null;
  }
}
