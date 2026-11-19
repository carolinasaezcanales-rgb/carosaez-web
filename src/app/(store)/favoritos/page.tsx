import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { WishlistView } from "@/components/wishlist/wishlist-view";

export const metadata: Metadata = {
  title: "Favoritos",
  description:
    "Las joyas que guardaste en Caro Sáez, reunidas en un solo lugar: compáralas con calma, compártelas por WhatsApp o agrégalas a tu bolsa.",
  alternates: { canonical: "/favoritos" },
  robots: { index: false, follow: true },
};

export default function FavoritesPage() {
  return (
    <>
      <PageHeader
        eyebrow="Tu selección"
        title="Tus *favoritos*"
        description="Las joyas que te hicieron suspirar, guardadas para que vuelvas a ellas cuando quieras."
        breadcrumbs={[{ label: "Inicio", href: "/" }, { label: "Favoritos" }]}
      />
      <WishlistView />
    </>
  );
}
