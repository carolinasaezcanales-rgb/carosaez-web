import Link from "next/link";
import { campaignCopy } from "@/components/campaign/copy";
import { enabledPaymentMethods } from "@/components/checkout/pricing";
import { LegalDocument, type LegalSection } from "@/components/content/legal-document";
import { pageMetadata } from "@/components/content/page-metadata";
import { PageHeader } from "@/components/ui/page-header";
import { campaigns, describeCampaign } from "@/lib/campaign";
import { formatPrice } from "@/lib/format";
import { expressPriceNote, policy } from "@/lib/faq";
import { commerce, site } from "@/lib/site";

/*
 * Términos y condiciones — TEXTO REFERENCIAL Y EDITABLE.
 * Redactado como base para una tienda online en Chile (Ley 19.496). Completa los
 * datos entre [corchetes] y valídalo con asesoría legal antes de publicar.
 */

export const metadata = pageMetadata({
  title: "Términos y condiciones",
  description: `Condiciones de compra en ${site.name}: precios, medios de pago, despachos, cambios, derecho a retracto y garantía legal, conforme a la Ley 19.496.`,
  path: "/terminos",
});

const UPDATED_AT = "8 de noviembre de 2026";

const paymentNames = new Intl.ListFormat("es", { type: "conjunction" }).format(enabledPaymentMethods.map((method) => method.name));

const sections: LegalSection[] = [
  {
    id: "identificacion",
    title: "Quiénes somos",
    content: (
      <>
        <p>
          Este sitio y la tienda online <strong>{site.name}</strong> son operados por Carolina Sáez, persona natural,
          RUT 18.147.047-K, con domicilio en Providencia, {site.location}. Puedes escribirnos a <a href={`mailto:${site.email}`}>{site.email}</a> o al{" "}
          {site.phone}.
        </p>
        <p>
          Al comprar en nuestra tienda aceptas estos términos, que se rigen por la Ley N° 19.496 sobre Protección de
          los Derechos de los Consumidores y la normativa chilena vigente.
        </p>
      </>
    ),
  },
  {
    id: "productos-y-precios",
    title: "Productos, precios y stock",
    content: (
      <>
        <p>
          Todos los precios están expresados en pesos chilenos e incluyen IVA. Los costos de despacho se informan
          antes de pagar. El precio válido es el que aparece al momento de confirmar tu compra.
        </p>
        <ul>
          <li>
            Las fotos de producto son recreaciones generadas con IA a partir de fotos reales de cada pieza; el tono puede
            variar levemente.
          </li>
          <li>La disponibilidad se confirma al aprobarse el pago. Si una joya se agotara, te ofreceremos un cambio o el reembolso total.</li>
          <li>Las promociones indican su vigencia y no son acumulables, salvo que se indique lo contrario.</li>
        </ul>
      </>
    ),
  },
  {
    id: "compra-y-pago",
    title: "Proceso de compra y medios de pago",
    content: (
      <>
        <p>
          Aceptamos únicamente {paymentNames}, con tarjetas de débito y crédito. La compra se perfecciona cuando el pago
          es aprobado y te enviamos el correo de confirmación con el número de tu pedido. No aceptamos transferencias
          ni pagos en efectivo.
        </p>
        <p>
          Los pagos se procesan en plataformas externas y seguras; {site.shortName} no almacena los datos de tus
          tarjetas.
        </p>
      </>
    ),
  },
  {
    id: "despachos",
    title: "Despachos",
    content: (
      <>
        <p>
          Despachamos a todo Chile. Preparamos cada pedido en {policy.preparation}; los plazos de entrega se cuentan
          desde el despacho y son días hábiles.
        </p>
        <ul>
          {commerce.shippingMethods.map((method) => (
            <li key={method.id}>
              <strong>{method.name}:</strong> {method.description}
              {/* El express se cotiza según el destino: sin precio fijo. */}
              {method.id === "express" ? `. ${expressPriceNote}` : method.price > 0 ? `. ${formatPrice(method.price)}` : ""}
              {method.freeEligible ? `, gratis en compras sobre ${formatPrice(commerce.freeShippingThreshold)}.` : "."}
            </li>
          ))}
        </ul>
        <p>
          Es tu responsabilidad ingresar una dirección correcta y completa. Si un pedido es devuelto por datos
          erróneos, el nuevo despacho podría tener costo. Más detalles en{" "}
          <Link href="/envios-y-cambios">envíos y cambios</Link>.
        </p>
      </>
    ),
  },
  {
    id: "cambios",
    title: "Cambios",
    content: (
      <>
        <p>
          Puedes cambiar tu joya dentro de {commerce.returnDays} días corridos desde que la recibes, siempre que esté
          sin uso, en perfecto estado y en su empaque original, presentando tu número de pedido o boleta.
        </p>
        <p>Por razones de higiene, los aros solo se pueden cambiar si presentan defectos de fabricación.</p>
      </>
    ),
  },
  {
    id: "retracto",
    title: "Derecho a retracto y devoluciones",
    content: (
      <>
        <p>
          Conforme al artículo 3 bis de la Ley N° 19.496, puedes retractarte de tu compra dentro de{" "}
          {policy.withdrawalDays} días desde que recibes el producto, devolviéndolo sin uso y en su empaque original.
          Los costos de envío de la devolución son de cargo del cliente, salvo que el producto presente fallas.
        </p>
        <p>
          Aprobada la devolución, reembolsaremos el monto pagado al mismo medio de pago en {policy.refundTime}. Por
          higiene, este derecho no aplica a aros, salvo defectos de fabricación.
        </p>
      </>
    ),
  },
  {
    id: "garantia",
    title: "Garantía legal",
    content: (
      <>
        <p>
          Todas nuestras joyas cuentan con la garantía legal de {policy.warrantyMonths} meses desde su recepción ante
          defectos de fabricación. En ese caso, puedes optar entre la reparación gratuita, el cambio por una pieza
          igual o la devolución del dinero.
        </p>
        <p>
          La garantía no cubre el desgaste natural por uso, golpes, deformaciones, pérdida de piedras por impacto ni
          daños por contacto con químicos, cloro o perfumes. Te recomendamos seguir nuestra{" "}
          <Link href="/cuidados">guía de cuidados</Link>.
        </p>
      </>
    ),
  },
  {
    id: "descuentos",
    title: "Códigos de descuento",
    content: (
      <p>
        Los códigos de descuento son personales, de un solo uso por cliente salvo indicación distinta, no son
        canjeables por dinero ni acumulables con otras promociones, y deben ingresarse antes de pagar.
      </p>
    ),
  },
  {
    id: "promociones",
    title: "Promociones y campañas",
    content: (
      <>
        <p>
          Durante una campaña, el precio rebajado se muestra junto al precio normal y se aplica automáticamente en tu
          bolsa, sin códigos. Las rebajas rigen solo dentro del plazo informado y hasta agotar stock.
        </p>
        <ul>
          {campaigns.map((campaign) => (
            <li key={campaign.id}>
              <strong>{campaign.name}.</strong> {campaignCopy(describeCampaign(campaign)).terms}
            </li>
          ))}
        </ul>
      </>
    ),
  },
  {
    id: "propiedad-intelectual",
    title: "Propiedad intelectual",
    content: (
      <p>
        Las fotografías, textos, logotipos y demás contenidos de este sitio pertenecen a {site.name} o a sus
        respectivos autores, y no pueden reproducirse sin autorización escrita.
      </p>
    ),
  },
  {
    id: "modificaciones",
    title: "Cambios a estos términos",
    content: (
      <p>
        Podemos actualizar estos términos para reflejar cambios en nuestro servicio o en la ley. Las modificaciones
        rigen desde su publicación y no afectan a las compras ya realizadas.
      </p>
    ),
  },
  {
    id: "contacto-y-reclamos",
    title: "Contacto y reclamos",
    content: (
      <p>
        Si tienes una consulta o reclamo, escríbenos a <a href={`mailto:${site.email}`}>{site.email}</a> o a través
        de nuestro <Link href="/contacto">formulario de contacto</Link>. También puedes acudir al Servicio Nacional
        del Consumidor (SERNAC). Estos términos se rigen por las leyes de la República de Chile.
      </p>
    ),
  },
];

const summary = [
  `Precios en pesos chilenos con IVA incluido; envío gratis sobre ${formatPrice(commerce.freeShippingThreshold)}.`,
  `${commerce.returnDays} días para cambios y ${policy.withdrawalDays} días de derecho a retracto. Los aros, por higiene, solo se cambian por fallas.`,
  `${policy.warrantyMonths} meses de garantía legal ante defectos de fabricación.`,
];

export default function TermsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Legal"
        title="Términos y *condiciones*"
        breadcrumbs={[{ label: "Inicio", href: "/" }, { label: "Términos y condiciones" }]}
        description="Lo que necesitas saber antes de comprar: claro, breve y conforme a la ley chilena."
      />
      <LegalDocument sections={sections} summary={summary} updatedAt={UPDATED_AT} />
    </>
  );
}
