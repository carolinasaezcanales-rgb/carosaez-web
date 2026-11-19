import type { Metadata } from "next";
import { CheckoutView } from "@/components/checkout/checkout-view";

export const metadata: Metadata = {
  title: "Finalizar compra",
  description: "Completa tus datos de contacto, entrega y pago para recibir tus joyas Caro Sáez.",
  robots: { index: false, follow: false },
};

export default function CheckoutPage() {
  return <CheckoutView />;
}
