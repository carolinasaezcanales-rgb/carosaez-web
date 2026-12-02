import Link from "next/link";
import { LegalDocument, type LegalSection } from "@/components/content/legal-document";
import { pageMetadata } from "@/components/content/page-metadata";
import { PageHeader } from "@/components/ui/page-header";
import { site } from "@/lib/site";

/*
 * Presentación de la integración con Mercado Libre (para el equipo de Open Platform de Mercado Libre, que la pide al
 * revisar la aplicación). No está en el menú ni en el sitemap y no se indexa: solo la ve quien tenga el enlace.
 */

export const metadata = pageMetadata({
  title: "Integración con Mercado Libre",
  description: `Cómo ${site.name} conecta su tienda online con su propia cuenta de vendedor en Mercado Libre Chile.`,
  path: "/integraciones/mercado-libre",
  noindex: true,
});

const UPDATED_AT = "2 de diciembre de 2026";
const SITE = "https://carosaez.cl";

const sections: LegalSection[] = [
  {
    id: "quienes-somos",
    title: "Quiénes somos",
    content: (
      <>
        <p>
          {site.name} es una joyería chilena de piezas en plata 925, baño de oro 18k y acero quirúrgico, con tienda
          online propia en <a href={SITE}>carosaez.cl</a>. La responsable es Carolina Sáez y el contacto es{" "}
          <a href={`mailto:${site.email}`}>{site.email}</a>.
        </p>
        <p>
          Queremos vender también en Mercado Libre Chile con nuestra propia cuenta de vendedor, sin duplicar el trabajo
          de mantener el catálogo y sin vender dos veces la misma joya: muchas piezas tienen una o dos unidades.
        </p>
      </>
    ),
  },
  {
    id: "que-hace",
    title: "Qué hace la aplicación",
    content: (
      <>
        <p>Es un desarrollo propio (in-house), integrado al panel de administración de nuestra tienda. Permite:</p>
        <ul>
          <li>
            <strong>Publicar nuestro catálogo</strong> en nuestra cuenta: título, fotos propias de cada joya, atributos de
            la categoría (marca, modelo, material, color), descripción, precio y cantidad.
          </li>
          <li>
            <strong>Vincular publicaciones que ya existen</strong> en la cuenta por su SKU, para no duplicarlas.
          </li>
          <li>
            <strong>Mantener stock y precio sincronizados</strong> con la tienda, que es la fuente de verdad: si una joya
            se vende en carosaez.cl o se agota, la publicación se actualiza o se pausa.
          </li>
          <li>
            <strong>Registrar las ventas de Mercado Libre</strong> (notificaciones de pedidos) para descontar esa unidad
            en la tienda y avisar a nuestro equipo; si la venta se cancela, el stock se repone.
          </li>
        </ul>
        <p>
          No responde preguntas ni gestiona envíos de forma automática: eso lo hacemos desde Mercado Libre. La aplicación no
          se ofrece a otros vendedores ni accede a cuentas de terceros: solo acepta conectar nuestra cuenta de vendedor.
        </p>
      </>
    ),
  },
  {
    id: "como-funciona",
    title: "Cómo funciona",
    content: (
      <ul>
        <li>
          Una administradora de la tienda, con sesión iniciada por código de verificación, pulsa «Conectar» en el panel.
        </li>
        <li>
          Mercado Libre muestra su pantalla de autorización (OAuth 2.0). Al aceptar, vuelve a la tienda con un código que se
          canjea en el servidor.
        </li>
        <li>Desde el panel se publican los productos o se vinculan las publicaciones existentes.</li>
        <li>
          Cada cambio de stock o precio en la tienda se envía a la publicación correspondiente; las notificaciones de
          Mercado Libre y una revisión cada pocos minutos mantienen ambos lados iguales.
        </li>
      </ul>
    ),
  },
  {
    id: "permisos",
    title: "Permisos que solicitamos",
    content: (
      <>
        <ul>
          <li>
            <strong>Lectura (read):</strong> leer nuestras publicaciones, pedidos y los atributos de cada categoría.
          </li>
          <li>
            <strong>Escritura (write):</strong> crear y actualizar nuestras publicaciones (precio, cantidad, estado, fotos
            y descripción).
          </li>
          <li>
            <strong>Acceso sin conexión (offline_access):</strong> actualizar el stock cuando no hay nadie conectado, por
            ejemplo cuando una joya se vende en la tienda de noche.
          </li>
        </ul>
        <p>
          Notificaciones: <strong>orders_v2</strong> (ventas) e <strong>items</strong> (cambios en nuestras
          publicaciones).
        </p>
      </>
    ),
  },
  {
    id: "seguridad",
    title: "Seguridad y datos",
    content: (
      <>
        <ul>
          <li>Autorización OAuth 2.0 con parámetro state y PKCE; el código se canjea solo en el servidor.</li>
          <li>
            Los tokens se guardan cifrados (AES-256-GCM) en nuestra base de datos; nunca llegan al navegador ni a los
            registros.
          </li>
          <li>Solo las administradoras de la tienda pueden conectar, publicar o desconectar.</li>
          <li>
            De cada venta usamos solo lo necesario para descontar el stock y preparar el pedido. No usamos esos datos para
            publicidad ni los compartimos.
          </li>
          <li>Todo el tráfico va cifrado (HTTPS) y la tienda corre en servidores en la nube (AWS).</li>
        </ul>
        <p>
          Los datos personales se tratan según nuestra <Link href="/privacidad">política de privacidad</Link> y las
          políticas de Mercado Libre.
        </p>
      </>
    ),
  },
  {
    id: "datos-tecnicos",
    title: "Datos técnicos",
    content: (
      <ul>
        <li>Sitio: <a href={SITE}>{SITE}</a> · Mercado Libre Chile (MLC)</li>
        <li>URL de redirección: {SITE}/api/mercadolibre/callback</li>
        <li>URL de notificaciones: {SITE}/api/mercadolibre/notificaciones</li>
        <li>Tipo: desarrollo propio, para una sola cuenta de vendedor (la nuestra)</li>
        <li>
          Contacto: <a href={`mailto:${site.email}`}>{site.email}</a>
        </li>
      </ul>
    ),
  },
];

const summary = [
  `Aplicación propia de ${site.name}, usada solo con nuestra cuenta de vendedor en Mercado Libre Chile.`,
  "Publica nuestro catálogo y mantiene el stock y los precios iguales a los de carosaez.cl.",
  "No se ofrece a otros vendedores ni accede a cuentas de terceros.",
];

export default function MercadoLibreIntegrationPage() {
  return (
    <>
      <PageHeader
        eyebrow="Integraciones"
        title="Integración con *Mercado Libre*"
        breadcrumbs={[{ label: "Inicio", href: "/" }, { label: "Integración con Mercado Libre" }]}
        description="Cómo conectamos nuestra tienda online con nuestra propia cuenta de vendedor, para vender en ambos lados sin vender dos veces la misma joya."
      />
      <LegalDocument sections={sections} summary={summary} updatedAt={UPDATED_AT} />
    </>
  );
}
