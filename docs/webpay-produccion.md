# Webpay Plus — puesta en producción (carosaez.cl)

Estado: integración completa y probada en ambiente de integración (`TBK_ENV=integration`). Para cobrar de verdad hay que completar este checklist. Código: `src/server/payments/*`, `src/app/api/webpay/retorno/route.ts`, `src/lib/actions/checkout.ts`.

## 1. Pasos (en orden)

1. **Contratar Webpay Plus** con Transbank (comercio + código de comercio de producción, 12 dígitos, y API key secret). Pedir el código de comercio de **Webpay Plus** (no Oneclick ni Mall).
2. **Guardar secretos en SSM** (cuenta 805795807372, us-east-1; perfil `neuramorphic`):
   ```
   aws ssm put-parameter --profile neuramorphic --region us-east-1 --type SecureString --overwrite \
     --name /carosaez/prod/TBK_COMMERCE_CODE --value '<código de comercio>' --tags Key=Project,Value=carosaez
   aws ssm put-parameter ... --name /carosaez/prod/TBK_API_KEY_SECRET --value '<api key secret>'
   aws ssm put-parameter ... --name /carosaez/prod/TBK_ENV --type String --value production
   ```
   (`--tags` solo se acepta al crear; si el parámetro ya existe, quítalo.) Nunca pegar estas claves en el código, en `.env` versionado ni en logs.
3. **Variables de producción**: `TBK_ENV=production`, `APP_URL=https://carosaez.cl` (el `returnUrl` se arma con `APP_URL`; debe ser HTTPS público y alcanzable por Transbank), `SESSION_SECRET` distinto al de local. Reiniciar la app para que el servidor cargue el entorno. Con `TBK_ENV=production` y credenciales vacías el servidor falla con un error claro (`Webpay en producción requiere TBK_COMMERCE_CODE y TBK_API_KEY_SECRET`) en vez de usar las de prueba.
4. **Prueba de $50 en vivo**: en el admin, activar el producto `prueba-webpay-50` (estado `active`, precio $50, stock 1; ver más abajo) y comprarlo con una **tarjeta real** (la de cualquier persona del equipo) por el flujo completo: checkout → Webpay → retorno → confirmación. Verificar: pedido `paid` con código de autorización, correo de confirmación, correo al admin, stock descontado.
5. **Confirmar con Transbank**: enviarles el N.º de orden y el código de autorización de esa compra real (el proceso de "validación de producción" lo piden por correo/portal). Adjuntar capturas de la confirmación (muestra: orden de compra, código de autorización, fecha/hora, tipo de pago, últimos 4 dígitos, cuotas, monto, descripción, política de devolución).
6. **Anular la transacción de prueba** desde el admin (o con `refund(token, 50)` de `src/server/payments/webpay.ts`) y dejar el pedido `refunded`.
7. **Volver a ocultar `prueba-webpay-50`** (estado `draft`/`archived`) para que no aparezca en la tienda.
8. Monitorear el primer día: tabla `carosaez-audit` (acciones `webpay.*`), tabla de pedidos `pending_payment` colgados (se cierran solos a los 30–90 min).

> El producto `prueba-webpay-50` NO está en el catálogo semilla: crearlo en el admin (Productos → Nuevo) con slug exacto `prueba-webpay-50`, precio 50, stock 1, sin foto especial, estado borrador hasta el paso 4. Webpay exige monto mínimo de $50 en CLP.

## 2. Política de anulación / reembolso

- Anulación técnica: `refund(token, monto)`. Si es por el **monto total** y dentro de la ventana de Transbank, queda `REVERSED` (el cargo no llega a verse); si no, `NULLIFIED` (se devuelve en el plazo del banco, ~10 días hábiles).
- El código ya anula **automáticamente** un cobro aprobado que no se puede honrar: monto distinto al pedido, pedido ya cancelado/expirado, pago duplicado del mismo pedido (queda en `carosaez-audit` como `webpay.refund.auto`).
- Para devoluciones de clientas (retracto/garantía) el reembolso se hace al mismo medio de pago en el plazo publicado en `/terminos` (`policy.refundTime`). Procedimiento interno: admin → pedido → "Reembolsar" (usa `refund`) → estado `refunded`.

## 3. Requisitos de Transbank para el sitio — estado

| Requisito | Estado |
|---|---|
| Términos y condiciones visibles (pie del checkout y de la tienda) | Cumple: `/terminos`. **Pendiente**: completar `[razón social]`, `[RUT]`, `[dirección]` (también en `/privacidad`). |
| Política de privacidad | Cumple: `/privacidad` (mismos placeholders por completar). |
| Política de cambios y devoluciones / retracto | Cumple: `/envios-y-cambios` y sección "Derecho a retracto" de `/terminos` (30 días cambios, plazo de retracto, plazo de reembolso). |
| Datos de contacto del comercio (correo, teléfono, WhatsApp, horario, ubicación) | Cumple en footer/contacto. **Pendiente**: reemplazar el teléfono/WhatsApp de ejemplo (`+56 9 1234 5678`) en `src/lib/site.ts` por los reales. |
| Precios en CLP con IVA incluido | Cumple: "Todos los precios … incluyen IVA" en `/terminos`; montos con `formatPrice()`. Recomendado añadir "IVA incluido" junto al precio en la ficha de producto. |
| Logo de Webpay / medios de pago aceptados visibles | **Pendiente**: añadir el logo Webpay Plus (descargable desde el portal de Transbank) al pie y al paso de pago. |
| Descripción del bien/servicio, monto y moneda antes de pagar | Cumple: resumen del pedido en el checkout, total en CLP en el botón de pago. |
| Comprobante tras el pago: N.º de orden, código de autorización, fecha/hora, tipo de pago, últimos 4 de la tarjeta, cuotas, monto | Cumple: bloque "Comprobante de pago" en `/checkout/confirmacion` + correo `order_confirmation`. |
| Manejo de anulación del comprador, timeout, rechazo y retorno repetido | Cumple y probado: `/api/webpay/retorno` (ver abajo). |
| Despacho: plazos y costos informados | Cumple en `/envios-y-cambios` y en el checkout. |
| HTTPS en producción | Depende del despliegue (CloudFront/ALB con certificado). |
| No almacenar datos de tarjeta | Cumple: solo se guardan los últimos 4 dígitos y el código de autorización; nunca el PAN ni el CVV; no se registran en logs. |
| Medios de pago que nombra el sitio | Desde el 29-nov-2026 el checkout ofrece Webpay solo si puede cobrar de verdad (en producción: `TBK_ENV=production` con código de comercio y llave) y Mercado Pago solo con `MP_ACCESS_TOKEN` (ver `docs/mercado-pago.md`). El pie, la bolsa y el checkout nombran los medios que el servidor ofrece; `/terminos`, `/privacidad` y las preguntas frecuentes dicen «Webpay Plus o Mercado Pago, según el medio disponible». |

## 4. Cómo funciona el retorno (resumen para soporte)

- `GET|POST /api/webpay/retorno`:
  - `token_ws` → commit; aprobado solo si `response_code = 0` y `status = AUTHORIZED`; valida que monto y `buyOrder` correspondan al pedido guardado; `markPaid` (idempotente) → `/checkout/confirmacion?pedido=CS-XXXXXX`.
  - `TBK_TOKEN` (+ `TBK_ORDEN_COMPRA`, `TBK_ID_SESION`) → el comprador anuló: pedido `payment_failed`, stock liberado → `/checkout/pago-fallido?motivo=anulado`.
  - Solo `TBK_ORDEN_COMPRA` + `TBK_ID_SESION` → timeout: igual, `motivo=timeout`.
  - Retorno repetido: no vuelve a hacer commit si el pedido ya está pagado (consulta estado); no duplica correos (`paidNotifiedAt` atómico), stock ni métricas.
- Pedidos que quedan en `pending_payment` sin retorno: `reconcilePendingOrders()` (cada ≥5 min, al crear pedidos y al volver de Webpay) consulta el estado en Transbank; si estaba AUTORIZADO lo marca pagado, si no lo falla y libera el stock.
- Reintento de pago: `/checkout/pago-fallido` → "Reintentar el pago" crea un pedido nuevo con las mismas joyas (revalidando precios y stock) si el anterior ya estaba cerrado, o una nueva transacción si seguía pendiente.
- Transferencia bancaria: el pedido queda `pending_payment`; al marcarlo pagado en el admin se debe llamar `markPaid(...)` y luego `notifyOrderPaid(orderNumber)` (`src/server/payments/flow.ts`) para enviar confirmación al cliente y aviso al admin (idempotente). Los datos bancarios se editan en Ajustes (`bankTransfer` en `StoreSettings`).
