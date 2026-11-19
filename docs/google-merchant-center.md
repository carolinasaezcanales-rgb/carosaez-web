# Google Merchant Center para Caro Sáez Joyas

Guía paso a paso para publicar las joyas en Google (pestaña Shopping, resultados de búsqueda y Google Imágenes).
Última revisión de políticas: **1 de noviembre de 2026**.

## Qué ya está listo en el sitio

| Pieza | Dónde |
|---|---|
| Feed de productos (RSS 2.0 con `g:`) | `https://carosaez.cl/feeds/google-merchant.xml` |
| Imágenes del feed en JPEG con etiqueta de IA | `https://carosaez.cl/feeds/imagen/<producto>/<n>.jpg` |
| Datos estructurados de producto (precio, stock, envío y devoluciones) | cada ficha `/joyas/<producto>` |
| Mapa del sitio con imágenes | `https://carosaez.cl/sitemap.xml` |
| `robots.txt` que permite el feed y las imágenes | `https://carosaez.cl/robots.txt` |

El feed incluye todos los productos **activos y con stock** (si una talla se agota, esa variante sale del feed). Se actualiza solo: Google lo lee de la URL, no hay que subir archivos. La respuesta se guarda 1 hora en caché.

## Paso a paso

1. **Crear la cuenta.** Entra a <https://merchants.google.com> con `hola@carosaez.cl` (cuenta Google de la tienda; si el correo no es de Google, crea una cuenta Google con ese correo). País de la tienda: **Chile**. Idioma: español. Moneda: CLP.
2. **Datos de la empresa.** En *Ajustes > Información de la empresa* agrega nombre comercial (Caro Sáez), **dirección real** y **teléfono de contacto**. Google puede verificar el teléfono con un código por SMS o llamada. (Ver "Datos que faltan".)
3. **Verificar y reclamar el sitio web.** En *Ajustes > Información de la empresa > Sitio web* escribe `https://carosaez.cl` y elige el método **Registro TXT de DNS**. Google entrega un texto del tipo `google-site-verification=XXXX`. Se agrega como registro **TXT** en la raíz (`@`) de la zona DNS de `carosaez.cl` (Route 53, cuenta AWS `neuramorphic`). Después se vuelve a Merchant Center y se pulsa *Verificar*. Luego pulsa *Reclamar*. Quien tenga acceso a Route 53 puede hacerlo; pide el texto y él/ella lo agrega.
4. **Configurar envíos.** *Herramientas > Envíos y devoluciones > Envíos*. Crea un servicio para Chile:
   - Envío estándar: **$3.990 CLP**, gratis sobre **$40.000 CLP**; preparación 1 a 2 días hábiles; tránsito 3 a 5 días hábiles.
   - (Opcional) Express Región Metropolitana: $5.990 CLP, 24 a 48 horas.
   El feed ya trae estos valores por producto en `g:shipping`, pero conviene configurarlos también en la cuenta.
5. **Configurar devoluciones.** En la misma sección *Devoluciones*: ventana de **30 días**, devolución **por correo**, política en `https://carosaez.cl/envios-y-cambios`. Indica quién paga el despacho de la devolución (el sitio todavía no lo dice; ver "Datos que faltan"). Los aros solo se aceptan con defecto de fabricación por higiene: debe quedar escrito en la política (ya está en `/envios-y-cambios`).
6. **Cargar el feed.** *Productos > Fuentes de datos > Agregar fuente > Entrada de feed*. Elige país Chile, idioma español, nombre "Sitio carosaez.cl", método **Recuperación programada** (*Scheduled fetch*), URL `https://carosaez.cl/feeds/google-merchant.xml`, frecuencia **diaria** (por ejemplo a las 06:00, zona horaria de Chile). Pulsa *Recuperar ahora* para la primera carga.
7. **Revisar diagnósticos.** En *Productos > Diagnóstico* corrige lo que Google marque. Lo habitual en la primera carga: avisos por "sin GTIN" (esperado, ver abajo) y por cuenta sin dirección/teléfono verificados.
8. **Activar las fichas gratuitas.** En *Crecimiento > Administrar programas* activa *Fichas gratuitas de productos* (y, si más adelante quieres anuncios, *Anuncios de Shopping* desde Google Ads).
9. **Search Console.** Opcional pero recomendado: verifica `carosaez.cl` en <https://search.google.com/search-console> (también con TXT en DNS), envía `https://carosaez.cl/sitemap.xml` y revisa *Mejoras > Fichas de comerciante* y *Fragmentos de productos*.

## Identificadores (GTIN)

Los códigos EAN que genera la tienda empiezan por `2` (rango interno de GS1 para uso privado): **no son válidos para Google** y por eso el feed y la ficha **no los publican**. El feed marca `g:identifier_exists = no` y usa el SKU (`CS-ARO-0002`…) como `g:mpn`.
Si algún día la tienda obtiene un prefijo GS1 Chile (780…) y lo guarda en Ajustes (`gs1Prefix`) con EAN que **no** empiecen por 2, el feed emitirá `g:gtin` y la ficha `gtin13` automáticamente.

## Imágenes generadas con IA (política de Google)

Verificado el 1 de noviembre de 2026 en la ayuda oficial de Merchant Center ("Image link [image_link]", <https://support.google.com/merchants/answer/6324350>):

- "All images created using generative AI must contain meta data indicating that the image was AI-generated." Google pide **no eliminar** las etiquetas incrustadas, por ejemplo la propiedad IPTC `DigitalSourceType` (valores admitidos: `TrainedAlgorithmicMedia`, `CompositeSynthetic`, `AlgorithmicMedia`). La política habla de **metadatos incrustados**, no de una marca visible en la imagen.
- Formatos aceptados: JPEG, WebP, PNG, GIF, BMP y TIFF. **AVIF no está soportado**.
- Tamaño mínimo: 500 x 500 px (obligatorio para todos los productos desde el 31 de enero de 2027); recomendado 1500 x 1500 px o más.

Cómo lo resuelve el sitio:

- Las fotos de la galería se guardan en AVIF y **sin metadatos** (el proceso de optimización los elimina). Por eso el feed no apunta a esos archivos: apunta a `/feeds/imagen/<producto>/<n>.jpg`, una ruta que convierte la foto a **JPEG de hasta 1600 px** y le **incrusta `Iptc4xmpExt:DigitalSourceType = trainedAlgorithmicMedia`** (XMP).
- Todas las fotos que viven en el bucket de medios (`/media/...`) se etiquetan como generadas con IA, porque así se producen hoy (Gemini). **Si se suben fotografías reales de las joyas, hay que excluirlas de esa etiqueta** (ver `isMedia` en `src/app/feeds/imagen/[slug]/[file]/route.ts`) para no declarar IA en una foto real.
- Recomendación adicional: conservar también el archivo original generado con su etiqueta C2PA/IPTC si Gemini la entrega, y no reeditar las imágenes con herramientas que borren metadatos.
- Las fotos de IA no deben mostrar un producto distinto del que se vende (misma joya, mismos materiales y colores). Google puede rechazar imágenes engañosas.

## Datos que faltan (BLOQUEANTES: no inventar)

Hasta que la dueña entregue estos datos, **no conviene enviar la cuenta a revisión** (Google puede suspenderla por información falsa o inconsistente):

1. **Razón social y RUT.** `/terminos` y `/privacidad` aún muestran `[razón social]`, `RUT [00.000.000-0]` y `[dirección]`.
2. **Dirección comercial real.** Merchant Center la exige en la información de la empresa y debe coincidir con la del sitio. Hoy solo hay "Providencia, Santiago" como zona de retiro.
3. **Teléfono real.** `src/lib/site.ts` tiene `+56 9 1234 5678` y WhatsApp `56912345678` (de ejemplo). Mientras no se confirme, el sitio **no** publica el teléfono en los datos estructurados (`CONTACT_PHONE_CONFIRMED = false` en `src/lib/seo.ts`; poner `true` al confirmarlo).
4. **Quién paga el envío de las devoluciones** (cliente o tienda) para completar la política en Merchant Center y en `/envios-y-cambios`.
5. **Reseñas reales.** Las valoraciones del catálogo son de ejemplo, por lo que el sitio **no** emite `aggregateRating`. Cuando existan reseñas de compradores reales, activar `STRUCTURED_REVIEWS_ARE_REAL = true` en `src/lib/seo.ts`.
6. **Texto de verificación DNS** (`google-site-verification=…`) que entrega Merchant Center en el paso 3.
7. **Prefijo GS1 Chile** (opcional, solo si se quieren GTIN reales).
8. **Instagram y TikTok.** Los enlaces de `site.ts` (`@carosaez.joyas`) deben ser las cuentas reales; se publican como `sameAs` de la organización.

## Mantenimiento

- Cambiar precios, stock o fotos en el admin actualiza el feed en la siguiente lectura (máximo ~1 hora de caché más la frecuencia programada en Merchant Center).
- Un producto sin stock sale del feed; una talla agotada sale como variante.
- Verificación técnica del sitio: `node scripts/verify-seo.mts http://localhost:3000` (robots, sitemap, metadatos únicos, JSON-LD, favicon y feed).
