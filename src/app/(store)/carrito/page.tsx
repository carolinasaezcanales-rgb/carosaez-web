import type { Metadata } from "next";
import { CartPageView } from "@/components/cart/cart-page";
import { TextReveal } from "@/components/motion/text-reveal";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Container } from "@/components/ui/container";

export const metadata: Metadata = {
  title: "Tu bolsa",
  description:
    "Revisa las joyas de tu bolsa, agrega una tarjeta de regalo escrita a mano y finaliza tu compra de forma segura.",
  alternates: { canonical: "/carrito" },
  robots: { index: false, follow: true },
};

export default function CarritoPage() {
  return (
    <Container className="pt-8 pb-24 md:pt-12 md:pb-32">
      <Breadcrumbs items={[{ label: "Inicio", href: "/" }, { label: "Tu bolsa" }]} />
      <TextReveal
        as="h1"
        trigger="mount"
        text="Tu *bolsa*"
        className="mt-10 font-serif text-display-lg text-ink md:mt-14"
      />
      <CartPageView />
    </Container>
  );
}
