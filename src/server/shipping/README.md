# Envíos — Chilexpress, Blue Express y retiro

Módulo servidor: `quoteShipping`, `verifyRate`, `createShipment`, `trackShipment` (+ `quoteShippingDetailed`, `getShippingStatus`, `pingCarriers`) en `index.ts`.
Investigado el 31-oct y verificado el 1-nov-2026. **Lo marcado "no verificado" no se pudo probar** (ver tabla).

## Qué es real y qué es respaldo hoy
| Pieza | Estado |
|---|---|
| Cobertura Chilexpress (regiones y comunas con código) | **Verificada en vivo**: responde sin clave. Copia local `data/chilexpress-coverage.json` (344 comunas) como respaldo |
| Envíos Chilexpress: generar OT + etiqueta PDF | **Verificado en PRUEBA el 1-nov-2026** con la clave de Envíos de la dueña y la TCC pública de prueba `18578680` (`scripts/verify-chilexpress.mts`, 36/36) |
| Seguimiento Chilexpress | **Verificado en PRUEBA** (estado «EN PRE-RECEPCION» de una OT recién creada). Entregado / incidencias: clasificación por palabras clave, sin OT real que lo confirme |
| Certificado de retiro (cierre y consulta) | **Verificado en PRUEBA** (cerrar, volver a cerrar, consultar, PDF) |
| Generación explícita de certificado, Reimpresión de etiquetas, Consulta individual/múltiple, Tracking multibulto | **No se pudo descubrir su ruta** (ver «Operaciones no verificadas») |
| Cotizador Chilexpress | Responde **401 con la clave de Envíos**: falta suscribirse al producto «Cotizador». Contrato **no verificado** |
| Cotizador Blue Express | Contrato tomado del código fuente del plugin oficial `bluex-for-woocommerce`. **No verificado** con credenciales reales |
| Etiqueta y seguimiento Blue Express | **Sin API pública** (manual de integración privado). `createShipment` devuelve `reference: "MANUAL"` (se genera en app.bluex.cl) |
| Tarifas de respaldo por zona | Funcionan hoy (modo `fallback`) |
| **Producción** | **Sigue simulada** (OT `SIM-…`) hasta que existan una TCC real y credenciales productivas (ver «Pasar a producción») |

## Chilexpress (portal developers.wschilexpress.com, Azure API Management)
- Bases: prueba `https://testservices.wschilexpress.com`, producción `https://services.wschilexpress.com` (`CHILEXPRESS_ENV`; por defecto sigue a `APP_ENV`).
- Cabecera: `Ocp-Apim-Subscription-Key: <clave del producto>` (una clave por API/producto).
- Cobertura: `GET /georeference/api/v1.0/regions` → `{regions:[{regionId:"R1".."R16"|"RM", ineRegionCode}]}`; `GET /georeference/api/v1.0/coverage-areas?RegionCode=RM&type=1` → `{coverageAreas:[{countyCode:"PROV", countyName:"PROVIDENCIA", ...}]}` (`type=1` = solo comunas). Código de comuna = 4 letras (PROV, STGO). Nombres en mayúsculas sin tildes; difieren: Santiago→"Santiago Centro", Llaillay→"Llay-Llay", Calera→"La Calera", Marchigüe→"Marchihue", Aysén→"Aisen". Sin cobertura hoy: O'Higgins (Aysén) y San Fabián (Ñuble).
- Cotizador: `POST /rating/api/v1.0/rates/courier` `{originCountyCode, destinationCountyCode, package:{weight,height,width,length}, productType:3, contentType:1, declaredWorth, deliveryTime:0}` → `{statusCode:0, data:{courierServiceOptions:[{serviceTypeCode, serviceDescription, serviceValue}]}}`. Servicios: 2 Prioritario, 3 Express, 4 Extendido, 5 Extremos (el resto son devoluciones). Pesos y medidas con hasta 2 decimales (kg, cm). La respuesta no trae plazos documentados: usamos plazos de referencia.
- Envíos (**verificado**): `POST /transport-orders/api/v1.0/transport-orders` `{header:{certificateNumber, customerCardNumber(TCC), countyOfOriginCoverageCode, labelType:4}, details:[{addresses[DEST,DEV], contacts[R,D], packages[...]}]}` → `data.header.certificateNumber`, `data.detail[0].transportOrderNumber` y `label.labelData`. Dirección: máx. 47 caracteres entre calle, número y complemento (`fitAddress`). Teléfono de 9 a 12 dígitos (enviamos 9). Peso con 2 decimales, mayor que 0. `declaredValue` mayor que 0.
- Seguimiento (**verificado**): `POST /transport-orders/api/v1.0/tracking` `{reference, transportOrderNumber, rut, showTrackingEvents:1}`. `rut` = RUT del **titular de la TCC** (sin puntos ni DV; en PRUEBA la TCC pública pertenece a CHILEXPRESS SA y es `96756430`; con otro RUT responde `-40`). La referencia es opcional. Respuesta: `data.transportOrderData.status` («EN PRE-RECEPCION» al crearse), `data.trackingEvents[]`, `data.deliveryData{receptorName, deliveryDateTime}`.

### Formatos de etiqueta (`header.labelType`, verificado en PRUEBA)
| labelType | Qué entrega | Uso |
|---|---|---|
| 0 | sin etiqueta | — |
| 1 | EPL (impresoras térmicas Eltron/Zebra antiguas): texto XML, **no base64**; las instrucciones van en `<LINEA_DEF_n>`/`<LINEA_DAT_n>` escapadas | térmica |
| 2 | JPEG de 500×250 px (baja resolución) | **no usar** (antes lo usábamos y guardábamos un JPEG como `.pdf`) |
| 3 | ZPL (Zebra): texto XML igual que EPL; la etiqueta mide **100×50 mm a 203 dpi** (`^PW799 ^LL0400`) | **mejor para impresora térmica** (concatenar los `LINEA_*` en orden y enviar al puerto RAW) |
| **4** | **PDF A4 de 1 página con la etiqueta (~132×66 mm) arriba a la izquierda**, ~30 KB | **el que usamos** (impresora normal y respaldo) |
| 5, 6 | `-17 El código de tipo de etiqueta [n] no es válido` | — |

Decisión: guardamos siempre el **PDF (labelType 4)** en S3 y, para térmica, `getLabelPdf(pedido, { format: "thermal" })` recorta la hoja a la etiqueta (≈136×70 mm, `GET /api/admin/envios/etiquetas?orders=CS-X&format=thermal`); se configura la impresora térmica en «ajustar a la página». Imprimir en ZPL nativo (labelType 3) requeriría pedir la OT con ese tipo y guardar el texto: no está implementado porque la API no permite reimprimir en otro formato y `labelFormat` en Ajustes admite solo `pdf`. Varias etiquetas en una hoja A4: `layout=sheet` (4 por hoja).

### Errores de negocio de Chilexpress (mapeados a códigos estables en español)
HTTP 400 con `statusCode` en el cuerpo, o HTTP 200 con `statusCode: 99` y el motivo real en `data.detail[0].statusCode` (por eso `createShipment` lee el detalle):
| statusCode | Código | Mensaje |
|---|---|---|
| -3 «TCC vacía / no existe» | `INVALID_TCC` | La TCC no es válida o está en 0 |
| -2 destino / origen | `NO_COVERAGE` / `ORIGIN_NO_COVERAGE` | Sin cobertura en la comuna |
| -106 | `INVALID_PHONE` | Teléfono de 9 a 12 dígitos |
| -4 | `INVALID_PACKAGE` | Peso o medidas inválidos |
| -33 | `INVALID_DECLARED_VALUE` | Valor declarado en 0 |
| -5 | `SERVICE_UNAVAILABLE` | Servicio no disponible entre origen y destino (p. ej. Prioritario fuera de la RM) |
| 90 | `INVALID_REQUEST` | JSON inválido (campo obligatorio faltante) |
| -40 / -41 (seguimiento) | `TRACKING_RUT_MISMATCH` / `TRACKING_NOT_AVAILABLE` | RUT distinto del titular / OT aún sin seguimiento |
| 401/403 | `CARRIER_AUTH` | Clave rechazada |
| 5xx, 429, red, timeout | `CARRIER_UNAVAILABLE` / `CARRIER_TIMEOUT` | Reintentables (3 intentos: 1 s y 3 s) |
Observación: en PRUEBA la API **no valida** que la calle exista (acepta «XQZXQZ KKKK»), por lo que `ADDRESS_NOT_FOUND` solo se activa si la descripción de Chilexpress menciona dirección/calle (no verificable en PRUEBA). **Chilexpress no deduplica**: dos OT con la misma `deliveryReference` se crean sin error; la idempotencia es nuestra (ver «Etiquetas en tiempo real»).

### Certificados de retiro (verificado en PRUEBA)
- Al crear una OT con `certificateNumber: 0`, Chilexpress la asocia al certificado **abierto** de la TCC (o abre uno) y lo devuelve en `data.header.certificateNumber`; enviar el número de uno ya cerrado abre otro en silencio. Guardamos el abierto en `carosaez-counters` (`chilexpress-certificate:<test|production>:open`, sin tablas nuevas; el ambiente va en la clave porque las tablas de desarrollo y producción son las mismas) y `ensureShipment` lo pasa en cada OT. Si el registro falla, la OT igual se crea.
- Cierre: `PUT /transport-orders/api/v1.0/transport-order-certificates` `{certificateNumber, certificateType:1, dropNumber:0}` (la documentación de la dueña dice POST; **en la API real es PUT**; POST es la «generación»). `certificateType` 1 devuelve `closedCertificate.imagePdf` (PDF base64, ~180 KB); 2 solo datos. Cerrar dos veces es idempotente. Se guarda en `s3://MEDIA_BUCKET/private/certificates/chilexpress/<n>.pdf` y se avisa por correo al admin con el PDF adjunto.
- Consulta: `GET /transport-orders/api/v1.0/transport-order-certificates/{n}` → `data{amountOfPieces, state, imagePdf, detail[{transportOrderNumber}]}`.
- Generación explícita: `POST …/transport-order-certificates` responde `-3 «No existe Tarjeta Chilexpress»` con **cualquier** cuerpo probado (60+ variantes) en PRUEBA; `createCertificate()` lo intenta pero el flujo no lo necesita.

### Operaciones no verificadas
**Reimpresión de etiquetas, Consulta individual de envío, Consulta múltiple y Tracking multibulto**: se probaron más de 250 rutas/verbos plausibles bajo `/transport-orders/api/v1.0/…` (GET/POST/PUT; `labels`, `reprint`, `query`, `multiple`, `tracking/…`, `transport-orders/{ot}`, etc.) y todas responden 404 «Resource not found»; el portal público (JS) no expone el contrato y la documentación pegada por la dueña no incluyó esas rutas. Para integrarlas hace falta el detalle de «Reimpresión de etiquetas» (ruta y cuerpo) desde developers.wschilexpress.com con sesión. Mientras tanto: la reimpresión usa el PDF guardado en S3 (`getLabelPdf`) y, si falta, la única salida es regenerar; `syncTracking` consulta una OT por llamada (concurrencia 3).
- Credenciales: registrarse en developers.wschilexpress.com y suscribirse a Cobertura, Cotizador y Envíos (claves de prueba inmediatas). Producción: escribir a soporteintegraciones@chilexpress.cl (L–V 9:00–18:00) y obtener una **TCC (Tarjeta de Cliente Chilexpress)** con "Quiero ser cliente" en portalempresa.chilexpress.cl; entregan credenciales productivas en ~24 h. TCC nueva: 15 envíos/mes y cupo inicial $50.000. Usar la API es gratis; se paga cada envío.

## Verificación de direcciones (checkout, desde el 29-nov-2026)
`checkAddress` en `address-check.ts` (reglas puras en `address-rules.ts`, ruta `POST /api/envio/direccion`). Busca la dirección de despacho en el mapa de Chilexpress, que **responde sin clave** (verificado el 29-nov-2026 en prueba y producción):
- `POST /georeference/api/v1.0/addresses/georeference` `{countyName, streetName, number}` → `{statusCode:0, data:{addressId, latitude, longitude}}`; si no la encuentra, HTTP 200 con `statusCode:-4`. `countyName` es el nombre de la comuna como lo escribe Chilexpress («SANTIAGO CENTRO», «NUNOA»: `chilexpressCountyName`); con «SANTIAGO» o con el código (`PROV`) no encuentra nada. Acepta la calle con o sin tipo de vía y con minúsculas. Trabaja con números de puerta reales: en Maipú conoce Av. Pajaritos 1948 y 3030, pero no «2000» (no existe esa puerta; las vecinas son 2018, 2040…).
- **Siempre se consulta producción** (`services.wschilexpress.com`), aunque `CHILEXPRESS_ENV=test`: el mapa de prueba está incompleto (de 12 direcciones reales de varias ciudades, producción encontró 9 y prueba 6; las 3 que producción no encontró tenían números de puerta que no existen).
- `POST /georeference/api/v1.0/streets/search` `{countyName, streetName, pointsOfInterestEnabled:false, streetNameEnabled:true, roadType:0}` → `{streets:[{streetId, streetName, roadType}]}` (búsqueda aproximada: sirve para «¿quisiste decir…?»; sin coincidencias, `statusCode:-1`).
- `GET /georeference/api/v1.0/streets/{streetId}/numbers?streetNumber=12` → números que empiezan así (no se usa).

Cómo se usa:
- La dirección se separa en calle y número (`parseStreetAddress`: último número antes del complemento; segunda lectura con el primero). Si existe → `verified` y la ruta entrega un comprobante firmado (`signAddress`, 24 h) que el checkout manda con el pedido; `placeOrder` lo valida y guarda `address.verified` (`true`/`false`) para saber qué direcciones revisar antes de despachar.
- Si no existe → `not_found` con el motivo (`street`, `number`, `no_number`) y hasta 3 direcciones parecidas que **sí** existen con ese número. La clienta puede elegir una o seguir con la suya: edificios nuevos, parcelas y sectores rurales no siempre están en el mapa.
- **Nunca frena la compra.** El servicio es irregular: lo normal son 0,2–0,6 s por consulta, pero a ratos se queda sin responder varios segundos (medido, sin patrón claro) y a veces da respuestas distintas para la misma calle mal escrita. Por eso: 2,5 s por consulta y 5,5 s en total en el servidor (`unavailable` si no alcanza), y en el checkout «Continuar» espera a lo más 3 s. Al no tener clave ni contrato, Chilexpress puede cerrarlo o limitarlo: en ese caso todo responde `unavailable` y el checkout sigue igual, sin verificación. Con `CHILEXPRESS_COVERAGE_KEY` se envía la clave del producto «Cobertura».
- Resultados en memoria: 12 h los verificados, 30 min los no encontrados. Límite de la ruta: 30 consultas por minuto por IP.

## Envío por pagar y sucursales (checkout, desde el 29-nov-2026)
Reglas en `src/lib/shipping-collect.ts`; sucursales en `branches.ts` (`POST /api/envio/sucursales`), ubicar una sucursal escrita en `POST /api/envio/ubicar`.
- Flujo: courier (Chilexpress, Starken, Blue Express) → a domicilio o en sucursal → en sucursal, listado por cercanía + mapa (MapLibre + OpenFreeMap, sin clave). El pedido guarda `shipment.carrier = "por_pagar"` y `shipment.collect {mode, courier, branch, branchId, lat, lng}`; no se cobra ni se genera etiqueta automática.
- **Chilexpress**: sucursales desde la API Georreferencia oficial, `GET /georeference/api/v1.0/offices?Type=0&RegionCode=RM` (sin clave responde en el ambiente de prueba, con las oficinas reales y coordenadas; en producción da 500 sin la clave de «Cobertura»). Se ofrecen solo oficinas `officeType 3` con el servicio «Entrega de encomiendas» (los «Pick Up» de terceros no cobran por pagar). Monto aproximado = tarifa del Cotizador + recargo por pagar de Chilexpress (10 % sucursal, 15 % domicilio; Guía de servicios 2026).
- **Starken y Blue Express**: sin cuenta no hay API ni listado público (su sitio usa un token propio y un límite de consultas: no se usa). Se sugieren sus puntos con dirección que están en OpenStreetMap (`data/osm-branches.json`, © colaboradores de OpenStreetMap, ODbL; Starken 47 y Blue 3 con calle y número al 29-nov-2026, NO son todos) y la clienta puede escribir la suya, que se ubica en el mapa con la georreferencia de Chilexpress. Sin monto: «valor al recibir». Para sus cotizadores y listados oficiales: developers.starken.cl (cuenta de cliente Starken) y contrato con Blue Express.
- Cotizador de Chilexpress: la clave `CHILEXPRESS_RATES_KEY` (en el Llavero como `carosaez-chilexpress-rates-key`) está habilitada en el ambiente de PRUEBA (`CHILEXPRESS_RATES_ENV=test`), que entrega las tarifas reales. Desde el 29-nov-2026 el envío pagado cobra esa tarifa (se quitó la tarifa plana de $3.990 de Ajustes).

## Blue Express (base `https://eplin.api.blue.cl`, QA `eplin.api.qa.blue.cl`)
- Geolocalización: `POST /api/ecommerce/comunas/v1/bxgeo` `{address, type:"woocommerce", shop, regionCode, agencyId:""}` → `{regionCode, districtCode, porcentageDeExito}` (aceptamos ≥ 80 %). `regionCode` = código ISO de región sin prefijo (RM, LL, AN…: igual que nuestros `RegionId`). Los distritos de Blue son 3–4 letras ("SCL").
- Cotizador: `POST /eplin/pricing/v1`, cabeceras `x-api-key` y `price` (valor declarado). Cuerpo: `{from:{country:"CL",district}, to:{country:"CL",state,district}, serviceType:"EX"|"PY", domain, datosProducto:{producto:"P", familiaProducto:"PAQU", bultos:[{ancho,largo,alto,pesoFisico(kg)}]}}` → `{code:"00"|"01", data:{total, promiseDay, nameService, isShipmentFree}}`. EX = Express (~48 h), PY = Priority (24 h).
- Enviamos además `BX-TOKEN`, `BX-USERCODE`, `BX-CLIENT_ACCOUNT` si están configurados (recordados de la API antigua; no confirmados).
- Seguimiento público: `https://www.blue.cl/seguimiento/?n_seguimiento=<N°>`.
- Credenciales (sin autoservicio): contrato con Blue. Más de 500 envíos/mes: ejecutivo de cuenta (KAM) con el manual de integración. Hasta 500/mes ("Pyme Integrado"): registrarse en ecommerce.blue.cl y escribir a ecommerce.blueexpress@blue.cl. Entregan Token (32 caracteres), Clave API (40), cuenta corriente (ej. 76123456-1-8), código usuario y código empresa. Blue avisa que está actualizando sus APIs: pedir credenciales vigentes.
- El plugin oficial trae embebida una clave compartida de Blue: **no se usa** (no es nuestra).

## Variables (`.env.local` local / SSM `/carosaez/prod/*` en producción)
Leídas en `src/server/env.ts`. Vacías = modo respaldo.
- Chilexpress: `CHILEXPRESS_RATES_KEY` (Cotizador), `CHILEXPRESS_SHIPPING_KEY` (Envíos), `CHILEXPRESS_COVERAGE_KEY` (opcional: la cobertura responde sin clave), `CHILEXPRESS_CARD_NUMBER` (TCC), `CHILEXPRESS_ORIGIN_COUNTY` (por defecto `PROV`), `CHILEXPRESS_RUT` (RUT del titular de la TCC sin puntos ni DV, para el seguimiento; en PRUEBA se usa `96756430` si falta), `CHILEXPRESS_RATES_ENV` (`test`|`production`; ambiente solo del Cotizador, por defecto el de `CHILEXPRESS_ENV`: sirve cuando la clave está habilitada en PRUEBA antes que en producción), `CHILEXPRESS_ENV` (`test`|`production`; por defecto `production` solo si `APP_ENV=production`).
- Blue Express: `BLUEX_API_KEY` (Clave API), `BLUEX_TOKEN`, `BLUEX_DOMAIN` (dominio/cuenta registrada en Blue; si falta usa `BLUEX_ACCOUNT_ID`), `BLUEX_ACCOUNT_ID` (cuenta corriente), `BLUEX_USER` (código usuario), `BLUEX_COMPANY_CODE`, `BLUEX_PERSON_CODE`, `BLUEX_ORIGIN_COMUNA` (nombre o código de distrito; por defecto `PROVIDENCIA`), `BLUEX_BASE_URL`.
- `SESSION_SECRET` firma los tokens de tarifa (obligatorio en producción).

## Cómo funciona
1. `POST /api/envio/cotizar` `{region, comuna, items}` calcula subtotal y peso **en el servidor** y responde `{rates, mode, freeShippingThreshold, subtotal}`. Valida Origin y limita 40 consultas/min por IP.
2. Por transportista: con clave llama a la API con timeout de 6 s; si falla o no hay clave usa la tabla de respaldo (`fallback.ts`). `mode` = `live` | `fallback` | `mixed`.
3. Peso facturable = máx(peso real + 60 g de embalaje, volumétrico largo×ancho×alto/4000) con la caja de `settings.packaging`; la caja crece en altura con el peso. 15 g por unidad si el producto no tiene `weightGrams`.
4. Envío gratis: el servicio estándar más barato queda en $0 si el subtotal ≥ `settings.freeShippingThreshold`. Express (Prioritario / Priority) solo en la RM. Retiro coordinado en Providencia siempre $0.
5. Cada tarifa lleva un token HMAC-SHA256 (`SESSION_SECRET`) sobre carrier, servicio, precio, región, comuna, tramo (¿gratis? + kg enteros) y expiración (30 min). `verifyRate(rate, {region, comuna, subtotal, weightGrams})` lo valida: alterar precio, comuna o tramo, o vencer, lo rechaza.
6. Respaldo editable en Ajustes → `fallbackShipping`: fila con `regions` = precio de zona (ambos transportistas); `chilexpress:<zona>` / `bluex:<zona>` (rm, central, norte, sur, extremo, insular) = por transportista; `express` = precio express RM; `insular` = Isla de Pascua y Juan Fernández. Sin fila usa la tabla por defecto. Seguro: 0,4 % del valor declarado sobre $60.000 (solo respaldo).
7. `createShipment(order, rate, opts?)`: con clave de Envíos **y** TCC crea la OT (PDF, `labelType: 4`) y sube la etiqueta a `s3://MEDIA_BUCKET/private/labels/chilexpress/<OT>.pdf` (descarga de admin: `GET /api/envio/etiqueta?k=…`; se rechaza guardar algo que no empiece con `%PDF-`). Sin ellos devuelve `{trackingNumber:"SIM-…", reference:"SIMULADO"}` sin enlace ni etiqueta. `trackShipment` devuelve historial simulado para `SIM-`.
8. Admin: `GET /api/envio/estado[?probar=1]` (solo admin) → "API conectada / respaldo" por transportista, más `chilexpress: { mode: "test"|"production"|"simulado", tccConfigured, shippingKeyConfigured, quoterActive, trackingRutConfigured, autoLabel }`; con `probar=1` hace una cotización real de prueba.

## Etiquetas en tiempo real, seguimiento y cron (`fulfillment.ts`, `certificates.ts`)
- **`ensureShipment(pedido, { actor, reason: "auto"|"manual", force? })`** → `{ ok:true, shipment, created, simulated?, warnings? } | { ok:false, code, error, retryable? }`. Solo pedidos `paid`/`preparing` con Chilexpress. Si ya hay OT real devuelve `created:false` (salvo `force`, solo manual; la OT anterior **sigue vigente** en Chilexpress: no hay API de anulación). Registra OT, etiqueta (`labelKey`, `labelUrl`, `certificateNumber`), nota «Etiqueta Chilexpress generada · OT …» y auditoría; pasa `paid` → `preparing`. Idempotencia: bloqueo condicional en DynamoDB (`lock:label:<pedido>`) + relectura bajo el bloqueo + `deliveryReference = N.º de pedido`. Fallos: el pedido queda con `shipment.labelPending` y `labelError {code, message, at, attempts}` y nota en el historial; el aviso al admin sale en el primer fallo automático. Riesgo residual: un timeout justo después de que Chilexpress creó la OT puede dejar una OT huérfana al reintentar (máx. 3 intentos).
- **Tiempo real**: `markPaidDetailed` (repos/orders.ts) llama a `shippingHook` (sin esperar, nunca rompe el pago) → `onOrderPaid` → `ensureShipment(auto)`. Con `settings.shipping.autoLabel` activo (por defecto sí) y clave + TCC; en modo simulado no hace nada visible. Correo al admin «Etiqueta lista para el pedido X» (enlace al pedido y a la etiqueta). El correo «Tu pedido va en camino» al cliente sale cuando el estado pasa a `shipped` por seguimiento (`notifyShipped`, una sola vez); el cambio manual desde el admin ya lo enviaba.
- **Remitente**: Ajustes → Envíos (`getShippingSettings()`), con respaldo a nombre/teléfono/dirección/correo generales. Si el teléfono es el de ejemplo (+56 9 1234 5678) o la dirección no tiene calle y número, en **producción** no se crea la OT (`SENDER_INCOMPLETE`); en PRUEBA se usan datos de demostración y se avisa.
- **`syncTracking({ limit })`**: pedidos `preparing`/`shipped` con OT real; concurrencia 3, 8 s por consulta; guarda `trackingStatus` y `events[]`; `in_transit` → `shipped` (+ correo al cliente); `delivered` → `delivered` con actor `chilexpress` (dispara las comisiones de vendedoras) + correo de entrega; incidencia (no entregado, devuelto…) → aviso al admin una vez por estado.
- **`getLabelPdf`, `mergeLabels`** (pdf-lib): ver «Formatos de etiqueta».
- **Cron** `GET|POST /api/cron/tick` (temporizador systemd cada 5 min; ver `deploy/aws/infra/SECRETOS.md`): `expirePendingOrders` → campañas programadas → `retryPendingLabels` (pedidos de los últimos 14 días, backoff 5 min×2ⁿ hasta 2 h, 8 intentos) → `syncTracking` → cierre automático del certificado a la hora `certificateCloseHour` (Chile; vacío = solo manual). Token `x-cron-token` = HMAC-SHA256(`"cron"`, `SESSION_SECRET`), solo loopback (Next completa `x-forwarded-for` con la IP del socket, así que se exige que sea loopback y que no haya `via`/`x-amz-cf-id`), `?dry=1` valida sin ejecutar. **No lo ejecutes en local con las claves de PRUEBA: las tablas de desarrollo son las de producción y reintentaría etiquetas de pedidos reales.**

## API admin (`/api/admin/envios/*`; sesión de administrador, 401 JSON sin ella; POST valida Origin)
Errores: `{ ok:false, code, error }` con `code` estable: `UNAUTHORIZED`, `FORBIDDEN_ORIGIN`, `INVALID_REQUEST`, `ORDER_NOT_FOUND`, `INVALID_STATUS`, `NOT_CHILEXPRESS`, `SIMULATED_MODE`, `AUTO_DISABLED`, `LOCKED`, `SENDER_INCOMPLETE`, `NO_COVERAGE`, `ORIGIN_NO_COVERAGE`, `ADDRESS_NOT_FOUND`, `INVALID_PHONE`, `INVALID_PACKAGE`, `INVALID_DECLARED_VALUE`, `SERVICE_UNAVAILABLE`, `INVALID_TCC`, `CARRIER_AUTH`, `CARRIER_UNAVAILABLE`, `CARRIER_TIMEOUT`, `CARRIER_ERROR`, `NO_LABEL`, `LABEL_NOT_FOUND`, `NO_LABELS`, `NO_OPEN_CERTIFICATE`, `CERTIFICATE_NOT_FOUND`, `INTERNAL`.
- `POST /api/admin/envios/etiqueta` `{ orderNumber, force? }` → `ensureShipment(manual)`.
- `GET /api/admin/envios/etiquetas?orders=CS-A,CS-B[&layout=pages|sheet][&format=thermal]` → PDF combinado (cabecera `X-Missing-Labels` con los pedidos sin etiqueta).
- `POST /api/admin/envios/sincronizar` `{ limit?, labels? }` → `{ ok, tracking:{checked, updated, shipped[], delivered[], incidents[], unavailable, errors[]}, labels? }`.
- `POST /api/admin/envios/certificado/cerrar` `{ certificateNumber? }` → cierra el retiro del día (PDF en S3 + correo con adjunto). `GET /api/admin/envios/certificado` → certificado abierto (`{ open }`); `?n=<número>` → PDF.

## Pasar a producción
1. La dueña contrata la **TCC** (Tarjeta de Cliente Chilexpress; «Quiero ser cliente» en portalempresa.chilexpress.cl). Con TCC 0 la API responde `-3`.
2. Pedir las credenciales productivas a soporteintegraciones@chilexpress.cl (L–V 9:00–18:00): clave de Envíos de producción y, si se quiere el cotizador, suscribirse al producto **Cotizador** (hoy 401 con la clave de Envíos).
3. Cargar en SSM `/carosaez/prod/` (comandos en `deploy/aws/infra/SECRETOS.md`): `CHILEXPRESS_SHIPPING_KEY`, `CHILEXPRESS_CARD_NUMBER` (TCC real), `CHILEXPRESS_RUT` (RUT del titular de la TCC sin puntos ni DV), `CHILEXPRESS_RATES_KEY` (si hay Cotizador), `CHILEXPRESS_ORIGIN_COUNTY` (String, por defecto `PROV`) y por último `CHILEXPRESS_ENV=production`. Aplicar con `deploy/aws/refresh-env.sh`.
4. Completar Ajustes → Envíos: nombre, **teléfono celular real** y **dirección con calle y número** del remitente (sin ellos no se crea ninguna OT en producción), correo y, opcionalmente, la hora de cierre del retiro.
5. Probar con **un** pedido real pequeño y revisar `/api/envio/estado` (`chilexpress.mode` debe decir `production`) antes de dejar el automático. Probar `POST /api/admin/envios/certificado/cerrar` el primer día.
Mientras falten 1–3 todo sigue simulado (`SIM-…`, sin etiquetas ni correos de despacho automáticos).

## Pruebas
```
node --import ./src/server/shipping/__tests__/register.mjs --test src/server/shipping/__tests__/shipping.test.ts src/server/shipping/__tests__/clients.test.ts src/server/shipping/__tests__/ship.test.ts
node --no-warnings --env-file=.env.local --import ./src/server/shipping/__tests__/register.mjs scripts/verify-chilexpress.mts   # extremo a extremo en PRUEBA (crea y borra pedidos CS-TESTH1x, etiquetas y certificado de prueba)
```
Las unitarias cubren el mapeo de comunas, peso facturable, HMAC, tarifas de respaldo, el payload de la OT (labelType 4, certificado, teléfonos, direcciones ≤ 47), errores de negocio, seguimiento, remitente y lectura de respuestas (con `fetch` simulado). El script extremo a extremo (36 comprobaciones, requiere `CHILEXPRESS_ENV=test`, clave y TCC en `.env.local`) crea OT reales de prueba, valida que S3 guarde un PDF `%PDF-`, la idempotencia (también con dos llamadas simultáneas), unión de etiquetas, seguimiento, errores (TCC 0, comuna sin cobertura, teléfono, servicio) y el ciclo del certificado.
