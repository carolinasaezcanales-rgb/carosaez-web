/**
 * Contrato de dominio compartido por todos los módulos del servidor, el admin y la tienda.
 * Montos en CLP enteros. Fechas ISO-8601 UTC. Si necesitas cambiar un tipo, hazlo aquí
 * y avisa en tu informe final: otros agentes dependen de esto.
 */
import type { PricingParams } from "@/lib/pricing/params";
import type { ShippingCollect } from "@/lib/shipping-collect";

export type OrderStatus =
  | "pending_payment" // creada, esperando el pago (retorno de Webpay / Mercado Pago, o la transferencia)
  | "payment_failed"  // la pasarela rechazó / el cliente anuló / venció el plazo para pagar
  | "paid"            // pagada, por preparar
  | "preparing"       // en preparación
  | "shipped"         // despachada (con tracking)
  | "delivered"
  | "cancelled"
  | "refunded";

export type PaymentProvider = "webpay" | "transferencia" | "mercadopago";

export type OrderLine = {
  slug: string;
  name: string;
  option?: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  image?: string;
  /** Precio de lista por unidad cuando la línea se vendió rebajada por una campaña (`unitPrice` es lo cobrado). */
  listPrice?: number;
  /** Campaña que rebajó la línea (p. ej. `black-friday-2026`) y su porcentaje. */
  promo?: { campaign: string; percent: number };
};

/** `por_pagar`: envío pagado por la clienta al recibir (ver `@/lib/shipping-collect`); sin etiqueta automática. */
export type Carrier = "chilexpress" | "bluex" | "retiro" | "propio" | "por_pagar";

/** Cotización de un transportista para una comuna/peso; viaja firmada del servidor al cliente y vuelta. */
export type CarrierRate = {
  carrier: Carrier;
  serviceCode: string;
  serviceName: string;
  price: number;
  etaDays?: { min: number; max: number };
  /** true si el valor viene de la API del transportista; false si es tarifa de respaldo configurada. */
  live: boolean;
  /** Token HMAC que el servidor valida al crear el pedido (evita manipular el precio). */
  token?: string;
  /** Solo presentación (el token cubre carrier, servicio, precio, comuna y tramo; no estos campos). */
  tier?: "standard" | "express" | "pickup";
  /** Precio de lista antes de aplicar envío gratis (price = 0 cuando corresponde). */
  basePrice?: number;
};

export type ShippingAddress = {
  region: string;
  comuna: string;
  address: string;
  apartment?: string;
  notes?: string;
  /**
   * `true` si la dirección se encontró en el mapa del transportista al comprar; `false` si la clienta la confirmó tal
   * como la escribió o no se pudo verificar (conviene revisarla antes de despachar). Sin dato en pedidos anteriores.
   */
  verified?: boolean;
};

export type Shipment = {
  carrier: Carrier;
  serviceCode: string;
  serviceName: string;
  price: number;
  trackingNumber?: string;
  trackingUrl?: string;
  labelUrl?: string;
  /** Referencia del transportista (OT, número de envío). */
  reference?: string;
  shippedAt?: string;
  deliveredAt?: string;
  /** Llave S3 de la etiqueta (private/labels/…). `labelUrl` es el enlace de descarga del admin. */
  labelKey?: string;
  labelFormat?: "pdf";
  labelCreatedAt?: string;
  /** Certificado (manifiesto de retiro) de Chilexpress al que pertenece la OT. */
  certificateNumber?: string;
  /** Etiqueta pendiente: la creación automática falló y se reintenta (cron) o se hace a mano. */
  labelPending?: boolean;
  labelError?: { code: string; message: string; at: string; attempts: number };
  /** Último estado informado por el transportista y su historial (syncTracking). */
  trackingStatus?: string;
  events?: { at: string; status: string; location?: string }[];
  lastSyncAt?: string;
  /** Incidencia informada por el transportista (no entregado, devuelto…). */
  incident?: string;
  /** Solo envíos por pagar (`carrier: "por_pagar"`): a domicilio o retiro en sucursal, con su courier y sucursal. */
  collect?: ShippingCollect;
};

/** Programa de vendedoras: atribución de una venta (ver docs/contrato-revendedoras-luma-analitica.md §2). */
export type Attribution = { sellerSlug: string; visitorId?: string; matchedBy: "cookie" | "ip"; clickAt?: string; ipMasked?: string; city?: string; region?: string; country?: string; /** Huella (hash salado) de la IP de quien compró; sirve para detectar autoventa. No se copia a la comisión. */ buyerIpHash?: string };

export type Order = {
  /** "CS-XXXXXX" — clave primaria de carosaez-orders. */
  orderNumber: string;
  status: OrderStatus;
  createdAt: string;
  updatedAt: string;
  customer: { email: string; firstName: string; lastName: string; phone: string; rut?: string; customerId?: string };
  address: ShippingAddress;
  lines: OrderLine[];
  subtotal: number;
  discount?: { code: string; percent?: number; amount: number };
  shippingPrice: number;
  total: number;
  giftMessage?: string;
  shipment: Shipment;
  payment: {
    provider: PaymentProvider;
    /** Webpay: token de la transacción. */
    token?: string;
    buyOrder?: string;
    sessionId?: string;
    authorizationCode?: string;
    cardLast4?: string;
    paymentTypeCode?: string; // VD | VN | VC | VP | SI | S2 | NC
    installments?: number;
    transactionDate?: string;
    responseCode?: number;
    raw?: unknown;
    /** Mercado Pago (Checkout Pro): preferencia creada para el pedido y hasta cuándo se puede pagar (ISO). */
    preferenceId?: string;
    preferenceExpiresAt?: string;
    /** Mercado Pago: id del pago aprobado que pagó el pedido (N.º de operación). Solo ese pago cuenta para el pedido. */
    paymentId?: string;
    /** Mercado Pago: `payment_type_id` (credit_card | debit_card | prepaid_card | account_money) y `payment_method_id` (visa, master…). */
    paymentType?: string;
    paymentMethod?: string;
  };
  stockReserved: boolean;
  newsletterOptIn: boolean;
  timeline: { at: string; status: OrderStatus | "note"; note?: string; by?: string }[];
  internalNotes?: string;
  /** Vendedora a la que se atribuye la venta (programa de vendedoras). */
  attribution?: Attribution;
  /** Señales del navegador para la API de Conversiones de Meta. Solo existen si la persona aceptó las cookies de medición. */
  adTracking?: { fbp?: string; fbc?: string; ip?: string; ua?: string };
};

export type Customer = {
  email: string; // pk, minúsculas
  cognitoSub?: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
  rut?: string;
  addresses: (ShippingAddress & { id: string; label?: string; default?: boolean })[];
  createdAt: string;
  lastLoginAt?: string;
  ordersCount: number;
  totalSpent: number;
  marketingOptIn: boolean;
  /** Cómo se creó la cuenta: modal de bienvenida (OTP), checkout, registro en /cuenta o admin. */
  source?: "bienvenida" | "checkout" | "registro" | "admin";
  /** Momento en que la persona completó el modal de bienvenida (cuenta + suscripción + código 10 %). */
  welcomeAt?: string;
  /** Última foto de su bolsa (para recuperar carritos abandonados). Se borra al pagar. */
  cart?: CartSnapshot;
};

/** Foto de la bolsa de una clienta con sesión: los precios se recalculan en el servidor, no se confía en el cliente. */
export type CartSnapshot = {
  items: { slug: string; name: string; option?: string; quantity: number; unitPrice: number; image?: string }[];
  subtotal: number;
  updatedAt: string;
  /** Recordatorios enviados (ISO), máximo 2. */
  remindersSentAt?: string[];
  /** Se marca cuando después de la foto la clienta pagó un pedido. */
  recoveredAt?: string;
};

export type Subscriber = {
  email: string; // pk
  status: "subscribed" | "unsubscribed";
  source: "footer" | "checkout" | "registro" | "admin" | "bienvenida";
  subscribedAt: string;
  unsubscribedAt?: string;
  unsubscribeToken: string;
};

export type DiscountCode = {
  code: string; // pk, MAYÚSCULAS
  kind: "percent" | "fixed";
  value: number;
  label: string;
  active: boolean;
  minSubtotal?: number;
  maxUses?: number;
  uses: number;
  startsAt?: string;
  endsAt?: string;
  /** Solo para quien aún no ha comprado (se valida con el correo del pedido). */
  firstPurchaseOnly?: boolean;
  createdAt: string;
};

/** Producto persistido. Extiende el contenido de `catalog.Product` con campos editables en el admin. */
export type StoredProduct = {
  slug: string; // pk
  id: string;
  /** SKU propio de la tienda (ej. CS-COL-0001). Público: lo usan los marketplaces y los datos estructurados. */
  sku?: string;
  /** EAN-13 del producto (sin opciones). Con opciones, cada valor lleva el suyo en `variantCodes`. */
  ean?: string;
  /** SKU y EAN-13 por valor de opción (tallas, largos…). */
  variantCodes?: Record<string, { sku: string; ean: string }>;
  /** Lote/carpeta de fotos de origen (solo admin, p. ej. "p11"). Evita que dos cargas distintas se pisen. */
  source?: string;
  /** Código del fabricante/proveedor. PRIVADO: solo admin; nunca se copia a la vista de tienda. */
  supplierCode?: string;
  name: string;
  tagline: string;
  description: string;
  price: number;
  compareAtPrice?: number;
  /** Costo unitario en CLP SIN IVA (entero). Solo admin: nunca se expone en la tienda. Vacío = sin costo. */
  costPrice?: number;
  category: string;
  collection: string;
  material: string;
  tone: "dorado" | "plateado";
  /** Claves de imagen: "static:<archivo>" (foto del repo) o "media:<key>" (S3 vía /media/*). */
  images: string[];
  /** Texto alternativo por clave de imagen (opcional; por defecto el nombre del producto). */
  imageAlts?: Record<string, string>;
  option?: { name: string; values: string[] };
  /** Stock por valor de opción; sin opción usa la clave "_". */
  stockByOption: Record<string, number>;
  weightGrams: number;
  dimensionsCm?: { l: number; w: number; h: number };
  details: { label: string; value: string }[];
  badges: string[];
  rating: number;
  reviewCount: number;
  featured?: boolean;
  status: "active" | "draft" | "archived";
  releasedAt: string;
  updatedAt: string;
};

export type StoreSettings = {
  storeName: string;
  contactEmail: string;
  whatsapp: string;
  phone?: string;
  address?: string;
  freeShippingThreshold: number;
  fallbackShipping: { id: string; name: string; price: number; regions?: string[] }[];
  /** Tarifa plana del envío estándar a todo Chile (CLP). Con valor > 0 reemplaza el precio cotizado o de la tabla por zonas; null = usar cotización y zonas. */
  flatShippingPrice?: number | null;
  carriers: { chilexpress: boolean; bluex: boolean; retiro: boolean };
  packaging: { weightGrams: number; l: number; w: number; h: number };
  lowStockThreshold: number;
  /** Prefijo de empresa GS1 (dígitos, ej. 780123456) para generar EAN-13 válidos en marketplaces. Vacío = rango interno 200. */
  gs1Prefix?: string;
  /** Datos para pagar por transferencia (editables en Ajustes). Vacío = se muestran placeholders. */
  bankTransfer?: { bank: string; accountType: string; accountNumber: string; holderName: string; holderRut: string; email: string };
  announcement?: string;
  /** Política de precios (precio sugerido). `getSettings()` siempre la devuelve completa, con valores por defecto. */
  pricing?: PricingParams;
  /** Envíos con Chilexpress: generación automática de etiquetas, datos del remitente y cierre del retiro. */
  shipping?: {
    /** Genera la etiqueta sola cuando el pago se aprueba. */
    autoLabel: boolean;
    senderName: string;
    senderPhone: string;
    senderEmail: string;
    /** Calle y número (máx. 47 caracteres entre calle, número y complemento). */
    senderAddress: string;
    labelFormat?: string;
    /** Hora (0–23, Chile) a la que se cierra sola el retiro del día. Vacío = cierre manual. */
    certificateCloseHour?: number | null;
  };
};

export type MailKind =
  | "otp" | "admin_otp" | "welcome" | "order_confirmation" | "order_shipped" | "order_delivered"
  | "newsletter_welcome" | "newsletter_campaign" | "cart_recovery" | "contact_received" | "contact_admin" | "admin_new_order" | "admin_low_stock" | "admin_shipping_notice"
  | "seller_otp" | "seller_welcome" | "seller_withdrawal_paid" | "seller_sale" | "seller_commission_available"
  | "ticket_opened" | "ticket_reply" | "ticket_resolved" | "ticket_link" | "ticket_admin";

export type AuditEntry = { id: string; at: string; actor: string; action: string; entity: string; entityId: string; meta?: unknown };

/* ——— Programa de vendedoras (contrato-revendedoras-luma-analitica.md §2.3) ——— */

export type SellerStatus = "pending" | "active" | "suspended";
export type SellerBankAccount = { id: string; bank: string; accountType: "corriente" | "vista" | "ahorro" | "rut"; accountNumber: string; holderName: string; holderRut: string; email: string; isDefault: boolean };
export type Seller = { email: string; slug: string; name: string; phone: string; city: string; region: string; rut?: string; status: SellerStatus; cognitoSub?: string; bankAccounts: SellerBankAccount[]; createdAt: string; activatedAt?: string; lastLoginAt?: string; notes?: string };
export type SellerEvent = { slug: string; sk: string; kind: "click"; ipHash: string; ipMasked: string; uaHash: string; country?: string; region?: string; city?: string; device: "mobile" | "desktop" | "tablet" | "bot"; referer?: string; productSlug?: string; visitorId: string; ttl: number };
export type CommissionStatus = "pending" | "available" | "paid" | "void";
export type Commission = { id: string; orderNumber: string; sellerSlug: string; sellerEmail: string; base: number; rate: number; amount: number; status: CommissionStatus; flag?: "autoventa"; attribution: Attribution; createdAt: string; availableAt?: string; paidAt?: string; withdrawalId?: string; voidReason?: string };
export type WithdrawalStatus = "requested" | "paid" | "rejected";
export type Withdrawal = { id: string; sellerSlug: string; sellerEmail: string; amount: number; account: SellerBankAccount; status: WithdrawalStatus; requestedAt: string; resolvedAt?: string; resolvedBy?: string; transferRef?: string; note?: string };
export type SellerProgramSettings = { enabled: boolean; rate: number; minWithdrawal: number; cookieDays: number; inviteToken: string };
export type VisitEvent = { day: string; sk: string; visitorId: string; sessionId: string; path: string; referrerHost?: string; source: string; medium: string; campaign?: string; ipHash: string; ipMasked: string; country?: string; region?: string; city?: string; device: "mobile" | "desktop" | "tablet" | "bot"; browser?: string; os?: string; lang?: string; sellerSlug?: string; ttl: number };
