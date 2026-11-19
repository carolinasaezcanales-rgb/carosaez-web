# Contrato: Revendedoras · Luma (asesora IA) · Visitas · SEO fase 1

Todos los agentes construyen contra este documento. Cumple además `CLAUDE.md` / `AGENTS.md` (Next 16, Cache Components: nada de `Date.now()`/`new Date()` en Server Components, `cookies()/headers()/searchParams` solo dentro de `<Suspense>`, sin `export const dynamic|revalidate`). Español de Chile, tuteo. Sin emojis en la UI de marca.

## 0. Reglas comunes
- Antes de editar un archivo compartido (`site.ts`, `layout.tsx`, `types.ts`, `env.ts`, `aws.ts`, `nav.ts`), vuelve a leerlo: otros agentes trabajan en paralelo. Ediciones **aditivas y mínimas**.
- Verifica con `npx tsc --noEmit -p .` (debe quedar sin errores) y prueba en `http://localhost:3000` (el servidor dev ya corre; `curl "http://localhost:3000/api/dev/catalogo?revalidate=1"` limpia la caché de productos).
- NO despliegues a producción, no cambies precios ni productos. Los recursos AWS nuevos (tablas, pool de Cognito, CloudFront) los crea SOLO el agente A (infra) con scripts idempotentes en `deploy/aws/infra/`.
- Perfil AWS `neuramorphic`, región `us-east-1`, prefijo de tablas `carosaez-` (`table("nombre")` de `@/server/aws`). Credenciales en `.env.local` (no se imprimen).
- Cada agente deja un resumen corto de lo hecho y de lo que NO pudo hacer.

## 1. Nombre del motor IA
**Luma**, "tu asesora de joyas de Caro Sáez". Ruta pública `/luma`.

## 2. Programa de revendedoras ("Vendedoras Caro Sáez")
### 2.1 Reglas de negocio
- **Comisión:** 5 % sobre la **base de la venta** = suma de líneas de productos después de descuentos, **sin envío**. Monto = `Math.floor(base * rate)`. `rate` configurable (default 0.05).
- **Venta válida:** pedido pagado (`paid`) con atribución. La comisión nace `pending` ("saldo por abonar") y pasa a `available` cuando el pedido llega a `delivered`. Si el pedido se `cancelled`/`refunded`, la comisión pasa a `void`.
- **Retiro:** solo si la vendedora tiene al menos una comisión `available` o `paid` (venta real entregada). Monto ≤ saldo disponible y ≥ mínimo (default $5.000, configurable). Estados: `requested` → `paid` | `rejected`. El saldo disponible = Σ comisiones `available` − Σ retiros `requested`.
- **Autoventa:** no gana comisión si el email del comprador = email de la vendedora, ni si `ipHash` del comprador = `ipHash` de un clic propio reciente de ella (marcar `flag: "autoventa"` y dejar `void`).
- **Atribución (motor de seguimiento):**
  1. Cookie `cs_ref` = `<slug>.<visitorId>`, 30 días, `Lax`, httpOnly, se fija en `/r/[slug]`.
  2. Respaldo: si no hay cookie al pagar, buscar un clic de los últimos 7 días con el mismo `ipHash` (+ mismo `uaHash`) → `matchedBy: "ip"`.
  3. Última atribución gana. Cada clic guarda `ipHash`, `ipMasked` (a.b.x.x), país, región, ciudad (cabeceras de CloudFront), dispositivo, referer, producto.
- **Registro privado:** URL `/vendedoras/unete/<inviteToken>`. El token vive en `settings` (clave `sellers`) y el admin puede rotarlo. Sin token válido → 404. Al registrarse: nombre, email, celular, ciudad/región (RUT opcional) → OTP de 4 dígitos al correo → cuenta `active`. `pending` = registro iniciado sin OTP verificado ("en proceso"). El admin puede `suspended`.
- **Autenticación:** Cognito, pool propio de vendedoras, OTP de **4 dígitos** (custom auth con Lambdas como el pool de clientes pero 4 dígitos, 10 min, 5 intentos). Sesión en cookies `cs_seller_*` (mismo patrón que `src/server/auth/customer*.ts`). `requireSeller()` en cada página/acción.
- **UX:** pensada para señoras desde el celular: textos grandes (≥17 px), botones ≥ 52 px, una acción principal por pantalla, barra inferior de 4 pestañas (Inicio · Mis enlaces · Monedero · Ayuda), colores de marca, nada de jerga. Botón "Compartir por WhatsApp" siempre visible.

### 2.2 Tablas DynamoDB (prefijo `carosaez-`, PAY_PER_REQUEST, etiquetadas Project=carosaez)
| Tabla | PK | SK | GSIs | TTL |
|---|---|---|---|---|
| `sellers` | `email` | — | `bySlug`(slug), `bySub`(cognitoSub), `byStatus`(status, createdAt) | no |
| `seller-events` | `slug` | `sk` (`<ISO>#<rand>`) | `byIp`(ipHash, sk) | `ttl` 400 días |
| `seller-commissions` | `id` (`COM-<orderNumber>`) | — | `bySeller`(sellerSlug, createdAt), `byStatus`(status, createdAt), `byOrder`(orderNumber) | no |
| `seller-withdrawals` | `id` (`WD-<AAMMDD>-<rand>`) | — | `bySeller`(sellerSlug, requestedAt), `byStatus`(status, requestedAt) | no |
| `visits` | `day` (`YYYYMMDD`) | `sk` (`<HHMMSS>#<rand>`) | `byVisitor`(visitorId, sk) | `ttl` 120 días |

### 2.3 Tipos (en `src/server/types.ts`, agregados por el agente A)
```ts
export type SellerStatus = "pending" | "active" | "suspended";
export type SellerBankAccount = { id: string; bank: string; accountType: "corriente" | "vista" | "ahorro" | "rut"; accountNumber: string; holderName: string; holderRut: string; email: string; isDefault: boolean };
export type Seller = { email: string; slug: string; name: string; phone: string; city: string; region: string; rut?: string; status: SellerStatus; cognitoSub?: string; bankAccounts: SellerBankAccount[]; createdAt: string; activatedAt?: string; lastLoginAt?: string; notes?: string };
export type SellerEvent = { slug: string; sk: string; kind: "click"; ipHash: string; ipMasked: string; uaHash: string; country?: string; region?: string; city?: string; device: "mobile" | "desktop" | "tablet" | "bot"; referer?: string; productSlug?: string; visitorId: string; ttl: number };
export type Attribution = { sellerSlug: string; visitorId?: string; matchedBy: "cookie" | "ip"; clickAt?: string; ipMasked?: string; city?: string; region?: string; country?: string };
export type CommissionStatus = "pending" | "available" | "paid" | "void";
export type Commission = { id: string; orderNumber: string; sellerSlug: string; sellerEmail: string; base: number; rate: number; amount: number; status: CommissionStatus; flag?: "autoventa"; attribution: Attribution; createdAt: string; availableAt?: string; paidAt?: string; withdrawalId?: string; voidReason?: string };
export type WithdrawalStatus = "requested" | "paid" | "rejected";
export type Withdrawal = { id: string; sellerSlug: string; sellerEmail: string; amount: number; account: SellerBankAccount; status: WithdrawalStatus; requestedAt: string; resolvedAt?: string; resolvedBy?: string; transferRef?: string; note?: string };
export type SellerProgramSettings = { enabled: boolean; rate: number; minWithdrawal: number; cookieDays: number; inviteToken: string };
export type VisitEvent = { day: string; sk: string; visitorId: string; sessionId: string; path: string; referrerHost?: string; source: string; medium: string; campaign?: string; ipHash: string; ipMasked: string; country?: string; region?: string; city?: string; device: "mobile" | "desktop" | "tablet" | "bot"; browser?: string; os?: string; lang?: string; sellerSlug?: string; ttl: number };
```
`Order` gana `attribution?: Attribution`.

### 2.4 Módulos (rutas de archivos acordadas)
- `src/server/repos/sellers.ts` — CRUD vendedoras, `getSellerBySlug/Email`, `listSellers`, `generateSlug(name)` (único, `[a-z0-9-]`, ej. `maria-gonzalez-4f2`), `getProgramSettings/saveProgramSettings`, `rotateInviteToken`.
- `src/server/repos/seller-ledger.ts` — eventos, comisiones, retiros, `walletFor(slug)` → `{ pending, available, withdrawn, lifetime, requested }`, `requestWithdrawal`, `resolveWithdrawal`, agregados para admin.
- `src/server/auth/seller.ts` (+ `seller-actions.ts`, `seller-shared.ts`) — OTP 4 dígitos, sesión, `requireSeller()`.
- `src/server/sellers/attribution.ts` — `recordClick`, `resolveAttribution(req)`, `onOrderPaid(order)`, `onOrderStatus(order)`.
- `src/app/r/[slug]/route.ts` — clic + cookie + redirect (`?p=<producto>`).
- `src/app/vendedoras/**` — portal (layout propio, noindex).
- `src/app/admin/(panel)/revendedoras/**` — admin.
- `src/server/analytics/visits.ts`, `src/app/api/v/route.ts` (colector), `src/components/analytics/tracker.tsx`, `src/app/admin/(panel)/visitas/**`.
- `src/server/luma/**`, `src/app/luma/**`, `src/app/api/luma/route.ts`.

### 2.5 Entorno (SSM `/carosaez/prod/*` y `.env.local`)
`COGNITO_SELLER_POOL_ID`, `COGNITO_SELLER_CLIENT_ID`, `SELLER_OTP_LENGTH=4`. Las tablas nuevas se acceden con `table("sellers")`, etc. (agregarlas a `env.ts`/`aws.ts` si el patrón lo exige).

## 3. Visitas (analítica propia)
- Colector `POST /api/v` (beacon desde el cliente en cada navegación, `navigator.sendBeacon`), cookie `cs_vid` (1 año) y `cs_sid` (30 min). Ignora bots, `/admin`, `/api`, `/vendedoras/panel` y `localhost` si no se activa por env. IP real de `x-forwarded-for` (primer valor). Guarda `ipHash` (SHA-256 con sal diaria del servidor) y `ipMasked`. Geo desde `cloudfront-viewer-country`, `cloudfront-viewer-country-region-name`, `cloudfront-viewer-city` (CloudFront debe reenviarlas: política de origen — la actualiza el agente A en la distribución `E1QDAW4L5FRR73`).
- Fuente: `utm_source/medium/campaign` > referer (clasificar: Instagram, Facebook, TikTok, Google, Bing, WhatsApp, Pinterest, directo, otros) > `directo`.
- Admin `/admin/visitas`: visitantes únicos, sesiones, vistas, serie diaria 30 d, fuentes, países/regiones/ciudades, dispositivos/navegadores, páginas top, últimas 50 visitas (IP enmascarada). Filtro 24 h / 7 d / 30 d.
- Política de privacidad (`/privacidad`) y banner mínimo de cookies propias: aclarar que se miden visitas con cookie propia sin datos personales identificables.

## 4. Luma (asesora IA)
- Página `/luma`: subir foto (opcional; se redimensiona en el navegador a ≤ 1024 px JPEG), y formulario: ¿para quién es? (para mí, mamá, pareja, amiga, hija, otra), ocasión, presupuesto ($ rangos), estilo (clásico, delicado, llamativo, no sé), "cuéntame qué buscas" (texto libre ≥ 20 caracteres, hasta 800), joyas que ya usa. Casilla obligatoria de consentimiento para analizar la foto.
- Servidor `POST /api/luma`: valida (tipo imagen jpeg/png/webp ≤ 5 MB, texto), límite por IP (5/h, 20/día) con `rate-limit`, llama a Gemini `gemini-flash-latest` (visión + texto) con el catálogo activo (`getPricingCatalog`/`getProducts`: slug, nombre, categoría, material, tono, precio, tagline, descripción, tamaño) y devuelve JSON estricto: `{ perfil: string, recomendaciones: [{ slug, motivo, comoUsarla }] (3 o 4), consejo: string }`. Solo se aceptan slugs existentes y activos (se descartan los demás).
- Reglas del prompt: usar SOLO señales de estilo visibles (color/largo de cabello, vestimenta, escote, tono de piel para elegir dorado o plateado); NO inferir edad, etnia, salud ni nada sensible; tono cálido de Caro Sáez; si no hay foto, usar solo el texto; no inventar productos ni precios; respetar el presupuesto.
- La foto NO se guarda ni se registra; solo contadores de uso. Mostrar aviso de privacidad. Si falta `GEMINI_API_KEY`, la API responde 503 con mensaje amable.
- UI: tarjetas con la foto del producto, nombre, precio, motivo y botón "Ver joya" y "Agregar a la bolsa". Entrada en el menú principal (`mainNav`) y bloque en la home.

## 5. SEO fase 1
Ver tarea del agente F: robots/sitemap con imágenes, `/favicon.ico` + íconos 48/192/512, JSON-LD completo (Product con envío y devoluciones, **sin** `gtin13` si el EAN empieza con `2`, **sin** `aggregateRating` si `reviewCount < 1`), títulos y descripciones únicos, canónicos, `OnlineStore` con `sameAs`, feed Google Merchant en `/feeds/google-merchant.xml` (sin GTIN interno, `identifier_exists=no`, marca Caro Sáez), `noindex` para `/vendedoras/**`, `/luma` indexable.
