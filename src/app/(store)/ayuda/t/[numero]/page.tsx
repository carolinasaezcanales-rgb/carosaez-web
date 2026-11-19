import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Container } from "@/components/ui/container";
import { PageHeader } from "@/components/ui/page-header";
import { isTicketNumber } from "@/lib/support";
import { markRead } from "@/server/support/repo";
import { openThreadWithToken, ServiceError } from "@/server/support/service";
import type { TicketThread } from "@/server/support/types";
import { ResendLinkForm } from "../../resend-link-form";
import { TicketView } from "./ticket-view";

export const metadata: Metadata = { title: "Tu consulta", robots: { index: false, follow: false } };

// Página privada por token (?k=): se renderiza en cada petición, sin prerender (Cache Components).
export const instant = false;

type Props = { params: Promise<{ numero: string }>; searchParams: Promise<{ k?: string; calificar?: string }> };

export default function TicketPage(props: Props) {
  return (
    <Suspense fallback={<TicketSkeleton />}>
      <TicketContent {...props} />
    </Suspense>
  );
}

function TicketSkeleton() {
  return (
    <Container className="py-16 md:py-24">
      <div className="mx-auto w-full max-w-2xl animate-pulse space-y-6">
        <div className="h-32 rounded-[3px] bg-sand" />
        <div className="h-20 w-3/4 rounded-[16px] bg-sand" />
        <div className="ml-auto h-16 w-2/3 rounded-[16px] bg-sand" />
      </div>
    </Container>
  );
}

async function TicketContent({ params, searchParams }: Props) {
  const { numero } = await params;
  const { k, calificar } = await searchParams;
  const number = decodeURIComponent(numero).toUpperCase();
  if (!isTicketNumber(number)) notFound();

  let thread: TicketThread | null = null;
  try {
    thread = await openThreadWithToken(number, k);
  } catch (error) {
    if (!(error instanceof ServiceError)) throw error;
  }

  if (!thread) {
    return (
      <>
        <PageHeader eyebrow="Centro de ayuda" title="Este enlace *no es válido*" description="Puede que esté incompleto o que la consulta no exista. Si la abriste tú, te reenviamos el enlace al correo con el que la creaste." breadcrumbs={[{ label: "Inicio", href: "/" }, { label: "Ayuda", href: "/ayuda" }, { label: number }]} />
        <Container className="pb-24">
          <div className="mx-auto max-w-2xl">
            <ResendLinkForm number={number} />
          </div>
        </Container>
      </>
    );
  }

  // La clienta ya vio las respuestas pendientes (no bloquea la página).
  void markRead(number, "customer").catch(() => {});

  return (
    <Container className="py-10 md:py-16">
      <TicketView thread={thread} token={k ?? ""} initialRating={calificar ? Number(calificar) : undefined} />
    </Container>
  );
}
