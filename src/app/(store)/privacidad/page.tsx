import Link from "next/link";
import { LegalDocument, type LegalSection } from "@/components/content/legal-document";
import { pageMetadata } from "@/components/content/page-metadata";
import { PageHeader } from "@/components/ui/page-header";
import { paymentGatewayNames } from "@/lib/faq";
import { site } from "@/lib/site";

/*
 * Política de privacidad — TEXTO REFERENCIAL Y EDITABLE.
 * Base conforme a la Ley N° 19.628 sobre Protección de la Vida Privada. Completa
 * los datos entre [corchetes] y valídala con asesoría legal antes de publicar.
 */

export const metadata = pageMetadata({
  title: "Política de privacidad",
  description: `Cómo ${site.name} recopila, usa y protege tus datos personales, y cómo ejercer tus derechos, conforme a la Ley 19.628.`,
  path: "/privacidad",
});

const UPDATED_AT = "29 de noviembre de 2026";

const sections: LegalSection[] = [
  {
    id: "responsable",
    title: "Responsable de tus datos",
    content: (
      <p>
        {site.name}, Carolina Sáez, RUT 18.147.047-K, con domicilio en Providencia, {site.location}, es responsable
        del tratamiento de tus datos personales conforme a la Ley N° 19.628 sobre Protección de la Vida Privada y sus
        modificaciones. Contacto: <a href={`mailto:${site.email}`}>{site.email}</a>.
      </p>
    ),
  },
  {
    id: "datos",
    title: "Qué datos recopilamos",
    content: (
      <>
        <ul>
          <li><strong>Identificación y contacto:</strong> nombre, correo electrónico y teléfono.</li>
          <li><strong>Despacho y facturación:</strong> dirección, comuna, región y RUT si solicitas factura.</li>
          <li><strong>Compras:</strong> productos, montos y estado de tus pedidos.</li>
          <li><strong>Navegación:</strong> datos técnicos básicos, como tipo de dispositivo, ubicación aproximada y páginas visitadas (ver «Medición de visitas»).</li>
        </ul>
        <p>
          No almacenamos los datos de tus tarjetas: los pagos se procesan directamente en la plataforma de pago
          ({paymentGatewayNames}). Para iniciar el pago le enviamos el monto y el número de tu pedido y, si pagas con
          Mercado Pago, también tu correo electrónico.
        </p>
      </>
    ),
  },
  {
    id: "finalidad",
    title: "Para qué los usamos",
    content: (
      <ul>
        <li>Procesar, despachar y hacer seguimiento de tus pedidos.</li>
        <li>Responder tus consultas, cambios, devoluciones y solicitudes de garantía.</li>
        <li>Enviarte novedades y beneficios, solo si te suscribes; puedes darte de baja cuando quieras.</li>
        <li>Mejorar nuestro sitio y cumplir obligaciones legales y tributarias.</li>
      </ul>
    ),
  },
  {
    id: "terceros",
    title: "Con quién los compartimos",
    content: (
      <p>
        Solo con los proveedores necesarios para operar: medios de pago, empresas de despacho, servicios de correo y
        plataformas tecnológicas, que deben resguardar tu información. Nunca vendemos ni arrendamos tus datos.
        También podríamos entregarlos a autoridades cuando la ley lo exija.
      </p>
    ),
  },
  {
    id: "cookies",
    title: "Cookies y almacenamiento local",
    content: (
      <p>
        Usamos el almacenamiento de tu navegador para recordar tu bolsa de compras, tus favoritos y las joyas que
        viste recientemente. Si borras los datos de navegación, esa información se elimina. Medimos las visitas con cookies propias; el detalle está en la sección «Medición de visitas».
      </p>
    ),
  },
  {
    id: "medicion-de-visitas",
    title: "Medición de visitas",
    content: (
      <>
        <p>
          Para saber cuántas personas visitan la tienda y qué joyas les interesan, medimos las visitas con una
          herramienta propia, sin servicios de terceros. Para ello usamos dos cookies nuestras:{" "}
          <strong>cs_vid</strong> (identificador anónimo del navegador, dura 1 año) y <strong>cs_sid</strong> (agrupa
          las páginas de una misma visita y expira a los 30 minutos sin actividad).
        </p>
        <ul>
          <li>
            Registramos la página vista, el sitio desde donde llegaste (por ejemplo Instagram o Google), el tipo de
            dispositivo y navegador, y tu ubicación aproximada (país, región y ciudad).
          </li>
          <li>
            Tu dirección IP no se guarda tal cual: conservamos solo una huella cifrada que cambia cada día y una
            versión parcial (por ejemplo, 190.45.x.x).
          </li>
          <li>No recopilamos nombre, correo ni otros datos que te identifiquen, y no se cruzan con tus compras.</li>
          <li>Estos registros se eliminan automáticamente a los 120 días.</li>
        </ul>
        <p>
          Además usamos Google Analytics para medir qué joyas se ven, se agregan a la bolsa y se compran. Mientras no
          aceptes el aviso de cookies funciona en modo anónimo, sin cookies ni identificadores. Si aceptas, también puede usar
          cookies propias y cargamos el píxel de Meta (Facebook e Instagram) para mostrarte novedades de la tienda en esas
          plataformas. Con «Solo esenciales» sigue el modo anónimo y no se carga el píxel de Meta; con «No rastrear» no se
          carga ninguna. Puedes cambiar tu decisión borrando los datos del sitio en tu navegador.
        </p>
        <p>
          Puedes desactivar la medición activando la opción «No rastrear» (Do Not Track) en tu navegador: en ese caso
          no enviamos ninguna visita. También puedes borrar estas cookies cuando quieras desde la configuración de tu
          navegador.
        </p>
      </>
    ),
  },
  {
    id: "luma-asesora-ia",
    title: "Luma, nuestra asesora con inteligencia artificial",
    content: (
      <>
        <p>
          Si usas <strong>Luma</strong>, nuestra asesora de joyas, puedes escribirle qué buscas y, si quieres,
          subir una foto. Para responderte, el texto y la foto se envían de forma segura a un servicio de
          inteligencia artificial de Google (Gemini), que devuelve las recomendaciones.
        </p>
        <ul>
          <li>La foto es opcional y solo se usa en ese momento; no la guardamos ni la registramos.</li>
          <li>
            Luma usa únicamente señales de estilo visibles (por ejemplo, tu cabello y tu ropa) para sugerirte joyas.
            No infiere edad, etnia, salud ni otros datos sensibles.
          </li>
          <li>Solo conservamos contadores anónimos de uso, sin datos personales.</li>
          <li>Antes de enviar la foto te pedimos tu autorización expresa con una casilla.</li>
        </ul>
      </>
    ),
  },
  {
    id: "derechos",
    title: "Tus derechos",
    content: (
      <>
        <p>
          Puedes solicitar en cualquier momento el acceso, la rectificación, la cancelación o el bloqueo de tus datos,
          y oponerte a recibir comunicaciones comerciales.
        </p>
        <p>
          Escríbenos a <a href={`mailto:${site.email}`}>{site.email}</a> indicando tu nombre y tu solicitud; te
          responderemos dentro de los plazos que establece la ley.
        </p>
      </>
    ),
  },
  {
    id: "seguridad",
    title: "Seguridad y conservación",
    content: (
      <p>
        Protegemos tu información con conexión cifrada y accesos restringidos. Conservamos tus datos mientras sean
        necesarios para las finalidades descritas o para cumplir obligaciones legales, y luego los eliminamos o
        anonimizamos.
      </p>
    ),
  },
  {
    id: "menores",
    title: "Menores de edad",
    content: (
      <p>
        Nuestra tienda está dirigida a personas mayores de 18 años. Si eres menor de edad, te pedimos comprar con la
        ayuda de un adulto responsable.
      </p>
    ),
  },
  {
    id: "cambios-a-la-politica",
    title: "Cambios a esta política",
    content: (
      <p>
        Podemos actualizar esta política para reflejar cambios en nuestro servicio o en la normativa. Publicaremos
        siempre la versión vigente en esta página, junto a su fecha de actualización. Si tienes dudas, visita nuestra
        página de <Link href="/contacto">contacto</Link>.
      </p>
    ),
  },
];

const summary = [
  "Usamos tus datos solo para gestionar tus compras, responderte y, si lo autorizas, enviarte novedades.",
  "No guardamos los datos de tu tarjeta y nunca vendemos tu información.",
  `Puedes acceder, corregir o eliminar tus datos escribiendo a ${site.email}.`,
];

export default function PrivacyPage() {
  return (
    <>
      <PageHeader
        eyebrow="Legal"
        title="Política de *privacidad*"
        breadcrumbs={[{ label: "Inicio", href: "/" }, { label: "Privacidad" }]}
        description="Cuidamos tu información con el mismo cariño con el que cuidamos cada joya."
      />
      <LegalDocument sections={sections} summary={summary} updatedAt={UPDATED_AT} />
    </>
  );
}
