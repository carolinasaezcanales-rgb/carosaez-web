import { ArrowLeft, FileText, ImageIcon, MousePointerClick } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { CatalogDownloadButton } from "@/components/vendedoras/catalog-download";
import { ShareWhatsAppButton } from "@/components/vendedoras/share-buttons";
import { Card, PageTitle } from "@/components/vendedoras/ui";
import { PanelPage } from "@/components/vendedoras/panel-shell";
import { requireSeller } from "@/server/auth/seller";
import { sellerLink } from "@/server/repos/sellers";

export const metadata: Metadata = { title: "Mi catálogo PDF" };

async function CatalogPageContent() {
  const seller = await requireSeller();
  const link = sellerLink(seller.slug, "https://carosaez.cl");
  const points = [
    { icon: ImageIcon, text: "Una página completa por joya, con varias fotos, precio, descripción y ficha técnica." },
    { icon: MousePointerClick, text: "Cada página lleva un botón “Ver y comprar” y un código QR que van directo a esa joya, con tu enlace." },
    { icon: FileText, text: "Incluye cómo se envían los pedidos, los envíos a todo Chile y tu enlace personal con tu código QR." },
  ];
  return (
    <div className="space-y-7">
      <Link href="/vendedoras/panel/enlaces" className="inline-flex min-h-12 items-center gap-2 text-[1.0625rem] font-medium text-bronze hover:text-ink">
        <ArrowLeft className="size-5" strokeWidth={1.4} aria-hidden /> Volver a mis enlaces
      </Link>
      <PageTitle eyebrow="Mi catálogo" lead="Descárgalo y mándalo por WhatsApp. Es solo tuyo.">
        Tu catálogo en <em>PDF</em>
      </PageTitle>
      <Card>
        <ul className="space-y-4">
          {points.map((p) => (
            <li key={p.text} className="flex items-start gap-3.5 text-[1.0625rem] leading-relaxed text-ink">
              <p.icon className="mt-0.5 size-6 shrink-0 text-gold-deep" strokeWidth={1.3} aria-hidden />
              {p.text}
            </li>
          ))}
        </ul>
      </Card>
      <CatalogDownloadButton slug={seller.slug} variant="primary" label="Descargar mi catálogo" className="min-h-[4.25rem] text-[1.1875rem]" />
      <div className="border-t border-line pt-6">
        <p className="mb-3 text-[1.0625rem] text-ink/85">¿Prefieres mandar solo tu enlace?</p>
        <ShareWhatsAppButton link={link} />
      </div>
    </div>
  );
}

export default function CatalogPage() {
  return (
    <PanelPage>
      <CatalogPageContent  />
    </PanelPage>
  );
}
