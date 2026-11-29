# Mercado Pago — Checkout Pro (carosaez.cl)

Pago con redirección: la clienta sale a la página de Mercado Pago, paga con tarjeta de crédito, débito o prepago (o con su cuenta de Mercado Pago) y vuelve a la tienda. Integración por REST con `fetch`, sin SDK ni dependencias nuevas. Cuenta de Chile (`MLC`), moneda CLP, montos enteros.

Código: `src/server/payments/mercadopago.ts` (cliente de la API), `mercadopago-rules.ts` (decisiones puras), `mercadopago-flow.ts` (aplica las decisiones al pedido), `offered.ts` (qué medios se ofrecen), `src/app/api/mercadopago/retorno/route.ts`, `src/app/api/mercadopago/webhook/route.ts`, `src/lib/actions/checkout.ts`.

> Las credenciales son de PRODUCCIÓN de una cuenta real: todo pago aprobado es dinero real. No hay ambiente de prueba configurado.

## 1. Variables de entorno

| Variable | Obligatoria | Para qué |
|---|---|---|
| `MP_ACCESS_TOKEN` | Sí | Access token de producción de la cuenta (`APP_USR-…`). **Sin ella Mercado Pago no se ofrece** en el checkout y el servidor lo rechaza. |
| `APP_URL` | Sí (ya existe) | URL pública **https** de la tienda, sin barra final. Con ella se arman el retorno (`/api/mercadopago/retorno`) y el webhook (`/api/mercadopago/webhook`). Si no es https público, Mercado Pago no devuelve a la clienta ni avisa (ver §6). |
| `MP_WEBHOOK_SECRET` | No | Clave secreta de Webhooks del panel. Con valor, el webhook exige la firma `x-signature` y responde 401 si falta o no calza. Leer §4 antes de ponerla. |

La public key no se usa (Checkout Pro por redirección no la necesita). Nunca pegar el token en el código, en un `.env` versionado ni en logs; el código no lo registra.

Qué medios ofrece el checkout lo decide el servidor en cada visita (`offeredPaymentIds`):

- **Mercado Pago**: solo si existe `MP_ACCESS_TOKEN`.
- **Webpay Plus**: solo si puede cobrar de verdad. En producción (`APP_ENV=production`) exige `TBK_ENV=production` + `TBK_COMMERCE_CODE` + `TBK_API_KEY_SECRET`; en local basta el ambiente de integración.
- Hoy producción tiene Webpay en integración, así que **con este cambio producción ofrece solo Mercado Pago**. Si no hay ningún medio, el checkout lo dice arriba y deja el botón de pago deshabilitado.

## 2. El flujo

1. **Pedido** (`placeOrder`): igual que siempre — se valida, se vuelve a cotizar en el servidor, se reserva el stock y queda `pending_payment` con `payment.provider = "mercadopago"`.
2. **Preferencia** (`startMercadoPago`): `POST /checkout/preferences` con
   - ítems que **suman exactamente `order.total`**: joyas + envío; si hay descuento (o cualquier diferencia) va un solo ítem «Pedido CS-XXXXXX» por el total. Se comprueba además lo que Mercado Pago devuelve; si no calza, la preferencia se caduca y no se cobra;
   - `external_reference` = número de pedido, correo de la clienta, `binary_mode: true` (la tarjeta se aprueba o se rechaza al instante, sin estados pendientes), `statement_descriptor: CAROSAEZ`;
   - vencimiento a los **30 minutos** de creado el pedido (`expires` + `expiration_date_to`);
   - `back_urls` (las tres al retorno), `auto_return: approved` y `notification_url` (estos dos solo con `APP_URL` https público).
   El id de la preferencia y su vencimiento se guardan en el pedido (`payment.preferenceId`, `payment.preferenceExpiresAt`) y la clienta va a `init_point`. Si Mercado Pago falla, el pedido pasa a `payment_failed` y se libera el stock (igual que con Webpay).
3. **Retorno** (`GET /api/mercadopago/retorno`) y **webhook** (`POST /api/mercadopago/webhook`): ninguno confía en lo que llega. Toman el id del pago, **leen el pago en Mercado Pago con el access token** y `assessPayment` decide:

   | Lo que dice Mercado Pago | Qué se hace |
   |---|---|
   | Aprobado, `external_reference` = pedido de Mercado Pago pendiente, monto = `order.total`, CLP, cobrador (`collector.id`) = nuestra cuenta | Pedido `paid` (una sola vez), correos de confirmación (una sola vez). Se guarda `payment.paymentId`. |
   | El mismo pago otra vez (aviso repetido, recarga, retorno y webhook a la vez) | Nada. |
   | Aprobado, pero el pedido ya lo pagó **otro** pago | Se devuelve este (duplicado). El pedido no cambia. |
   | Aprobado, pero el pedido está cancelado, fallido o reembolsado | Se devuelve. |
   | Aprobado, pero monto o moneda no calzan (o llegó con devolución parcial) | Se devuelve y el pedido pendiente se cierra. |
   | Rechazado o cancelado | El **webhook no hace nada** (la clienta sigue en Mercado Pago y puede pagar con otra tarjeta). Si es el **retorno** (ya volvió a la tienda), el pedido se cierra y se libera el stock. |
   | Devuelto, con contracargo o en disputa, siendo el pago de un pedido vigente | Nota «ATENCIÓN» en el historial del pedido. No cambia el estado solo. |
   | Pago de otra cuenta, sin número de pedido, o de un pedido que no existe en esta base | Nada (se responde 200). **Nunca se devuelve a ciegas**: puede ser otra venta de la cuenta u otro ambiente. |
   | Id que no existe | 200 al webhook, nada más. |

   Volver **sin pagar** (botón «volver al sitio»): el pedido se cierra solo si la URL trae el id de la preferencia guardada en ese pedido (conocer el número de pedido no basta) y después de preguntarle a Mercado Pago si hay algún pago aprobado; si lo hay, se paga en vez de cerrarse. La cookie que deja ver la confirmación se entrega con la misma condición.
4. **Cierre de un pedido sin pago**: siempre se caduca primero su preferencia (su página de pago deja de cobrar) y luego pasa a `payment_failed`, que libera el stock en la misma transacción. Un pago que igual llegara después se devuelve solo.
5. **Reconciliación** (`reconcilePendingOrders`, la misma tarea de Webpay): busca los pagos por `external_reference`. Con un pago aprobado marca el pedido pagado a cualquier edad (desde los 2 minutos); sin pago lo cierra recién a los **40 minutos** (30 de plazo + 10 de margen), nunca antes aunque la pasada sea forzada; si Mercado Pago no responde, el pedido queda como está. Corre al crear pedidos, al volver de las pasarelas, al recibir un webhook, desde el admin («Verificar pago en Mercado Pago») y en el cron.
6. **Reintento** («Reintentar el pago» / «Pagar de nuevo»): si el intento anterior sigue pendiente se pregunta a Mercado Pago; pagado → confirmación; sin pago → ese pedido se cierra y se crea uno nuevo. Cada pedido tiene una sola preferencia. Lo mismo ocurre si la clienta vuelve con «atrás» y compra de nuevo: su pedido pendiente anterior se cierra (o, si en realidad estaba pagado, se la lleva a su confirmación en vez de cobrarle otra vez).

Respuestas del webhook: `200` recibido · `401` firma inválida (solo con `MP_WEBHOOK_SECRET`) · `429` demasiados avisos del mismo origen · `5xx` no se pudo procesar (Mercado Pago reintenta; por ejemplo si falló una devolución automática).

Auditoría (`store.audit`, actor `system:mercadopago`): `mercadopago.create`, `.paid`, `.reconciled.paid`, `.closed.unpaid`, `.return.anulado|rechazado`, `.refund.auto`, `.refund.auto.failed`, `.markpaid.failed`, `.payment.reversed`, `.create.failed`, `.retry`. Las devoluciones automáticas y sus fallas quedan además como nota en el historial del pedido (se ve en el admin).

## 3. Cómo reembolsar

- **Desde el admin** (pedido → «Reembolsar», o «Cancelar» con la casilla de reembolso): devolución **total** del pago por la API (`POST /v1/payments/{id}/refunds`) y el pedido queda `refunded` / `cancelled`. El dinero vuelve al mismo medio de pago; el plazo lo pone Mercado Pago o el banco.
- **Desde Mercado Pago** (panel o app → la venta → «Devolver dinero»): sirve también para devoluciones **parciales**, que el admin no hace. Después hay que dejar el pedido como reembolsado en el admin: si la devolución fue total, «Reembolsar» detecta que ya estaba devuelta y no intenta otra.
- Si una devolución automática falla, el pedido queda con una nota «ATENCIÓN: no se pudo devolver automáticamente el pago N…» y la acción `mercadopago.refund.auto.failed`: devolver a mano desde Mercado Pago. Mientras llegue el webhook, se reintenta sola.

## 4. Qué configurar en el panel de Mercado Pago

En [Tus integraciones](https://www.mercadopago.cl/developers/panel/app) → la aplicación de la tienda:

1. **Webhooks → Configurar notificaciones → Modo productivo**: URL `https://<dominio>/api/mercadopago/webhook`, evento **Pagos**. Guardar. (Cada preferencia ya lleva su `notification_url`, así que los avisos llegan aunque este paso falte; configurarlo en el panel da además el simulador y la clave secreta.)
2. **Probar** con «Simular notificación»: debe responder 200 (el id de prueba no existe y no se hace nada).
3. **Clave secreta (opcional)**: copiarla a `MP_WEBHOOK_SECRET` y reiniciar. No pude comprobar con un pago real que los avisos lleguen firmados con esa clave; por eso, después de ponerla, revisar que el siguiente aviso real responda 200. Si aparece `[mercadopago/webhook] firma inválida o ausente` en el log, quitarla: sin la clave la protección sigue siendo leer el pago en Mercado Pago. Con una clave mal puesta los avisos se rechazan (401) y los pagos se confirman igual por el retorno y la reconciliación, solo más lento.
4. No hace falta configurar URL de retorno ni public key.

## 5. Cómo probar

```
# Decisiones puras (25 pruebas, sin red)
node --import ./src/lib/pricing/__tests__/register.mjs --test src/server/payments/__tests__/mercadopago.test.ts

# Flujo completo contra la base LOCAL con Mercado Pago simulado (64 comprobaciones; no usa la credencial real)
node --env-file=.env.local --import ./scripts/ts-register.mjs --import ./scripts/alias-register.mjs scripts/verify-mercadopago.mts
```

La segunda cubre lo que no se puede probar sin cobrar: aprobado, avisos repetidos, retorno y webhook a la vez, dos pagos para un pedido, monto distinto, pedido cancelado o vencido, tarjeta rechazada, volver sin pagar, ids desconocidos, devolución que falla y se recupera, y la reconciliación. Deja el stock como lo encontró. Su último caso ejecuta `reconcilePendingOrders`, que revisa todos los pedidos pendientes de esa base.

En local (`MP_ACCESS_TOKEN` en `.env.local`, `APP_URL=http://localhost:…`): comprar eligiendo Mercado Pago crea una preferencia **real** y lleva a la página real de pago, que muestra el total del pedido. **No pagar**: sería un cobro real. Para cerrar el pedido sin esperar los 40 minutos, abrir `…/api/mercadopago/retorno?payment_id=null&external_reference=CS-XXXXXX&preference_id=<payment.preferenceId del pedido>`.

**Primera venta en producción** (única forma de ver el camino aprobado de punta a punta): comprar la joya más barata con una tarjeta propia y revisar — pedido `paid` con N.º de operación, correo de confirmación, aviso al admin, stock descontado, acción `mercadopago.paid` y un `POST /api/mercadopago/webhook … 200` en el log. Luego «Reembolsar» desde el admin y confirmar en Mercado Pago que la venta quedó devuelta.

## 6. Límites conocidos

- **Sin https público no hay retorno**: Mercado Pago descarta en silencio las `back_urls` que no son https y rechaza `auto_return` (400 `invalid_auto_return`). En local la clienta no vuelve sola; para probar el retorno real hace falta un túnel https como `APP_URL`.
- **La API de preferencias no deduplica por `X-Idempotency-Key`** (se envía igual; verificado: repetir la llave crea otra preferencia). Por eso cada pedido crea una sola preferencia y un segundo pago aprobado se devuelve.
- **Una sola instalación con esta credencial contra una base con pedidos reales.** Un ambiente con el token de producción y una copia vieja de la base podría ver cerrado un pedido que en producción se pagó y devolver ese pago. En local, quitar `MP_ACCESS_TOKEN` cuando no se esté probando.
- **Los pedidos colgados se resuelven con tráfico**: la reconciliación corre cuando alguien compra, vuelve de una pasarela o llega un webhook. El cron (`/api/cron/tick`) también la llama, pero hoy su bloqueo usa DynamoDB y con PostgreSQL la pasada completa se salta.
- **Contracargos y devoluciones hechas fuera de la tienda** solo dejan una nota de atención en el pedido; no cambian su estado ni avisan por correo.
- Con `binary_mode` no deberían existir pagos «pendientes»; si apareciera uno, el pedido no se cierra mientras siga sin resultado.
- **La cuenta nunca ha recibido una venta** (al 29-nov-2026 sus 20 pagos son compras hechas con ella en otros comercios, que el access token también deja ver: por eso se exige que el cobrador sea nuestra cuenta). No se pudo probar con dinero real: pago aprobado de la tienda, devolución real, firma de un webhook real y `auto_return`. Están cubiertos con respuestas simuladas con la forma de los pagos reales de la cuenta; la primera venta (§5) es la prueba de punta a punta.
