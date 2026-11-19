# Contrato de arquitectura — fase "Tienda completa" (31-oct-2026)

Lo leen TODOS los agentes antes de escribir código. Complementa CLAUDE.md y AGENTS.md (reglas de Cache Components, diseño y contenido siguen vigentes).

## Reglas de convivencia (varios agentes editan el mismo proyecto, sin git)
1. Trabaja SOLO en las carpetas que te corresponden (tabla abajo). Para tocar un archivo de otro dueño: léelo justo antes, haz un `Edit` quirúrgico (nunca reescribas el archivo entero) y menciónalo en tu informe.
2. Prohibido `npm install` / `npm uninstall` / editar package.json. Ya están instalados: @aws-sdk/{client-dynamodb,lib-dynamodb,client-sesv2,client-cognito-identity-provider,client-s3,s3-request-presigner,client-ssm,credential-providers}, aws-jwt-verify, transbank-sdk, zod, nuqs, zustand, motion, radix-ui, sonner, cmdk, lucide-react. Si necesitas otro paquete, resuélvelo sin él o avisa en tu informe.
3. Prohibido `next build` y `rm -rf .next` dentro del proyecto (hay un dev server vivo en http://localhost:3000). Valida con `npx tsc --noEmit -p .` (puede mostrar errores de otros agentes a medias: ignora los que no son tuyos) y con el dev server (curl / Playwright en /tmp/cs-tools si existe, Chrome en /Applications/Google Chrome.app).
4. Nada de `git`. Nada de secretos en el código ni en logs. Las claves viven en `.env.local` (local) y SSM `/carosaez/prod/*` (producción).
5. AWS: perfil `neuramorphic`, us-east-1, cuenta 805795807372 COMPARTIDA con otros proyectos de Neuramorphic. Crea/modifica SOLO recursos con prefijo `carosaez-` (o `/carosaez/`), etiqueta `Project=carosaez`. Jamás toques recursos de otros proyectos (neuravision*, weatherforecast*, neuramorphic*, wf-users, etc.) ni el dominio neuramorphic.ai.
6. Correos de prueba: SOLO a peter@neuramorphic.ai (el mailer en local ya bloquea el resto vía MAIL_LOCAL_ALLOWLIST).
7. Español de Chile, tuteo, estética de marca (CLAUDE.md). Zod v4. Server Actions con `"use server"`; Route Handlers para callbacks externos.
8. Cache Components: nada de `new Date()`/`Date.now()`/`Math.random()` en Server Components; lectura de cookies/searchParams solo bajo `<Suspense>`. Datos dinámicos del admin y de cuentas van en rutas dinámicas bajo Suspense o en Route Handlers/Server Actions. Tras mutar catálogo: `revalidateTag("products")` y `revalidateTag(\`product:${slug}\`)`.
9. Al terminar entrega un INFORME corto: qué construiste (archivos clave), cómo probarlo, variables/recursos AWS creados, cambios en archivos ajenos, y pendientes/bloqueos honestos (qué NO probaste).

## Foundation ya escrita (no la reescribas; extiéndela con Edit si hace falta)
- `src/server/env.ts` — `serverEnv` (todas las variables).
- `src/server/aws.ts` — clientes `ddb() ses() cognito() s3()` y `table("orders")` → nombre físico `carosaez-orders`.
- `src/server/types.ts` — tipos de dominio: Order, OrderLine, Customer, Subscriber, DiscountCode, StoredProduct, StoreSettings, CarrierRate, Shipment, MailKind, AuditEntry.

## Variables de entorno (`.env.local` local / SSM prod)
APP_URL, APP_ENV, AWS_PROFILE (solo local), AWS_REGION, DDB_PREFIX=carosaez, SESSION_SECRET,
SES_FROM, SES_REPLY_TO, ADMIN_NOTIFY_EMAIL, MAIL_LOCAL_ALLOWLIST,
COGNITO_ADMIN_POOL_ID, COGNITO_ADMIN_CLIENT_ID, COGNITO_CUSTOMER_POOL_ID, COGNITO_CUSTOMER_CLIENT_ID,
MEDIA_BUCKET, MEDIA_BASE_URL,
TBK_ENV (integration|production), TBK_COMMERCE_CODE, TBK_API_KEY_SECRET (en integración NO se usan: el SDK trae las de prueba),
CHILEXPRESS_COVERAGE_KEY / _RATES_KEY / _SHIPPING_KEY / _CARD_NUMBER / _ORIGIN_COUNTY, BLUEX_USER / _API_KEY / _ACCOUNT_ID / _ORIGIN_COMUNA.
El agente de infraestructura mantiene `.env.local` (añade valores reales a medida que crea recursos). Los demás solo leen `serverEnv`.

## Tablas DynamoDB (on-demand, etiqueta Project=carosaez; PITR en orders/customers/products)
| tabla | PK | índices |
|---|---|---|
| carosaez-products | slug | GSI `byStatus` (status, releasedAt) |
| carosaez-orders | orderNumber | GSI `byCustomer` (customer.email → atributo `customerEmail`, createdAt), GSI `byStatus` (status, createdAt) |
| carosaez-customers | email | GSI `bySub` (cognitoSub) |
| carosaez-subscribers | email | — |
| carosaez-discounts | code | — |
| carosaez-settings | key (string) | — (items: `store` = StoreSettings) |
| carosaez-campaigns | id | GSI `byCreated` (pk fijo `all`, createdAt) |
| carosaez-mail-log | id | GSI `byTo` (to, at) |
| carosaez-media | key | — |
| carosaez-audit | id | GSI `byEntity` (entity, at) |
| carosaez-counters | name | — (contador atómico de números de pedido: orderNumber = `CS-` + base36 mayúsculas de 6 chars derivado del contador, ej. CS-00001A) |
Los ítems guardan los tipos de `types.ts` tal cual, más atributos de índice (`customerEmail` en orders, `gsi*`).

## Repositorios (los escribe el agente DATOS en `src/server/repos/*.ts`; el resto los consume con ESTAS firmas)
```ts
// products.ts
listProducts(opts?:{status?:"active"|"draft"|"archived"|"all"}): Promise<StoredProduct[]>
getProduct(slug): Promise<StoredProduct|null>
saveProduct(p: StoredProduct, actor: string): Promise<StoredProduct>      // upsert + revalidateTag + audit
deleteProduct(slug, actor): Promise<void>                               // archiva (status=archived)
adjustStock(slug, option|"_", delta, actor): Promise<number>            // atómico, nunca < 0
// orders.ts
createOrder(input: Omit<Order,"orderNumber"|"createdAt"|"updatedAt"|"timeline"|"stockReserved">): Promise<Order> // genera número, reserva stock (condicional), timeline
getOrder(orderNumber): Promise<Order|null>
listOrders(opts:{status?:OrderStatus; email?:string; limit?:number; cursor?:string}): Promise<{items:Order[]; cursor?:string}>
setOrderStatus(orderNumber, status, note?, actor?): Promise<Order>      // valida transiciones, libera stock al cancelar/fallar
attachPayment(orderNumber, payment: Order["payment"]): Promise<Order>
attachShipment(orderNumber, patch: Partial<Shipment>, actor?): Promise<Order>
markPaid(orderNumber, payment): Promise<Order>                          // idempotente; actualiza métricas del cliente
addOrderNote(orderNumber, note, actor): Promise<Order>
// customers.ts
getCustomer(email) / upsertCustomer(partial & {email}) / getCustomerBySub(sub) / listCustomers(opts) / saveAddress(email, addr) / removeAddress(email, id)
// subscribers.ts
subscribe(email, source) / unsubscribeByToken(token) / listSubscribers(opts) / countSubscribers()
// discounts.ts
getDiscount(code) / listDiscounts() / saveDiscount(d) / validateDiscount(code, subtotal) / consumeDiscount(code)
// settings.ts
getSettings(): Promise<StoreSettings> / saveSettings(s)
// campaigns.ts · audit.ts · mail-log.ts · media.ts   (CRUD simples; audit.log(actor, action, entity, id, meta))
// stats.ts
getDashboardStats(range:{from:string;to:string}): Promise<{revenue:number; orders:number; aov:number; byDay:{date:string;revenue:number;orders:number}[]; byStatus:Record<string,number>; topProducts:{slug:string;name:string;units:number;revenue:number}[]; newCustomers:number; subscribers:number; lowStock:{slug:string;name:string;stock:number}[]}>
```
Si la tabla está vacía/inalcanzable, `listProducts/getProduct` caen al catálogo estático (`lib/catalog.ts`) para que la tienda nunca quede vacía. El script `scripts/seed.mts` (agente DATOS) siembra products (con stock/peso), settings y discounts (BIENVENIDA10) desde el catálogo estático.

## Correo (agente EMAIL en `src/server/mail/*`)
```ts
sendMail(kind: MailKind, to: string, data: any, opts?): Promise<{ok:boolean; id?:string; error?:string}>
// plantillas: otp, welcome, order_confirmation, order_shipped, order_delivered, newsletter_welcome, newsletter_campaign, contact_received, admin_new_order, admin_low_stock
renderMail(kind, data): {subject, html, text}   // para previsualizar en /admin y en /dev/correos
sendNewsletterCampaign(campaignId): Promise<{sent:number; failed:number}>
```
Remitente `Caro Sáez Joyas <hola@carosaez.cl>`, Reply-To hola@carosaez.cl. Toda plantilla incluye texto plano y enlace de baja (newsletter). Registra cada envío en mail-log.

## Autenticación
- Admin: user pool `carosaez-admin`, usuario hola@carosaez.cl (grupo `admin`), correo+contraseña (+ TOTP opcional). Cookies httpOnly `cs_admin`. Helpers en `src/server/auth/admin.ts`: `requireAdmin(): Promise<{email:string; sub:string}>` (redirige a /admin/login), `getAdminSession()`.
- Compradores: user pool `carosaez-customers`, SIN contraseña: correo → OTP de 6 dígitos (válido 10 min, 5 intentos) → sesión. Cookies httpOnly `cs_session`. Helpers en `src/server/auth/customer.ts`: `getCustomerSession(): Promise<{email:string; sub:string}|null>`, `requireCustomer()`; actions `requestOtp(email)`, `verifyOtp(email, code)`, `signOut()`. Cuenta se crea con el primer OTP verificado (registro implícito) y envía correo `welcome`.
- Verificación de JWT con `aws-jwt-verify`. CSRF: Server Actions de Next ya validan origen; los Route Handlers mutantes validan `Origin`.

## Envíos (agente ENVÍOS en `src/server/shipping/*`)
```ts
quoteShipping(input:{region:string; comuna:string; subtotal:number; weightGrams:number; declaredValue:number}): Promise<CarrierRate[]>  // Chilexpress + Blue Express en paralelo, timeout 6 s, respaldo por tabla si la API falla
verifyRate(rate: CarrierRate, ctx): boolean                    // valida token HMAC con SESSION_SECRET
createShipment(order: Order, rate:{carrier,serviceCode}): Promise<Partial<Shipment>>   // genera OT / etiqueta y devuelve tracking
trackShipment(carrier, trackingNumber): Promise<{status:string; events:{at:string;text:string}[]}>
```
Ruta pública `POST /api/envio/cotizar` (zod, rate-limit simple en memoria). Debe funcionar sin claves (modo respaldo) y con claves (modo vivo); exponer en el admin un indicador "API conectada / respaldo".

## Pagos (agente PAGOS en `src/server/payments/*`)
Flujo: checkout → `placeOrder` revalida precios/stock/envío en servidor, `createOrder(status=pending_payment)` → `Transaction.create(buyOrder=orderNumber, sessionId, amount, returnUrl=APP_URL/api/webpay/retorno)` → redirige al `url?token_ws=` de Webpay (form POST/redirect) → Webpay vuelve a `/api/webpay/retorno` (GET/POST: token_ws | TBK_TOKEN | anulación) → `commit` → `markPaid` o `payment_failed` → redirige a `/checkout/confirmacion?pedido=CS-XXXX` (que lee el pedido del servidor; ya no depende de sessionStorage). Idempotente ante recargas del retorno. Correos disparados en `markPaid`: `order_confirmation` (cliente), `admin_new_order` (hola@), y `newsletter_welcome` si optIn.
Transferencia bancaria: se mantiene como método manual (pedido queda `pending_payment`, el admin marca pagado). Mercado Pago: deshabilitado en UI hasta tener credenciales (quitarlo de las opciones visibles pero dejando el código listo).
`TBK_ENV=integration` en local (tarjetas de prueba oficiales); producción usa los secretos de SSM.

## Dueños de carpetas
| agente | dueño exclusivo de |
|---|---|
| INFRA | `deploy/aws/**` (scripts nuevos en `deploy/aws/infra/`), `.env.local`, recursos AWS |
| DATOS | `src/server/repos/**`, `src/lib/data.ts`, `src/lib/catalog*.ts` (puede dividir tipos/semilla), `scripts/seed.mts`, proveedor de catálogo cliente (`components/catalog-provider.tsx`) y la adaptación de componentes de tienda que leen catálogo (search, cart, shop, pdp, home) para usar datos del repositorio |
| EMAIL | `src/server/mail/**`, `src/app/dev/correos/**`, lib/actions/newsletter.ts, lib/actions/contact.ts, `src/app/(store)/baja/**` |
| ENVÍOS | `src/server/shipping/**`, `src/app/api/envio/**`, `components/checkout/shipping-*.tsx`, `components/checkout/pricing.ts` (parte de envío), `components/cart/free-shipping-meter.tsx` |
| PAGOS | `src/server/payments/**`, `src/app/api/webpay/**`, `src/lib/actions/checkout.ts`, `components/checkout/{checkout-form,checkout-view,order-confirmation,processing-overlay,order-summary,schema}.*`, `src/app/(checkout)/**` |
| CUENTAS | `src/server/auth/customer.ts`, `src/app/(store)/cuenta/**`, `components/account/**`, login/registro dentro del checkout (`components/checkout/account-step.tsx`) |
| ADMIN-A | `src/server/auth/admin.ts`, `src/app/admin/**` (layout, login, dashboard, pedidos, envíos, clientes), `components/admin/shell/**`, `components/admin/ui/**` (primitivas) |
| ADMIN-B | `src/app/admin/(panel)/{productos,inventario,colecciones,descuentos,newsletter,medios,ajustes,correos}/**`, `components/admin/catalog/**`, `components/admin/marketing/**`, subida de imágenes (presigned S3) |
Navegación del admin: `src/components/admin/nav.ts` (la crea ADMIN-A con TODAS las rutas anteriores desde el minuto 1; ADMIN-B no la edita).
