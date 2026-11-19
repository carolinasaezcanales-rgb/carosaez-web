import type { Metadata } from "next";
import { Suspense } from "react";
import { PaymentFailedLoader } from "@/components/checkout/payment-failed";

export const metadata: Metadata = {
  title: "Pago no completado",
  description: "No pudimos completar tu pago. Tu bolsa sigue guardada.",
  robots: { index: false, follow: false },
};

export default function PaymentFailedPage({
  searchParams,
}: {
  searchParams: Promise<{ pedido?: string | string[]; motivo?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<div aria-hidden className="flex-1" />}>
      <PaymentFailedLoader searchParams={searchParams} />
    </Suspense>
  );
}
