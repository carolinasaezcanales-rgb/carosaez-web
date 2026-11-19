import type { Metadata } from "next";
import { CatalogDownloadButton } from "@/components/vendedoras/catalog-download";
import { ProductLinks } from "@/components/vendedoras/product-links";
import { CopyLinkButton, ShareWhatsAppButton } from "@/components/vendedoras/share-buttons";
import { Card, Notice, PageTitle, SectionTitle } from "@/components/vendedoras/ui";
import { PanelPage } from "@/components/vendedoras/panel-shell";
import { requireSeller } from "@/server/auth/seller";
import { getProgramSettings, sellerLink } from "@/server/repos/sellers";

export const metadata: Metadata = { title: "Mis enlaces" };

async function LinksPageContent() {
  const seller = await requireSeller();
  const settings = await getProgramSettings();
  const link = sellerLink(seller.slug, "https://carosaez.cl");

  return (
    <div className="space-y-8">
      <PageTitle eyebrow="Mis enlaces" lead="Cada vez que alguien compra después de entrar con tu enlace, la venta queda a tu nombre.">
        Tu enlace <em>personal</em>
      </PageTitle>

      <Card>
        <p className="text-[1.0625rem] text-ink/80">Este es tu enlace. Es solo tuyo:</p>
        <p className="mt-2 rounded-[2px] border border-line bg-cream px-4 py-3.5 text-[1.125rem] font-semibold break-all text-ink select-all" data-testid="seller-link">
          {link}
        </p>
        <div className="mt-4 space-y-3">
          <ShareWhatsAppButton link={link} huge label="Enviar por WhatsApp" />
          <CopyLinkButton link={link} />
        </div>
      </Card>

      <Notice tone="info">
        <p className="font-semibold">Tu enlace recuerda a tu clienta por {settings.cookieDays} días</p>
        <p className="mt-1">Si ella entra hoy y compra la próxima semana, la venta igual es tuya. Si entra por el enlace de otra vendedora después, gana la última.</p>
      </Notice>

      <section aria-labelledby="catalogo" className="space-y-4">
        <SectionTitle>
          <span id="catalogo">
            Tu catálogo en <em>PDF</em>
          </span>
        </SectionTitle>
        <p className="text-[1.0625rem] leading-relaxed text-ink/85">Un catálogo con las joyas disponibles, con tu nombre y tu enlace. Cada joya lleva un botón que lleva directo a comprarla. Mándalo por WhatsApp.</p>
        <CatalogDownloadButton slug={seller.slug} variant="gold" />
      </section>

      <section aria-labelledby="por-joya" className="space-y-2">
        <SectionTitle>
          <span id="por-joya">
            Un enlace para cada <em>joya</em>
          </span>
        </SectionTitle>
        <p className="pb-3 text-[1.0625rem] leading-relaxed text-ink/85">¿Tu clienta quiere ver una joya en particular? Mándale el enlace de esa joya: igual queda a tu nombre.</p>
        <ProductLinks link={link} />
      </section>
    </div>
  );
}

export default function LinksPage() {
  return (
    <PanelPage>
      <LinksPageContent  />
    </PanelPage>
  );
}
