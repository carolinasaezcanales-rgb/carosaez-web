import type { Metadata } from "next";
import { Suspense } from "react";
import { ConfirmationLoader } from "@/components/checkout/confirmation-loader";

export const metadata: Metadata = {
  title: "Pedido confirmado",
  description: "Gracias por tu compra en Caro Sáez Joyas.",
  robots: { index: false, follow: false },
};

export default function ConfirmationPage({ searchParams }: { searchParams: Promise<{ pedido?: string | string[] }> }) {
  return (
    <Suspense fallback={<div aria-hidden className="flex-1" />}>
      <ConfirmationLoader searchParams={searchParams} />
    </Suspense>
  );
}
