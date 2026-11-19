@AGENTS.md

# Caro Sáez Joyas — e-commerce

Tienda online de joyería fina (plata 925, baño de oro 18k y acero quirúrgico) para Chile. Precios en CLP.
Referencia visual de marca: `docs/brand-board.png` (paleta, tipografías, logo, packaging, fotografía, tono).

## Stack

- Next.js 16 App Router + Turbopack, React 19.3, React Compiler, **Cache Components** y **Partial Prefetching** activos.
- Tailwind CSS v4 (configuración CSS-first en `src/app/globals.css`, sin `tailwind.config`).
- Motion v14 (`motion/react`), Lenis (scroll suave), Radix (`radix-ui`), cmdk, embla-carousel, nuqs (estado en URL), zustand (carrito/favoritos), zod v4, sonner, lucide-react v1 (sin iconos de marcas: usar `@/components/icons/social`).
- Ante dudas de API de Next, leer `node_modules/next/dist/docs/` (ver AGENTS.md).

## Reglas de Cache Components (romperlas rompe `next build`)

- Prohibidas las opciones de segmento `export const dynamic | revalidate | fetchCache | runtime`.
- Nada de `new Date()`, `Date.now()`, `Math.random()` ni `crypto.randomUUID()` en Server Components; hacerlo en el cliente (efectos/eventos) o en Server Actions.
- `searchParams`, `cookies()`, `headers()` solo dentro de componentes envueltos en `<Suspense>`. Los componentes cliente que usan `useSearchParams` o `useQueryState` (nuqs) también van dentro de `<Suspense>`.
- `params` y `searchParams` son Promises. Rutas dinámicas con `generateStaticParams` + `notFound()` para valores desconocidos.

## Datos

- Los PRODUCTOS viven en DynamoDB (`StoredProduct`, repos en `src/server/repos/*`, contrato en `docs/contrato-de-arquitectura.md`). `src/lib/catalog-seed.ts` es la semilla/respaldo (si la tabla está vacía o falla, la tienda sirve la semilla); siembra con `node --no-warnings --env-file=.env.local --import ./scripts/alias-register.mjs scripts/seed.mts` (no pisa lo existente; `--force` para reemplazar).
- `src/lib/catalog.ts`: tipos de vista (`Product`, `Category`, `Collection`, `Material`), taxonomía editorial y helpers isomórficos que reciben la lista de productos como primer argumento (`searchProducts(list, q)`, `bestsellers(list)`, `relatedProducts(list, slug)`, `optionStock(product, option)`…). `src/lib/catalog-adapter.ts` convierte `StoredProduct` → `Product` (imágenes `static:<archivo>` o `media:<key>`).
- Componentes cliente: leen los productos de `useCatalog()` / `useProduct(slug)` (`@/components/catalog-provider`), alimentado en el layout raíz por `CatalogBoundary`. No importar productos de `@/lib/catalog`.
- `src/lib/data.ts`: consultas async con `"use cache"` + `cacheLife` + `cacheTag("products", "product:<slug>")` sobre productos `active`. Úsalo en Server Components, `generateMetadata` y `generateStaticParams`. Nunca importarlo desde componentes cliente. `getPricingCatalog()` (sin caché) da precios/stock reales para validar pedidos en el servidor.
- Tras mutar el catálogo: `revalidateTag("products", { expire: 0 })` (los repos ya lo hacen). Diagnóstico local: `GET /api/dev/catalogo[?revalidate=1]`.
- `src/lib/site.ts`: datos de la marca (`site`), comercio (`commerce`: umbral de envío gratis, métodos de envío/pago, códigos de descuento), navegación y `whatsappLink()`.
- `src/lib/images.ts`: fotografía con imports estáticos (`photos`, `productPhotos`). Para cambiar una foto se sobrescribe el archivo en `src/assets/photos/` con el mismo nombre.
- Stores (zustand, persistidos con `skipHydration` y rehidratados en `Providers`): `useCart` (+ `useCartLines`, `useCartSummary`), `useWishlist`, `useRecentlyViewed`, y `useUI` (overlays: bolsa, búsqueda, menú). Usar `usePersistHydrated(store)` para evitar estados vacíos falsos. Storage siempre como `() => window.localStorage` / `window.sessionStorage`.
- `useAddToCart()` agrega y abre la bolsa.
- Medición de terceros (`src/lib/tracking.ts`, `MarketingTags`): GA4 y Meta Pixel solo se cargan con consentimiento (aviso de cookies) y si hay IDs. Se configuran como parámetros SSM `/carosaez/prod/NEXT_PUBLIC_GA_ID`, `NEXT_PUBLIC_META_PIXEL_ID`, `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`, `NEXT_PUBLIC_BING_SITE_VERIFICATION`, `NEXT_PUBLIC_GOOGLE_REVIEW_URL` (se leen en el build: requieren desplegar). Eventos con `track()` (`view_item`, `add_to_cart`, `begin_checkout`, `purchase`); no llamar a `gtag`/`fbq` directo.

## Sistema de diseño

- Colores: `cream` (fondo), `ivory`, `sand`, `beige`, `blush`, `gold`, `gold-light`, `gold-deep`, `taupe` (texto secundario), `bronze` (logo/acentos), `ink` (texto), `line` (filetes).
- Tipografía: `font-serif` = Playfair Display (titulares, cursiva bronce para acentos), `font-sans` = Montserrat (cuerpo). Escala fluida `text-display-{sm,md,lg,xl,2xl}`. Etiquetas: utilidad `eyebrow` (versalitas con tracking amplio).
- Utilidades: `container-luxe`, `eyebrow`, `link-underline`, `shimmer-gold`, `no-scrollbar`, `mask-fade-x`, `ease-luxe`, `animate-marquee`, `animate-spin-slow`, `animate-twinkle`.
- `cn()` de `@/lib/utils` ya conoce la escala `text-display-*`.
- Componentes base: `Button`/`ButtonLink`/`buttonStyles` (primary, gold, outline, light, ghost), `Container`, `SectionHeading`, `PageHeader`, `Breadcrumbs` (incluye JSON-LD), `Price`, `Rating`, `QuantityStepper`, `Accordion*`, `Field`/`Input`/`Select`/`Textarea`, `Marquee`; marca: `Wordmark`, `Monogram`, `Seal`, `Sparkle`, `StarDivider`; movimiento: `Reveal`, `Stagger`/`StaggerItem`, `TextReveal` (admite `*cursiva*`); producto: `ProductCard`, `WishlistButton`, `QuickAdd`.
- Estética: minimalista, editorial y luminosa; mucho aire; filetes finos; estrella de 4 puntas como ornamento; esquinas casi rectas (`rounded-[2px]`/`rounded-[3px]`); iconos lucide con `strokeWidth` 1.1–1.3. Movimiento sobrio: easing `[0.22, 1, 0.36, 1]`, 0.6–1.2 s, sin rebotes llamativos.
- View Transitions: la imagen de `ProductCard` y la principal de la ficha comparten `productTransitionName(slug)` con `share="morph" default="none"`. Nunca dos elementos con el mismo nombre en una página (usar `morph={false}`).
- Overlays con scroll interno llevan `data-lenis-prevent`.

## Contenido

- Español de Chile, tuteo, cálido y conciso. Montos con `formatPrice()`; cuotas con `installment()`.
- Valoraciones, reseñas, stock y textos de la fundadora son contenido de ejemplo editable: no inventar datos biográficos concretos.
